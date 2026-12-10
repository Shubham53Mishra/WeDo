import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { IconTile } from '@/components/IconTile';
import { taskWhen } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Header } from '@/components/ui/Header';
import { EmptyState } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { formatTime, isSameDay } from '@/utils/date';
import { isOverdue } from '@/utils/stats';

/** In-app alerts derived live from Firestore data: overdue tasks, today's tasks and today's events. */
export default function Notifications() {
  const { colors } = useTheme();
  const { tasks, events } = useData();
  const now = Date.now();

  const items = useMemo(() => {
    const overdue = tasks.filter((t) => isOverdue(t, now)).map((t) => ({
      key: `o-${t.id}`,
      icon: 'alert-circle',
      color: colors.danger,
      bg: colors.dangerSoft,
      title: t.title,
      body: `Overdue · was due ${taskWhen(t)}`,
      onPress: () => router.push({ pathname: '/task/[id]', params: { id: t.id } }),
    }));
    const today = tasks
      .filter((t) => !t.completed && !isOverdue(t, now) && isSameDay(t.dueAt, now))
      .map((t) => ({
        key: `t-${t.id}`,
        icon: 'clock',
        color: colors.primary,
        bg: colors.primarySoft,
        title: t.title,
        body: `Due today${t.hasTime ? ` at ${formatTime(t.dueAt)}` : ''}`,
        onPress: () => router.push({ pathname: '/task/[id]', params: { id: t.id } }),
      }));
    const ev = events
      .filter((e) => isSameDay(e.startAt, now) && e.startAt + e.durationMins * 60000 > now)
      .sort((a, b) => a.startAt - b.startAt)
      .map((e) => ({
        key: `e-${e.id}`,
        icon: 'calendar',
        color: colors.teal,
        bg: colors.tealSoft,
        title: e.title,
        body: `Today at ${formatTime(e.startAt)}${e.location ? ` · ${e.location}` : ''}`,
        onPress: () => router.push({ pathname: '/event/[id]', params: { id: e.id } }),
      }));
    return [...overdue, ...today, ...ev];
  }, [tasks, events, colors, now]);

  return (
    <Screen>
      <Header title="Notifications" back />
      {items.length === 0 ? (
        <Card>
          <EmptyState icon="bell" title="You're all caught up" message="Overdue tasks, today's tasks and events will show here." />
        </Card>
      ) : (
        items.map((n) => (
          <Card key={n.key} onPress={n.onPress} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <IconTile icon={n.icon} color={n.color} background={n.bg} size={42} round />
            <View style={{ flex: 1, marginLeft: 14 }}>
              <AppText weight="semibold" size={14} numberOfLines={1}>
                {n.title}
              </AppText>
              <AppText size={12} tone="secondary" style={{ marginTop: 2 }}>
                {n.body}
              </AppText>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}
