// lib/frames.ts
import * as VideoThumbnails from 'expo-video-thumbnails';
// SDK 54 rewrote the default `expo-file-system` export to the new
// File-based API; the classic readAsStringAsync/EncodingType lives at the
// `legacy` subpath. (On SDK <= 53, import from 'expo-file-system' instead.)
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * Pull N evenly-spaced frames from a clip as base64 JPEGs for Claude vision.
 * No FFmpeg — expo-video-thumbnails is an Expo-maintained config plugin.
 */
export async function extractFrames(
  videoUri: string,
  durationMs: number,
  count = 3
): Promise<string[]> {
  // Sample inside the clip, avoiding the very first/last frame.
  const times = Array.from({ length: count }, (_, i) =>
    Math.floor((durationMs * (i + 1)) / (count + 1))
  );

  const frames: string[] = [];
  for (const time of times) {
    const { uri } = await VideoThumbnails.getThumbnailAsync(videoUri, {
      time,
      quality: 0.7,
    });
    frames.push(await toBase64(uri));
  }
  return frames;
}

/**
 * Turn a picked photo into a single base64 JPEG frame — a photo is just a
 * one-frame clip. Resizes + re-encodes to JPEG so (a) the media type matches
 * what the proxy sends to Claude (image/jpeg) regardless of the source format
 * (iOS often hands back HEIC/PNG), and (b) the payload stays well under
 * Vercel's ~4.5MB request-body limit.
 */
export async function frameFromImage(imageUri: string): Promise<string> {
  const context = ImageManipulator.manipulate(imageUri);
  context.resize({ width: 1024 });
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.7,
    base64: true,
  });
  if (!result.base64) {
    throw new Error('Could not read that photo.');
  }
  return result.base64;
}

async function toBase64(fileUri: string): Promise<string> {
  return FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
}
