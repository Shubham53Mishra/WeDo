import type { Priority, Project, ProjectTask, Task } from '@/types';
import { addDays, isSameDay, startOfDay } from './date';

/**
 * The Daily Planner is a view of ordinary tasks, not a separate store: a planned task is a task due
 * on that day (all-day). Tasks of live projects are included, exactly as Home's day does, so a task
 * is never kept twice and completing it here moves its project's progress.
 */
export type PlanSources = { tasks: Task[]; projectTasks: ProjectTask[]; projects: Project[] };

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

/** Ordinary tasks plus the tasks of live projects. */
export function planTasks({ tasks, projectTasks, projects }: PlanSources): Task[] {
  const live = new Set(projects.filter((p) => p.state === 'live').map((p) => p.id));
  return [...tasks, ...projectTasks.filter((t) => live.has(t.projectId))];
}

/** One day's plan: open tasks first by priority, then done ones by when they were finished. */
export function planFor(all: Task[], day: Date | number): Task[] {
  return all
    .filter((t) => isSameDay(t.dueAt, day))
    .sort(
      (a, b) =>
        Number(a.completed) - Number(b.completed) ||
        (a.completed ? (a.completedAt ?? 0) - (b.completedAt ?? 0) : RANK[a.priority] - RANK[b.priority]) ||
        a.createdAt - b.createdAt,
    );
}

export function planCounts(plan: Task[]) {
  const done = plan.filter((t) => t.completed).length;
  return { total: plan.length, done, pending: plan.length - done };
}

/** Earlier days that had a plan, newest first: the date-wise history. */
export function pastPlans(all: Task[], now: number, limit = 14) {
  const today = startOfDay(now).getTime();
  const byDay = new Map<number, Task[]>();
  for (const t of all) {
    const d = startOfDay(t.dueAt).getTime();
    if (d >= today) continue;
    byDay.set(d, [...(byDay.get(d) ?? []), t]);
  }
  return [...byDay.entries()]
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map(([day, items]) => ({ day, ...planCounts(items) }));
}

/** Planned tasks are all-day tasks due at the start of their day. */
export const planDueAt = (day: Date | number) => startOfDay(day).getTime();

/** Nothing is added to days that are over; they're history. */
export const canPlan = (day: Date | number, now: number) => startOfDay(day).getTime() >= startOfDay(now).getTime();

export const shiftDay = (day: number, n: number) => startOfDay(addDays(day, n)).getTime();
