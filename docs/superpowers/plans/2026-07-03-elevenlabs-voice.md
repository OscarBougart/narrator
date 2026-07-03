# ElevenLabs Voice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the on-device `expo-speech` narration with a studio-grade ElevenLabs British voice, behind the existing `Voice` interface, with graceful fallback to `expo-speech` when no voice proxy is configured.

**Architecture:** A new serverless endpoint `server/api/voice.ts` (same Vercel proxy that already hosts `/api/narrate`) holds `ELEVENLABS_API_KEY` and returns the narration audio as base64 mp3. A new client class `ElevenLabsVoice` POSTs the script to that endpoint, writes the mp3 to a cache file, and plays it via `expo-audio`. `lib/voice.ts` selects `ElevenLabsVoice` when `EXPO_PUBLIC_VOICE_URL` is set, else the current `ExpoSpeechVoice`. `app/result.tsx` needs no logic change — it already talks to the `Voice`/`Narration` interfaces.

**Tech Stack:** Vercel serverless (Node, global `fetch`), ElevenLabs TTS REST API, `expo-audio` (playback), `expo-file-system/legacy` (base64 → file), TypeScript strict.

## Global Constraints

- **Keys never in the client.** `ELEVENLABS_API_KEY` lives only on the proxy; the app only ever holds the public proxy URL.
- **Audio transport is base64-over-JSON** (`{ audio }`), decided in the design — least painful for RN `fetch`.
- **Graceful fallback:** no `EXPO_PUBLIC_VOICE_URL` → `ExpoSpeechVoice` (the app never hard-breaks without a key), mirroring `narrate()`'s mock fallback.
- **`expo-audio`, never `expo-av`** (expo-av was removed).
- **No FFmpeg, no muxing** — narration plays in sync over the clip; MP4 baking stays phase 2.
- **Generic plummy British voice, never a real presenter's clone.**
- **TypeScript strict, no `any`** in client code (`lib/`, `app/`). Server files follow the existing `server/api/narrate.ts` pattern.
- **Expo Go compatible** — `expo-audio`, `expo-file-system` are Expo SDK modules.

## Testing approach (read before starting)

This project has **no unit-test runner**, and the new units are thin wrappers over native modules and network I/O — unit tests would only assert against mocks and add a jest+RN-native harness that is out of scope for this MVP slice. So verification is:
- **Server endpoint** → an automated **curl integration test** against the live deploy (real audio bytes written to a file and validated as mp3). Same style already used to validate `/api/narrate`.
- **Client class** → **on-device manual verification** (the real definition of done: hear the voice on the phone).

Each task states its exact verification command / steps and expected result.

---

### Task 1: Voice proxy endpoint

**Files:**
- Create: `server/api/voice.ts`

**Interfaces:**
- Produces: `POST /api/voice` accepting JSON `{ text: string }`, returning `200 { audio: string }` (base64 mp3) on success, `4xx/5xx { error: string }` otherwise. Consumed by Task 3's `ElevenLabsVoice`.
- Consumes: nothing from earlier tasks. Env: `ELEVENLABS_API_KEY` (required), `ELEVENLABS_VOICE_ID` (optional), `ELEVENLABS_MODEL_ID` (optional).

- [ ] **Step 1: Write the endpoint**

Create `server/api/voice.ts`:

```typescript
// server/api/voice.ts
//
// Server-side ElevenLabs proxy (Vercel serverless → POST /api/voice).
// The app POSTs { text }; this holds ELEVENLABS_API_KEY so the key never
// ships in the client bundle. It calls ElevenLabs text-to-speech and returns
// the mp3 as base64 JSON: { audio }.
//
// Env (set via `vercel env add`):
//   ELEVENLABS_API_KEY   – required
//   ELEVENLABS_VOICE_ID  – optional (default: JBFqnCBsd6RMkjVDRZzb — "George", British)
//   ELEVENLABS_MODEL_ID  – optional (default: eleven_multilingual_v2)
//
// NOT part of the RN bundle (the app's tsconfig excludes server/).

import type { VercelRequest, VercelResponse } from '@vercel/node';

const VOICE_ID = process.env.ELEVENLABS_VOICE_ID ?? 'JBFqnCBsd6RMkjVDRZzb';
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID ?? 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128'; // 128 kbps — available on the free tier

interface VoiceBody {
  text: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: 'ELEVENLABS_API_KEY is not set on the server.' });
    return;
  }

  const { text } = (req.body ?? {}) as VoiceBody;
  if (!text || typeof text !== 'string') {
    res.status(400).json({ error: 'Expected JSON { text }' });
    return;
  }

  try {
    const url =
      `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=${OUTPUT_FORMAT}`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({ text, model_id: MODEL_ID }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      console.error('elevenlabs error', upstream.status, detail);
      res.status(502).json({ error: 'The voice is unavailable right now.' });
      return;
    }

    const audio = Buffer.from(await upstream.arrayBuffer()).toString('base64');
    res.status(200).json({ audio });
  } catch (err: any) {
    console.error('voice proxy error:', err?.message ?? err);
    res.status(502).json({ error: 'The voice is unavailable right now.' });
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add server/api/voice.ts
git commit -m "feat(server): add ElevenLabs /api/voice proxy endpoint"
```

Note: no new server dependencies — `fetch` and `Buffer` are global in Vercel's Node runtime.

---

### Task 2: Deploy the proxy + set ElevenLabs env + verify

**Files:** none (deployment + configuration).

**Interfaces:**
- Consumes: `server/api/voice.ts` from Task 1.
- Produces: a live, reachable `<proxy>/api/voice`; the stable production URL fed into Task 3's `.env`.

