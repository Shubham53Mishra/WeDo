import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { fonts } from '@/theme/typography';

type Weight = keyof typeof fonts;
type Tone = 'default' | 'secondary' | 'muted' | 'primary' | 'inverse' | 'danger' | 'success';

export interface AppTextProps extends TextProps {
  size?: number;
  weight?: Weight;
  tone?: Tone;
  color?: string;
  align?: TextStyle['textAlign'];
}

export function AppText({
  size = 14,
  weight = 'regular',
  tone = 'default',
  color,
  align,
  style,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();
  const toneColor = {
    default: colors.text,
    secondary: colors.textSecondary,
    muted: colors.textMuted,
    primary: colors.primary,
    inverse: colors.onInk,
    danger: colors.danger,
    success: colors.success,
  }[tone];
  return (
    <Text
      maxFontSizeMultiplier={1.4}
      {...rest}
      style={[
        {
          fontFamily: fonts[weight],
          fontSize: size,
          lineHeight: Math.round(size * (size >= 32 ? 1.08 : size >= 20 ? 1.25 : 1.45)),
          letterSpacing: size >= 32 ? -1 : size >= 20 ? -0.4 : 0,
          color: color ?? toneColor,
          textAlign: align,
        },
        style,
      ]}
    />
  );
}
