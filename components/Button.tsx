// components/Button.tsx
import { Pressable, Text, ActivityIndicator } from 'react-native';
import * as Haptics from 'expo-haptics';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
}

const VARIANT_BG = {
  primary: 'bg-primary',
  secondary: 'bg-secondary',
  ghost: 'bg-surface',
} as const;

export default function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  accessibilityLabel,
}: ButtonProps) {
  const inactive = disabled || loading;
  const ghost = variant === 'ghost';

  const handlePress = () => {
    if (inactive) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      className={`${VARIANT_BG[variant]} rounded-2xl px-8 py-4 w-full min-h-[48px] items-center justify-center active:opacity-80 ${
        inactive ? 'opacity-50' : ''
      }`}
    >
      {loading ? (
        <ActivityIndicator color={ghost ? '#FFFFFF' : '#131F24'} />
      ) : (
        <Text className={`text-lg font-bold ${ghost ? 'text-foreground' : 'text-background'}`}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
