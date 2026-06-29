// lib/frames.ts
import * as VideoThumbnails from 'expo-video-thumbnails';
// SDK 54 rewrote the default `expo-file-system` export to the new
// File-based API; the classic readAsStringAsync/EncodingType lives at the
// `legacy` subpath. (On SDK <= 53, import from 'expo-file-system' instead.)
import * as FileSystem from 'expo-file-system/legacy';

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

async function toBase64(fileUri: string): Promise<string> {
  return FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
}
