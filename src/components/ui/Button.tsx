import { Feather } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/typography';
import { AppText } from './AppText';

type Variant = 'primary' | 'navy' | 'soft' | 'danger' | 'ghost';

interface Props {
  title: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Feather.glyphMap;
  iconRight?: keyof typeof Feather.glyphMap;
  style?: StyleProp<ViewStyle>;
}

export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, iconRight, style }: Props) {
  const { colors } = useTheme();
  const bg = {
    primary: colors.primary,
    navy: colors.navy,
    soft: colors.surfaceAlt,
    danger: colors.dangerSoft,
    ghost: 'transparent',
  }[variant];
  const fg = {
    primary: '#FFFFFF',
    navy: '#FFFFFF',
    soft: colors.text,
    danger: colors.danger,
    ghost: colors.primary,
  }[variant];
  const isDisabled = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, opacity: isDisabled ? 0.6 : pressed ? 0.88 : 1 },
        variant === 'primary' && {
          shadowColor: colors.primary,
          shadowOpacity: 0.3,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 4,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Feather name={icon} size={16} color={fg} style={{ marginRight: 8 }} />}
          <AppText weight="semibold" size={15} color={fg}>
            {title}
          </AppText>
          {iconRight && <Feather name={iconRight} size={16} color={fg} style={{ marginLeft: 8 }} />}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
});
