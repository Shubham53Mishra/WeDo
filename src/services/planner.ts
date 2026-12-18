import type { Priority, Task } from '@/types';
import { planDueAt } from '@/utils/planner';
import { tasksApi } from './data';
import {
  createProjectTask,
  deleteProjectTask,
  editProjectTask,
  isProjectTask,
  joinProject,
  leaveProject,
  moveProjectTask,
  setProjectTaskCompleted,
} from './projectTasks';

/**
 * Daily Planner actions. They only combine the existing task services, so planned tasks are ordinary
 * tasks (or project tasks, with their history entries) and the security rules stay as they are.
 */
export type PlanInput = { title: string; description: string; priority: Priority; projectId: string | null };

const details = (i: PlanInput) => ({ title: i.title.trim(), description: i.description.trim(), priority: i.priority });

/** A new all-day task on `day`: Personal, or a task of the chosen project. */
export function addPlanTask(uid: string, day: number, input: PlanInput) {
  const base = {
    ...details(input),
    dueAt: planDueAt(day),
    hasTime: false,
    imageUrl: null,
    imagePublicId: null,
  };
  return input.projectId
    ? createProjectTask(uid, input.projectId, { ...base, category: 'work', progress: 0 })
    : tasksApi.create(uid, { ...base, category: 'personal' });
}

/**
 * Saves the details first, then any change of project as its own recorded step,
 * because the rules accept a project change only on its own.
 */
export async function editPlanTask(uid: string, t: Task, input: PlanInput) {
  const changed = details(input);
  const now = { ...t, ...changed };
  if (isProjectTask(t)) {
    await editProjectTask(uid, t, changed);
    const pt = { ...t, ...changed };
    if (input.projectId === t.projectId) return;
    if (input.projectId) await moveProjectTask(uid, pt, input.projectId);
    else await leaveProject(uid, pt);
    return;
  }
  await tasksApi.update(uid, t.id, changed);
  if (input.projectId) await joinProject(uid, { id: now.id, title: now.title }, input.projectId);
}

export const setPlanTaskDone = (uid: string, t: Task, done: boolean) =>
  isProjectTask(t) ? setProjectTaskCompleted(uid, t, done) : tasksApi.setCompleted(uid, t.id, done);

export const deletePlanTask = (uid: string, t: Task) =>
  isProjectTask(t) ? deleteProjectTask(uid, t) : tasksApi.remove(uid, t);
