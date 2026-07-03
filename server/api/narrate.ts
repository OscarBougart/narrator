// server/api/narrate.ts
//
// Server-side Claude proxy (Vercel serverless function → POST /api/narrate).
// The app POSTs frames + prompt here; this holds ANTHROPIC_API_KEY so the key
// never ships in the client bundle. The editable persona (lib/prompts.ts →
// NARRATION_PROMPT) is sent with each request, so the proxy stays dumb: it
// injects the key, forwards to Anthropic, and returns { script }.
//
// NOT part of the React Native bundle (the app's tsconfig excludes server/).
//
// Deploy as a standalone Vercel project:
//   cd server
//   npm install
//   npx vercel              # preview;  npx vercel --prod  for production
//   npx vercel env add ANTHROPIC_API_KEY        # set the key server-side
//
// Then put the deployed origin + "/api/narrate" in the app's .env as
// EXPO_PUBLIC_NARRATE_URL (e.g. https://narrator-proxy.vercel.app/api/narrate).

import Anthropic from '@anthropic-ai/sdk';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const anthropic = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment

const MODEL = 'claude-opus-4-8';

interface NarrateBody {
  system: string;
  userText: string;
  images: string[]; // base64 JPEG frames
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const { system, userText, images } = (req.body ?? {}) as NarrateBody;
    if (!system || !userText || !Array.isArray(images) || images.length === 0) {
      res.status(400).json({ error: 'Expected JSON { system, userText, images[] }' });
      return;
    }

    const message = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 500,
      // Documentary narration is short and creative but light — no extended
      // thinking, to keep the result screen responsive. The system prompt's
      // "output ONLY the spoken words" keeps the reply clean.
      system,
      messages: [
        {
          role: 'user',
          content: [
            ...images.map((data) => ({
              type: 'image' as const,
              source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data },
            })),
            { type: 'text' as const, text: userText },
          ],
        },
      ],
    });

    const script = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim();

    res.status(200).json({ script });
  } catch (err: any) {
    console.error('narrate proxy error:', err?.message ?? err);
    res.status(502).json({ error: 'The narrator is unavailable right now.' });
  }
}
