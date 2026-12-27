import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { showActivity } from '@/services/alarms';
import { subscribeCollection, subscribeOwn } from '@/services/collections';
import { mapEvent, mapGoal, mapNote } from '@/services/data';
import { mapProject } from '@/services/projects';
import { splitTasks } from '@/services/projectTasks';
import { authErrorMessage } from '@/services/users';
import type { CalendarEvent, Goal, Note, PendingMove, Project, ProjectTask, Task } from '@/types';
import { taskActivity, type SeenTask } from '@/utils/alarms';
import { useAuth } from './AuthContext';

interface DataState {
  /** Ordinary tasks only, exactly as before projects existed. Calendar, Tasks and Analytics read this. */
  tasks: Task[];
  events: CalendarEvent[];
  goals: Goal[];
  notes: Note[];
  /** Every project the user can see (erased markers left out). */
  projects: Project[];
  /** Tasks that belong to a project. Read only by Home and the project screens. */
  projectTasks: ProjectTask[];
  /** Ordinary tasks still on their way to another project. */
  moves: PendingMove[];
  loading: { tasks: boolean; events: boolean; goals: boolean; notes: boolean; projects: boolean };
  /** The server has confirmed both the tasks and the projects, so nothing is missing from them. */
  complete: boolean;
  error: string | null;
}

const initial: DataState = {
  tasks: [],
  events: [],
  goals: [],
  notes: [],
  projects: [],
  projectTasks: [],
  moves: [],
  loading: { tasks: true, events: true, goals: true, notes: true, projects: true },
  complete: false,
  error: null,
};

const DataContext = createContext<DataState>(initial);

type Raw = { id: string; d: Record<string, unknown>; pending: boolean };

/** Keeps real-time Firestore listeners for the signed-in user's data. */
export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<DataState>(initial);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const onError = (e: Error) => setState((s) => ({ ...s, error: authErrorMessage(e) }));
    const failed = (key: keyof DataState['loading']) => (e: Error) => {
      setState((s) => ({ ...s, loading: { ...s.loading, [key]: false } }));
      onError(e);
    };
    const listen = <K extends 'events' | 'goals' | 'notes'>(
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
        failed(key),
      );

    const confirmed = { tasks: false, projects: false };
    const confirm = (key: keyof typeof confirmed, fromCache: boolean) => {
      if (!fromCache) confirmed[key] = true;
      return confirmed.tasks && confirmed.projects;
    };
    let seen: Map<string, SeenTask> | null = null;

    // One listener for all tasks, split into ordinary tasks and project tasks. Same query and order as before.
    const tasks = subscribeCollection<Raw>(
      uid,
      'tasks',
      'dueAt',
      (id, d, pending) => ({ id, d, pending }),
      (items, fromCache) => {
        const split = splitTasks(items);
        const complete = confirm('tasks', fromCache);
        setState((s) => ({ ...s, ...split, complete, loading: { ...s.loading, tasks: false }, error: null }));

        const all = [...split.tasks, ...split.projectTasks];
        const pending = new Set(items.filter((i) => i.pending).map((i) => i.id));
        const done = taskActivity(seen, all.map((task) => ({ task, pending: pending.has(task.id) })), Date.now());
        seen = new Map(all.map((t) => [t.id, t]));
        showActivity(done).catch((e) => console.warn('activity notification failed', e));
      },
      failed('tasks'),
      true,
    );

    const projects = subscribeOwn<Project>(
      uid,
      'projects',
      'createdAt',
      mapProject,
      (items, fromCache) => {
        const complete = confirm('projects', fromCache);
        setState((s) => ({
          ...s,
          complete,
          projects: items.filter((p) => p.state !== 'erased'),
          loading: { ...s.loading, projects: false },
          error: null,
        }));
      },
      (e) => {
        // Rules without projects (before they're deployed) refuse this list: then there are simply no projects.
        if ((e as { code?: string }).code === 'permission-denied') {
          const complete = confirm('projects', false);
          setState((s) => ({ ...s, complete, loading: { ...s.loading, projects: false } }));
        } else {
          failed('projects')(e);
        }
      },
      true,
    );

    const unsubs = [
      tasks,
      listen('events', 'startAt', mapEvent),
      listen('goals', 'createdAt', mapGoal),
      listen('notes', 'updatedAt', mapNote),
      projects,
    ];
    return () => {
      unsubs.forEach((u) => u());
      setState(initial); // never show one user's data to the next
    };
  }, [user]);

  return <DataContext.Provider value={state}>{children}</DataContext.Provider>;
}

export const useData = () => useContext(DataContext);
