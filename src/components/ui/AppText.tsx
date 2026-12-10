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
    inverse: colors.onNavy,
    danger: colors.danger,
    success: colors.success,
  }[tone];
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: fonts[weight],
          fontSize: size,
          lineHeight: Math.round(size * 1.35),
          color: color ?? toneColor,
          textAlign: align,
        },
        style,
      ]}
    />
  );
}
