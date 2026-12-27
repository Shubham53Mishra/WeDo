import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { firestore } from '@/lib/firebase';

export type SubCollection = 'tasks' | 'events' | 'goals' | 'notes' | 'feedback';

export const userCollection = (uid: string, name: SubCollection) =>
  collection(firestore(), 'users', uid, name);

export const userDoc = (uid: string, name: SubCollection, id: string) =>
  doc(firestore(), 'users', uid, name, id);

/** Subscribes to a user's sub-collection in real time. */
export function subscribeCollection<T>(
  uid: string,
  name: SubCollection,
  orderField: string,
  /** `pending`: changed on this phone and not confirmed by the server yet. */
  map: (id: string, data: DocumentData, pending: boolean) => T,
  /** `fromCache`: not confirmed by the server, so the list may be incomplete. */
  onData: (items: T[], fromCache: boolean) => void,
  onError: (error: Error) => void,
  /** Also report when the server confirms the list or a change, even if nothing in it differs. */
  confirmations = false,
) {
  const q = query(userCollection(uid, name), orderBy(orderField, 'desc'));
  return onSnapshot(
    q,
    { includeMetadataChanges: confirmations },
    (snap) => onData(snap.docs.map((d) => map(d.id, d.data(), d.metadata.hasPendingWrites)), snap.metadata.fromCache),
    (err) => onError(err),
  );
}

export async function createItem(uid: string, name: SubCollection, data: DocumentData) {
  const ref = await addDoc(userCollection(uid, name), data);
  return ref.id;
}

export function updateItem(uid: string, name: SubCollection, id: string, data: DocumentData) {
  return updateDoc(userDoc(uid, name, id), data);
}

export function deleteItem(uid: string, name: SubCollection, id: string) {
  return deleteDoc(userDoc(uid, name, id));
}

/** Deletes every document in a user's sub-collection (used when deleting an account). */
export async function deleteAllItems(uid: string, name: SubCollection) {
  const snap = await getDocs(userCollection(uid, name));
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(firestore());
    docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

/* ------------------------- Projects (additions only) ------------------------- */

export type ProjectCollection = 'projects' | 'projectUpdates' | 'projectHistory';
type AnyCollection = SubCollection | ProjectCollection;

export const ownCollection = (uid: string, name: AnyCollection) => collection(firestore(), 'users', uid, name);

export const ownDoc = (uid: string, name: AnyCollection, id: string) =>
  doc(firestore(), 'users', uid, name, id);

/** Same as subscribeCollection, for the project collections too. */
export function subscribeOwn<T>(
  uid: string,
  name: AnyCollection,
  orderField: string,
  /** `pending`: changed on this phone and not confirmed by the server yet. */
  map: (id: string, data: DocumentData, pending: boolean) => T,
  /** `fromCache`: not confirmed by the server, so the list may be incomplete. */
  onData: (items: T[], fromCache: boolean) => void,
  onError: (error: Error) => void,
  /** Also report when the server confirms the list or a change, even if nothing in it differs. */
  confirmations = false,
) {
  return onSnapshot(
    query(ownCollection(uid, name), orderBy(orderField, 'desc')),
    { includeMetadataChanges: confirmations },
    (snap) =>
      onData(
        snap.docs.map((d) => map(d.id, d.data({ serverTimestamps: 'estimate' }), d.metadata.hasPendingWrites)),
        snap.metadata.fromCache,
      ),
    (err) => onError(err),
  );
}
