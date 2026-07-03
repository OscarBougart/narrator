/**
 * Home Screen — app/index.tsx
 *
 * The landing screen. Sets the tone and sends the user into the camera, or
 * into the library to narrate an existing photo.
 */

import { View, Text } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import Button from "@/components/Button";

export default function HomeScreen() {
  const router = useRouter();

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
    });
    if (result.canceled || !result.assets?.[0]) return;
    router.push({ pathname: "/result", params: { photoUri: result.assets[0].uri } });
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center px-8">
        <Text className="text-6xl mb-5">🎬</Text>
        <Text className="text-foreground text-5xl font-extrabold text-center mb-3">
          Narrator
        </Text>
        <Text className="text-muted text-base text-center leading-6">
          Film anything — a cat, your lunch, the bus stop. We&apos;ll turn it into
          a nature documentary.
        </Text>
      </View>

      <View className="px-8 pb-10 gap-3">
        <Button
          label="Start filming"
          onPress={() => router.push("/record")}
          accessibilityLabel="Start filming a clip to narrate"
        />
        <Button
          label="Narrate a photo"
          variant="secondary"
          onPress={pickPhoto}
          accessibilityLabel="Pick a photo from your library to narrate"
        />
      </View>
    </SafeAreaView>
  );
}
