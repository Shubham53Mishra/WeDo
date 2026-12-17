import { View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { AppText } from '../ui/AppText';

export function BarChart({ values, labels, height = 140 }: { values: number[]; labels: string[]; height?: number }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...values);
  const best = values.indexOf(Math.max(...values));
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 8 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height }}>
            <AppText size={11} tone="muted" style={{ marginBottom: 4 }}>
              {v}
            </AppText>
            <View
              style={{
                width: '100%',
                maxWidth: 32,
                height: Math.max(4, (v / max) * (height - 24)),
                borderRadius: 6,
                backgroundColor: i === best && v > 0 ? colors.panel : v > 0 ? colors.gray : colors.border,
              }}
            />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
        {labels.map((l) => (
          <AppText key={l} size={11} tone="muted" align="center" style={{ flex: 1 }}>
            {l}
          </AppText>
        ))}
      </View>
    </View>
  );
}
