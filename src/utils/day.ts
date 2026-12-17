import type { Href } from 'expo-router';
import type { Task } from '@/types';
import { addDays, endOfDay, formatTime, isSameDay, relativeDay, startOfDay } from './date';
import { isOverdue } from './stats';

export type TaskFilter = 'all' | 'today' | 'overdue' | 'upcoming' | 'completed';

/** Link to the Tasks tab with a filter applied. `at` makes repeat visits re-apply it. */
export const tasksHref = (filter: TaskFilter): Href => ({
  pathname: '/tasks',
  params: { filter, at: String(Date.now()) },
});

const plural = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`;

export type DayAction = 'overdue' | 'upcoming' | 'plan' | 'add';

export interface DaySummary {
  title: string;
  /** What was finished last, if anything was today. */
  finished: string | null;
  /** What is waiting after today. */
  next: string;
  action: DayAction;
  actionLabel: string;
}

/** What Home's day card says once nothing is left for today. Everything comes from the user's own tasks. */
export function summarizeDay(tasks: Task[], now: number): DaySummary {
  const finishedToday = tasks
    .filter((t) => t.completed && t.completedAt && isSameDay(t.completedAt, now))
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  const overdue = tasks.filter((t) => isOverdue(t, now)).length;
  const upcoming = tasks
    .filter((t) => !t.completed && t.dueAt > endOfDay(now).getTime())
    .sort((a, b) => a.dueAt - b.dueAt);
  const last = finishedToday[0];

  const base = {
    title: last ? `You finished ${plural(finishedToday.length)} today.` : 'Your day is open.',
    finished: last ? `Last: ${last.title}, ${formatTime(last.completedAt as number)}` : null,
  };
  if (overdue) {
    return {
      ...base,
      next: `${plural(overdue)} from earlier ${overdue === 1 ? 'is' : 'are'} still open.`,
      action: 'overdue',
      actionLabel: `Catch up on ${overdue} overdue`,
    };
  }
  if (upcoming.length) {
    const [n] = upcoming;
    const day = relativeDay(n.dueAt);
    return {
      ...base,
      // When comes first, so a long title can't push it out of view.
      next: `Next, ${day === 'Tomorrow' ? 'tomorrow' : day}${n.hasTime ? ` at ${formatTime(n.dueAt)}` : ''}: ${n.title}`,
      action: 'upcoming',
      actionLabel: `See ${plural(upcoming.length)} coming up`,
    };
  }
  return last
    ? { ...base, next: 'Nothing is scheduled after today.', action: 'plan', actionLabel: 'Plan tomorrow' }
    : { ...base, next: 'Nothing is scheduled yet.', action: 'add', actionLabel: 'Add a task' };
}

export const dayActionHref = (action: DayAction, now: number): Href => {
  if (action === 'overdue' || action === 'upcoming') return tasksHref(action);
  if (action === 'add') return '/task/new';
  return { pathname: '/task/[id]', params: { id: 'new', date: String(startOfDay(addDays(now, 1)).getTime()) } };
};
