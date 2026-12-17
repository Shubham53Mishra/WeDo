import type { Goal, Note, Task } from '@/types';
import { isSameDay, startOfDay } from './date';

/** Something that happened at a known time. Derived from stored tasks, notes and goals; nothing extra is saved. */
export type Activity =
  | { key: string; at: number; kind: 'done'; task: Task }
  | { key: string; at: number; kind: 'created'; task: Task }
  | { key: string; at: number; kind: 'update'; note: Note }
  | { key: string; at: number; kind: 'goal'; goal: Goal };

interface Sources {
  tasks: Task[];
  notes: Note[];
  goals: Goal[];
}

/** Everything that happened on one day, latest first. */
export function dayActivity({ tasks, notes, goals }: Sources, day: Date | number): Activity[] {
  const on = (at: number | null): at is number => !!at && isSameDay(at, day);
  const items: Activity[] = [];
  for (const task of tasks) {
    if (task.completed && on(task.completedAt)) {
      items.push({ key: `done-${task.id}`, at: task.completedAt, kind: 'done', task });
    }
    if (on(task.createdAt)) items.push({ key: `new-${task.id}`, at: task.createdAt, kind: 'created', task });
  }
  for (const note of notes) {
    if (on(note.createdAt)) items.push({ key: `note-${note.id}`, at: note.createdAt, kind: 'update', note });
  }
  for (const goal of goals) {
    if (on(goal.createdAt)) items.push({ key: `goal-${goal.id}`, at: goal.createdAt, kind: 'goal', goal });
  }
  return items.sort((a, b) => b.at - a.at);
}

/** Start of the first day with anything recorded, so browsing back stops there. */
export function firstActiveDay({ tasks, notes, goals }: Sources, now: number) {
  const times = [
    ...tasks.flatMap((t) => [t.createdAt, t.completedAt ?? 0]),
    ...notes.map((n) => n.createdAt),
    ...goals.map((g) => g.createdAt),
  ].filter((t) => t > 0);
  return startOfDay(times.reduce((min, t) => Math.min(min, t), now)).getTime();
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "You finished 3 tasks and wrote 1 update." */
export function describeDay(items: Activity[]) {
  const count = (kind: Activity['kind']) => items.filter((i) => i.kind === kind).length;
  const parts = [
    count('done') && `finished ${plural(count('done'), 'task')}`,
    count('update') && `wrote ${plural(count('update'), 'update')}`,
    count('created') && `added ${plural(count('created'), 'task')}`,
    count('goal') && `set ${plural(count('goal'), 'goal')}`,
  ].filter(Boolean);
  if (!parts.length) return 'Nothing was recorded on this day.';
  const last = parts.pop();
  return `You ${parts.length ? `${parts.join(', ')} and ${last}` : last}.`;
}
