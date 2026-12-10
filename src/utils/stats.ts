import type { Category, Goal, Task } from '@/types';
import { addDays, DAY_MS, endOfDay, isSameDay, startOfDay, startOfWeek } from './date';

export const isOverdue = (t: Task, now = Date.now()) => {
  if (t.completed) return false;
  // All-day tasks become overdue after the end of their day.
  return t.hasTime ? t.dueAt < now : endOfDay(t.dueAt).getTime() < now;
};

export function taskCounts(tasks: Task[]) {
  const now = Date.now();
  const completed = tasks.filter((t) => t.completed).length;
  const overdue = tasks.filter((t) => isOverdue(t, now)).length;
  return {
    total: tasks.length,
    completed,
    overdue,
    inProgress: tasks.length - completed - overdue,
  };
}

export const tasksForDay = (tasks: Task[], day: Date | number) =>
  tasks.filter((t) => isSameDay(t.dueAt, day)).sort((a, b) => a.dueAt - b.dueAt);

/** Consecutive days (ending today or yesterday) with at least one completed task. */
export function dayStreak(tasks: Task[]) {
  const days = new Set(
    tasks.filter((t) => t.completedAt).map((t) => startOfDay(t.completedAt as number).getTime()),
  );
  let cursor = startOfDay(Date.now()).getTime();
  if (!days.has(cursor)) cursor -= DAY_MS; // today not done yet still keeps yesterday's streak
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = startOfDay(cursor - DAY_MS / 2).getTime();
  }
  return streak;
}

export function weekRange(offsetWeeks: number) {
  const start = addDays(startOfWeek(Date.now()), offsetWeeks * 7);
  return { start, end: addDays(start, 7) };
}

const inRange = (ts: number, start: Date, end: Date) => ts >= start.getTime() && ts < end.getTime();

export function weekScore(tasks: Task[], offsetWeeks: number) {
  const { start, end } = weekRange(offsetWeeks);
  const week = tasks.filter((t) => inRange(t.dueAt, start, end));
  const done = week.filter((t) => t.completed).length;
  return { total: week.length, done, score: week.length ? Math.round((done / week.length) * 100) : 0 };
}

/** Completion rate (0–100) per day Mon..Sun. Days without tasks report null. */
export function dailyCompletion(tasks: Task[], offsetWeeks: number) {
  const { start } = weekRange(offsetWeeks);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i);
    const list = tasks.filter((t) => isSameDay(t.dueAt, day));
    if (!list.length) return null;
    return Math.round((list.filter((t) => t.completed).length / list.length) * 100);
  });
}

/** Number of tasks completed on each day Mon..Sun. */
export function dailyCompletedCounts(tasks: Task[], offsetWeeks: number) {
  const { start } = weekRange(offsetWeeks);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i);
    return tasks.filter((t) => t.completedAt && isSameDay(t.completedAt, day)).length;
  });
}

export const CATEGORIES: { key: Category; label: string }[] = [
  { key: 'work', label: 'Work' },
  { key: 'personal', label: 'Personal' },
  { key: 'health', label: 'Health' },
  { key: 'learning', label: 'Learning' },
  { key: 'others', label: 'Others' },
];

export function categoryBreakdown(tasks: Task[]) {
  const total = tasks.length;
  return CATEGORIES.map((c) => {
    const count = tasks.filter((t) => t.category === c.key).length;
    return { ...c, count, percent: total ? Math.round((count / total) * 100) : 0 };
  });
}

export const goalProgress = (g: Goal) => {
  const done = g.steps.filter((s) => s.done).length;
  return { done, total: g.steps.length, ratio: g.steps.length ? done / g.steps.length : 0 };
};
