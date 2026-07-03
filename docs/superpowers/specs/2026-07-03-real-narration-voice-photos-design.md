# Design — Real narration, ElevenLabs voice, and photo support

**Date:** 2026-07-03
**Status:** Approved (brainstorming), pending implementation plan
**Scope:** Three connected pieces, built in dependency order.

## Summary

Narrator's core loop works on-device today but runs in two "demo" modes:
narration falls back to canned mock lines (no proxy deployed) and the voice
is on-device `expo-speech`. This work turns on the real pipeline and adds a
still-photo input:

1. **Deploy the Claude proxy** → real, footage-aware narration (no app code
   change; frames already flow to it).
2. **ElevenLabs voice** → studio-grade British narration via a new proxy
   endpoint, behind the existing `Voice` interface.
3. **Photo support** → narrate a still picked from the library, reusing the
   whole narrate pipeline (a photo is a one-frame clip).

Built in that order so each step is testable on a real device before the next.

## Prerequisites

| Key / account | Needed for | Where it lives |
|---|---|---|
| `ANTHROPIC_API_KEY` (with credits) | Piece 1 — real analysis | Proxy env only |
| `ELEVENLABS_API_KEY` (free tier ~10k chars/mo) | Piece 2 — voice | Proxy env only |
| Vercel account | Pieces 1 & 2 — hosting | — |

Secret keys **never** ship in the client bundle. Both cloud features are
reached through the serverless proxy under `server/`.

---

## Piece 1 — Deploy the proxy (turns on real analysis)

### How analysis actually works (context)
The app does **not** analyze video-as-video. `lib/frames.ts` samples 3
evenly-spaced still frames via `expo-video-thumbnails`, base64-encodes them,
and `lib/narrate.ts` POSTs them + a sizing instruction to the proxy. The proxy
(`server/api/narrate.ts`) injects `ANTHROPIC_API_KEY` and calls Claude vision
(`claude-opus-4-8`), which returns the script. Claude sees a few photographs,
not motion — which is exactly why photos (Piece 3) slot in for free.

### Work
No app code changes. `server/api/narrate.ts` is already complete.

1. `cd server && npm install`
2. `npx vercel` (preview deploy), then `vercel env add ANTHROPIC_API_KEY`
3. Set the app's `.env`: `EXPO_PUBLIC_NARRATE_URL=https://<deploy>/api/narrate`
4. Verify `server/package.json` pins `@anthropic-ai/sdk` and `@vercel/node`.

### Done when
Recording something specific (e.g. a kitchen tap) yields narration that
references what is actually on screen, not the generic mock lines.

---

## Piece 2 — ElevenLabs voice

ElevenLabs returns an **audio file** (mp3), unlike `expo-speech` which plays
live and produces no file (`uri === null`). This is a better foundation:
real audio gives tighter sync and makes phase-2 MP4 baking possible later.

### New proxy endpoint — `server/api/voice.ts`
- `POST { text }` → calls ElevenLabs TTS
  (`POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}`, header
  `xi-api-key`, body `{ text, model_id }`), which returns `audio/mpeg`.
- Server reads the response as an arraybuffer, base64-encodes it, and returns
  `{ audio: "<base64 mp3>" }`.
- **Transport decision:** base64-over-JSON rather than raw binary — it is the
  least painful path for React Native's `fetch`, and a ~30-word clip is only a
  few hundred KB. Revisit only if payload size becomes a problem.
- Voice is chosen via env `ELEVENLABS_VOICE_ID` (default: a plummy British
  documentary voice), so the persona is swappable without a code change.

### New client class — `ElevenLabsVoice` in `lib/voice.ts`
- `implements Voice`, `producesFile = true`.
- `synthesize(script)`: POST the script to `EXPO_PUBLIC_VOICE_URL`, receive
  base64, write it to a cache file via `expo-file-system`, and return a
  `Narration` whose `uri` is that `file://` path.
- `Narration.play()` / `stop()` drive an **`expo-audio`** player created from
  the file; `play()` resolves when playback finishes (or is stopped).

### Fallback (mirrors `narrate()`)
`export const voice` resolves to `ElevenLabsVoice` when `EXPO_PUBLIC_VOICE_URL`
is set, otherwise the existing `ExpoSpeechVoice`. The app never hard-breaks
without a key — same graceful-degradation pattern as the narration mock.

### Result screen
`app/result.tsx` already calls `voice.synthesize()` then `narration.play()`,
so it needs little change. The `playAll()` sync logic (start video + start
narration together, pause video when narration ends) works unchanged with a
file-backed `Narration`.

### Done when
Narration plays back in a genuinely documentary-grade British voice.

---

## Piece 3 — Photo support (library picker)

### Dependency
Add `expo-image-picker` (`npx expo install expo-image-picker`) — an Expo SDK
module, so Expo Go stays fine.

### Entry point
`app/index.tsx`: add a second action, **"Narrate a photo,"** beside
"Start filming." It launches the library picker; on selection, navigate to
`/result` with the chosen photo.

### Unify the result input
Rather than branch throughout `result.tsx`, introduce one source shape:

```ts
type NarrationSource =
  | { kind: 'video'; uri: string; durationMs: number }
  | { kind: 'photo'; uri: string; durationMs: number }; // synthetic ~9000ms
```

- **Video** path is unchanged.
- **Photo** path passes a synthetic `durationMs` (~9s) purely to size the
  script's word count (the narration read-time over the still).

### Frame extraction
`lib/frames.ts`: add `frameFromImage(uri): Promise<string>` (reusing the
existing base64 helper). Photo path builds `frames: [base64]` and feeds the
**same** narrate pipeline — no changes to `narrate.ts` or the proxy.

### Rendering
`app/result.tsx`: when `kind === 'photo'`, render an `<Image>` instead of
`<VideoView>`, with a subtle **Ken Burns** zoom (react-native-reanimated, in
the stack) so a static image still feels alive. Share sends the photo file.

### Done when
Picking a photo from the library produces an Attenborough-style narration
playing over it, which can then be shared.

---

## Error handling

- **No proxy configured:** narration falls back to mock (existing behavior);
  voice falls back to on-device `expo-speech`. Both are non-fatal.
- **Proxy/API failure:** `narrate()` and the voice endpoint surface a friendly
  message; `result.tsx` already renders an error state with retry/home.
- **Photo picker cancelled:** no navigation; user stays on home.
- **Voice fetch/synthesis failure:** narration play is already treated as
  non-fatal in `result.tsx` (`playAll` catch) — the frame stays up.

## Testing / verification (on a real device, per piece)

1. **Analysis:** film a specific object → narration names/reflects it.
2. **Voice:** same clip → hear the ElevenLabs British voice, not the synth one.
3. **Photos:** pick a library photo → narration plays over it with Ken Burns →
   share sheet opens with the photo.

## Out of scope (unchanged)

No MP4 baking (still phase 2 — the new audio file makes it easier later),
no accounts, no persistence, no FFmpeg, no social feed. YAGNI holds.
