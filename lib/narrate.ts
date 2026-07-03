// lib/narrate.ts
//
// frames + duration → Claude (vision) → narration script.
//
// The Claude API key must never live in the client, so this calls a thin
// server-side proxy (see server/api/narrate.ts) at EXPO_PUBLIC_NARRATE_URL.
// The proxy injects the key and forwards to Anthropic. The editable persona
// lives in lib/prompts.ts and is sent with each request.
//
// If EXPO_PUBLIC_NARRATE_URL is unset, narrate() returns a canned, generic
// narration instead of failing — so the full record → play → share loop is
// demoable on a device with no backend. That mock can't see the frames; real,
// frame-aware narration needs the proxy (README → "Claude proxy").

import { NARRATION_PROMPT } from './prompts';

const NARRATE_URL = process.env.EXPO_PUBLIC_NARRATE_URL;

/** Words that fit, read aloud unhurried, in one second. Used to size scripts. */
const WORDS_PER_SECOND = 2.5;

export interface NarrateInput {
  /** base64 JPEG frames, in capture order (from lib/frames.ts). */
  frames: string[];
  durationMs: number;
}

export async function narrate({ frames, durationMs }: NarrateInput): Promise<string> {
  if (frames.length === 0) {
    throw new Error('No frames to narrate.');
  }

  const durationSec = durationMs / 1000;
  const wordTarget = Math.max(12, Math.round(durationSec * WORDS_PER_SECOND));

  // No proxy configured → canned narration so the loop still runs (demo mode).
  if (!NARRATE_URL) {
    console.warn(
      '[narrate] EXPO_PUBLIC_NARRATE_URL not set — using mock narration. ' +
        'Set it in .env for real Claude narration (README → "Claude proxy").'
    );
    return mockNarration(wordTarget);
  }

  const userText =
    `This clip runs about ${durationSec.toFixed(0)} seconds. Write approximately ` +
    `${wordTarget} words — paced to be read aloud, unhurried, across the whole ` +
    `clip without running over. One continuous narration of what unfolds.`;

  let res: Response;
  try {
    res = await fetch(NARRATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system: NARRATION_PROMPT, userText, images: frames }),
    });
  } catch {
    throw new Error('Could not reach the narration server. Check your connection.');
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`The narrator is unavailable (${res.status}). ${detail}`.trim());
  }

  const data = (await res.json().catch(() => ({}))) as { script?: string };
  const script = data.script?.trim();
  if (!script) {
    throw new Error('The narrator came back empty-handed. Try again.');
  }
  return script;
}

// ── Mock narration ───────────────────────────────────────────────────────────
// Generic plummy-British wildlife lines, assembled to roughly match the clip
// length. Deliberately scene-agnostic (it can't see the frames) and never
// imitates a real presenter — a stand-in for demos when no proxy is configured.
const MOCK_LINES = [
  'Here, in a habitat shaped by time and tide, an ordinary moment quietly reveals itself.',
  'Observe how the subject moves — unhurried, deliberate, entirely at home in its world.',
  'Few creatures command their surroundings with such effortless, understated assurance.',
  'It is a scene played out countless times before, and yet never quite the same twice.',
  'Every gesture, however small, belongs to a story far older than the watching eye.',
  'What at first seems unremarkable proves, on closer inspection, a small marvel of nature.',
  'And so, as the light begins to shift, life continues its patient and remarkable work.',
];

function mockNarration(wordTarget: number): string {
  const lines: string[] = [];
  let words = 0;
  // Rotate the starting line so repeated demos aren't identical.
  let i = Math.floor(Math.random() * MOCK_LINES.length);
  while (words < wordTarget && lines.length < MOCK_LINES.length * 2) {
    const line = MOCK_LINES[i % MOCK_LINES.length];
    lines.push(line);
    words += line.split(/\s+/).length;
    i++;
  }
  return lines.join(' ');
}
