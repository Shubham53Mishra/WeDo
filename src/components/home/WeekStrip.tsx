import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/typography';
import type { Task } from '@/types';
import { addDays, isSameDay, SHORT_MONTHS, startOfDay, startOfWeek, WEEKDAYS_SHORT } from '@/utils/date';
import { AppText } from '../ui/AppText';

const BAR = 24;

/** The week as tappable days; each bar is the number of tasks finished that day. */
export function WeekStrip({
  tasks,
  day,
  now,
  firstDay,
  onSelect,
}: {
  tasks: Task[];
  day: number;
  now: number;
  /** Earliest day with anything recorded; there is nothing to show before it. */
  firstDay: number;
  onSelect: (day: number) => void;
}) {
  const { colors } = useTheme();
  const start = startOfWeek(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const finishedOn = (d: Date) => tasks.filter((t) => t.completedAt && isSameDay(t.completedAt, d)).length;
  const counts = days.map(finishedOn);
  const total = counts.reduce((a, b) => a + b, 0);
  const previous = Array.from({ length: 7 }, (_, i) => finishedOn(addDays(start, i - 7))).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...counts);
  const today = startOfDay(now).getTime();
  const thisWeek = isSameDay(start, startOfWeek(now));
  const label = thisWeek
    ? 'This week'
    : `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()} to ${SHORT_MONTHS[days[6].getMonth()]} ${days[6].getDate()}`;

  const move = (weeks: number) =>
    onSelect(Math.max(firstDay, Math.min(today, startOfDay(addDays(day, weeks * 7)).getTime())));
  const arrow = (name: 'chevron-left' | 'chevron-right', text: string, weeks: number, disabled: boolean) => (
    <Pressable
      onPress={() => move(weeks)}
      disabled={disabled}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.arrow, { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}
    >
      <Feather name={name} size={20} color={colors.text} />
    </Pressable>
  );

  return (
    <View style={styles.strip}>
      <View style={styles.head}>
        <AppText size={14} weight="semibold">
          {label}
        </AppText>
        <AppText size={14} tone="secondary" numberOfLines={1} style={{ flex: 1, marginLeft: 8 }}>
          {total} done{previous > 0 ? `, ${previous} the week before` : ''}
        </AppText>
        {arrow('chevron-left', 'Previous week', -1, start.getTime() <= firstDay)}
        {arrow('chevron-right', 'Next week', 1, thisWeek)}
      </View>
      <View style={styles.days}>
        {days.map((d, i) => {
          const selected = isSameDay(d, day);
          const future = d.getTime() > today;
          const color = selected ? colors.onInk : future ? colors.textMuted : colors.text;
          return (
            <Pressable
              key={d.getTime()}
              onPress={() => onSelect(d.getTime())}
              disabled={future}
              accessibilityRole="button"
              accessibilityLabel={`${d.toDateString()}, ${counts[i]} done`}
              accessibilityState={{ selected, disabled: future }}
              style={({ pressed }) => [
                styles.day,
                selected && { backgroundColor: colors.ink },
                pressed && { opacity: 0.7 },
              ]}
            >
              <View style={styles.barArea}>
                <View
                  style={[
                    styles.bar,
                    { height: counts[i] ? Math.max(6, (counts[i] / max) * BAR) : 3 },
                    {
                      backgroundColor: selected ? colors.onInk : counts[i] ? colors.panel : colors.border,
                      opacity: selected && !counts[i] ? 0.4 : 1,
                    },
                  ]}
                />
              </View>
              <AppText size={15} weight="bold" color={color} maxFontSizeMultiplier={1.1}>
                {d.getDate()}
              </AppText>
              <AppText size={12} color={selected ? colors.onInk : colors.textSecondary} maxFontSizeMultiplier={1.1}>
                {WEEKDAYS_SHORT[i]}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', marginRight: -10 },
  arrow: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  days: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -4 },
  day: { width: '13.6%', alignItems: 'center', paddingVertical: 8, borderRadius: radius.md },
  barArea: { height: BAR, justifyContent: 'flex-end', marginBottom: 6 },
  bar: { width: 12, borderRadius: 3 },
});
