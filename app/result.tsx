// app/result.tsx — runs the narration pipeline, then plays the narration in
// sync over the source media. Receives EITHER { videoUri, durationMs } (a
// recorded clip) OR { photoUri } (a picked still) as route params.
import { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import * as Sharing from 'expo-sharing';
import { extractFrames, frameFromImage } from '@/lib/frames';
import { narrate } from '@/lib/narrate';
import { voice as voiceEngine, type Narration } from '@/lib/voice';
import { composer, type NarratedClip } from '@/lib/compose';
import Button from '@/components/Button';
import StatusScreen from '@/components/StatusScreen';

type Phase =
  | { status: 'working'; step: string }
  | { status: 'ready'; clip: NarratedClip; script: string; narration: Narration }
  | { status: 'error'; message: string };

// A still has no intrinsic duration; size its narration to a ~9s read.
const PHOTO_DURATION_MS = 9000;

export default function Result() {
  const router = useRouter();
  const { videoUri, photoUri, durationMs } = useLocalSearchParams<{
    videoUri?: string;
    photoUri?: string;
    durationMs?: string;
  }>();

  const isPhoto = !!photoUri;
  const mediaUri = photoUri ?? videoUri ?? null;
  const durationMsNum = isPhoto ? PHOTO_DURATION_MS : Number(durationMs);

  const [phase, setPhase] = useState<Phase>({ status: 'working', step: 'Reviewing the footage…' });
  // No video player for a still — pass a null source.
  const player = useVideoPlayer(isPhoto ? null : videoUri ?? null, (p) => {
    p.loop = false;
  });
  const narrationRef = useRef<Narration | null>(null);
  const ran = useRef(false);

  // Gentle Ken Burns zoom, used only for the still-photo case.
  const scale = useSharedValue(1);
  const kenBurns = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  // Run the pipeline once: frames → script → voice → compose.
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    let cancelled = false;

    (async () => {
      try {
        if (!mediaUri) throw new Error('Missing media — please try again.');

        setPhase({ status: 'working', step: 'Studying the specimen…' });
        const frames = isPhoto
          ? [await frameFromImage(mediaUri)]
          : await extractFrames(mediaUri, durationMsNum, 3);

        setPhase({ status: 'working', step: 'Consulting the narrator…' });
        const script = await narrate({ frames, durationMs: durationMsNum });

        setPhase({ status: 'working', step: 'Finding a voice…' });
        const narration = await voiceEngine.synthesize(script);

        const clip = await composer.compose({
          videoUri: mediaUri,
          audioUri: narration.uri ?? '',
          durationMs: durationMsNum,
        });

        if (!cancelled) {
          narrationRef.current = narration;
          setPhase({ status: 'ready', clip, script, narration });
        }
      } catch (e) {
        if (!cancelled) {
          setPhase({ status: 'error', message: e instanceof Error ? e.message : 'Something went wrong.' });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mediaUri, isPhoto, durationMsNum]);

  // Start media + narration together; pause/stop when narration finishes.
  const playAll = async () => {
    const narration = narrationRef.current;
    if (!narration) return;
    try {
      if (isPhoto) {
        // Restart the slow zoom each play.
        scale.value = 1;
        scale.value = withRepeat(
          withTiming(1.12, { duration: 6000, easing: Easing.inOut(Easing.ease) }),
          -1,
          true
        );
      } else {
        player.currentTime = 0;
        player.play();
      }
      await narration.play();
    } catch {
      // narration playback error is non-fatal — leave the frame up
    } finally {
      if (!isPhoto) {
        try {
          player.pause();
        } catch {
          // player already released
        }
      }
    }
  };

  // Auto-play once the result is ready.
  useEffect(() => {
    if (phase.status === 'ready') void playAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase.status]);

  // Stop any narration when leaving the screen.
  useEffect(() => {
    return () => {
      void narrationRef.current?.stop();
      try {
        player.pause();
      } catch {
        // player already released
      }
    };
  }, [player]);

  const onShare = async () => {
    if (phase.status !== 'ready') return;
    const uri = phase.clip.bakedUri ?? phase.clip.videoUri; // v1: the original media
    try {
      if (!(await Sharing.isAvailableAsync())) return;
      await narrationRef.current?.stop();
      await Sharing.shareAsync(uri);
    } catch {
      // user cancelled the share sheet, or it's unavailable — ignore
    }
  };

  if (phase.status === 'working') {
    return <StatusScreen title="Narrating…" message={phase.step} loading />;
  }

  if (phase.status === 'error') {
    return (
      <StatusScreen title="Couldn't narrate that one" message={phase.message}>
        <Button label="Try again" onPress={() => router.replace(isPhoto ? '/' : '/record')} />
        <Button label="Home" variant="ghost" onPress={() => router.replace('/')} />
      </StatusScreen>
    );
  }

  // ── Ready ──────────────────────────────────────────────────────────────────
  return (
    <View className="flex-1 bg-black">
      <SafeAreaView className="flex-1" edges={['top', 'bottom']}>
        <View className="flex-1">
          {isPhoto ? (
            <Animated.Image
              source={{ uri: phase.clip.videoUri }}
              style={[{ flex: 1, width: '100%' }, kenBurns]}
              resizeMode="cover"
            />
          ) : (
            <VideoView
              player={player}
              style={{ flex: 1 }}
              contentFit="contain"
              nativeControls={false}
            />
          )}
          {/* Script shown as a subtitle panel (whole-script, not time-synced). */}
          <View className="absolute left-0 right-0 bottom-0 bg-black/55 px-5 pt-4 pb-5">
            <ScrollView className="max-h-36">
              <Text className="text-white text-base leading-6">{phase.script}</Text>
            </ScrollView>
          </View>
        </View>

        <View className="bg-black px-6 pt-4">
          <Text className="text-white/50 text-xs text-center mb-3">
            Sharing sends the original {isPhoto ? 'photo' : 'clip'} — narration is played in the app for now.
          </Text>
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Button label="Replay" variant="secondary" onPress={() => void playAll()} />
            </View>
            <View className="flex-1">
              <Button label="Share" onPress={onShare} />
            </View>
          </View>
        </View>
        <View className="bg-black px-6 pb-6 pt-3">
          <Button
            label="Try another"
            variant="ghost"
            onPress={() => {
              void narrationRef.current?.stop();
              router.replace(isPhoto ? '/' : '/record');
            }}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}
