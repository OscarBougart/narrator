# Narrator 🎬

Turn an ordinary phone clip into a David-Attenborough-style nature
documentary. Record → extract a few frames → Claude writes a plummy
narration → text-to-speech voices it → the result screen plays the clip
with the narration synced over it → share.

Expo / React Native / TypeScript. MVP and portfolio piece — a working
vertical slice, not a finished product.

## The loop

`app/index.tsx` → `app/record.tsx` (camera, 20s max, review) →
`app/result.tsx` (runs the pipeline, plays clip + narration in sync, share).

Pipeline (all in `lib/`):

| File | Job |
|------|-----|
| `lib/frames.ts` | Extract ~3 base64 JPEG frames (`expo-video-thumbnails`, **no FFmpeg**) |
| `lib/prompts.ts` | `NARRATION_PROMPT` — the editable narrator persona |
| `lib/narrate.ts` | frames + duration → Claude (via the proxy) → script string |
| `lib/voice.ts` | script → spoken narration behind a `Voice` interface (`expo-speech`) |
| `lib/compose.ts` | `Composer` → `NarratedClip`; `LocalComposer` now, `RemoteComposer` stubbed |

## Prerequisites

- Node 18+, the Expo CLI (`npx expo`), and a **physical device** (the
  camera and synced playback don't work in a simulator/emulator well, and
  there's no Expo Go — this needs a **dev client**).
- Xcode (iOS) or Android Studio (Android) for the local native build, or
  an Expo/EAS account for a cloud build.

## Run it

```bash
npm install --legacy-peer-deps

# Point the app at your Claude proxy (see "Claude proxy" below)
cp .env.example .env        # then edit EXPO_PUBLIC_NARRATE_URL

# Build & launch the dev client on a connected device:
npx expo run:ios            # or: npx expo run:android
#  (this runs prebuild + a native build — needed for expo-camera et al.)

# On later runs, just start the bundler:
npx expo start --dev-client
```

If `EXPO_PUBLIC_NARRATE_URL` is unset, the app falls back to a built-in
**mock narration** (a generic plummy-British script sized to the clip) so
the whole loop — record → play → share — still works on a device with no
backend. The mock can't see the frames; set the URL for real, frame-aware
narration from Claude.

## Claude proxy (keeps the API key off the device)

The Anthropic key must never live in the app bundle, so `lib/narrate.ts`
calls a tiny server-side proxy instead. `server/api/narrate.ts` is that
proxy (a standard Vercel serverless handler, excluded from the app build).
The `server/` folder is self-contained — deploy it as its own project:

```bash
cd server
npm install                 # @anthropic-ai/sdk + @vercel/node
npx vercel                  # preview deploy (npx vercel --prod for prod)
npx vercel env add ANTHROPIC_API_KEY    # set the key server-side, never in the app
```

Then put the deployed origin + `/api/narrate` in the app's `.env` as
`EXPO_PUBLIC_NARRATE_URL` (e.g. `https://narrator-proxy.vercel.app/api/narrate`).

The proxy receives `{ system, userText, images[] }`, calls Claude
(`claude-opus-4-8`, vision), and returns `{ script }`.

## Constraints (deliberate)

- **No FFmpeg, ever.** `ffmpeg-kit-react-native` was retired in Jan 2025
  and its binaries pulled from npm/Maven/CocoaPods — any build that
  references it 404s. Frames come from `expo-video-thumbnails`; there is
  no on-device video processing.
- **v1 does not bake audio into the video.** The result screen plays
  video + narration together; sharing shares the original clip. A single
  baked MP4 is a planned **phase-2** feature behind `RemoteComposer` in
  `lib/compose.ts` — a serverless mux step. It's stubbed today: flip the
  exported `composer` to a `RemoteComposer` and implement the upload/mux
  when you build it. No caller changes.
- **Generic plummy British narrator**, never a real person's voice. The
  writing (in `NARRATION_PROMPT`) carries the style. v1 uses on-device
  `expo-speech`; swap `lib/voice.ts`'s exported `voice` for an
  `ElevenLabsVoice` later without touching callers.

## Out of scope for v1

No accounts/auth, no backend persistence or saved-clip history, no
on-device muxing, no baked MP4, no ElevenLabs/custom voices, no social
feed, no editing/filters/trimming, no monetisation/analytics, no voice
cloning. See `CLAUDE.md` for the full definition of done.
