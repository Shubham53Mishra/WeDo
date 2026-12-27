/**
 * Which notifications this phone should have set for the user's tasks, worked out without Expo or
 * Firestore so it can be tested. src/services/alarms.ts sets them as exact Android alarms, so they
 * arrive on time with the app closed, the phone locked, offline, and after a restart.
 */
import type { Href } from 'expo-router';
import type { Task } from '@/types';
import { addDays, formatTime, isSameDay, SHORT_MONTHS, startOfDay } from './date';
import { tasksHref } from './day';

export const UPCOMING_MINS = [10, 30, 60] as const;

/** The switches in Settings, kept on this phone. The daily reminder has its own (src/utils/reminder.ts). */
export type NotifyPrefs = {
  reminders: boolean;
  upcoming: boolean;
  upcomingMins: number;
  overdue: boolean;
  activity: boolean;
};
export const DEFAULT_PREFS: NotifyPrefs = { reminders: true, upcoming: false, upcomingMins: 30, overdue: true, activity: true };

/** Saved switches; anything missing or unreadable falls back to its default. */
export function parsePrefs(raw: string | null): NotifyPrefs {
  let v: Partial<Record<keyof NotifyPrefs, unknown>> = {};
  try {
    v = (raw && JSON.parse(raw)) || {};
  } catch {
    // the defaults
  }
  const bool = (k: 'reminders' | 'upcoming' | 'overdue' | 'activity') => (typeof v[k] === 'boolean' ? (v[k] as boolean) : DEFAULT_PREFS[k]);
  return {
    reminders: bool('reminders'),
    upcoming: bool('upcoming'),
    upcomingMins: (UPCOMING_MINS as readonly unknown[]).includes(v.upcomingMins) ? (v.upcomingMins as number) : DEFAULT_PREFS.upcomingMins,
    overdue: bool('overdue'),
    activity: bool('activity'),
  };
}

/** Also the `kind` of the server's messages (server/push/src/tasks.ts), so a tap is handled the same way. */
export const TASK_KIND = 'wedo-task';
const ID_PREFIX = 'wedo-task-';
export type AlarmType = 'remind' | 'upcoming' | 'overdue';
/** The server uses the same ids as tags, so its copy would replace this one instead of adding a second. */
export const alarmId = (type: AlarmType, taskId: string) => `${ID_PREFIX}${type}-${taskId}`;
export const isTaskAlarm = (identifier: string) => identifier.startsWith(ID_PREFIX);

export type Alarm = { id: string; type: AlarmType; taskId: string; project: boolean; at: number; title: string; body: string };
/** Changes whenever anything the user would see or the time changes. */
export const alarmKey = (a: Alarm) => JSON.stringify([a.at, a.title, a.body, a.project]);

/** Android allows about 500 alarms per app; the soonest ones are set, the rest follow as these pass. */
export const MAX_ALARMS = 200;
/** An alarm due this recently may still be on its way, so it's never cancelled for being in the past. */
const GRACE_MS = 2 * 60_000;
/** Tasks without a time are announced the next morning, not at midnight. */
export const ALL_DAY_OVERDUE_HOUR = 9;

const shortDay = (ms: number) => `${SHORT_MONTHS[new Date(ms).getMonth()]} ${new Date(ms).getDate()}`;
const clip = (s: string) => (s.length > 80 ? `${s.slice(0, 79).trimEnd()}…` : s);
const minutes = (n: number) => (n === 60 ? '1 hour' : `${n} minutes`);

/** "today at 6:00 PM", "on Dec 28 at 6:00 PM" or "on Dec 28", as read at the moment `at`. */
function when(ms: number, hasTime: boolean, at: number) {
  const day = isSameDay(ms, at) ? 'today' : `on ${shortDay(ms)}`;
  return hasTime ? `${day} at ${formatTime(ms)}` : day;
}

type AlarmTask = Pick<Task, 'id' | 'title' | 'dueAt' | 'hasTime' | 'completed' | 'remindAt'> & { projectId?: string | null };

function overdueAt(t: AlarmTask) {
  if (t.hasTime) return t.dueAt;
  const d = startOfDay(addDays(t.dueAt, 1));
  d.setHours(ALL_DAY_OVERDUE_HOUR, 0, 0, 0);
  return d.getTime();
}

