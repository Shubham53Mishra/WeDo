import { View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';

export function ProgressBar({ ratio, color, height = 6 }: { ratio: number; color: string; height?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ height, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%`, height, backgroundColor: color }} />
    </View>
  );
}
