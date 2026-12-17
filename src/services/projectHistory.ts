import { doc, serverTimestamp, writeBatch, type WriteBatch } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import type { HistoryEntry } from '@/types';
import { ownCollection, ownDoc } from './collections';

/** What a history entry says; `id` is set only for deletions, whose entry id is `<record id>_deleted`. */
export type EntryInput = Omit<HistoryEntry, 'id' | 'at' | 'title' | 'fields' | 'from' | 'to'> &
  Partial<Pick<HistoryEntry, 'title' | 'fields' | 'from' | 'to'>> & { id?: string };

/**
 * Saves a change together with the history entry that describes it, as one all-or-nothing write.
 * The security rules refuse any change to a live project, its tasks or its updates without its entry.
 * `change` receives the batch and the new entry's id, to store as the record's historyId.
 */
export async function record(uid: string, e: EntryInput, change: (b: WriteBatch, historyId: string) => void) {
  const entry = e.id ? ownDoc(uid, 'projectHistory', e.id) : doc(ownCollection(uid, 'projectHistory'));
  const batch = writeBatch(firestore());
  change(batch, entry.id);
  const { id: _id, ...rest } = e;
  batch.set(entry, { title: '', fields: [], from: null, to: null, ...rest, at: serverTimestamp() });
  await batch.commit();
}

/**
 * The fields of `next` that really differ from the stored document, in the form the rules compare them:
 * a missing field set to null is left out, because it wouldn't be a change worth recording.
 */
export function changedFields(stored: Record<string, unknown>, next: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined) continue;
    if (!(k in stored)) {
      if (v !== null) out[k] = v;
    } else if (JSON.stringify(stored[k]) !== JSON.stringify(v)) {
      out[k] = v;
    }
  }
  return out;
}
