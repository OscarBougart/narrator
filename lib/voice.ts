// lib/voice.ts
//
// script → spoken narration, behind a Voice interface so a file-based
// backend (e.g. ElevenLabs) can be swapped in later without touching the
// result screen. v1 uses expo-speech: on-device TTS that plays live and
// produces no file (uri === null).

import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';

export interface Narration {
  /**
   * File URI when a backend renders audio to disk (ElevenLabs, phase 2).
   * Null for live device TTS (expo-speech): there is no file to play or bake.
   */
  readonly uri: string | null;
  /** Speak from the top. Resolves when narration finishes or is stopped. */
  play(): Promise<void>;
  /** Stop immediately. Safe to call when nothing is playing. */
  stop(): Promise<void>;
}

export interface Voice {
  synthesize(script: string): Promise<Narration>;
  /** True when synthesize() yields a Narration backed by a file URI. */
  readonly producesFile: boolean;
}

const isBritish = (v: Speech.Voice) => /en[-_]GB/i.test(v.language);

/**
 * v1 voice. On-device TTS via expo-speech. Picks a British English voice,
 * preferring a recognisably male / higher-quality one when present, and
 * reads at a measured documentary pace.
 */
export class ExpoSpeechVoice implements Voice {
  readonly producesFile = false;
  private rate: number;
  private cachedVoiceId: string | null = null; // null = not resolved yet; '' = none found

  constructor(opts: { rate?: number } = {}) {
    this.rate = opts.rate ?? 0.9;
  }

  private async pickVoiceId(): Promise<string | undefined> {
    if (this.cachedVoiceId !== null) return this.cachedVoiceId || undefined;
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      const british = voices.filter(isBritish);
      const male = british.find((v) =>
        /daniel|arthur|oliver|george|male|james/i.test(`${v.name} ${v.identifier}`)
      );
      const enhanced = british.find((v) => /enhanced|premium/i.test(v.quality ?? ''));
      this.cachedVoiceId = (male ?? enhanced ?? british[0])?.identifier ?? '';
    } catch {
      this.cachedVoiceId = '';
    }
    return this.cachedVoiceId || undefined;
  }

  async synthesize(script: string): Promise<Narration> {
    const voice = await this.pickVoiceId();
    const rate = this.rate;

    return {
      uri: null,
      play: () =>
        new Promise<void>((resolve, reject) => {
          Speech.stop();
          Speech.speak(script, {
            voice,
            language: 'en-GB',
            rate,
            pitch: 1.0,
            onDone: () => resolve(),
            onStopped: () => resolve(),
            onError: (e) => reject(e instanceof Error ? e : new Error('Narration failed to play.')),
          });
        }),
      stop: async () => {
        await Speech.stop();
      },
    };
  }
}

/**
 * v2 voice. Fetches rendered mp3 from the /api/voice proxy (ElevenLabs behind
 * it), writes it to a cache file, and plays it with expo-audio. Produces a
 * file, so it can later feed a baked MP4 (phase 2).
 */
export class ElevenLabsVoice implements Voice {
  readonly producesFile = true;

  constructor(private endpoint: string) {}

  async synthesize(script: string): Promise<Narration> {
    // 1. Ask the proxy for audio (base64 mp3).
    let res: Response;
    try {
      res = await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: script }),
      });
    } catch {
      throw new Error('Could not reach the voice server. Check your connection.');
    }
    if (!res.ok) {
      throw new Error(`The voice is unavailable (${res.status}).`);
    }
    const data = (await res.json().catch(() => ({}))) as { audio?: string };
    if (!data.audio) {
      throw new Error('The voice came back empty-handed. Try again.');
    }

    // 2. Write the mp3 to a cache file so expo-audio can play it.
    const uri = `${FileSystem.cacheDirectory}narration-${Date.now()}.mp3`;
    await FileSystem.writeAsStringAsync(uri, data.audio, {
      encoding: FileSystem.EncodingType.Base64,
    });

    // 3. Play even when the iPhone mute switch is on.
    await setAudioModeAsync({ playsInSilentMode: true });

    // 4. Build a replayable Narration around one player.
    const player = createAudioPlayer({ uri });
    let pendingResolve: (() => void) | null = null;
    const finish = () => {
      if (pendingResolve) {
        const done = pendingResolve;
        pendingResolve = null;
        done();
      }
    };
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) finish();
    });

    return {
      uri,
      play: () =>
        new Promise<void>((resolve) => {
          pendingResolve = resolve;
          player.seekTo(0);
          player.play();
        }),
      stop: async () => {
        player.pause();
        finish(); // resolve any in-flight play() so callers don't hang
      },
    };
  }
}

// ElevenLabs when a voice proxy is configured; on-device expo-speech otherwise.
const VOICE_URL = process.env.EXPO_PUBLIC_VOICE_URL;
export const voice: Voice = VOICE_URL
  ? new ElevenLabsVoice(VOICE_URL)
  : new ExpoSpeechVoice();
