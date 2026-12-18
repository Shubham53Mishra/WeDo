import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';

/**
 * The Firestore part of deleting an account, in the order the security rules expect:
 * lock the account, delete everything under it, then leave a blank "closed" marker.
 * The rules refuse deleting the profile itself, so a second signed-in device can never save again.
 * Takes the Firestore instance as an argument and imports nothing app-specific, so the
 * emulator tests run this exact file.
 */

/** Every sub-collection under users/{uid}. Projects go last: their state decides what else may be deleted. */
export const ACCOUNT_COLLECTIONS = [
  'projectUpdates',
  'tasks',
  'projectHistory',
  'events',
  'goals',
  'notes',
  'feedback',
  'devices',
  'projects',
] as const;

export type AccountState = 'missing' | 'open' | 'closing' | 'closed';

const profile = (db: Firestore, uid: string) => doc(db, 'users', uid);

/** Read from the server, never the phone's cache, so a stale copy can't skip a step. */
export async function accountState(db: Firestore, uid: string): Promise<AccountState> {
  const snap = await getDocFromServer(profile(db, uid));
  if (!snap.exists()) return 'missing';
  const d = snap.data();
  if ('closedAt' in d) return 'closed';
  return d.closingAt == null ? 'open' : 'closing';
}

/** Lifts the lock again, used when deletion fails before the account is closed. */
export async function unlockAccount(db: Firestore, uid: string) {
  if ((await accountState(db, uid)) === 'closing') {
    await updateDoc(profile(db, uid), { closingAt: null });
  }
}

/**
 * Deletes every record under the account, one record per request, 20 at a time.
 * Single deletes keep each request within the rules' lookup limits.
 * Repeats until the server returns nothing in any collection.
 */
export const deleteAccountData = (db: Firestore, uid: string) => sweep(db, uid, ACCOUNT_COLLECTIONS);

/** Today's deployed rules don't know the lock, so they get today's steps: delete everything, then the profile. */
const LEGACY_COLLECTIONS = ['tasks', 'events', 'goals', 'notes', 'feedback'] as const;

async function sweep(db: Firestore, uid: string, names: readonly string[]) {
  for (;;) {
    let found = 0;
    for (const name of names) {
      for (;;) {
        const snap = await getDocsFromServer(query(collection(db, 'users', uid, name), limit(200)));
        if (snap.empty) break;
        found += snap.size;
        for (let i = 0; i < snap.docs.length; i += 20) {
          await Promise.all(snap.docs.slice(i, i + 20).map((d) => deleteDoc(d.ref)));
        }
      }
    }
    if (!found) return;
  }
}

/**
 * The whole Firestore side of deleting an account, safe to run again after any failure.
 * deleteImages removes the account's Cloudinary images.
 */
export async function closeAccount(db: Firestore, uid: string, deleteImages: () => Promise<unknown>) {
  const state = await accountState(db, uid);
  if (state === 'closed') return;
  if (state === 'open') {
    try {
      await updateDoc(profile(db, uid), { closingAt: serverTimestamp() });
    } catch (e) {
      if ((e as { code?: string })?.code !== 'permission-denied') throw e;
      // Rules without the account lock: delete the way today's app does.
      await deleteImages();
      await sweep(db, uid, LEGACY_COLLECTIONS);
      await deleteDoc(profile(db, uid));
      return;
    }
  }
  try {
    await deleteImages();
    await deleteAccountData(db, uid);
    await deleteImages(); // again, for any image uploaded on another device just before the lock
  } catch (e) {
    // Not closed yet: lift the lock so the account keeps working, then report the error.
    await unlockAccount(db, uid).catch(() => undefined);
    throw e;
  }
  if (state !== 'missing') await closeProfile(db, uid);
}

/** Replaces the profile with the blank closed marker: no name, email or photo, only three times. */
export async function closeProfile(db: Firestore, uid: string) {
  const snap = await getDocFromServer(profile(db, uid));
  const d = snap.data();
  if (!d || 'closedAt' in d) return;
  await setDoc(profile(db, uid), {
    createdAt: d.createdAt,
    closingAt: d.closingAt,
    closedAt: serverTimestamp(),
  });
}
