import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/context/ThemeContext';
import { accentColor } from '@/theme/colors';
import type { Project, ProjectTask } from '@/types';
import { dateRange, deadlineLabel, nextDeadline, projectProgress, statusLabel } from '@/utils/projects';
import { WorkBar } from './WorkBar';

const open = (p: Project) => router.push({ pathname: '/projects/[id]', params: { id: p.id } });

/** A project in a list: name, progress and deadline, with its work bar. `featured` is the coral block. */
export function ProjectRow({
  project,
  tasks,
  now,
  featured,
  compact,
}: {
  project: Project;
  tasks: ProjectTask[];
  now: number;
  featured?: boolean;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const pct = projectProgress(tasks);
  const next = nextDeadline(tasks);
  const live = project.state === 'live';
  const deadline = live ? deadlineLabel(project.dueAt, now) : project.state === 'archived' ? 'Deleted, work kept' : 'Being deleted';
  const late = live && project.dueAt != null && (deadline ?? '').endsWith('late');
  const fg = featured ? colors.onPanel : colors.text;
  const muted = featured ? colors.onPanelMuted : colors.textSecondary;
  return (
    <Pressable
      onPress={() => open(project)}
      accessibilityRole="button"
      accessibilityLabel={`${project.name}, ${pct == null ? 'no tasks yet' : `${pct}%`}${deadline ? `, ${deadline}` : ''}`}
      style={({ pressed }) => [
        featured ? [styles.featured, { backgroundColor: colors.panel }] : styles.row,
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={styles.top}>
        {!featured && <View style={[styles.dot, { backgroundColor: accentColor(colors, project.color).solid }]} />}
        <AppText size={featured ? 20 : 17} weight={featured ? 'bold' : 'semibold'} color={fg} numberOfLines={2} style={{ flex: 1 }}>
          {project.name}
        </AppText>
        <AppText size={featured ? 15 : 14} weight="semibold" color={late && !featured ? colors.danger : fg}>
          {featured ? deadline : pct == null ? '' : `${pct}%`}
        </AppText>
      </View>
      <View style={{ marginTop: featured ? 12 : 8 }}>
        <WorkBar tasks={tasks} onPanel={featured} height={featured ? 8 : 6} />
      </View>
      {!compact && (
        <View style={styles.meta}>
          <AppText size={14} color={muted} numberOfLines={1} style={{ flex: 1 }}>
            {featured
              ? pct == null
                ? 'No tasks yet'
                : `${pct}%${next ? `   Next: ${next.title}` : ''}`
              : next
                ? `Next: ${next.title}`
                : pct == null
                  ? 'No tasks yet'
                  : statusLabel(project.status)}
          </AppText>
          {!featured && (
            <AppText size={14} color={late ? colors.danger : muted}>
              {deadline ?? dateRange(project) ?? ''}
            </AppText>
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 14, minHeight: 60 },
  featured: { borderRadius: 22, padding: 18, marginBottom: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
});
