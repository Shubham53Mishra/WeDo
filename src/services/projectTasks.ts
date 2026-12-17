import { deleteDoc, doc, getDoc, getDocFromServer, updateDoc, type DocumentData } from 'firebase/firestore';
import type { PendingMove, ProjectTask, Task } from '@/types';
import { ownCollection, ownDoc } from './collections';
import { mapTask, type TaskInput } from './data';
import { deleteImageQuietly } from './images';
import { changedFields, record } from './projectHistory';

export const mapProjectTask = (id: string, d: DocumentData): ProjectTask => ({
  ...mapTask(id, d),
  projectId: String(d.projectId),
  progress: Number.isInteger(d.progress) ? Math.max(0, Math.min(100, d.progress)) : 0,
  historyId: typeof d.historyId === 'string' ? d.historyId : null,
});

/**
 * Splits the task documents: ordinary tasks (mapped exactly as before projects existed), project tasks,
 * and ordinary tasks still on their way to another project. Order is kept.
 */
export function splitTasks(items: { id: string; d: DocumentData }[]) {
  const tasks: Task[] = [];
  const projectTasks: ProjectTask[] = [];
  const moves: PendingMove[] = [];
  for (const { id, d } of items) {
    if (typeof d.projectId === 'string') {
      projectTasks.push(mapProjectTask(id, d));
    } else {
      tasks.push(mapTask(id, d));
      if (typeof d.moveTo === 'string') moves.push({ taskId: id, title: String(d.title ?? ''), moveTo: d.moveTo });
    }
  }
  return { tasks, projectTasks, moves };
}

export const isProjectTask = (t: Task): t is ProjectTask => typeof (t as Partial<ProjectTask>).projectId === 'string';

const entryFor = (projectId: string, id: string, title: string) =>
  ({ projectId, itemType: 'task', itemId: id, title }) as const;

const isLive = async (uid: string, projectId: string) => {
  const p = await getDoc(ownDoc(uid, 'projects', projectId));
  return p.exists() && p.data().state === 'live';
};

export async function createProjectTask(uid: string, projectId: string, input: TaskInput & { progress: number }) {
  const ref = doc(ownCollection(uid, 'tasks'));
  const title = input.title.trim();
  await record(uid, { ...entryFor(projectId, ref.id, title), kind: 'added' }, (b, h) =>
    b.set(ref, {
      ...input,
      title,
      description: input.description.trim(),
      completed: false,
      completedAt: null,
      createdAt: Date.now(),
      projectId,
      historyId: h,
    }),
  );
  return ref.id;
}

/** Saves the task's own details. Progress and completion have their own entries, so they're refused here. */
export async function editProjectTask(uid: string, t: ProjectTask, input: Partial<TaskInput>) {
  const ref = ownDoc(uid, 'tasks', t.id);
  const stored = (await getDoc(ref)).data() ?? {};
  const next: Record<string, unknown> = { ...input };
  if (typeof input.title === 'string') next.title = input.title.trim();
  if (typeof input.description === 'string') next.description = input.description.trim();
  const changes = changedFields(stored, next);
  const fields = Object.keys(changes);
  if (!fields.length) return;
  const title = typeof changes.title === 'string' ? changes.title : String(stored.title ?? t.title);
  await record(uid, { ...entryFor(t.projectId, t.id, title), kind: 'edited', fields }, (b, h) =>
    b.update(ref, { ...changes, historyId: h }),
  );
}

/** Ticking never changes progress, so reopening brings the old number back. */
export function setProjectTaskCompleted(uid: string, t: ProjectTask, completed: boolean) {
  if (t.completed === completed) return Promise.resolve();
  return record(
    uid,
    { ...entryFor(t.projectId, t.id, t.title), kind: completed ? 'completed' : 'reopened', fields: ['completed', 'completedAt'] },
    (b, h) => b.update(ownDoc(uid, 'tasks', t.id), { completed, completedAt: completed ? Date.now() : null, historyId: h }),
  );
}

export async function setProjectTaskProgress(uid: string, t: ProjectTask, to: number) {
  const value = Math.max(0, Math.min(100, Math.round(to)));
  const ref = ownDoc(uid, 'tasks', t.id);
  const stored = (await getDoc(ref)).data() ?? {};
  const from = Number.isInteger(stored.progress) ? (stored.progress as number) : 0;
  if (from === value) return;
  await record(uid, { ...entryFor(t.projectId, t.id, t.title), kind: 'progress', fields: ['progress'], from, to: value }, (b, h) =>
    b.update(ref, { progress: value, historyId: h }),
  );
}

export async function deleteProjectTask(uid: string, t: ProjectTask) {
  const ref = ownDoc(uid, 'tasks', t.id);
  if (await isLive(uid, t.projectId)) {
    await record(uid, { ...entryFor(t.projectId, t.id, t.title), id: `${t.id}_deleted`, kind: 'deleted' }, (b) => b.delete(ref));
  } else {
    await deleteDoc(ref); // the project is already archived or being deleted
  }
  deleteImageQuietly(t.imagePublicId);
}

/** An ordinary task joins a project. It leaves Calendar and Tasks while it's there. */
export async function joinProject(uid: string, task: Pick<Task, 'id' | 'title'>, projectId: string) {
  const ref = ownDoc(uid, 'tasks', task.id);
  const stored = (await getDoc(ref)).data() ?? {};
  await record(uid, { ...entryFor(projectId, task.id, String(stored.title ?? task.title)), kind: 'added' }, (b, h) =>
    b.update(ref, { projectId, ...('moveTo' in stored && { moveTo: null }), historyId: h }),
  );
}

/**
 * The task leaves its project and becomes an ordinary task again, with all its details and progress.
 * `moveTo` remembers where it's going, so an interrupted move can be finished later.
 */
export async function leaveProject(uid: string, t: ProjectTask, moveTo: string | null = null) {
  const ref = ownDoc(uid, 'tasks', t.id);
  const change = { projectId: null, ...(moveTo && { moveTo }) };
  if (await isLive(uid, t.projectId)) {
    await record(uid, { ...entryFor(t.projectId, t.id, t.title), kind: 'removed' }, (b, h) =>
      b.update(ref, { ...change, historyId: h }),
    );
  } else {
    await updateDoc(ref, change); // an archived project's "archived" entry already covers this
  }
}

export type MoveResult = 'moved' | 'stayed';

/** Step 2 of a move. If the destination is no longer live, the task stays an ordinary task. */
export async function finishMove(uid: string, taskId: string, moveTo: string): Promise<MoveResult> {
  const ref = ownDoc(uid, 'tasks', taskId);
  const stored = (await getDocFromServer(ref)).data();
  if (!stored || stored.projectId != null || stored.moveTo !== moveTo) return 'stayed';
  const target = await getDocFromServer(ownDoc(uid, 'projects', moveTo));
  if (!target.exists() || target.data().state !== 'live') {
    await updateDoc(ref, { moveTo: null }); // giving up changes only an ordinary task
    return 'stayed';
  }
  await joinProject(uid, { id: taskId, title: String(stored.title) }, moveTo);
  return 'moved';
}

/** Moving is always two recorded steps: leave the old project, then join the new one. */
export async function moveProjectTask(uid: string, t: ProjectTask, to: string) {
  if (to === t.projectId) return 'moved' as const;
  await leaveProject(uid, t, to);
  return finishMove(uid, t.id, to);
}
