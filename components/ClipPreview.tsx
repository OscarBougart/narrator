// components/ClipPreview.tsx
import { View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

export interface ClipPreviewProps {
  uri: string;
  /** Tailwind classes for the wrapping container (sizing/rounding). */
  className?: string;
}

/** Muted, looping preview of a captured clip — used on the review step. */
export default function ClipPreview({ uri, className }: ClipPreviewProps) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  return (
    <View className={className}>
      <VideoView
        player={player}
        style={{ flex: 1 }}
        contentFit="cover"
        nativeControls={false}
        accessibilityLabel="Preview of your recorded clip"
      />
    </View>
  );
}
