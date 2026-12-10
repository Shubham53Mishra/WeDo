import { Feather } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { ProgressRing } from '@/components/charts/ProgressRing';
import { IconTile } from '@/components/IconTile';
import { TaskItem } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { tasksApi } from '@/services/data';
import { greeting } from '@/utils/date';
import { isOverdue, taskCounts, tasksForDay } from '@/utils/stats';

export default function Home() {
  const { colors } = useTheme();
  const { uid, user, profile } = useUser();
  const { tasks, loading, error } = useData();

  const today = useMemo(() => tasksForDay(tasks, Date.now()), [tasks]);
  const counts = useMemo(() => taskCounts(tasks), [tasks]);
  const doneToday = today.filter((t) => t.completed).length;
  const percent = today.length ? (doneToday / today.length) * 100 : 0;
  const alerts = tasks.filter((t) => isOverdue(t)).length + today.filter((t) => !t.completed).length;
  const firstName = (profile?.name || user.displayName || 'there').split(' ')[0];

  const progressMessage = !today.length
    ? 'No tasks due today. Plan something!'
    : doneToday === today.length
      ? 'All done! Amazing work 🎉'
      : percent >= 50
        ? "Keep going!\nYou're doing great!"
        : "Let's get started!\nOne task at a time.";

  const stats = [
    { label: 'Total Tasks', value: counts.total, icon: 'check-circle', color: colors.primary, bg: colors.primarySoft },
    { label: 'In Progress', value: counts.inProgress, icon: 'clock', color: colors.primary, bg: colors.primarySoft },
    { label: 'Completed', value: counts.completed, icon: 'check', color: colors.success, bg: colors.successSoft },
    { label: 'Overdue', value: counts.overdue, icon: 'alert-circle', color: colors.danger, bg: colors.dangerSoft },
  ];

  const actions: { label: string; icon: string; color: string; bg: string; href: Href }[] = [
    { label: 'Add Task', icon: 'check-square', color: colors.primary, bg: colors.primarySoft, href: '/task/new' },
    { label: 'New Note', icon: 'file-text', color: colors.orange, bg: colors.orangeSoft, href: '/note' },
    { label: 'Calendar', icon: 'calendar', color: colors.teal, bg: colors.tealSoft, href: '/calendar' },
    { label: 'Goals', icon: 'target', color: colors.pink, bg: colors.pinkSoft, href: '/goals' },
  ];

  return (
    <Screen withTabBar>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <AppText tone="secondary" size={14}>
            {greeting()}
          </AppText>
          <AppText size={24} weight="bold" numberOfLines={1}>
            {firstName} 👋
          </AppText>
          <AppText tone="muted" size={12.5} style={{ marginTop: 4 }}>
            Here's what's happening today.
          </AppText>
        </View>
        <Pressable onPress={() => router.push('/notifications')} hitSlop={8} style={{ marginRight: 14 }} accessibilityLabel="Notifications">
          <Feather name="bell" size={22} color={colors.text} />
          {alerts > 0 && <View style={[styles.dot, { backgroundColor: colors.danger, borderColor: colors.background }]} />}
        </Pressable>
        <Pressable onPress={() => router.push('/profile')} accessibilityLabel="Profile">
          <Avatar uri={profile?.photoURL} name={profile?.name} size={42} />
        </Pressable>
      </View>

      <ErrorBanner message={error} />

      {/* Daily Progress */}
      <Card tinted onPress={() => router.push('/analytics')} style={{ marginBottom: 14 }}>
        <View style={styles.rowBetween}>
          <AppText weight="semibold" size={15}>
            Daily Progress
          </AppText>
          <Feather name="chevron-right" size={18} color={colors.textSecondary} />
        </View>
        <View style={[styles.row, { marginTop: 12 }]}>
          <ProgressRing percent={percent} size={84} />
          <View style={{ marginLeft: 22, flex: 1 }}>
            <AppText weight="medium" size={13}>
              {doneToday} of {today.length} tasks done
            </AppText>
            <AppText tone="secondary" size={12} style={{ marginTop: 6, lineHeight: 18 }}>
              {progressMessage}
            </AppText>
          </View>
        </View>
      </Card>

      {/* Stats */}
      <View style={styles.grid}>
        {stats.map((s) => (
          <Card key={s.label} style={styles.statCard} onPress={() => router.push('/tasks')}>
            <IconTile icon={s.icon} color={s.color} background={s.bg} size={40} round />
            <View style={{ marginLeft: 12 }}>
              <AppText size={11.5} tone="secondary">
                {s.label}
              </AppText>
              <AppText size={18} weight="bold">
                {loading.tasks ? '–' : s.value}
              </AppText>
            </View>
          </Card>
        ))}
      </View>

      {/* Quick Actions */}
      <AppText weight="semibold" size={16} style={{ marginTop: 10, marginBottom: 12 }}>
        Quick Actions
      </AppText>
      <View style={styles.actions}>
        {actions.map((a) => (
          <Pressable key={a.label} style={styles.action} onPress={() => router.push(a.href)} accessibilityRole="button">
            <IconTile icon={a.icon} color={a.color} background={a.bg} size={52} />
            <AppText size={11.5} weight="medium" tone="secondary" style={{ marginTop: 8 }}>
              {a.label}
            </AppText>
          </Pressable>
        ))}
      </View>

      {/* Today's tasks */}
      <View style={[styles.rowBetween, { marginTop: 18, marginBottom: 10 }]}>
        <AppText weight="semibold" size={16}>
          Today's Tasks
        </AppText>
        <Pressable onPress={() => router.push('/tasks')} hitSlop={8}>
          <AppText size={13} weight="semibold" tone="primary">
            See All
          </AppText>
        </Pressable>
      </View>
      <Card style={{ paddingVertical: 6 }}>
        {loading.tasks ? (
          <LoadingView label="Loading tasks…" />
        ) : today.length === 0 ? (
          <EmptyState
            icon="sun"
            title="Nothing due today"
            message="Add a task to plan your day."
            actionLabel="Add Task"
            onAction={() => router.push('/task/new')}
          />
        ) : (
          today.slice(0, 5).map((t) => (
            <TaskItem
              key={t.id}
              task={t}
              variant="row"
              onToggle={() => tasksApi.setCompleted(uid, t.id, !t.completed)}
              onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
            />
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 18, marginTop: 6 },
  dot: { position: 'absolute', top: -1, right: 0, width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  statCard: { width: '48%', flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 14 },
  actions: { flexDirection: 'row', justifyContent: 'space-between' },
  action: { alignItems: 'center', width: '23%' },
});
