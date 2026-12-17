import { Feather } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { Tick } from '@/components/BrandMark';
import { Tally } from '@/components/charts/Tally';
import { Timeline } from '@/components/home/Timeline';
import { UpdateComposer } from '@/components/home/UpdateComposer';
import { WeekStrip } from '@/components/home/WeekStrip';
import { ProjectRow } from '@/components/projects/ProjectRow';
import { describeTask, TaskItem } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useNow } from '@/hooks/useNow';
import { useProjectUpkeep } from '@/hooks/useProjectUpkeep';
import { cldThumb } from '@/services/images';
import { isProjectTask, setProjectTaskCompleted } from '@/services/projectTasks';
import { toggleTask } from '@/services/taskActions';
import { authErrorMessage } from '@/services/users';
import type { Priority, Task } from '@/types';
import { dayActivity, describeDay, firstActiveDay } from '@/utils/activity';
import { formatLongDate, formatTime, greeting, isSameDay, relativeDay, SHORT_MONTHS } from '@/utils/date';
import { dayActionHref, summarizeDay, tasksHref, type DayAction } from '@/utils/day';
import { byDeadline, tasksOf } from '@/utils/projects';
import { isOverdue, taskCounts, tasksForDay } from '@/utils/stats';

const SHORTCUTS: { label: string; icon: keyof typeof Feather.glyphMap; href: Href }[] = [
  { label: 'Add task', icon: 'plus', href: '/task/new' },
  { label: 'New note', icon: 'edit-3', href: '/note' },
  { label: 'Calendar', icon: 'calendar', href: '/calendar' },
  { label: 'Goals', icon: 'target', href: '/goals' },
];

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

/** Open tasks listed before pointing to the Tasks tab. */
const MAX_ROWS = 5;

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

function headline(total: number, done: number) {
  const left = total - done;
  if (total === 0) return 'Nothing due today.';
  if (left === 0) return 'All done for today.';
  return `${WORDS[left] ?? left} ${left === 1 ? 'task' : 'tasks'} ${done ? 'left today.' : 'for today.'}`;
}

/** "Yesterday." or "Wednesday, Dec 16." */
function pastHeadline(day: number) {
  if (relativeDay(day) === 'Yesterday') return 'Yesterday.';
  const d = new Date(day);
  return `${formatLongDate(day).split(',')[0]}, ${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}.`;
}

/** Home's projects: up to this many, nearest deadline first. */
const MAX_PROJECTS = 3;

const openTask = (t: Task) =>
  isProjectTask(t)
    ? router.push({ pathname: '/projects/task/[id]', params: { id: t.id } })
    : router.push({ pathname: '/task/[id]', params: { id: t.id } });

