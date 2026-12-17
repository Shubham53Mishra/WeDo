import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { IconTile } from '@/components/IconTile';
import { taskWhen } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Header, SectionTitle } from '@/components/ui/Header';
import { EmptyState } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useNow } from '@/hooks/useNow';
import { formatTime, isSameDay } from '@/utils/date';
import { isOverdue } from '@/utils/stats';

/** In-app alerts derived live from Firestore data: overdue tasks, today's tasks and today's events. */
export default function Notifications() {
  const { colors } = useTheme();
  const { tasks, events } = useData();
  const now = useNow();

  const items = useMemo(() => {
    const overdue = tasks
      .filter((t) => isOverdue(t, now))
      .map((t) => ({
        key: `o-${t.id}`,
        icon: 'alert-circle',
        color: colors.danger,
        bg: colors.dangerSoft,
        title: t.title,
        group: 'Overdue',
        body: `Was due ${taskWhen(t)}`,
        onPress: () => router.push({ pathname: '/task/[id]', params: { id: t.id } }),
      }));
    const today = tasks
      .filter((t) => !t.completed && !isOverdue(t, now) && isSameDay(t.dueAt, now))
      .map((t) => ({
        key: `t-${t.id}`,
        icon: 'clock',
        color: colors.text,
        bg: colors.panelSoft,
        title: t.title,
        group: 'Due today',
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
        group: 'Events today',
        body: `Today at ${formatTime(e.startAt)}${e.location ? `, ${e.location}` : ''}`,
        onPress: () => router.push({ pathname: '/event/[id]', params: { id: e.id } }),
      }));
    return [...overdue, ...today, ...ev];
  }, [tasks, events, colors, now]);

  const groups = [...new Set(items.map((n) => n.group))];

  return (
    <Screen>
      <Header
        title="Notifications"
        back
        subtitle={
          items.length ? `${items.length} ${items.length === 1 ? 'thing needs' : 'things need'} you today` : undefined
        }
      />
      {items.length === 0 && (
        <EmptyState
          icon="bell"
          title="You're all caught up"
          message="Overdue tasks, today's tasks and events will show here."
        />
      )}
      {groups.map((group) => (
        <View key={group}>
          <SectionTitle title={group} />
          {items
            .filter((n) => n.group === group)
            .map((n) => (
              <Pressable
                key={n.key}
                onPress={n.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
              >
                <IconTile icon={n.icon} color={n.color} background={n.bg} size={48} />
                <View style={{ flex: 1 }}>
                  <AppText weight="medium" size={17} numberOfLines={2}>
                    {n.title}
                  </AppText>
                  <AppText size={14} tone="secondary">
                    {n.body}
                  </AppText>
                </View>
              </Pressable>
            ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 64, paddingVertical: 8 },
});
