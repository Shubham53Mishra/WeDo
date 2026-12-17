import { useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { ErrorBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { archiveProject, startProjectDeletion } from '@/services/projects';
import { finishProjectDeletion, unlinkArchivedTasks } from '@/services/projectDeletion';
import { authErrorMessage } from '@/services/users';
import type { Project } from '@/types';

/**
 * Live project: "Keep the work" (tasks return to Calendar and Tasks, updates and history stay readable)
 * or "Delete everything". Archived project: "Delete permanently", which keeps its leftover tasks.
 * Permanent deletion needs the project's name typed exactly.
 */
export function DeleteProjectSheet({
  visible,
  uid,
  project,
  taskCount,
  onClose,
  onDone,
}: {
  visible: boolean;
  uid: string;
  project: Project;
  taskCount: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<'choose' | 'everything'>(project.state === 'live' ? 'choose' : 'everything');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState<'keep' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const live = project.state === 'live';
  const tasks = `${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}`;

  const run = async (kind: 'keep' | 'delete', job: () => Promise<unknown>) => {
    setBusy(kind);
    setError(null);
    try {
      await job();
      onDone();
    } catch (e) {
      setError(e instanceof Error && !('code' in e) ? e.message : authErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const keep = () =>
    run('keep', async () => {
      await archiveProject(uid, project);
      await unlinkArchivedTasks(uid, project.id);
    });

  const everything = () =>
    run('delete', async () => {
      await startProjectDeletion(uid, project);
      await finishProjectDeletion(uid, project.id);
    });

  return (
    <Sheet visible={visible} title={live ? 'Delete project' : 'Delete permanently'} onClose={onClose}>
      <ErrorBanner message={error} />
      {mode === 'choose' ? (
        <>
          <AppText size={17} weight="semibold">
            Keep the work
          </AppText>
          <AppText size={15} tone="secondary" style={{ marginTop: 4, marginBottom: 12 }}>
            {taskCount
              ? `Its ${tasks} go back to Tasks and Calendar, with their progress. Updates and history stay readable under "From deleted projects".`
              : 'Updates and history stay readable under "From deleted projects".'}
          </AppText>
          <Button title="Keep the work" variant="soft" onPress={keep} loading={busy === 'keep'} disabled={!!busy} />
          <View style={{ height: 32 }} />
          <AppText size={17} weight="semibold">
            Delete everything
          </AppText>
          <AppText size={15} tone="secondary" style={{ marginTop: 4, marginBottom: 12 }}>
            {`The project${taskCount ? `, its ${tasks}` : ''}, updates and history are removed for good.`}
          </AppText>
          <Button title="Delete everything" variant="danger" onPress={() => setMode('everything')} disabled={!!busy} />
        </>
      ) : (
        <>
          <AppText size={15} tone="secondary" style={{ marginBottom: 16 }}>
            {live
              ? `This removes "${project.name}"${taskCount ? `, its ${tasks}` : ''}, its updates and history for good. You need to be online.`
              : `This removes the updates and history of "${project.name}" for good.${taskCount ? ` Its ${tasks} are kept as ordinary tasks.` : ''} You need to be online.`}
          </AppText>
          <TextField
            label={`Type "${project.name}" to confirm`}
            value={typed}
            onChangeText={setTyped}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Button
            title="Delete for good"
            variant="danger"
            icon="trash-2"
            onPress={everything}
            loading={busy === 'delete'}
            disabled={typed !== project.name || !!busy}
          />
        </>
      )}
    </Sheet>
  );
}
