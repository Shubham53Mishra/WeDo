import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { TaskItem } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Header, IconButton, SectionTitle } from '@/components/ui/Header';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useNow } from '@/hooks/useNow';
import { toggleTask } from '@/services/taskActions';
import { accentColor } from '@/theme/colors';
import { MAX_CONTENT_WIDTH, radius } from '@/theme/typography';
import {
  addDays,
  formatDuration,
  formatTime,
  formatLongDate,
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
  const now = useNow();
  const [selected, setSelected] = useState(() => startOfDay(now));
  const weekStart = startOfWeek(selected);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const dayEvents = useMemo(
    () => events.filter((e) => isSameDay(e.startAt, selected)).sort((a, b) => a.startAt - b.startAt),
    [events, selected],
  );
  const dayTasks = useMemo(() => tasksForDay(tasks, selected), [tasks, selected]);
  const hasItems = (d: Date) => events.some((e) => isSameDay(e.startAt, d)) || tasks.some((t) => isSameDay(t.dueAt, d));

  const isToday = isSameDay(selected, now);
  const shown = [
    dayEvents.length && `${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}`,
    dayTasks.length && `${dayTasks.length} ${dayTasks.length === 1 ? 'task' : 'tasks'}`,
  ].filter(Boolean);

  return (
    <Screen
      withTabBar
      footer={
        <View style={styles.footer}>
          <Button
            title="Add event"
            icon="plus"
            onPress={() =>
              router.push({ pathname: '/event/[id]', params: { id: 'new', date: String(selected.getTime()) } })
            }
          />
        </View>
      }
    >
      <Header
        title={MONTHS[selected.getMonth()]}
        large
        subtitle={String(selected.getFullYear())}
        right={
          <View style={styles.nav}>
            {!isToday && (
              <Pressable onPress={() => setSelected(startOfDay(now))} hitSlop={8} accessibilityRole="button">
                <AppText size={16} weight="bold" tone="primary">
                  Today
                </AppText>
              </Pressable>
            )}
            <IconButton icon="chevron-left" label="Previous week" onPress={() => setSelected(addDays(selected, -7))} />
            <IconButton icon="chevron-right" label="Next week" onPress={() => setSelected(addDays(selected, 7))} />
          </View>
        }
      />

      <View style={styles.week}>
        {week.map((d, i) => {
          const sel = isSameDay(d, selected);
          return (
            <Pressable
              key={i}
              onPress={() => setSelected(d)}
              style={[styles.day, sel && { backgroundColor: colors.ink }]}
              accessibilityRole="button"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={d.toDateString()}
            >
              <AppText size={13} color={sel ? colors.onInk : colors.textSecondary} maxFontSizeMultiplier={1.1}>
                {WEEKDAYS_SHORT[i]}
              </AppText>
              <AppText
                size={20}
                weight="bold"
                color={sel ? colors.onInk : isSameDay(d, now) ? colors.primary : colors.text}
                maxFontSizeMultiplier={1.1}
                style={{ marginTop: 6 }}
              >
                {d.getDate()}
              </AppText>
              <View
                style={[
                  styles.marker,
                  { backgroundColor: !hasItems(d) ? 'transparent' : sel ? colors.onInk : colors.panel },
                ]}
              />
            </Pressable>
          );
        })}
      </View>

      <ErrorBanner message={error} />

      <AppText size={20} weight="bold" accessibilityRole="header">
        {isToday ? 'Today' : formatLongDate(selected)}
      </AppText>
      {shown.length > 0 && (
        <AppText size={15} tone="secondary" style={{ marginBottom: 16 }}>
          {shown.join(', ')}
        </AppText>
      )}

      {loading.events ? (
        <LoadingView label="Loading events…" />
      ) : dayEvents.length === 0 && dayTasks.length === 0 ? (
        <EmptyState icon="calendar" title="Nothing planned" message="Add an event, or pick another day." />
      ) : (
        dayEvents.map((e) => {
          const c = accentColor(colors, e.color);
          return (
            <Pressable
              key={e.id}
              onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })}
              accessibilityRole="button"
              style={({ pressed }) => [styles.event, { backgroundColor: c.soft, opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={[styles.eventBar, { backgroundColor: c.solid }]} />
              <View style={{ flex: 1 }}>
                <AppText weight="bold" size={17} numberOfLines={2}>
                  {e.title}
                </AppText>
                <AppText size={14} tone="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
                  {formatDuration(e.durationMins)}
                  {e.location ? `, ${e.location}` : ''}
                </AppText>
              </View>
              <AppText size={15} weight="semibold">
                {formatTime(e.startAt)}
              </AppText>
            </Pressable>
          );
        })
      )}

      {dayTasks.length > 0 && (
        <>
          <SectionTitle title="Tasks due" />
          {dayTasks.map((t) => (
            <TaskItem
              key={t.id}
              task={t}
              onToggle={() => toggleTask(uid, t)}
              onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: -10 },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -6, marginBottom: 32 },
  day: { width: '13.6%', alignItems: 'center', paddingVertical: 12, borderRadius: radius.md },
  marker: { width: 6, height: 6, borderRadius: 3, marginTop: 6 },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: radius.lg,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  eventBar: { alignSelf: 'stretch', width: 4, borderRadius: 2 },
  footer: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
});
