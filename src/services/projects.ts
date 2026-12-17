import { doc, getDoc, serverTimestamp, type DocumentData } from 'firebase/firestore';
import type { Project, ProjectStatus, ProjectUpdate } from '@/types';
import { ownCollection, ownDoc } from './collections';
import { changedFields, record } from './projectHistory';

const num = (v: unknown) => (typeof v === 'number' ? v : null);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
/** Firestore timestamps (or pending server times) as epoch ms. */
export const millis = (v: unknown) =>
  v && typeof (v as { toMillis?: unknown }).toMillis === 'function' ? (v as { toMillis: () => number }).toMillis() : num(v);

const STATUSES: ProjectStatus[] = ['planning', 'active', 'on_hold', 'completed'];

export const mapProject = (id: string, d: DocumentData): Project => ({
  id,
  name: str(d.name),
  description: str(d.description),
  status: STATUSES.includes(d.status) ? d.status : 'active',
  startAt: num(d.startAt),
  dueAt: num(d.dueAt),
  color: str(d.color, 'primary'),
  createdAt: num(d.createdAt) ?? 0,
  completedAt: num(d.completedAt),
  state: ['live', 'archived', 'deleting', 'erased'].includes(d.state) ? d.state : 'live',
  deletedAt: millis(d.deletedAt),
  deleteTasks: typeof d.deleteTasks === 'boolean' ? d.deleteTasks : null,
  historyId: str(d.historyId),
});

export type ProjectInput = Pick<Project, 'name' | 'description' | 'status' | 'startAt' | 'dueAt' | 'color'>;

const entryFor = (p: { id: string; name: string }) =>
  ({ projectId: p.id, itemType: 'project', itemId: p.id, title: p.name }) as const;

export async function createProject(uid: string, input: ProjectInput) {
  const ref = doc(ownCollection(uid, 'projects'));
  const name = input.name.trim();
  await record(uid, { ...entryFor({ id: ref.id, name }), kind: 'created', to: input.status }, (b, h) =>
    b.set(ref, {
      ...input,
      name,
      description: input.description.trim(),
      completedAt: input.status === 'completed' ? Date.now() : null,
      createdAt: Date.now(),
      state: 'live',
      deletedAt: null,
      deleteTasks: null,
      historyId: h,
    }),
  );
  return ref.id;
}

/** Saves only what changed, with a "status" entry when the status changed and "edited" otherwise. */
export async function editProject(uid: string, p: Project, input: Partial<ProjectInput>) {
  const ref = ownDoc(uid, 'projects', p.id);
  const stored = (await getDoc(ref)).data() ?? {};
  const next: Record<string, unknown> = { ...input };
  if (typeof input.name === 'string') next.name = input.name.trim();
  if (typeof input.description === 'string') next.description = input.description.trim();
  if (input.status && input.status !== stored.status) {
    next.completedAt = input.status === 'completed' ? Date.now() : null;
  }
  const changes = changedFields(stored, next);
  const fields = Object.keys(changes);
  if (!fields.length) return;
  const status = 'status' in changes;
  await record(
    uid,
    {
      ...entryFor({ id: p.id, name: str(next.name, str(stored.name)) }),
      kind: status ? 'status' : 'edited',
      fields,
      from: status ? stored.status : null,
      to: status ? (changes.status as string) : null,
    },
    (b, h) => b.update(ref, { ...changes, historyId: h }),
  );
}

/** "Keep the work": the project becomes read only. Its tasks are unlinked afterwards (see projectDeletion). */
export const archiveProject = (uid: string, p: Project) =>
  record(uid, { ...entryFor(p), kind: 'archived', fields: ['state', 'deletedAt'] }, (b, h) =>
    b.update(ownDoc(uid, 'projects', p.id), { state: 'archived', deletedAt: serverTimestamp(), historyId: h }),
  );

/** Starts permanent deletion. A live project's tasks go with it; an archived project's leftover tasks are kept. */
export const startProjectDeletion = (uid: string, p: Project) =>
  p.state === 'live'
    ? record(uid, { ...entryFor(p), kind: 'deleting', fields: ['state', 'deletedAt', 'deleteTasks'] }, (b, h) =>
        b.update(ownDoc(uid, 'projects', p.id), {
          state: 'deleting',
          deletedAt: serverTimestamp(),
          deleteTasks: true,
          historyId: h,
        }),
      )
    : record(uid, { ...entryFor(p), kind: 'deleting', fields: ['state', 'deleteTasks'] }, (b, h) =>
        b.update(ownDoc(uid, 'projects', p.id), { state: 'deleting', deleteTasks: false, historyId: h }),
      );

/* --------------------------------- Updates -------------------------------- */

export const mapUpdate = (id: string, d: DocumentData): ProjectUpdate => ({
  id,
  projectId: str(d.projectId),
  worked: str(d.worked),
  tasks: Array.isArray(d.tasks) ? d.tasks.filter((t: unknown): t is string => typeof t === 'string') : [],
  blockers: str(d.blockers),
  next: str(d.next),
  createdAt: num(d.createdAt) ?? 0,
  historyId: str(d.historyId),
});

export type UpdateInput = Pick<ProjectUpdate, 'worked' | 'tasks' | 'blockers' | 'next'>;

/** The rules' limits: 20 task titles, 4,000 characters in all. */
export const MAX_UPDATE_TASKS = 20;

const clean = (u: Partial<UpdateInput>) => ({
  ...(u.worked !== undefined && { worked: u.worked.trim() }),
  ...(u.tasks !== undefined && { tasks: u.tasks.slice(0, MAX_UPDATE_TASKS).map((t) => t.slice(0, 200)) }),
  ...(u.blockers !== undefined && { blockers: u.blockers.trim() }),
  ...(u.next !== undefined && { next: u.next.trim() }),
});

export async function postUpdate(uid: string, projectId: string, input: UpdateInput) {
  const ref = doc(ownCollection(uid, 'projectUpdates'));
  await record(uid, { projectId, itemType: 'update', itemId: ref.id, kind: 'added' }, (b, h) =>
    b.set(ref, { ...clean(input), projectId, createdAt: Date.now(), historyId: h }),
  );
}

export async function editUpdate(uid: string, u: ProjectUpdate, input: Partial<UpdateInput>) {
  const ref = ownDoc(uid, 'projectUpdates', u.id);
  const stored = (await getDoc(ref)).data() ?? {};
  const changes = changedFields(stored, clean(input));
  const fields = Object.keys(changes);
  if (!fields.length) return;
  await record(uid, { projectId: u.projectId, itemType: 'update', itemId: u.id, kind: 'edited', fields }, (b, h) =>
    b.update(ref, { ...changes, historyId: h }),
  );
}

export const deleteUpdate = (uid: string, u: ProjectUpdate) =>
  record(uid, { id: `${u.id}_deleted`, projectId: u.projectId, itemType: 'update', itemId: u.id, kind: 'deleted' }, (b) =>
    b.delete(ownDoc(uid, 'projectUpdates', u.id)),
  );
