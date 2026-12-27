import { Timestamp, type DocumentReference, type Firestore, type Query, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import type { TokenMessage } from 'firebase-admin/messaging';
import { isValidTimeZone, localParts, nextSendAt } from './schedule.js';
import { GONE, removeIfToken, RETRY, type Sender } from './sweep.js';

/**
 * The backup for task notifications. Each phone sets its own exact alarms (src/utils/alarms.ts in the
 * app) and records when they last matched the tasks (`syncedAt`). This only sends what a phone can't
 * know about yet: tasks changed after that, for example on another phone.
 *
 * - Types, times and merging follow the app: the saved reminder, coming up (before the due time), and
 *   overdue (at the due time; tasks without a time at 9 AM the next day on the phone).
 * - Each message is recorded in taskAlerts per phone, task and type, in a transaction before sending,
 *   so overlapping runs can't repeat it. A new time allows a new message.
 * - It uses the alarm's own id as its tag: if both ever arrive, the second replaces the first.
 * - A phone that has just registered (alerts: 'new') first gets one summary of what's already overdue.
 */
export const TASK_KIND = 'wedo-task';
/** How far the last complete run got: { checkedTo }. */
export const TASK_MARK = 'system/taskSweep';

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Every run looks this far back, for tasks that reached the server late. */
export const LOOKBACK_MS = HOUR;
/** After an outage the check catches up at most this far. */
export const MAX_CATCH_UP_MS = 24 * HOUR;
/** The longest "coming up" the app offers. */
const MAX_UPCOMING_MS = HOUR;
export const ALL_DAY_OVERDUE_HOUR = 9;
/** An all-day task is stored as the start of its day; 9 AM the next day is 32 to 34 hours later. */
const ALL_DAY_MIN_MS = 32 * HOUR;
const ALL_DAY_MAX_MS = 34 * HOUR;
/** A task changed this recently may still be on its way into the phone's own alarms: the next run decides. */
const SETTLE_MS = MIN;
/** Records are kept well past the look-back, then removed. */
export const KEEP_MS = 7 * 24 * HOUR;
/** FCM stops trying to reach a switched-off phone after this. */
const TTL_MS = 24 * HOUR;

export type AlertType = 'remind' | 'upcoming' | 'overdue';
const CHANNEL: Record<AlertType, string> = { remind: 'task-reminders', upcoming: 'task-reminders', overdue: 'overdue-tasks' };

type TaskDoc = {
  title: string; dueAt: number; hasTime: boolean; completed: boolean; createdAt?: number; remindAt?: number | null; projectId?: string | null;
};
type Task = Omit<TaskDoc, 'completed'> & { ref: DocumentReference; uid: string; id: string; changedAt: number };
type Prefs = { reminders: boolean; upcoming: boolean; upcomingMins: number; overdue: boolean };
type DeviceDoc = { token: string; timeZone: string; alerts?: 'new' | 'on' | 'off'; notify?: Prefs; syncedAt?: Timestamp };
type Alert = { type: AlertType; at: number; task: Task };

export type TaskSweepResult = {
  /** Messages accepted by FCM. */
  sent: number;
  /** Left to the phone's own alarm. */
  onPhone: number;
  /** Newly registered phones handled. */
  welcomed: number;
  removed: number;
  retrying: number;
  failed: number;
  deferred: number;
  cleaned: number;
  errors: Record<string, number>;
};

export type TaskSweepOptions = {
  pageSize?: number;
  /** How many users are handled at the same time. */
  concurrency?: number;
  deadline?: number;
  clock?: () => number;
  settleMs?: number;
  onSent?: (messageId: string) => void;
};

/** The next midnight in `timeZone`: when an all-day task stored at `dueAt` is over. */
export const dayEnd = (timeZone: string, dueAt: number) => nextSendAt(timeZone, 0, 0, dueAt);
/** When a task is announced as overdue. */
export const overdueAt = (t: Pick<TaskDoc, 'dueAt' | 'hasTime'>, timeZone: string) =>
  t.hasTime ? t.dueAt : nextSendAt(timeZone, ALL_DAY_OVERDUE_HOUR, 0, dayEnd(timeZone, t.dueAt));

const clip = (s: string, n = 80) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const clockText = (timeZone: string, ms: number) => {
  const p = localParts(timeZone, ms);
  return `${p.h % 12 || 12}:${String(p.min).padStart(2, '0')} ${p.h < 12 ? 'AM' : 'PM'}`;
};
function when(t: Task, timeZone: string, now: number) {
  const a = localParts(timeZone, t.dueAt);
  const b = localParts(timeZone, now);
  const day =
    a.y === b.y && a.m === b.m && a.d === b.d
      ? 'today'
      : `on ${new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' }).format(t.dueAt)}`;
  return t.hasTime ? `${day} at ${clockText(timeZone, t.dueAt)}` : day;
}

/** The app's rules for one phone (src/utils/alarms.ts): two in the same minute become one. */
function alertsFor(task: Task, prefs: Prefs, timeZone: string): Alert[] {
  const all: Alert[] = [];
  if (prefs.reminders && task.remindAt != null) all.push({ type: 'remind', at: task.remindAt, task });
  if (prefs.overdue) all.push({ type: 'overdue', at: overdueAt(task, timeZone), task });
  if (prefs.upcoming && task.hasTime) all.push({ type: 'upcoming', at: task.dueAt - prefs.upcomingMins * MIN, task });
  const minute = (a: Alert) => Math.floor(a.at / MIN);
  return all.filter((a, i) => !all.slice(0, i).some((b) => minute(b) === minute(a)));
}

/** Worded for the time it's sent, which can be some minutes after the time that was asked for. */
export function alertMessage(token: string, { type, task }: Alert, timeZone: string, now: number): TokenMessage {
  const due = when(task, timeZone, now);
  const late = overdueAt(task, timeZone) < now;
  const title = { remind: 'Reminder', upcoming: 'Coming up', overdue: 'Overdue' }[type];
  return {
    token,
    notification: { title: `${title}: ${clip(task.title)}`, body: `${late ? 'It was due' : 'Due'} ${due}.` },
    data: { kind: TASK_KIND, taskId: task.id, project: task.projectId ? '1' : '' },
    android: {
      priority: 'high', // delivered while the phone is dozing
      ttl: TTL_MS,
      notification: { channelId: CHANNEL[type], sound: 'default', tag: `${TASK_KIND}-${type}-${task.id}` },
    },
  };
}

/** Everything already overdue in one message; a tap opens the overdue list. */
export function summaryMessage(token: string, tasks: Task[]): TokenMessage {
  const names = tasks.slice(0, 3).map((t) => clip(t.title, 60)).join(', ');
  const more = tasks.length - 3;
  return {
    token,
    notification: { title: `You have ${tasks.length} overdue tasks`, body: more > 0 ? `${names} and ${more} more` : names },
    data: { kind: TASK_KIND },
    android: {
      priority: 'high',
      ttl: TTL_MS,
      notification: { channelId: CHANNEL.overdue, sound: 'default', tag: `${TASK_KIND}-overdue` },
    },
  };
}

const toTask = (d: QueryDocumentSnapshot): Task | null => {
  const user = d.ref.parent.parent;
  if (!user || user.parent.id !== 'users') return null;
  const t = d.data() as TaskDoc;
  return {
    ref: d.ref, uid: user.id, id: d.id, title: t.title, dueAt: t.dueAt, hasTime: t.hasTime, createdAt: t.createdAt,
    remindAt: t.remindAt ?? null, projectId: t.projectId ?? null, changedAt: d.updateTime.toMillis(),
  };
};

/**
 * Whether the phone's own alarm covers this. It does when the task hasn't changed since the phone last
 * set its alarms, and also when the task it already knew was only changed after the alarm went off.
 */
function onPhone(a: Alert, syncedAt: number) {
  if (a.task.changedAt <= syncedAt) return true;
  return a.at <= a.task.changedAt && (a.task.createdAt ?? 0) <= syncedAt;
}

export async function taskSweep(db: Firestore, sender: Sender, now: number, options: TaskSweepOptions = {}): Promise<TaskSweepResult> {
  const { pageSize = 300, concurrency = 10, deadline = Infinity, clock = Date.now, settleMs = SETTLE_MS, onSent } = options;
  const result: TaskSweepResult = { sent: 0, onPhone: 0, welcomed: 0, removed: 0, retrying: 0, failed: 0, deferred: 0, cleaned: 0, errors: {} };
  const mark = db.doc(TASK_MARK);
  const checkedTo = ((await mark.get()).data()?.checkedTo as number | undefined) ?? now;
  const from = Math.max(Math.min(checkedTo, now) - LOOKBACK_MS, now - MAX_CATCH_UP_MS);

  /** Runs `job` for each item, a few at a time; what doesn't fit before the deadline is left for the next run. */
  async function each<T>(items: T[], job: (item: T) => Promise<void>) {
    for (let i = 0; i < items.length; i += concurrency) {
      if (clock() >= deadline) {
        result.deferred += items.length - i;
        return;
      }
      await Promise.all(
        items.slice(i, i + concurrency).map((item) =>
          // One user's bad data never stops the others.
          job(item).catch((e) => count(result, e, 'failed')),
        ),
      );
    }
  }

  // 1. Tasks with something to announce since the last run.
  const open = db.collectionGroup('tasks').where('completed', '==', false);
  const byDue = open.orderBy('dueAt');
  const found = await Promise.all([
    readAll(byDue.where('hasTime', '==', true).where('dueAt', '>=', from).where('dueAt', '<=', now + MAX_UPCOMING_MS), pageSize),
    readAll(
      byDue.where('hasTime', '==', false).where('dueAt', '>=', from - ALL_DAY_MAX_MS).where('dueAt', '<=', now - ALL_DAY_MIN_MS),
      pageSize,
    ),
    readAll(open.orderBy('remindAt').where('remindAt', '>=', from).where('remindAt', '<=', now), pageSize),
  ]);
  const byUser = new Map<string, Map<string, Task>>();
  for (const d of found.flat()) {
    const t = toTask(d);
    if (!t || t.changedAt > now - settleMs) continue;
    if (!byUser.has(t.uid)) byUser.set(t.uid, new Map());
    byUser.get(t.uid)!.set(t.id, t);
  }
  await each([...byUser], ([uid, tasks]) => alertUser(db, sender, uid, [...tasks.values()], from, now, result, onSent));

  // 2. Phones that have just registered.
  const fresh = await readAll(db.collectionGroup('devices').where('alerts', '==', 'new'), pageSize);
  await each(fresh, (d) => welcome(db, sender, d, from, now, result, onSent));

  // Only a complete run moves the mark, so the next one looks back over whatever was missed.
  if (!result.deferred && !result.retrying && !result.failed) await mark.set({ checkedTo: now });

  const old = await db.collection('taskAlerts').where('sentAt', '<', now - KEEP_MS).limit(300).get();
  if (!old.empty) {
    const batch = db.batch();
    old.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    result.cleaned = old.size;
  }
  return result;
}

function count(result: TaskSweepResult, e: unknown, as: 'failed' | 'retrying' | null) {
  const code = String((e as { code?: unknown }).code ?? (e as Error).name);
  result.errors[code] = (result.errors[code] ?? 0) + 1;
  if (as) result[as]++;
  return code;
}

async function readAll(query: Query, pageSize: number) {
  const docs: QueryDocumentSnapshot[] = [];
  for (;;) {
    const last = docs[docs.length - 1];
    const page = await (last ? query.startAfter(last) : query).limit(pageSize).get();
    docs.push(...page.docs);
    if (page.size < pageSize) return docs;
  }
}

const zoneOf = (d: DeviceDoc) => (isValidTimeZone(d.timeZone) ? d.timeZone : 'UTC');

async function alertUser(
  db: Firestore, sender: Sender, uid: string, tasks: Task[], from: number, now: number, result: TaskSweepResult, onSent?: TaskSweepOptions['onSent'],
) {
  const devices = await db.collection(`users/${uid}/devices`).where('alerts', '==', 'on').get();
  const jobs: { device: QueryDocumentSnapshot; data: DeviceDoc; alert: Alert }[] = [];
  const tokens = new Set<string>();
  for (const device of devices.docs) {
    const data = device.data() as DeviceDoc;
    if (!data.notify || tokens.has(data.token)) continue;
    tokens.add(data.token);
    const syncedAt = data.syncedAt?.toMillis() ?? 0;
    for (const alert of tasks.flatMap((t) => alertsFor(t, data.notify!, zoneOf(data)))) {
      if (alert.at < from || alert.at > now) continue;
      // Coming up is pointless once the task is due: the overdue alert says it then.
      if (alert.type === 'upcoming' && alert.task.dueAt <= now) continue;
      if (onPhone(alert, syncedAt)) result.onPhone++;
      else jobs.push({ device, data, alert });
    }
  }
  if (!jobs.length) return;

  const live = await liveProjects(db, uid, jobs.map((j) => j.alert.task));
  const gone = new Set<string>();
  for (const { device, data, alert } of jobs) {
    if (gone.has(device.id)) continue;
    if (alert.task.projectId && !live.has(alert.task.projectId)) continue;
    if (!(await claim(db, device.ref, alert, now))) continue;
    const outcome = await deliver(db, sender, device.ref, alertMessage(data.token, alert, zoneOf(data), now), result, onSent);
    if (outcome === 'retry') await unclaim(db, device.ref, alert, now);
    if (outcome === 'gone') gone.add(device.id);
  }
}

async function welcome(
  db: Firestore, sender: Sender, snap: QueryDocumentSnapshot, from: number, now: number, result: TaskSweepResult, onSent?: TaskSweepOptions['onSent'],
) {
  const uid = snap.ref.parent.parent!.id;
  // Claimed first: an overlapping run can't send the summary again.
  const device = await db.runTransaction(async (tx) => {
    const d = (await tx.get(snap.ref)).data() as DeviceDoc | undefined;
    if (!d || d.alerts !== 'new') return null;
    tx.update(snap.ref, { alerts: 'on' });
    return d;
  });
  if (!device) return;
  if (device.notify?.overdue) {
    const timeZone = zoneOf(device);
    const open = await db.collection(`users/${uid}/tasks`).where('completed', '==', false).get();
    const all = open.docs.map(toTask).filter((t): t is Task => !!t && (t.hasTime ? t.dueAt < now : dayEnd(timeZone, t.dueAt) <= now));
    const live = await liveProjects(db, uid, all);
    const due = all.filter((t) => !t.projectId || live.has(t.projectId)).sort((a, b) => b.dueAt - a.dueAt);

    // The recent ones would otherwise be announced again one by one by the next runs.
    const claimed: Alert[] = [];
    for (const task of due) {
      const alert: Alert = { type: 'overdue', at: overdueAt(task, timeZone), task };
      if (alert.at >= from && (await claim(db, snap.ref, alert, now))) claimed.push(alert);
    }
    if (due.length) {
      const message =
        due.length === 1
          ? alertMessage(device.token, { type: 'overdue', at: now, task: due[0] }, timeZone, now)
          : summaryMessage(device.token, due);
      if ((await deliver(db, sender, snap.ref, message, result, onSent)) === 'retry') {
        for (const a of claimed) await unclaim(db, snap.ref, a, now);
        await db.runTransaction(async (tx) => {
          const d = (await tx.get(snap.ref)).data() as DeviceDoc | undefined;
          if (d?.alerts === 'on' && d.token === device.token) tx.update(snap.ref, { alerts: 'new' });
        });
        return;
      }
    }
  }
  result.welcomed++;
}

/** Tasks of archived or deleted projects are out of the user's sight, so they're not announced. */
async function liveProjects(db: Firestore, uid: string, tasks: Task[]) {
  const ids = [...new Set(tasks.flatMap((t) => (t.projectId ? [t.projectId] : [])))];
  if (!ids.length) return new Set<string>();
  const snaps = await db.getAll(...ids.map((id) => db.doc(`users/${uid}/projects/${id}`)));
  return new Set(snaps.filter((s) => s.data()?.state === 'live').map((s) => s.id));
}

async function deliver(
  db: Firestore, sender: Sender, device: DocumentReference, message: TokenMessage, result: TaskSweepResult, onSent?: TaskSweepOptions['onSent'],
): Promise<'sent' | 'retry' | 'gone' | 'failed'> {
  try {
    const messageId = await sender.send(message);
    result.sent++;
    onSent?.(messageId);
    return 'sent';
  } catch (e) {
    const code = count(result, e, null);
    if (GONE.has(code)) {
      if (await removeIfToken(db, device, message.token)) result.removed++;
      return 'gone';
    }
    if (RETRY.has(code)) {
      result.retrying++;
      return 'retry';
    }
    result.failed++;
    return 'failed';
  }
}

const recordRef = (db: Firestore, device: DocumentReference, a: Alert) =>
  db.doc(`taskAlerts/${a.task.uid}_${device.id}_${a.type}_${a.task.id}`);

/** Records this phone, task, type and time; false if it was already sent, or the task has changed since. */
function claim(db: Firestore, device: DocumentReference, a: Alert, now: number) {
  return db.runTransaction(async (tx) => {
    const ref = recordRef(db, device, a);
    const [task, record] = await tx.getAll(a.task.ref, ref);
    const t = task.data() as TaskDoc | undefined;
    if (!t || t.completed || t.dueAt !== a.task.dueAt || t.hasTime !== a.task.hasTime || (t.remindAt ?? null) !== a.task.remindAt) return false;
    if (record.data()?.at === a.at) return false;
    tx.set(ref, { at: a.at, sentAt: now });
    return true;
  });
}

/** Nothing was delivered: the next run may send it again. */
function unclaim(db: Firestore, device: DocumentReference, a: Alert, now: number) {
  return db.runTransaction(async (tx) => {
    const ref = recordRef(db, device, a);
    const r = (await tx.get(ref)).data();
    if (r && r.at === a.at && r.sentAt === now) tx.delete(ref);
  });
}
