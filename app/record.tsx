// app/record.tsx — full-screen camera, 20s max, then review the captured clip.
import { useRef, useState, useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
} from 'expo-camera';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Button from '@/components/Button';
import StatusScreen from '@/components/StatusScreen';
import ClipPreview from '@/components/ClipPreview';

const MAX_DURATION_SEC = 20;

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export default function Record() {
  const router = useRouter();
  const cameraRef = useRef<CameraView>(null);
  const [camPerm, requestCam] = useCameraPermissions();
  const [micPerm, requestMic] = useMicrophonePermissions();

  const [cameraReady, setCameraReady] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [clip, setClip] = useState<{ uri: string; durationMs: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(0);

  // Tick the on-screen timer while recording.
  useEffect(() => {
    if (!isRecording) return;
    const id = setInterval(() => {
      setElapsed((Date.now() - startedAt.current) / 1000);
    }, 100);
    return () => clearInterval(id);
  }, [isRecording]);

  // ── Permissions ──────────────────────────────────────────────────────────
  if (!camPerm || !micPerm) {
    return <StatusScreen title="Preparing the camera…" loading />;
  }
  if (!camPerm.granted || !micPerm.granted) {
    return (
      <StatusScreen
        title="Camera & microphone needed"
        message="Narrator films a short clip to narrate. Nothing leaves your phone until you choose to share."
      >
        <Button
          label="Grant access"
          onPress={async () => {
            await requestCam();
            await requestMic();
          }}
        />
        <Button label="Back" variant="ghost" onPress={() => router.back()} />
      </StatusScreen>
    );
  }

  // ── Error ────────────────────────────────────────────────────────────────
  if (error) {
    return (
      <StatusScreen title="Recording hiccup" message={error}>
        <Button label="Try again" onPress={() => setError(null)} />
        <Button label="Back" variant="ghost" onPress={() => router.back()} />
      </StatusScreen>
    );
  }

  // ── Review captured clip ───────────────────────────────────────────────────
  if (clip) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-1 px-5 pt-4">
          <Text className="text-foreground text-xl font-bold mb-4 text-center">
            Nice footage. Narrate it?
          </Text>
          <ClipPreview uri={clip.uri} className="flex-1 rounded-3xl overflow-hidden bg-black" />
        </View>
        <View className="px-5 pb-8 pt-4 gap-3">
          <Button
            label="Narrate this clip"
            onPress={() =>
              router.push({
                pathname: '/result',
                params: { videoUri: clip.uri, durationMs: String(clip.durationMs) },
              })
            }
          />
          <Button label="Retake" variant="ghost" onPress={() => setClip(null)} />
        </View>
      </SafeAreaView>
    );
  }

  // ── Recording ──────────────────────────────────────────────────────────────
  const startRecording = async () => {
    if (!cameraRef.current || isRecording || !cameraReady) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      setElapsed(0);
      startedAt.current = Date.now();
      setIsRecording(true);
      const video = await cameraRef.current.recordAsync({ maxDuration: MAX_DURATION_SEC });
      const durationMs = Math.min(Date.now() - startedAt.current, MAX_DURATION_SEC * 1000);
      setIsRecording(false);
      if (video?.uri) {
        setClip({ uri: video.uri, durationMs });
      } else {
        setError('That recording came back empty. Give it another go.');
      }
    } catch {
      setIsRecording(false);
      setError('Could not record that clip. Please try again.');
    }
  };

  const stopRecording = () => {
    if (!cameraRef.current || !isRecording) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    cameraRef.current.stopRecording();
  };

  return (
    <View className="flex-1 bg-black">
      <CameraView
        ref={cameraRef}
        style={{ flex: 1 }}
        mode="video"
        facing="back"
        onCameraReady={() => setCameraReady(true)}
      />

      {/* Controls overlay — box-none lets camera gestures through except on buttons */}
      <SafeAreaView className="absolute inset-0" pointerEvents="box-none">
        <View className="flex-row items-center justify-between px-5 pt-2">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close camera"
            className="w-12 h-12 items-center justify-center rounded-full bg-black/40"
          >
            <Text className="text-white text-2xl">✕</Text>
          </Pressable>

          {isRecording ? (
            <View className="flex-row items-center bg-black/40 rounded-full px-3 py-2">
              <View className="w-2.5 h-2.5 rounded-full bg-error mr-2" />
              <Text className="text-white font-semibold">
                {formatTime(elapsed)} / 0:{MAX_DURATION_SEC}
              </Text>
            </View>
          ) : (
            <View className="w-12" />
          )}
        </View>

        <View className="flex-1" pointerEvents="none" />

        <View className="items-center pb-10">
          <Text className="text-white/80 text-sm mb-4">
            {isRecording ? 'Tap to stop' : `Tap to film — up to ${MAX_DURATION_SEC}s`}
          </Text>
          <Pressable
            onPress={isRecording ? stopRecording : startRecording}
            disabled={!cameraReady}
            accessibilityRole="button"
            accessibilityLabel={isRecording ? 'Stop recording' : 'Start recording'}
            className={`w-20 h-20 rounded-full items-center justify-center border-4 border-white active:opacity-80 ${
              cameraReady ? '' : 'opacity-40'
            }`}
          >
            <View
              className={isRecording ? 'w-7 h-7 rounded-md bg-error' : 'w-16 h-16 rounded-full bg-error'}
            />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
