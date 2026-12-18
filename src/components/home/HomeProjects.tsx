import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { WorkBar } from '@/components/projects/WorkBar';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/context/ThemeContext';
import type { Palette } from '@/theme/colors';
import { radius, spacing } from '@/theme/typography';
import type { Project, ProjectTask } from '@/types';
import { currentProjects, HOME_PROJECTS, projectProgress, taskTally, tasksOf } from '@/utils/projects';

const openProject = (p: Project) => router.push({ pathname: '/projects/[id]', params: { id: p.id } });

/** Soft depth in light mode; dark mode relies on the hairline border, where shadows don't show. */
const cardStyle = (colors: Palette) => [
  styles.card,
  { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.primary },
];

/**
 * Home's Projects section: up to three current projects as cards, an empty state that starts the
 * first project, and a placeholder of the same height while projects load, so nothing jumps.
 */
export function HomeProjects({
  projects,
  projectTasks,
  loading,
}: {
  projects: Project[];
  projectTasks: ProjectTask[];
  loading: boolean;
}) {
  const { colors } = useTheme();
  const current = useMemo(() => currentProjects(projects).slice(0, HOME_PROJECTS), [projects]);

  return (
    <View>
      <View style={styles.heading}>
        <AppText size={18} weight="bold" accessibilityRole="header">
          Projects
        </AppText>
        <Pressable
          onPress={() => router.push('/projects')}
          accessibilityRole="link"
          accessibilityHint="Opens all projects"
          hitSlop={8}
          style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}
        >
          <AppText size={15} weight="semibold" tone="primary">
            See all
          </AppText>
        </Pressable>
      </View>

      {loading ? (
        <View
          style={[cardStyle(colors), styles.placeholder, { backgroundColor: colors.surfaceAlt }]}
          accessible
          accessibilityLabel="Loading projects"
        />
      ) : current.length === 0 ? (
        <View style={[cardStyle(colors), styles.empty]}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.panelSoft }]}>
            <Feather name="briefcase" size={20} color={colors.primary} />
          </View>
          <AppText size={17} weight="semibold" style={{ marginTop: 12 }}>
            No active projects
          </AppText>
          <AppText size={15} tone="secondary" style={{ marginTop: 4, textAlign: 'center' }}>
            Group tasks and track progress in one place.
          </AppText>
          <Pressable
            onPress={() => router.push({ pathname: '/projects', params: { create: '1' } })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cta, { backgroundColor: colors.ink }, pressed && styles.pressed]}
          >
            <Feather name="plus" size={17} color={colors.onInk} />
            <AppText size={15} weight="semibold" color={colors.onInk} maxFontSizeMultiplier={1.2}>
              Create your first project
            </AppText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.list}>
          {current.map((p) => (
            <ProjectCard key={p.id} project={p} tasks={tasksOf(projectTasks, p.id)} />
          ))}
        </View>
      )}
    </View>
  );
}

function ProjectCard({ project, tasks }: { project: Project; tasks: ProjectTask[] }) {
  const { colors } = useTheme();
  const pct = projectProgress(tasks);
  const { done, total } = taskTally(tasks);
  const count = total === 0 ? 'No tasks yet' : `${done}/${total} ${total === 1 ? 'task' : 'tasks'}`;
  return (
    <Pressable
      onPress={() => openProject(project)}
      accessibilityRole="button"
      accessibilityLabel={`${project.name}, ${pct == null ? 'no tasks yet' : `${pct}%, ${done} of ${total} tasks done`}`}
      accessibilityHint="Opens the project"
      style={({ pressed }) => [cardStyle(colors), pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <AppText size={17} weight="semibold" numberOfLines={1} style={{ flex: 1 }}>
          {project.name}
        </AppText>
        <Feather name="chevron-right" size={18} color={colors.textMuted} />
      </View>
      <View style={styles.bar}>
        <WorkBar tasks={tasks} height={6} />
      </View>
      <View style={styles.meta}>
        <AppText size={14} weight="semibold">
          {pct == null ? '0%' : `${pct}%`}
        </AppText>
        <AppText size={14} tone="secondary" numberOfLines={1}>
          {count}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xs },
  seeAll: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  list: { gap: spacing.xl },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    minHeight: 48,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  placeholder: { height: 104, borderWidth: 0, elevation: 0, shadowOpacity: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bar: { marginTop: spacing.lg },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.lg, marginTop: spacing.md },
  empty: { alignItems: 'center', paddingVertical: 24 },
  emptyIcon: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  cta: {
    marginTop: 16,
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
