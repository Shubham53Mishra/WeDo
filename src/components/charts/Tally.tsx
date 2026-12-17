import { View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';

/** Above this many items the bars get too thin to count, so the tally becomes one continuous bar. */
const MAX_BARS = 16;

/** Progress drawn as one bar per item, so it can be counted at a glance. */
export function Tally({
  done,
  total,
  color,
  track,
  height = 8,
}: {
  done: number;
  total: number;
  color?: string;
  track?: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const fill = color ?? colors.panel;
  const empty = track ?? colors.border;
  const a11y = {
    accessible: true,
    accessibilityRole: 'progressbar',
    accessibilityLabel: `${done} of ${total} done`,
  } as const;

  if (total === 0 || total > MAX_BARS) {
    return (
      <View {...a11y} style={{ height, borderRadius: 2, backgroundColor: empty, overflow: 'hidden' }}>
        <View style={{ height, width: `${total ? (done / total) * 100 : 0}%`, backgroundColor: fill }} />
      </View>
    );
  }
  return (
    <View {...a11y} style={{ flexDirection: 'row', gap: total > 10 ? 3 : 4 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height, borderRadius: 2, backgroundColor: i < done ? fill : empty }} />
      ))}
    </View>
  );
}
