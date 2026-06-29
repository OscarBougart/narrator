// lib/compose.ts
//
// Delivers a "narrated clip": the original video paired with generated
// narration audio. v1 plays the two in sync (no muxing, no FFmpeg). The
// remote composer is stubbed for later — a serverless FFmpeg step that
// bakes the audio into a single shareable MP4.

export interface NarratedClip {
  videoUri: string;
  audioUri: string;
  /** A single baked file, once a composer produces one. Null in v1. */
  bakedUri: string | null;
  durationMs: number;
}

export interface Composer {
  /**
   * Produce a NarratedClip from a source video + narration audio.
   * Local: returns the pair untouched (bakedUri stays null).
   * Remote: uploads both, runs FFmpeg server-side, returns bakedUri.
   */
  compose(input: {
    videoUri: string;
    audioUri: string;
    durationMs: number;
  }): Promise<NarratedClip>;

  /** True when compose() returns a single playable/shareable file. */
  readonly producesBakedFile: boolean;
}

/**
 * v1 composer. No baking — the result screen plays video + audio in sync.
 * Sharing in this mode shares the original clip (or a link); the baked
 * MP4 comes later via RemoteComposer.
 */
export class LocalComposer implements Composer {
  readonly producesBakedFile = false;

  async compose(input: {
    videoUri: string;
    audioUri: string;
    durationMs: number;
  }): Promise<NarratedClip> {
    return {
      videoUri: input.videoUri,
      audioUri: input.audioUri,
      bakedUri: null,
      durationMs: input.durationMs,
    };
  }
}

/**
 * Phase 2. Uploads clip + audio to a serverless function that runs FFmpeg
 * in a maintained, licensing-clean environment and returns a baked MP4.
 * Stubbed so callers can target the final interface today.
 *
 * Wire-up later:
 *  1. POST videoUri + audioUri (multipart or pre-signed upload) to MUX_ENDPOINT.
 *  2. Server muxes audio onto video, returns a URL to the finished mp4.
 *  3. Download it (expo-file-system) and return as bakedUri.
 */
export class RemoteComposer implements Composer {
  readonly producesBakedFile = true;

  constructor(private endpoint: string) {}

  async compose(_input: {
    videoUri: string;
    audioUri: string;
    durationMs: number;
  }): Promise<NarratedClip> {
    throw new Error(
      'RemoteComposer not implemented yet. Use LocalComposer for v1.'
    );
  }
}

/** Swap this single line when you turn on server-side baking. */
export const composer: Composer = new LocalComposer();