- [ ] **Step 1: Add the ElevenLabs key** (interactive — run via `!`)

```
! cd server ; npx vercel env add ELEVENLABS_API_KEY
```
Paste your ElevenLabs key; select **Production, Preview, Development**.

- [ ] **Step 2: (Optional) pick a voice** — skip to accept the default "George".

To use a different voice, copy its ID from elevenlabs.io → **Voices** (each voice has a copyable ID) and add it:
```
! cd server ; npx vercel env add ELEVENLABS_VOICE_ID
```

- [ ] **Step 3: Deploy to production** (interactive — run via `!`)

```
! cd server ; npx vercel --prod
```

- [ ] **Step 4: Grab the STABLE production URL**

In the Vercel dashboard → `server` project → **Deployments** (or **Domains**), copy the production URL **without** a random deployment hash (e.g. `https://server-<scope>.vercel.app`). This replaces the ephemeral hash URL currently in `.env` for BOTH endpoints — deploying Task 1 orphaned the old hash URL.

- [ ] **Step 5: Verify the endpoint returns real audio** (integration test)

Replace `<PROXY>` with the stable origin, then run:

```powershell
$body = @{ text = "In the fading light, a lone creature stirs." } | ConvertTo-Json
$out = "C:\Users\User\AppData\Local\Temp\claude\C--Users-User-Projects-Narrator\7eeddb01-1e46-433a-8fdd-481bf4cdb138\scratchpad\voice-test.mp3"
$resp = Invoke-RestMethod -Uri "<PROXY>/api/voice" -Method Post -ContentType "application/json" -Body $body
[IO.File]::WriteAllBytes($out, [Convert]::FromBase64String($resp.audio))
$bytes = [IO.File]::ReadAllBytes($out)
"Wrote $($bytes.Length) bytes"
"First bytes (hex): {0:X2} {1:X2} {2:X2}" -f $bytes[0], $bytes[1], $bytes[2]
```

Expected: a non-trivial byte count (tens of KB) and a valid mp3 header — first bytes `49 44 33` (`ID3`) or `FF Fx` (MPEG frame sync). Optionally open the file to hear the voice.

If instead you get a 302 redirect, Deployment Protection is back on for this deploy — disable Vercel Authentication again (Settings → Deployment Protection).

---

### Task 3: `ElevenLabsVoice` client + fallback wiring + `.env`

**Files:**
- Modify: `lib/voice.ts` (add imports; add `ElevenLabsVoice`; change the `voice` export)
- Modify: `.env` (add `EXPO_PUBLIC_VOICE_URL`, confirm both URLs are the stable origin)

**Interfaces:**
- Consumes: `POST /api/voice → { audio }` (Task 2); the existing `Voice` and `Narration` interfaces already in `lib/voice.ts`.
- Produces: `export const voice: Voice` — unchanged symbol, so `app/result.tsx` needs no edit. `Narration.play()` resolves when playback finishes OR when `stop()` is called (so `result.tsx`'s `playAll()` never hangs).

- [ ] **Step 1: Add imports** at the top of `lib/voice.ts`, below the existing `import * as Speech from 'expo-speech';`

```typescript
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
```

- [ ] **Step 2: Add the `ElevenLabsVoice` class**, immediately after the `ExpoSpeechVoice` class:

```typescript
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
```

- [ ] **Step 3: Switch the exported `voice`** at the bottom of `lib/voice.ts`.

Replace:
```typescript
/** Swap this single line for an ElevenLabsVoice later — callers don't change. */
export const voice: Voice = new ExpoSpeechVoice();
```
with:
```typescript
// ElevenLabs when a voice proxy is configured; on-device expo-speech otherwise.
const VOICE_URL = process.env.EXPO_PUBLIC_VOICE_URL;
export const voice: Voice = VOICE_URL
  ? new ElevenLabsVoice(VOICE_URL)
  : new ExpoSpeechVoice();
```

- [ ] **Step 4: Add the voice URL to `.env`** (use the SAME stable origin as the narrate URL from Task 2):

```
EXPO_PUBLIC_VOICE_URL=https://server-<scope>.vercel.app/api/voice
```
Also confirm `EXPO_PUBLIC_NARRATE_URL` points at that same stable origin (not the old hash URL).

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors (in particular, no `any` and `status.didJustFinish` resolves against `expo-audio`'s `AudioStatus`).

- [ ] **Step 6: Commit**

```bash
git add lib/voice.ts
git commit -m "feat(voice): ElevenLabs voice via proxy with expo-speech fallback"
```
(`.env` is gitignored — not committed.)

---

### Task 4: On-device verification

**Files:** none.

**Interfaces:** Consumes everything above.

- [ ] **Step 1: Restart Expo with a clean cache** (env vars are inlined at build time)

```
! npx expo start --go -c
```

- [ ] **Step 2: Run the loop on the phone**

Reconnect in Expo Go → film a short clip → **Narrate this clip**.

Expected:
- Narration is spoken in the **ElevenLabs British voice** (warm, documentary), not the flatter on-device synth voice.
- It plays **in sync** over the clip; **Replay** re-plays it; leaving the screen **stops** it.
- Audio is audible **even with the iPhone mute switch on** (thanks to `playsInSilentMode`).

- [ ] **Step 3: Confirm the fallback still works** (optional sanity check)

Temporarily comment out `EXPO_PUBLIC_VOICE_URL` in `.env`, restart with `-c`, and confirm narration still plays via the on-device voice (no crash). Restore it afterward.

---

## Done when

Filming a clip produces an Attenborough-style narration spoken in the ElevenLabs British voice, synced over the clip, replayable, and audible on silent — with the app still degrading gracefully to `expo-speech` when no voice proxy is configured.
