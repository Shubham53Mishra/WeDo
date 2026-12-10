import { View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';

/** Rounded white tile with the four-dot grid logo from the reference. */
export function AppLogo({ size = 52 }: { size?: number }) {
  const { colors } = useTheme();
  const dot = size * 0.22;
  const gap = size * 0.06;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: colors.primary,
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
      }}
    >
      <View style={{ width: dot * 2 + gap, flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={{ width: dot, height: dot, borderRadius: dot * 0.35, backgroundColor: colors.primary }} />
        ))}
      </View>
    </View>
  );
}
