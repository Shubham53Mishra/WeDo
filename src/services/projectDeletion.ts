import {
  deleteDoc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  query,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { ownCollection, ownDoc } from './collections';
import { deleteImageQuietly } from './images';

const PAGE = 200;
const AT_ONCE = 20;
const RETRY_DELAYS = [2000, 4000, 8000, 16000, 30000];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Retries a request after 2, 4, 8, 16 and 30 seconds before giving up. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= RETRY_DELAYS.length || (e as { code?: string })?.code === 'permission-denied') throw e;
      await wait(RETRY_DELAYS[i]);
    }
  }
}

/** Pages through a project's records from the server (never the phone's cache) until none are left. */
async function sweep(
  uid: string,
  col: 'projectUpdates' | 'tasks' | 'projectHistory',
  projectId: string,
  act: (d: QueryDocumentSnapshot) => Promise<unknown>,
) {
  let done = 0;
  for (;;) {
    const snap = await withRetry(() =>
      getDocsFromServer(query(ownCollection(uid, col), where('projectId', '==', projectId), limit(PAGE))),
    );
    if (snap.empty) return done;
    for (let i = 0; i < snap.docs.length; i += AT_ONCE) {
      await Promise.all(snap.docs.slice(i, i + AT_ONCE).map((d) => withRetry(() => act(d))));
    }
    done += snap.size;
  }
}

export class DeletionNotFinished extends Error {
  constructor() {
    super('Deletion not finished. Check your connection and try again.');
  }
}

/**
 * Finishes deleting a project that is in the "deleting" state: updates, then tasks, then history,
 * repeated until the server returns nothing, and only then turns the project into a blank marker.
 * Safe to run again at any point, and from two devices at once.
 */
export async function finishProjectDeletion(uid: string, projectId: string) {
  const ref = ownDoc(uid, 'projects', projectId);
  const snap = await withRetry(() => getDocFromServer(ref));
  if (!snap.exists() || snap.data().state !== 'deleting') return;
  const deleteTasks = snap.data().deleteTasks === true;
  for (let pass = 0; ; pass++) {
    const found =
      (await sweep(uid, 'projectUpdates', projectId, (d) => deleteDoc(d.ref))) +
      (await sweep(uid, 'tasks', projectId, async (d) => {
        if (!deleteTasks) return updateDoc(d.ref, { projectId: null }); // an archived project's tasks are kept
        await deleteDoc(d.ref);
        deleteImageQuietly(d.data().imagePublicId);
      })) +
      (await sweep(uid, 'projectHistory', projectId, (d) => deleteDoc(d.ref)));
    if (!found) break;
    if (pass >= 20) throw new DeletionNotFinished();
  }
  const now = await withRetry(() => getDocFromServer(ref));
  if (now.exists() && now.data().state === 'deleting') {
    await withRetry(() => updateDoc(ref, { state: 'erased', name: '', description: '', startAt: null, dueAt: null }));
  }
}

/** After "Keep the work", the archived project's tasks become ordinary tasks again, progress unchanged. */
export const unlinkArchivedTasks = (uid: string, projectId: string) =>
  sweep(uid, 'tasks', projectId, (d) => updateDoc(d.ref, { projectId: null }));
