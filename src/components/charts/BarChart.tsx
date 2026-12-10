import { View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { AppText } from '../ui/AppText';

export function BarChart({ values, labels, height = 140 }: { values: number[]; labels: string[]; height?: number }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...values);
  const best = values.indexOf(Math.max(...values));
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 10 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height }}>
            <AppText size={10} tone="muted" style={{ marginBottom: 4 }}>
              {v}
            </AppText>
            <View
              style={{
                width: '100%',
                maxWidth: 26,
                height: Math.max(4, (v / max) * (height - 22)),
                borderRadius: 8,
                backgroundColor: i === best && v > 0 ? colors.primary : colors.primarySoft,
              }}
            />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
        {labels.map((l) => (
          <AppText key={l} size={10} tone="muted" align="center" style={{ flex: 1 }}>
            {l}
          </AppText>
        ))}
      </View>
    </View>
  );
}
