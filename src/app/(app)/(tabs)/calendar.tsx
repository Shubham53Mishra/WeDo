import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { TaskItem } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Header } from '@/components/ui/Header';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { tasksApi } from '@/services/data';
import { accentColor } from '@/theme/colors';
import { radius } from '@/theme/typography';
import {
  addDays,
  formatDuration,
  formatTime,
  isSameDay,
  MONTHS,
  startOfDay,
  startOfWeek,
  WEEKDAYS_SHORT,
} from '@/utils/date';
import { tasksForDay } from '@/utils/stats';

export default function Calendar() {
  const { colors } = useTheme();
  const { uid } = useUser();
  const { events, tasks, loading, error } = useData();
  const [selected, setSelected] = useState(startOfDay(Date.now()));
  const weekStart = startOfWeek(selected);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const dayEvents = useMemo(
    () => events.filter((e) => isSameDay(e.startAt, selected)).sort((a, b) => a.startAt - b.startAt),
    [events, selected],
  );
  const dayTasks = useMemo(() => tasksForDay(tasks, selected), [tasks, selected]);
  const hasItems = (d: Date) => events.some((e) => isSameDay(e.startAt, d)) || tasks.some((t) => isSameDay(t.dueAt, d));

  return (
    <Screen
      withTabBar
      footer={
        <View style={{ position: 'absolute', left: 20, right: 20, bottom: 104 }}>
          <Button
            title="Add Event"
            icon="plus"
            onPress={() => router.push({ pathname: '/event/[id]', params: { id: 'new', date: String(selected.getTime()) } })}
          />
        </View>
      }
      contentStyle={{ paddingBottom: 190 }}
    >
      <Header
        title="Calendar"
        large
        right={
          !isSameDay(selected, Date.now()) ? (
            <Pressable onPress={() => setSelected(startOfDay(Date.now()))} hitSlop={8}>
              <AppText weight="semibold" size={13} tone="primary">
                Today
              </AppText>
            </Pressable>
          ) : undefined
        }
      />

      <View style={styles.monthRow}>
        <Pressable onPress={() => setSelected(addDays(selected, -7))} hitSlop={12} accessibilityLabel="Previous week">
          <Feather name="chevron-left" size={22} color={colors.text} />
        </Pressable>
        <AppText weight="semibold" size={15}>
          {MONTHS[selected.getMonth()]} {selected.getFullYear()}
        </AppText>
        <Pressable onPress={() => setSelected(addDays(selected, 7))} hitSlop={12} accessibilityLabel="Next week">
          <Feather name="chevron-right" size={22} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.week}>
        {week.map((d, i) => {
          const sel = isSameDay(d, selected);
          const today = isSameDay(d, Date.now());
          return (
            <Pressable
              key={i}
              onPress={() => setSelected(d)}
              style={[
                styles.day,
                sel && {
                  backgroundColor: colors.primary,
                  shadowColor: colors.primary,
                  shadowOpacity: 0.35,
                  shadowRadius: 10,
                  shadowOffset: { width: 0, height: 6 },
                  elevation: 5,
                },
              ]}
              accessibilityLabel={d.toDateString()}
            >
              <AppText size={11.5} color={sel ? '#fff' : colors.textSecondary}>
                {WEEKDAYS_SHORT[i]}
              </AppText>
              <AppText size={17} weight="bold" color={sel ? '#fff' : today ? colors.primary : colors.text} style={{ marginTop: 6 }}>
                {d.getDate()}
              </AppText>
              <View
                style={[
                  styles.marker,
                  { backgroundColor: hasItems(d) ? (sel ? '#fff' : colors.primary) : 'transparent' },
                ]}
              />
            </Pressable>
          );
        })}
      </View>

      <ErrorBanner message={error} />

      {loading.events ? (
        <LoadingView label="Loading events…" />
      ) : dayEvents.length === 0 ? (
        <EmptyState icon="calendar" title="No events" message="Nothing scheduled for this day." />
      ) : (
        dayEvents.map((e) => {
          const c = accentColor(colors, e.color);
          return (
            <View key={e.id} style={styles.slot}>
              <AppText size={11.5} tone="secondary" style={styles.time}>
                {formatTime(e.startAt)}
              </AppText>
              <Pressable
                onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })}
                style={({ pressed }) => [
                  styles.event,
                  { backgroundColor: c.soft, borderLeftColor: c.solid, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <AppText weight="semibold" size={14} numberOfLines={1}>
                  {e.title}
                </AppText>
                <AppText size={12} tone="secondary" style={{ marginTop: 3 }}>
                  {formatDuration(e.durationMins)}
                  {e.location ? ` • ${e.location}` : ''}
                </AppText>
              </Pressable>
            </View>
          );
        })
      )}

      {dayTasks.length > 0 && (
        <>
          <AppText weight="semibold" size={16} style={{ marginTop: 14, marginBottom: 10 }}>
            Tasks due
          </AppText>
          <Card style={{ paddingVertical: 6 }}>
            {dayTasks.map((t) => (
              <TaskItem
                key={t.id}
                task={t}
                variant="row"
                onToggle={() => tasksApi.setCompleted(uid, t.id, !t.completed)}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
              />
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, paddingHorizontal: 4 },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 22 },
  day: { width: '13.2%', alignItems: 'center', paddingVertical: 10, borderRadius: radius.md },
  marker: { width: 5, height: 5, borderRadius: 3, marginTop: 6 },
  slot: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  time: { width: 70, marginTop: 4 },
  event: { flex: 1, borderLeftWidth: 4, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14 },
});
