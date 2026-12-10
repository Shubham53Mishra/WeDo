import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/typography';

interface Props {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  tinted?: boolean;
  padded?: boolean;
}

export function Card({ children, style, onPress, onLongPress, tinted, padded = true }: Props) {
  const { colors, isDark } = useTheme();
  const base: ViewStyle = {
    backgroundColor: tinted ? colors.primaryTint : colors.surface,
    borderRadius: radius.lg,
    padding: padded ? 16 : 0,
    borderWidth: isDark ? StyleSheet.hairlineWidth : 0,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOpacity: isDark ? 0 : 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: isDark ? 0 : 2,
  };
  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => [base, style, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[base, style]}>{children}</View>;
}