export default function Home() {
  const { colors } = useTheme();
  const { uid, user, profile } = useUser();
  const { tasks, projectTasks, projects, notes, goals, loading, error } = useData();
  useProjectUpkeep(uid);
  const { width } = useWindowDimensions();
  const now = useNow();
  /** A past day being reviewed; null follows today, also past midnight. */
  const [picked, setPicked] = useState<number | null>(null);
  const past = picked !== null && !isSameDay(picked, now);
  const day = past ? picked : now;
  const scroll = useRef<ScrollViewInstance>(null);
  const composerY = useRef(0);

  const live = useMemo(() => projects.filter((p) => p.state === 'live'), [projects]);
  // Today's count, the coral card, "Still to do" and Activity include tasks of live projects.
  const work = useMemo(() => {
    const ids = new Set(live.map((p) => p.id));
    return [...tasks, ...projectTasks.filter((t) => ids.has(t.projectId))];
  }, [tasks, projectTasks, live]);
  const current = useMemo(
    () => live.filter((p) => p.status !== 'completed').sort(byDeadline).slice(0, MAX_PROJECTS),
    [live],
  );
  const due = useMemo(() => tasksForDay(work, day), [work, day]);
  const activity = useMemo(() => dayActivity({ tasks: work, notes, goals }, day), [work, notes, goals, day]);
  const firstDay = useMemo(() => firstActiveDay({ tasks: work, notes, goals }, now), [work, notes, goals, now]);
  const ready = !loading.tasks && !loading.notes && !loading.goals;
  const toggle = (t: Task) =>
    isProjectTask(t)
      ? setProjectTaskCompleted(uid, t, !t.completed).catch((e) => Alert.alert("Couldn't update task", authErrorMessage(e)))
      : toggleTask(uid, t);
  const counts = useMemo(() => taskCounts(tasks), [tasks]);
  // Earliest first; when times match, the higher priority leads.
  const open = due.filter((t) => !t.completed).sort((a, b) => a.dueAt - b.dueAt || RANK[a.priority] - RANK[b.priority]);
  const done = due.filter((t) => t.completed);
  const [next, ...later] = open;
  const waiting = past ? open : later;
  const earlier = tasks.filter((t) => isOverdue(t, now) && !isSameDay(t.dueAt, now)).length;
  const alerts = earlier + tasksForDay(tasks, now).filter((t) => !t.completed).length;
  const name = profile?.name || user.displayName || 'there';

  const totals = [
    { label: 'Total', value: counts.total },
    { label: 'Active', value: counts.inProgress },
    { label: 'Done', value: counts.completed },
    { label: 'Overdue', value: counts.overdue, alert: counts.overdue > 0 },
  ];

  return (
    <Screen withTabBar scrollRef={scroll}>
      <View style={styles.top}>
        <AppText size={15} tone="secondary" style={{ flex: 1 }}>
          {formatLongDate()}
        </AppText>
        <Pressable
          onPress={() => router.push('/notifications')}
          style={styles.bell}
          accessibilityRole="button"
          accessibilityLabel={alerts ? `Notifications, ${alerts} new` : 'Notifications'}
        >
          <Feather name="bell" size={22} color={colors.text} />
          {alerts > 0 && (
            <View style={[styles.dot, { backgroundColor: colors.danger, borderColor: colors.background }]} />
          )}
        </Pressable>
        <Pressable
          onPress={() => router.push('/profile')}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Profile"
        >
          <Avatar uri={profile?.photoURL} name={name} size={36} />
        </Pressable>
      </View>

      <AppText size={15} tone="secondary" numberOfLines={1}>
        {past ? 'Looking back at' : `${greeting()}, ${name.split(' ')[0]}`}
      </AppText>
      <AppText
        size={width < 360 ? 28 : 32}
        weight="bold"
        accessibilityRole="header"
        maxFontSizeMultiplier={1.15}
        style={styles.headline}
      >
        {loading.tasks ? 'Getting your day ready.' : past ? pastHeadline(day) : headline(due.length, done.length)}
      </AppText>

      <ErrorBanner message={error} />

      <WeekStrip
        tasks={tasks}
        day={day}
        now={now}
        firstDay={firstDay}
        onSelect={(d) => setPicked(isSameDay(d, now) ? null : d)}
      />

      {due.length > 0 && (
        <Pressable
          onPress={() => router.push('/analytics')}
          accessibilityRole="button"
          accessibilityHint="Opens analytics"
          style={({ pressed }) => [styles.progress, pressed && styles.pressed]}
        >
          <View style={{ flex: 1 }}>
            <Tally done={done.length} total={due.length} height={6} />
          </View>
          <AppText size={15} weight="medium">
            {done.length} of {due.length} done
          </AppText>
          <Feather name="chevron-right" size={18} color={colors.textMuted} style={{ marginLeft: -8 }} />
        </Pressable>
      )}

      {loading.tasks ? (
        <View style={[styles.focus, { backgroundColor: colors.surfaceAlt, justifyContent: 'center' }]}>
          <LoadingView label="Loading tasks…" />
        </View>
      ) : past ? (
        <View style={styles.review}>
          <AppText size={16} tone="secondary" style={{ flex: 1 }}>
            {ready ? describeDay(activity) : 'Loading this day…'}
          </AppText>
          <Pressable onPress={() => setPicked(null)} hitSlop={12} accessibilityRole="button">
            <AppText size={16} weight="bold" tone="primary">
              Back to today
            </AppText>
          </Pressable>
        </View>
      ) : next ? (
        <Focus task={next} open={open.length} onDone={() => toggle(next)} />
      ) : (
        <DayCard tasks={work} />
      )}

      {!past && (
        <View
          style={styles.composer}
          onLayout={(e) => {
            composerY.current = e.nativeEvent.layout.y;
          }}
        >
          <UpdateComposer
            uid={uid}
            projects={live}
            // Wait for the keyboard, then keep the field in view above it.
            onFocus={() =>
              setTimeout(
                () => scroll.current?.scrollTo({ y: Math.max(0, composerY.current - 140), animated: true }),
                250,
              )
            }
          />
        </View>
      )}

      {!past && !loading.projects && (
        <View style={styles.section}>
          {current.length > 0 ? (
            <>
              <Pressable onPress={() => router.push('/projects')} accessibilityRole="button" accessibilityHint="Opens all projects">
                <Heading title="Active projects" action="See all" />
              </Pressable>
              {current.map((p) => (
                <ProjectRow key={p.id} project={p} tasks={tasksOf(projectTasks, p.id)} now={now} />
              ))}
            </>
          ) : (
            <Pressable onPress={() => router.push('/projects')} style={styles.more} accessibilityRole="link">
              <AppText size={15} weight="semibold" tone="primary">
                Start a project
              </AppText>
            </Pressable>
          )}
        </View>
      )}

      {waiting.length > 0 && (
        <View style={styles.section}>
          <Heading title={past ? 'Left open' : 'Still to do'} />
          {waiting.slice(0, MAX_ROWS).map((t) => (
            <TaskItem key={t.id} task={t} onToggle={() => toggle(t)} onPress={() => openTask(t)} />
          ))}
          {waiting.length > MAX_ROWS && (
            <Pressable
              onPress={() => router.push(tasksHref(past ? 'overdue' : 'today'))}
              style={styles.more}
              accessibilityRole="link"
            >
              <AppText size={15} weight="semibold" tone="primary">
                {waiting.length - MAX_ROWS} more {past ? 'left open' : 'today'}
              </AppText>
            </Pressable>
          )}
        </View>
      )}

      {/* With nothing left today, the day card already points to overdue tasks. */}
      {!past && !!next && earlier > 0 && (
        <Pressable onPress={() => router.push(tasksHref('overdue'))} style={styles.more} accessibilityRole="link">
          <AppText size={15} weight="semibold" tone="danger">
            {earlier} overdue from earlier days
          </AppText>
        </Pressable>
      )}

      {ready && activity.length > 0 && (
        <View style={styles.section}>
          <Heading title="Activity" />
          <Timeline key={new Date(day).toDateString()} items={activity} onToggle={toggle} />
        </View>
      )}

      <View style={[styles.section, styles.shortcuts]}>
        {SHORTCUTS.map((a) => (
          <Pressable
            key={a.label}
            onPress={() => router.push(a.href)}
            accessibilityLabel={a.label}
            accessibilityRole="button"
            style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}
          >
            <Feather name={a.icon} size={22} color={colors.text} />
            <AppText size={13} weight="medium" numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ marginTop: 6 }}>
              {a.label}
            </AppText>
          </Pressable>
        ))}
      </View>

      <Pressable
        onPress={() => router.push(tasksHref('all'))}
        accessibilityRole="button"
        accessibilityHint="Opens all tasks"
        style={({ pressed }) => [styles.section, pressed && styles.pressed]}
      >
        <Heading title="All tasks" action="See all" />
        <View style={styles.totals}>
          {totals.map((s) => (
            <View key={s.label} style={{ flex: 1 }}>
              <AppText size={24} weight="bold" tone={s.alert ? 'danger' : 'default'} maxFontSizeMultiplier={1.1}>
                {loading.tasks ? '–' : s.value}
              </AppText>
              <AppText size={13} tone={s.alert ? 'danger' : 'secondary'} numberOfLines={1} maxFontSizeMultiplier={1.1}>
                {s.label}
              </AppText>
            </View>
          ))}
        </View>
      </Pressable>
    </Screen>
  );
}

