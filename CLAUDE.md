# CLAUDE.md — Narrator

## What this is
Narrator is a mobile app (Expo / React Native / TypeScript) that turns
ordinary phone clips into David-Attenborough-style nature documentaries.

Core loop: record a short video → extract a few frames → send frames to
the Claude API → get back a documentary-style script → text-to-speech
voices it → the result screen plays the clip with narration synced over
it → user shares.

This is an MVP and a portfolio piece. Favour a working vertical slice
over completeness.

## Stack
- Expo dev client (NOT Expo Go), expo-router, TypeScript
- expo-camera (record), expo-video + expo-audio (synced playback)
- expo-video-thumbnails (frame extraction)
- expo-speech (TTS for v1), expo-file-system, expo-sharing
- Claude API for the narration script (vision)

## Critical constraints
- DO NOT use ffmpeg-kit-react-native or any on-device FFmpeg. It was
  retired in Jan 2025 and its binaries were pulled from npm/Maven/
  CocoaPods — any build referencing it fails with a 404. There is no
  on-device video processing in this app.
- Frame extraction uses expo-video-thumbnails, not FFmpeg.
- v1 does NOT bake audio into the video. The result screen plays video +
  narration in sync. A baked MP4 is a planned phase-2 feature via a
  serverless mux step (RemoteComposer), stubbed but not implemented now.
- Never put the Claude API key in the client. Read it from env / a proxy
  per the project's setup.
- Do NOT clone or imitate David Attenborough's actual voice. Use a
  generic plummy British narrator voice; the writing carries the style.

## Architecture notes
- lib/frames.ts — extract base64 frames (expo-video-thumbnails)
- lib/narrate.ts — frames + duration → Claude API → script string;
  imports the system prompt from lib/prompts.ts (NARRATION_PROMPT)
- lib/voice.ts — script → audio, behind a Voice interface (swap in
  ElevenLabs later without touching callers)
- lib/compose.ts — Composer abstraction returning a NarratedClip;
  LocalComposer (v1) + stubbed RemoteComposer (phase 2)
- Keep NARRATION_PROMPT in lib/prompts.ts as an editable constant.

## What this is NOT (out of scope for v1)
- No user accounts, login, or auth
- No backend persistence, database, or saved-clip history
- No on-device video/audio muxing or FFmpeg of any kind
- No baked/exported MP4 (deferred to phase 2)
- No ElevenLabs or custom voices yet (expo-speech only)
- No social feed, likes, comments, or in-app sharing network
- No video editing, filters, trimming, or effects
- No monetisation, paywalls, or analytics
- No real-person voice cloning

## Definition of done for v1
Record a clip on a real device → get an Attenborough-style narration
played in sync over it → share the clip out. Nothing more.
