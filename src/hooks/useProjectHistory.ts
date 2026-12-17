import { onSnapshot, query, where, type DocumentData } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ownCollection } from '@/services/collections';
import { mapUpdate, millis } from '@/services/projects';
import { authErrorMessage } from '@/services/users';
import type { HistoryEntry, ProjectUpdate } from '@/types';

interface Result<T> {
  items: T[];
  loading: boolean;
  error: string | null;
}

/**
 * Listens to one project's records. Filtering by project only (sorting on the phone) needs no new index.
 */
function useProjectRecords<T>(
  uid: string,
  projectId: string | undefined,
  col: 'projectUpdates' | 'projectHistory',
  map: (id: string, d: DocumentData) => T,
  newestFirst: (a: T, b: T) => number,
): Result<T> {
  const [state, setState] = useState<Result<T> & { key: string }>({ items: [], loading: true, error: null, key: '' });
  const key = `${uid}/${projectId ?? ''}`;
  useEffect(() => {
    if (!projectId) return;
    return onSnapshot(
      query(ownCollection(uid, col), where('projectId', '==', projectId)),
      (snap) =>
        setState({
          items: snap.docs.map((d) => map(d.id, d.data({ serverTimestamps: 'estimate' }))).sort(newestFirst),
          loading: false,
          error: null,
          key,
        }),
      (e) => setState({ items: [], loading: false, error: authErrorMessage(e), key }),
    );
    // map and newestFirst are module-level functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, projectId, col, key]);
  // Never show the previous project's records while the next one loads.
  return state.key === key ? state : { items: [], loading: true, error: null };
}

const mapEntry = (id: string, d: DocumentData): HistoryEntry => ({
  id,
  projectId: String(d.projectId ?? ''),
  itemType: d.itemType === 'task' || d.itemType === 'update' ? d.itemType : 'project',
  itemId: String(d.itemId ?? ''),
  kind: d.kind,
  title: typeof d.title === 'string' ? d.title : '',
  fields: Array.isArray(d.fields) ? d.fields.filter((f: unknown): f is string => typeof f === 'string') : [],
  from: d.from ?? null,
  to: d.to ?? null,
  at: millis(d.at) ?? Date.now(),
});

export const useProjectHistory = (uid: string, projectId: string | undefined) =>
  useProjectRecords(uid, projectId, 'projectHistory', mapEntry, (a, b) => b.at - a.at);

export const useProjectUpdates = (uid: string, projectId: string | undefined) =>
  useProjectRecords<ProjectUpdate>(uid, projectId, 'projectUpdates', mapUpdate, (a, b) => b.createdAt - a.createdAt);
