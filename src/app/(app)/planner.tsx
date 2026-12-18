import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Tally } from '@/components/charts/Tally';
import { PlanTaskSheet } from '@/components/planner/PlanTaskSheet';
import { ReminderCard } from '@/components/planner/ReminderCard';
import { priorityColors } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { CheckBox } from '@/components/ui/CheckBox';
import { Header, IconButton, SectionTitle } from '@/components/ui/Header';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useNow } from '@/hooks/useNow';
import { addPlanTask, deletePlanTask, editPlanTask, setPlanTaskDone } from '@/services/planner';
import { isProjectTask } from '@/services/projectTasks';
import { authErrorMessage } from '@/services/users';
import { radius, spacing } from '@/theme/typography';
import type { Project, Task } from '@/types';
import { formatLongDate, isSameDay, relativeDay, startOfDay } from '@/utils/date';
import { canPlan, pastPlans, planCounts, planFor, planTasks, shiftDay } from '@/utils/planner';

/** Daily Planner: one day's tasks with today's totals, and earlier days as a date-wise history. */
export default function Planner() {
  const { colors } = useTheme();
  const { uid } = useUser();
  const { tasks, projectTasks, projects, loading, error } = useData();
  const now = useNow();
  const params = useLocalSearchParams<{ day?: string }>();
  const [day, setDay] = useState(() => startOfDay(Number(params.day) || now).getTime());
  const [editing, setEditing] = useState<Task | 'new' | null>(null);

  const all = useMemo(() => planTasks({ tasks, projectTasks, projects }), [tasks, projectTasks, projects]);
  const plan = useMemo(() => planFor(all, day), [all, day]);
  const counts = planCounts(plan);
  const history = useMemo(() => pastPlans(all, now), [all, now]);
  const today = isSameDay(day, now);
  const open = canPlan(day, now);
  const names = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const busy = loading.tasks || loading.projects;

  const toggle = (t: Task) =>
    setPlanTaskDone(uid, t, !t.completed).catch((e) => Alert.alert("Couldn't update task", authErrorMessage(e)));

  return (
    <Screen>
      <Header
        title="Daily Planner"
        subtitle={formatLongDate(day)}
        back
        right={open ? <IconButton icon="plus" label="Plan a task" onPress={() => setEditing('new')} /> : undefined}
      />
      <ErrorBanner message={error} />

      <View style={styles.dayNav}>
        <IconButton icon="chevron-left" label="Previous day" onPress={() => setDay(shiftDay(day, -1))} />
        <Pressable
          onPress={() => setDay(startOfDay(now).getTime())}
          disabled={today}
          accessibilityRole="button"
          accessibilityLabel={today ? 'Today' : 'Back to today'}
          style={styles.dayLabel}
        >
          <AppText size={16} weight="semibold" tone={today ? 'default' : 'primary'}>
            {today ? 'Today' : `${relativeDay(day)} · Back to today`}
          </AppText>
        </Pressable>
        <IconButton icon="chevron-right" label="Next day" onPress={() => setDay(shiftDay(day, 1))} />
      </View>

      <View style={[styles.summary, { backgroundColor: colors.panel }]}>
        <AppText size={15} weight="semibold" color={colors.onPanel}>
          {today ? "Today's plan" : open ? 'Planned' : 'That day'}
        </AppText>
        <View style={styles.stats}>
          <Stat label="Total" value={counts.total} color={colors.onPanel} muted={colors.onPanelMuted} />
          <Stat label="Pending" value={counts.pending} color={colors.onPanel} muted={colors.onPanelMuted} />
          <Stat label="Done" value={counts.done} color={colors.onPanel} muted={colors.onPanelMuted} />
        </View>
        <Tally done={counts.done} total={counts.total} color={colors.onPanel} track={colors.panelTrack} height={6} />
      </View>

      {busy ? (
        <LoadingView label="Loading your plan…" />
      ) : plan.length === 0 ? (
        <EmptyState
          icon="sun"
          title={open ? 'Nothing planned yet' : 'Nothing was planned'}
          message={open ? 'Add what you want to get done, personal or for a project.' : undefined}
          actionLabel={open ? 'Plan a task' : undefined}
          onAction={open ? () => setEditing('new') : undefined}
        />
      ) : (
        <View style={{ marginTop: spacing.xl }}>
          {plan.map((t) => (
            <PlanRow
              key={t.id}
              task={t}
              project={isProjectTask(t) ? (names.get(t.projectId) ?? 'Project') : null}
              onToggle={() => toggle(t)}
              onPress={() => setEditing(t)}
            />
          ))}
        </View>
      )}

      <View style={{ marginTop: spacing.xxl }}>
        <ReminderCard />
      </View>

      {history.length > 0 && (
        <View style={{ marginTop: spacing.xxl }}>
          <SectionTitle title="Previous days" />
          {history.map((h) => (
            <Pressable
              key={h.day}
              onPress={() => setDay(h.day)}
              accessibilityRole="button"
              accessibilityLabel={`${formatLongDate(h.day)}, ${h.done} of ${h.total} done`}
              style={({ pressed }) => [styles.history, { borderBottomColor: colors.border }, pressed && styles.pressed]}
            >
              <AppText size={16} weight={isSameDay(h.day, day) ? 'bold' : 'medium'} numberOfLines={1} style={{ flex: 1 }}>
                {relativeDay(h.day) === 'Yesterday' ? 'Yesterday' : formatLongDate(h.day)}
              </AppText>
              <AppText size={14} tone="secondary">
                {h.done}/{h.total} done
              </AppText>
              <Feather name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      )}

      {editing && (
        <PlanTaskSheet
          task={editing === 'new' ? undefined : editing}
          projects={projects}
          onClose={() => setEditing(null)}
          onSave={(input) => (editing === 'new' ? addPlanTask(uid, day, input) : editPlanTask(uid, editing, input))}
          onDelete={editing === 'new' ? undefined : () => deletePlanTask(uid, editing)}
        />
      )}
    </Screen>
  );
}

function Stat({ label, value, color, muted }: { label: string; value: number; color: string; muted: string }) {
  return (
    <View style={{ flex: 1 }}>
      <AppText size={26} weight="bold" color={color} maxFontSizeMultiplier={1.1}>
        {value}
      </AppText>
      <AppText size={13} color={muted} numberOfLines={1} maxFontSizeMultiplier={1.1}>
        {label}
      </AppText>
    </View>
  );
}

function PlanRow({
  task,
  project,
  onToggle,
  onPress,
}: {
  task: Task;
  project: Project['name'] | null;
  onToggle: () => void;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const done = task.completed;
  const tone = priorityColors(colors, task.priority);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint="Edit or delete this task"
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border }, pressed && styles.pressed]}
    >
      <CheckBox checked={done} onPress={onToggle} label={`Mark ${task.title} ${done ? 'incomplete' : 'complete'}`} />
      <View style={{ flex: 1 }}>
        <AppText
          size={17}
          weight="medium"
          numberOfLines={2}
          tone={done ? 'muted' : 'default'}
          style={done && { textDecorationLine: 'line-through' }}
        >
          {task.title}
        </AppText>
        <View style={styles.tags}>
          <Feather name={project ? 'briefcase' : 'user'} size={13} color={colors.textMuted} />
          <AppText size={14} tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
            {project ?? 'Personal'}
          </AppText>
        </View>
      </View>
      {!done && (
        <View style={[styles.priority, { backgroundColor: tone.soft }]}>
          <AppText size={12} weight="semibold" color={tone.solid}>
            {task.priority === 'high' ? 'High' : task.priority === 'medium' ? 'Medium' : 'Low'}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  dayNav: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  dayLabel: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  summary: { borderRadius: radius.xl, padding: 18, gap: spacing.lg },
  stats: { flexDirection: 'row' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  priority: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  history: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
