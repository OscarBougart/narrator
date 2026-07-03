// server/api/voice.ts
//
// Server-side ElevenLabs proxy (Vercel serverless → POST /api/voice).
// The app POSTs { text }; this holds ELEVENLABS_API_KEY so the key never
// ships in the client bundle. It calls ElevenLabs text-to-speech and returns
// the mp3 as base64 JSON: { audio }.
//
// Env (set via `vercel env add`):
//   ELEVENLABS_API_KEY   – required
//   ELEVENLABS_VOICE_ID  – optional (default: onwK4e9ZLuTAKqWW03F9 — "Daniel",
//                          British male, a free-tier "premade" voice. NOTE: the
//                          shared Voice Library voices are NOT usable via the API
//                          on the free tier — only premade/default voices are.)
//   ELEVENLABS_MODEL_ID  – optional (default: eleven_multilingual_v2)
//
// NOT part of the RN bundle (the app's tsconfig excludes server/).

import type { VercelRequest, VercelResponse } from '@vercel/node';

const VOICE_ID = process.env.ELEVENLABS_VOICE_ID ?? 'onwK4e9ZLuTAKqWW03F9';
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
