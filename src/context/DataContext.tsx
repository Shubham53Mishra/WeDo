import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { subscribeCollection } from '@/services/collections';
import { mapEvent, mapGoal, mapNote, mapTask } from '@/services/data';
import { authErrorMessage } from '@/services/users';
import type { CalendarEvent, Goal, Note, Task } from '@/types';
import { useAuth } from './AuthContext';

interface DataState {
  tasks: Task[];
  events: CalendarEvent[];
  goals: Goal[];
  notes: Note[];
  loading: { tasks: boolean; events: boolean; goals: boolean; notes: boolean };
  error: string | null;
}

const initial: DataState = {
  tasks: [],
  events: [],
  goals: [],
  notes: [],
  loading: { tasks: true, events: true, goals: true, notes: true },
  error: null,
};

const DataContext = createContext<DataState>(initial);

/** Keeps real-time Firestore listeners for the signed-in user's data. */
export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<DataState>(initial);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const onError = (e: Error) => setState((s) => ({ ...s, error: authErrorMessage(e) }));
    const listen = <K extends 'tasks' | 'events' | 'goals' | 'notes'>(
      key: K,
      order: string,
      map: (id: string, d: Record<string, unknown>) => DataState[K][number],
    ) =>
      subscribeCollection(
        uid,
        key,
        order,
        map,
        (items) => setState((s) => ({ ...s, [key]: items, loading: { ...s.loading, [key]: false }, error: null })),
        (e) => {
          setState((s) => ({ ...s, loading: { ...s.loading, [key]: false } }));
          onError(e);
        },
      );

    const unsubs = [
      listen('tasks', 'dueAt', mapTask),
      listen('events', 'startAt', mapEvent),
      listen('goals', 'createdAt', mapGoal),
      listen('notes', 'updatedAt', mapNote),
    ];
    return () => {
      unsubs.forEach((u) => u());
      setState(initial); // never show one user's data to the next
    };
  }, [user]);

  return <DataContext.Provider value={state}>{children}</DataContext.Provider>;
}

export const useData = () => useContext(DataContext);
