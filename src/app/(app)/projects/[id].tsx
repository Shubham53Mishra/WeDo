import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { DeleteProjectSheet } from '@/components/projects/DeleteProjectSheet';
import { HistoryTab } from '@/components/projects/HistoryTab';
import { ProjectForm } from '@/components/projects/ProjectForm';
import { UpdatesTab } from '@/components/projects/UpdatesTab';
import { WorkBar } from '@/components/projects/WorkBar';
import { WorkTab } from '@/components/projects/WorkTab';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FilterTabs } from '@/components/ui/Chips';
import { Header, IconButton } from '@/components/ui/Header';
import { Sheet } from '@/components/ui/Sheet';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useNow } from '@/hooks/useNow';
import { useProjectUpkeep } from '@/hooks/useProjectUpkeep';
import { finishProjectDeletion } from '@/services/projectDeletion';
import { editProject } from '@/services/projects';
import { authErrorMessage } from '@/services/users';
import type { Project, ProjectStatus } from '@/types';
import { formatShortDate } from '@/utils/date';
import {
  dateRange,
  deadlineLabel,
  nextDeadline,
  projectProgress,
  STATUS_OPTIONS,
  statusLabel,
  tasksOf,
  timeUsed,
  workSummary,
} from '@/utils/projects';

type Tab = 'work' | 'updates' | 'history';

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useUser();
  const { projects, projectTasks, loading } = useData();
  useProjectUpkeep(uid);
  if (loading.projects || loading.tasks) return <LoadingView fill />;
  const project = projects.find((p) => p.id === id);
  if (!project) {
    return (
      <Screen>
        <Header title="Project" back />
        <EmptyState icon="alert-circle" title="Project not found" message="It may have been deleted." />
      </Screen>
    );
  }
  return <ProjectDetails key={project.id} uid={uid} project={project} tasks={tasksOf(projectTasks, project.id)} />;
}