function Heading({ title, action }: { title: string; action?: string }) {
  return (
    <View style={styles.heading}>
      <AppText size={18} weight="bold" accessibilityRole="header">
        {title}
      </AppText>
      {action && (
        <AppText size={15} weight="semibold" tone="primary">
          {action}
        </AppText>
      )}
    </View>
  );
}

/** The next task due today: the one coloured block on the screen. */
function Focus({ task, open, onDone }: { task: Task; open: number; onDone: () => void }) {
  const { colors } = useTheme();
  const when = !task.hasTime ? 'Any time' : `${isOverdue(task) ? 'Was due' : 'By'} ${formatTime(task.dueAt)}`;
  return (
    <View style={[styles.focus, { backgroundColor: colors.panel }]}>
      <Pressable
        onPress={() => openTask(task)}
        accessibilityRole="button"
        accessibilityHint="Opens the task"
        style={({ pressed }) => [{ flexGrow: 1 }, pressed && styles.pressed]}
      >
        <View style={styles.focusTop}>
          <AppText size={15} weight="semibold" color={colors.onPanel}>
            Next up
          </AppText>
          <AppText size={15} weight="semibold" color={colors.onPanel}>
            {when}
          </AppText>
        </View>
        <View style={styles.focusBody}>
          <AppText size={22} weight="bold" color={colors.onPanel} numberOfLines={3} style={{ flex: 1 }}>
            {task.title}
          </AppText>
          {task.imageUrl && (
            <Image
              source={{ uri: cldThumb(task.imageUrl, 144) ?? undefined }}
              style={styles.focusImage}
              accessibilityLabel="Task image"
            />
          )}
        </View>
        <AppText size={15} color={colors.onPanelMuted} style={{ marginTop: 2, marginBottom: 16 }}>
          {describeTask(task)}
        </AppText>
      </Pressable>
      <View style={styles.focusFoot}>
        <FocusButton title="Mark done" label={`Mark ${task.title} complete`} onPress={onDone} />
        <Pressable
          onPress={() => router.push(tasksHref('today'))}
          accessibilityRole="link"
          accessibilityLabel="See today's tasks"
          style={({ pressed }) => [styles.focusLink, pressed && styles.pressed]}
        >
          <AppText size={15} weight="semibold" color={colors.onPanel}>
            {open === 1 ? 'Last one today' : `${open} to go`}
          </AppText>
          <Feather name="chevron-right" size={18} color={colors.onPanel} />
        </Pressable>
      </View>
    </View>
  );
}

