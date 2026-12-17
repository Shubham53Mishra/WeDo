import { useEffect } from 'react';
import { Alert } from 'react-native';
import { useData } from '@/context/DataContext';
import { finishProjectDeletion, unlinkArchivedTasks } from '@/services/projectDeletion';
import { finishMove } from '@/services/projectTasks';

/** Jobs already started in this session, shared by every screen that uses the hook. */
const started = new Set<string>();

/**
 * Finishes work that was interrupted, once per session: a project deletion that was started,
 * unlinking an archived project's tasks, and the second step of a task move.
 * Failures are left for the next time the app opens; nothing here deletes data the user didn't confirm.
 */
export function useProjectUpkeep(uid: string) {
  const { projects, projectTasks, moves, loading } = useData();

  useEffect(() => {
    if (loading.projects || loading.tasks) return;
    const once = (name: string, job: () => Promise<unknown>) => {
      const key = `${uid}/${name}`;
      if (started.has(key)) return;
      started.add(key);
      job().catch(() => started.delete(key));
    };
    for (const p of projects) {
      if (p.state === 'deleting') once(`delete-${p.id}`, () => finishProjectDeletion(uid, p.id));
      if (p.state === 'archived' && projectTasks.some((t) => t.projectId === p.id)) {
        once(`unlink-${p.id}`, () => unlinkArchivedTasks(uid, p.id));
      }
    }
    for (const m of moves) {
      once(`move-${m.taskId}-${m.moveTo}`, async () => {
        if ((await finishMove(uid, m.taskId, m.moveTo)) === 'stayed') {
          Alert.alert(
            'Task not moved',
            `"${m.title}" couldn't join its new project, because that project was deleted. It's an ordinary task now.`,
          );
        }
      });
    }
  }, [uid, projects, projectTasks, moves, loading.projects, loading.tasks]);
}
