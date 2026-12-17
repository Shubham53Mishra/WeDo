import { Feather } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/typography';
import { AppText } from './AppText';

type Variant = 'primary' | 'soft' | 'danger' | 'onPanel' | 'ghost';

interface Props {
  title: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Feather.glyphMap;
  style?: StyleProp<ViewStyle>;
}

export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, style }: Props) {
  const { colors } = useTheme();
  const { bg, fg } = {
    primary: { bg: colors.ink, fg: colors.onInk },
    soft: { bg: colors.surfaceAlt, fg: colors.text },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    onPanel: { bg: colors.onPanel, fg: '#FFFFFF' },
    ghost: { bg: 'transparent', fg: colors.onPanel },
  }[variant];
  const isDisabled = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, opacity: isDisabled ? 0.55 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Feather name={icon} size={17} color={fg} style={{ marginRight: 8 }} />}
          <AppText weight="semibold" size={17} color={fg} numberOfLines={1} style={{ flexShrink: 1 }}>
            {title}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 54,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
});