function ProjectDetails({ uid, project, tasks }: { uid: string; project: Project; tasks: ReturnType<typeof tasksOf> }) {
  const { colors } = useTheme();
  const now = useNow();
  const live = project.state === 'live';
  const [tab, setTab] = useState<Tab>(live ? 'work' : 'updates');
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  const pct = projectProgress(tasks);
  const next = useMemo(() => nextDeadline(tasks), [tasks]);
  const deadline = deadlineLabel(project.dueAt, now);
  const range = dateRange(project);
  const time = timeUsed(project, now);
  const tabs: { key: Tab; label: string }[] = [
    ...(live ? [{ key: 'work' as const, label: 'Work' }] : []),
    { key: 'updates', label: 'Updates' },
    { key: 'history', label: 'History' },
  ];

  const setStatus = (s: ProjectStatus) => {
    setStatusOpen(false);
    editProject(uid, project, { status: s }).catch((e) => setError(authErrorMessage(e)));
  };

  const more = () =>
    Alert.alert(project.name, undefined, [
      { text: 'Edit project', onPress: () => setEditing(true) },
      { text: 'Delete project', style: 'destructive', onPress: () => setDeleting(true) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const finish = async () => {
    setFinishing(true);
    setError(null);
    try {
      await finishProjectDeletion(uid, project.id);
      router.back();
    } catch (e) {
      setError(e instanceof Error && !('code' in e) ? e.message : authErrorMessage(e));
    } finally {
      setFinishing(false);
    }
  };

  return (
    <Screen>
      <Header
        title={project.name}
        back
        right={
          live ? (
            <View style={{ flexDirection: 'row' }}>
              <IconButton icon="edit-2" label="Edit project" onPress={() => setEditing(true)} />
              <IconButton icon="more-horizontal" label="More actions" onPress={more} />
            </View>
          ) : undefined
        }
      />
      <ErrorBanner message={error} />

      <View style={styles.meta}>
        {live ? (
          <Pressable
            onPress={() => setStatusOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Status: ${statusLabel(project.status)}. Change`}
            style={({ pressed }) => [styles.status, { backgroundColor: colors.surfaceAlt }, pressed && { opacity: 0.7 }]}
          >
            <AppText size={15} weight="semibold">
              {statusLabel(project.status)}
            </AppText>
            <Feather name="chevron-down" size={16} color={colors.text} />
          </Pressable>
        ) : (
          <AppText size={15} weight="semibold" tone="secondary">
            {project.state === 'archived'
              ? `Deleted${project.deletedAt ? ` ${formatShortDate(project.deletedAt)}` : ''}, work kept`
              : 'Being deleted'}
          </AppText>
        )}
        {!!range && (
          <AppText size={15} tone="secondary">
            {range}
          </AppText>
        )}
      </View>
      {!!project.description && (
        <AppText size={16} tone="secondary" style={{ marginBottom: 16 }}>
          {project.description}
        </AppText>
      )}

      {live ? (
        <View style={[styles.panel, { backgroundColor: colors.panel }]}>
          <View style={styles.panelTop}>
            <AppText size={34} weight="bold" color={colors.onPanel}>
              {pct == null ? 'No tasks yet' : `${pct}%`}
            </AppText>
            {!!deadline && (
              <AppText size={15} weight="semibold" color={colors.onPanel}>
                {deadline}
              </AppText>
            )}
          </View>
          <AppText size={14} weight="semibold" color={colors.onPanelMuted} style={styles.label}>
            Work
          </AppText>
          <WorkBar tasks={tasks} onPanel time={time} />
          {time != null && (
            <AppText size={13} color={colors.onPanelMuted} style={{ marginTop: 4 }}>
              {Math.round(time * 100)}% of the time used
            </AppText>
          )}
          <AppText size={15} color={colors.onPanel} style={{ marginTop: 12 }}>
            {workSummary(tasks, now)}
          </AppText>
        </View>
      ) : (
        project.state === 'deleting' && (
          <View style={{ marginBottom: 16 }}>
            <AppText size={15} tone="secondary" style={{ marginBottom: 12 }}>
              {"Deletion didn't finish. It continues when you're online."}
            </AppText>
            <Button title="Finish deleting" variant="danger" onPress={finish} loading={finishing} />
          </View>
        )
      )}

      {live && next && (
        <Pressable
          onPress={() => router.push({ pathname: '/projects/task/[id]', params: { id: next.id } })}
          accessibilityRole="button"
          style={styles.next}
        >
          <AppText size={15} tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
            Next deadline:{' '}
            <AppText size={15} weight="semibold">
              {next.title}
            </AppText>
          </AppText>
          <AppText size={15} tone="secondary">
            {deadlineLabel(next.dueAt, now)}
          </AppText>
        </Pressable>
      )}

      <View style={{ marginTop: 16, marginBottom: 12 }}>
        <FilterTabs options={tabs} value={tab} onChange={setTab} />
      </View>
      {tab === 'work' && live && <WorkTab uid={uid} project={project} tasks={tasks} now={now} />}
      {tab === 'updates' && <UpdatesTab uid={uid} project={project} tasks={tasks} />}
      {tab === 'history' && <HistoryTab uid={uid} project={project} />}

      {project.state === 'archived' && (
        <Button title="Delete permanently" variant="danger" icon="trash-2" onPress={() => setDeleting(true)} style={{ marginTop: 32 }} />
      )}

      {editing && (
        <ProjectForm
          visible
          project={project}
          onClose={() => setEditing(false)}
          onSave={(input) => editProject(uid, project, input)}
          onDelete={() => {
            setEditing(false);
            setDeleting(true);
          }}
        />
      )}
      {deleting && (
        <DeleteProjectSheet
          visible
          uid={uid}
          project={project}
          taskCount={tasks.length}
          onClose={() => setDeleting(false)}
          onDone={() => {
            setDeleting(false);
            router.back();
          }}
        />
      )}
      <Sheet visible={statusOpen} title="Status" onClose={() => setStatusOpen(false)}>
        {STATUS_OPTIONS.map((o) => (
          <Pressable
            key={o.key}
            onPress={() => setStatus(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: o.key === project.status }}
            style={styles.option}
          >
            <AppText size={17} weight="medium" style={{ flex: 1 }}>
              {o.label}
            </AppText>
            {o.key === project.status && <Feather name="check" size={20} color={colors.text} />}
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: -12, marginBottom: 16 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 14 },
  panel: { borderRadius: 22, padding: 18 },
  panelTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  label: { marginTop: 12, marginBottom: 8 },
  next: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, marginTop: 8 },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
});
