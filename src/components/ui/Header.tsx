import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { AppText } from './AppText';

interface Props {
  title: string;
  /** One line of context under the title. */
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  /** Tab screens: the title shares its row with the actions. */
  large?: boolean;
}

export function Header({ title, subtitle, back, right, large }: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const size = (large ? 42 : 36) - (width < 360 ? 6 : 0);
  const heading = !!title && (
    <AppText
      size={size}
      weight="bold"
      numberOfLines={3}
      accessibilityRole="header"
      maxFontSizeMultiplier={1.15}
      style={[styles.title, large && { flex: 1 }]}
    >
      {title}
    </AppText>
  );
  return (
    <View style={styles.header}>
      <View style={styles.row}>
        {back && (
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            hitSlop={12}
            style={styles.back}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Feather name="arrow-left" size={24} color={colors.text} />
          </Pressable>
        )}
        {large ? heading : <View style={{ flex: 1 }} />}
        {right}
      </View>
      {!large && heading}
      {!!subtitle && (
        <AppText size={16} tone="secondary" style={{ marginTop: 6 }}>
          {subtitle}
        </AppText>
      )}
    </View>
  );
}

/** Icon action on the right of a header. */
export function IconButton({
  icon,
  onPress,
  color,
  label,
}: {
  icon: keyof typeof Feather.glyphMap;
  onPress: () => void;
  color?: string;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
    >
      <Feather name={icon} size={22} color={color ?? colors.text} />
    </Pressable>
  );
}

/** Heading above a group of content, with an optional action on the right. */
export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText size={20} weight="bold" accessibilityRole="header">
        {title}
      </AppText>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 24 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  title: { letterSpacing: -1.2 },
  back: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 36,
    marginBottom: 10,
  },
  iconBtn: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
