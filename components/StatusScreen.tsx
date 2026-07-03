// components/StatusScreen.tsx
import type { ReactNode } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export interface StatusScreenProps {
  title: string;
  message?: string;
  loading?: boolean;
  /** Action buttons, stacked with spacing. */
  children?: ReactNode;
}

/** Full-screen centred message — used for loading, permission, and error states. */
export default function StatusScreen({ title, message, loading = false, children }: StatusScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center px-8">
        {loading ? (
          <View className="mb-6">
            <ActivityIndicator size="large" color="#58CC02" />
          </View>
        ) : null}
        <Text
          accessibilityRole="header"
          className="text-foreground text-2xl font-bold text-center mb-3"
        >
          {title}
        </Text>
        {message ? <Text className="text-muted text-base text-center mb-8">{message}</Text> : null}
        {children ? <View className="w-full gap-3">{children}</View> : null}
      </View>
    </SafeAreaView>
  );
}
