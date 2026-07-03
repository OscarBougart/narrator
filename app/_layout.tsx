/**
 * Root Layout — app/_layout.tsx
 *
 * Single entry point for the app (Expo Router).
 *   - Imports global.css to activate NativeWind
 *   - Wraps in GestureHandlerRootView + SafeAreaProvider
 *   - Defines the headerless dark Stack: index → record → result
 *
 * Add global providers here as the app grows.
 */

import "../global.css"; // ← Must be the first import — activates NativeWind

import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {/* style="light" pairs with the dark background (#131F24) */}
        <StatusBar style="light" />

        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "#131F24" },
            animation: "fade",
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="record" />
          <Stack.Screen name="result" />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