const DAY_ICONS: Record<DayAction, keyof typeof Feather.glyphMap> = {
  overdue: 'rotate-ccw',
  upcoming: 'arrow-right',
  plan: 'plus',
  add: 'plus',
};

/** Takes the focus spot when nothing is left for today: what got done, what's next, and a way there. */
function DayCard({ tasks }: { tasks: Task[] }) {
  const { colors } = useTheme();
  const now = useNow();
  const day = useMemo(() => summarizeDay(tasks, now), [tasks, now]);
  return (
    <View style={[styles.focus, { backgroundColor: colors.panel }]}>
      <AppText size={22} weight="bold" color={colors.onPanel}>
        {day.title}
      </AppText>
      <View style={styles.dayLines}>
        {day.finished && (
          <AppText size={15} color={colors.onPanelMuted} numberOfLines={2}>
            {day.finished}
          </AppText>
        )}
        <AppText size={15} weight="semibold" color={colors.onPanel} numberOfLines={2}>
          {day.next}
        </AppText>
      </View>
      <FocusButton
        title={day.actionLabel}
        icon={DAY_ICONS[day.action]}
        onPress={() => router.push(dayActionHref(day.action, now))}
      />
    </View>
  );
}

function FocusButton({
  title,
  label,
  icon,
  onPress,
}: {
  title: string;
  label?: string;
  icon?: keyof typeof Feather.glyphMap;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      hitSlop={6}
      style={({ pressed }) => [styles.focusButton, { backgroundColor: colors.onPanel, opacity: pressed ? 0.85 : 1 }]}
    >
      {icon ? <Feather name={icon} size={17} color={colors.panel} /> : <Tick size={14} color={colors.panel} />}
      <AppText size={15} weight="semibold" color="#FFFFFF" maxFontSizeMultiplier={1.2}>
        {title}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  bell: { width: 44, height: 44, marginHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 9, right: 10, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  headline: { marginBottom: 14, letterSpacing: -1 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 28, marginTop: -4, marginBottom: 12 },
  focus: { borderRadius: 22, padding: 18 },
  focusTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  focusBody: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginTop: 10 },
  focusFoot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  focusLink: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  dayLines: { gap: 2, marginTop: 4, marginBottom: 14 },
  focusImage: { width: 56, height: 56, borderRadius: 12 },
  focusButton: {
    alignSelf: 'flex-start',
    minHeight: 42,
    paddingLeft: 14,
    paddingRight: 18,
    borderRadius: 21,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  composer: { marginTop: 14 },
  review: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, columnGap: 16 },
  section: { marginTop: 24 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  more: { minHeight: 44, justifyContent: 'center' },
  shortcuts: { flexDirection: 'row' },
  shortcut: { flex: 1, minHeight: 48, paddingVertical: 4 },
  totals: { flexDirection: 'row', marginTop: 2 },
});
