import type { HistoryEntry, Project, ProjectStatus, ProjectTask } from '@/types';
import { DAY_MS, endOfDay, formatShortDate, isSameDay, SHORT_MONTHS, startOfDay } from './date';
import { isOverdue } from './stats';

export const STATUS_OPTIONS: { key: ProjectStatus; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'planning', label: 'Planning' },
  { key: 'on_hold', label: 'On hold' },
  { key: 'completed', label: 'Completed' },
];

export const statusLabel = (s: ProjectStatus | string) => STATUS_OPTIONS.find((o) => o.key === s)?.label ?? String(s);

/** A completed task counts as 100%, whatever its own number says. */
export const taskShare = (t: ProjectTask) => (t.completed ? 100 : t.progress);

/** The project's overall progress, 0-100, or null with no tasks ("No tasks yet"). */
export function projectProgress(tasks: ProjectTask[]) {
  if (!tasks.length) return null;
  return Math.round(tasks.reduce((sum, t) => sum + taskShare(t), 0) / tasks.length);
}

export const tasksOf = (tasks: ProjectTask[], projectId: string) => tasks.filter((t) => t.projectId === projectId);

/** "5 days left", "Due today", "3 days late", or null without a deadline. */
export function deadlineLabel(dueAt: number | null, now = Date.now()) {
  if (dueAt == null) return null;
  const days = Math.round((startOfDay(dueAt).getTime() - startOfDay(now).getTime()) / DAY_MS);
  if (days === 0) return 'Due today';
  if (days === 1) return '1 day left';
  if (days > 1) return `${days} days left`;
  return days === -1 ? '1 day late' : `${-days} days late`;
}

/** Share of the time between start and deadline that has passed, 0-1, or null without both dates. */
export function timeUsed(p: Pick<Project, 'startAt' | 'dueAt'>, now = Date.now()) {
  if (p.startAt == null || p.dueAt == null) return null;
  const end = endOfDay(p.dueAt).getTime();
  const span = end - p.startAt;
  if (span <= 0) return now >= end ? 1 : 0;
  return Math.max(0, Math.min(1, (now - p.startAt) / span));
}

/** "Dec 1 to Dec 23", "From Dec 1", "Due Dec 23" or null. */
export function dateRange(p: Pick<Project, 'startAt' | 'dueAt'>) {
  const short = (ms: number) => {
    const d = new Date(ms);
    return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
  };
  if (p.startAt != null && p.dueAt != null) return `${short(p.startAt)} to ${short(p.dueAt)}`;
  if (p.startAt != null) return `From ${short(p.startAt)}`;
  if (p.dueAt != null) return `Due ${short(p.dueAt)}`;
  return null;
}

/** "3 of 5 done, 1 overdue" */
export function workSummary(tasks: ProjectTask[], now = Date.now()) {
  if (!tasks.length) return 'No tasks yet';
  const done = tasks.filter((t) => t.completed).length;
  const late = tasks.filter((t) => isOverdue(t, now)).length;
  return `${done} of ${tasks.length} done${late ? `, ${late} overdue` : ''}`;
}

/** The open task due soonest. */
export const nextDeadline = (tasks: ProjectTask[]) =>
  tasks.filter((t) => !t.completed).sort((a, b) => a.dueAt - b.dueAt)[0] ?? null;

export type WorkGroup = 'overdue' | 'today' | 'upcoming' | 'completed';
export const WORK_GROUPS: { key: WorkGroup; label: string }[] = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
];

export function groupWork(tasks: ProjectTask[], now = Date.now()) {
  const out: Record<WorkGroup, ProjectTask[]> = { overdue: [], today: [], upcoming: [], completed: [] };
  for (const t of [...tasks].sort((a, b) => a.dueAt - b.dueAt)) {
    if (t.completed) out.completed.push(t);
    else if (isOverdue(t, now)) out.overdue.push(t);
    else if (isSameDay(t.dueAt, now)) out.today.push(t);
    else out.upcoming.push(t);
  }
  out.completed.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  return out;
}

/** Live projects for lists: nearest deadline first, projects without one last. */
export const byDeadline = (a: Project, b: Project) =>
  (a.dueAt ?? Number.MAX_SAFE_INTEGER) - (b.dueAt ?? Number.MAX_SAFE_INTEGER) || b.createdAt - a.createdAt;

/** Live projects (not archived, deleting or erased), nearest deadline first. Every project list starts here. */
export const liveProjects = (projects: Project[]) => projects.filter((p) => p.state === 'live').sort(byDeadline);

/** Projects still being worked on: live and not completed (planning, active or on hold). */
export const currentProjects = (projects: Project[]) => liveProjects(projects).filter((p) => p.status !== 'completed');

/** Home shows this many current projects. */
export const HOME_PROJECTS = 3;

/** Completed and total tasks, for "6/10 tasks". */
export const taskTally = (tasks: ProjectTask[]) => ({ done: tasks.filter((t) => t.completed).length, total: tasks.length });

const FIELD_NAMES: Record<string, string> = {
  name: 'name',
  description: 'description',
  status: 'status',
  startAt: 'start date',
  dueAt: 'deadline',
  color: 'colour',
  completedAt: 'completion date',
  title: 'title',
  priority: 'priority',
  category: 'category',
  hasTime: 'time',
  remindAt: 'reminder',
  imageUrl: 'image',
  imagePublicId: 'image',
  worked: 'work done',
  tasks: 'tasks',
  blockers: 'blockers',
  next: 'next steps',
};

const listFields = (fields: string[]) => [...new Set(fields.map((f) => FIELD_NAMES[f] ?? f))].join(', ');

/** One line for a history entry, for example "Progress 40% to 65%". */
export function describeEntry(e: HistoryEntry) {
  const what = e.itemType === 'update' ? 'Update' : e.itemType === 'task' ? 'Task' : 'Project';
  switch (e.kind) {
    case 'created':
      return `Project created as ${statusLabel(String(e.to)).toLowerCase()}`;
    case 'status':
      return `Status ${statusLabel(String(e.from))} to ${statusLabel(String(e.to))}`;
    case 'archived':
      return 'Project deleted, work kept';
    case 'deleting':
      return 'Permanent deletion started';
    case 'added':
      return e.itemType === 'update' ? 'Update posted' : 'Task added';
    case 'progress':
      return `Progress ${e.from ?? 0}% to ${e.to ?? 0}%`;
    case 'completed':
      return 'Task completed';
    case 'reopened':
      return 'Task reopened';
    case 'removed':
      return 'Task removed from the project';
    case 'deleted':
      return `${what} deleted`;
    case 'edited':
      return `${what} edited: ${listFields(e.fields)}`;
  }
}

export type HistoryFilter = 'all' | 'task' | 'update' | 'project';

/** Entries grouped by day, newest first. */
export function groupHistory(entries: HistoryEntry[], filter: HistoryFilter) {
  const shown = entries.filter((e) => filter === 'all' || e.itemType === filter).sort((a, b) => b.at - a.at);
  const groups: { day: string; items: HistoryEntry[] }[] = [];
  for (const e of shown) {
    const day = formatShortDate(e.at);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.items.push(e);
    else groups.push({ day, items: [e] });
  }
  return groups;
}