function alarmsFor(t: AlarmTask, prefs: NotifyPrefs): Alarm[] {
  if (t.completed) return [];
  const make = (type: AlarmType, at: number, title: string, body: string): Alarm => ({
    id: alarmId(type, t.id), type, taskId: t.id, project: !!t.projectId, at, title: `${title}: ${clip(t.title)}`, body,
  });
  const all: Alarm[] = [];
  if (prefs.reminders && t.remindAt != null) {
    const late = overdueAt(t) < t.remindAt;
    all.push(make('remind', t.remindAt, 'Reminder', `${late ? 'It was due' : 'Due'} ${when(t.dueAt, t.hasTime, t.remindAt)}.`));
  }
  if (prefs.overdue) all.push(make('overdue', overdueAt(t), 'Overdue', `It was due ${when(t.dueAt, t.hasTime, overdueAt(t))}.`));
  if (prefs.upcoming && t.hasTime) {
    all.push(
      make('upcoming', t.dueAt - prefs.upcomingMins * 60_000, 'Coming up', `Due in ${minutes(prefs.upcomingMins)}, at ${formatTime(t.dueAt)}.`),
    );
  }
  // Two in the same minute become one: the saved reminder first, then overdue, then upcoming.
  const minute = (a: Alarm) => Math.floor(a.at / 60_000);
  return all.filter((a, i) => !all.slice(0, i).some((b) => minute(b) === minute(a)));
}

/** Every alarm that should be set, soonest first, including ones that are only just due. */
export function wantedAlarms(tasks: AlarmTask[], prefs: NotifyPrefs, now: number): Alarm[] {
  return tasks
    .flatMap((t) => alarmsFor(t, prefs))
    .filter((a) => a.at > now - GRACE_MS)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_ALARMS);
}

export type SetAlarm = { identifier: string; taskId?: unknown; key?: unknown };

/**
 * What to change so the phone matches `wanted`. Unchanged alarms are left alone, so running it again
 * does nothing. `complete` is false until the server has confirmed the task list (for example when the
 * app starts offline): then only alarms of tasks that are known are cancelled.
 */
export function alarmChanges(set: SetAlarm[], wanted: Alarm[], known: Set<string>, complete: boolean, now: number) {
  const byId = new Map(wanted.map((a) => [a.id, a]));
  const same = new Set<string>();
  const cancel: string[] = [];
  for (const s of set) {
    if (!isTaskAlarm(s.identifier)) continue; // the daily reminder, or another app's in Expo Go
    const w = byId.get(s.identifier);
    if (w && s.key === alarmKey(w)) same.add(w.id);
    else if (w && w.at > now) continue; // set again below under the same id, which replaces it
    else if (complete || known.has(String(s.taskId))) cancel.push(s.identifier);
  }
  return { cancel, add: wanted.filter((a) => a.at > now && !same.has(a.id)) };
}

/* ------------------------------- Task activity ------------------------------ */

export type SeenTask = Pick<Task, 'title' | 'dueAt' | 'hasTime' | 'completed' | 'remindAt'>;
export type Activity = { taskId: string; project: boolean; title: string; body: string };

/**
 * What the user just did on this phone, from two versions of the task list. Changes arriving from the
 * server (`pending` false: another phone, or the first load) are not announced.
 */
export function taskActivity(
  before: Map<string, SeenTask> | null,
  items: { task: AlarmTask; pending: boolean }[],
  now: number,
): Activity[] {
  if (!before) return [];
  const out: Activity[] = [];
  for (const { task: t, pending } of items) {
    if (!pending) continue;
    const was = before.get(t.id);
    const say = (title: string, body: string) => out.push({ taskId: t.id, project: !!t.projectId, title: `${title}: ${clip(t.title)}`, body });
    const due = `Due ${when(t.dueAt, t.hasTime, now)}.`;
    const remind = t.remindAt != null && t.remindAt > now ? ` Reminder ${when(t.remindAt, true, now)}.` : '';
    if (!was) say('Task added', due + remind);
    else if (!was.completed && t.completed) say('Task completed', 'Well done.');
    else if (!t.completed && (was.dueAt !== t.dueAt || was.hasTime !== t.hasTime || was.remindAt !== t.remindAt)) {
      say('Task updated', due + (remind || (was.remindAt !== t.remindAt && t.remindAt == null ? ' Reminder removed.' : '')));
    }
  }
  return out;
}

/* -------------------------------- Form and taps ------------------------------- */

/** A sensible first suggestion: 30 minutes before the due time, or 9 AM that day, if still ahead. */
export function suggestReminder(dueAt: number, hasTime: boolean, now: number) {
  const first = hasTime ? dueAt - 30 * 60_000 : new Date(dueAt).setHours(9, 0, 0, 0);
  if (first > now) return first;
  if (hasTime && dueAt > now) return dueAt;
  const step = 5 * 60_000;
  return Math.ceil((now + step) / step) * step;
}

/** A new or changed reminder must be ahead; one that already went off may stay as it is. */
export const reminderError = (remindAt: number | null, saved: number | null, now: number) =>
  remindAt != null && remindAt !== saved && remindAt <= now ? 'Choose a reminder time that is still ahead.' : null;

/** Where a tapped task notification goes: the task, or the overdue list. Null if it isn't one of these. */
export function taskHref(data: Record<string, unknown> | null | undefined): Href | null {
  if (data?.kind !== TASK_KIND) return null;
  const id = data.taskId;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id)) return tasksHref('overdue');
  return data.project ? { pathname: '/projects/task/[id]', params: { id } } : { pathname: '/task/[id]', params: { id } };
}
