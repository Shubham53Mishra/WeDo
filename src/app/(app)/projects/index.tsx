import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ProjectForm } from '@/components/projects/ProjectForm';
import { ProjectRow } from '@/components/projects/ProjectRow';
import { AppText } from '@/components/ui/AppText';
import { FilterTabs } from '@/components/ui/Chips';
import { Header, IconButton } from '@/components/ui/Header';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useNow } from '@/hooks/useNow';
import { useProjectUpkeep } from '@/hooks/useProjectUpkeep';
import { createProject } from '@/services/projects';
import type { ProjectStatus } from '@/types';
import { DAY_MS } from '@/utils/date';
import { liveProjects, STATUS_OPTIONS, statusLabel, tasksOf } from '@/utils/projects';

export default function Projects() {
  const { colors } = useTheme();
  const { uid } = useUser();
  const { projects, projectTasks, loading, error } = useData();
  const now = useNow();
  useProjectUpkeep(uid);
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [view, setView] = useState<'live' | 'deleted'>('live');
  // Home's "Create your first project" opens this screen with the create sheet already up.
  const { create } = useLocalSearchParams<{ create?: string }>();
  const [creating, setCreating] = useState(create === '1');

  const live = useMemo(() => liveProjects(projects), [projects]);
  const deleted = useMemo(
    () => projects.filter((p) => p.state === 'archived' || p.state === 'deleting').sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0)),
    [projects],
  );
  const shown = live.filter((p) => p.status === status);
  const active = live.filter((p) => p.status === 'active');
  const dueSoon = active.filter((p) => p.dueAt != null && p.dueAt >= now - DAY_MS && p.dueAt <= now + 7 * DAY_MS).length;
  const subtitle =
    view === 'deleted'
      ? 'Read only. Their tasks are back in Tasks.'
      : `${active.length} active${dueSoon ? `, ${dueSoon} due this week` : ''}`;
  const [featured, ...rest] = shown;

  return (
    <Screen>
      <Header
        title={view === 'deleted' ? 'From deleted projects' : 'Projects'}
        subtitle={loading.projects ? undefined : subtitle}
        back
        right={view === 'live' ? <IconButton icon="plus" label="New project" onPress={() => setCreating(true)} /> : undefined}
      />
      <ErrorBanner message={error} />
      {loading.projects || loading.tasks ? (
        <LoadingView label="Loading projects…" />
      ) : view === 'deleted' ? (
        <>
          {deleted.map((p) => (
            <ProjectRow key={p.id} project={p} tasks={tasksOf(projectTasks, p.id)} now={now} />
          ))}
          {deleted.length === 0 && <EmptyState icon="archive" title="Nothing here" />}
          <Pressable onPress={() => setView('live')} style={styles.link} accessibilityRole="button">
            <AppText size={15} weight="semibold" tone="primary">
              Back to projects
            </AppText>
          </Pressable>
        </>
      ) : (
        <>
          <FilterTabs options={STATUS_OPTIONS} value={status} onChange={setStatus} scroll />
          <View style={{ height: 16 }} />
          {live.length === 0 ? (
            <EmptyState
              icon="briefcase"
              title="Start a project"
              message="Group tasks, track progress and keep a journal of updates."
              actionLabel="New project"
              onAction={() => setCreating(true)}
            />
          ) : shown.length === 0 ? (
            <EmptyState icon="briefcase" title={`No ${statusLabel(status).toLowerCase()} projects`} />
          ) : (
            <>
              <ProjectRow project={featured} tasks={tasksOf(projectTasks, featured.id)} now={now} featured />
              {rest.map((p) => (
                <ProjectRow key={p.id} project={p} tasks={tasksOf(projectTasks, p.id)} now={now} />
              ))}
            </>
          )}
          {deleted.length > 0 && (
            <Pressable
              onPress={() => setView('deleted')}
              style={[styles.deleted, { borderTopColor: colors.border }]}
              accessibilityRole="button"
            >
              <AppText size={16} weight="medium" style={{ flex: 1 }}>
                From deleted projects ({deleted.length})
              </AppText>
              <Feather name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>
          )}
        </>
      )}
      {creating && (
        <ProjectForm
          visible
          onClose={() => setCreating(false)}
          onSave={async (input) => {
            const id = await createProject(uid, input);
            router.push({ pathname: '/projects/[id]', params: { id } });
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, justifyContent: 'center', marginTop: 12 },
  deleted: { flexDirection: 'row', alignItems: 'center', minHeight: 56, marginTop: 24, borderTopWidth: StyleSheet.hairlineWidth },
});
