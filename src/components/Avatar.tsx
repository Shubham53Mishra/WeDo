import { Image, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { AppText } from './ui/AppText';

export function Avatar({
  uri,
  name,
  size = 40,
  borderColor,
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
  borderColor?: string;
}) {
  const { colors } = useTheme();
  const initials = (name ?? '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');
  const ring = borderColor ? { borderWidth: Math.max(2, size * 0.04), borderColor } : null;
  if (uri) {
    return <Image source={{ uri }} style={[{ width: size, height: size, borderRadius: size / 2 }, ring]} />;
  }
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        },
        ring,
      ]}
    >
      <AppText weight="bold" size={size * 0.36} tone="primary">
        {initials || '?'}
      </AppText>
    </View>
  );
}
