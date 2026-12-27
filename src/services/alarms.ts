import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import type { ProjectTask, Task } from '@/types';
import {
  alarmChanges,
  alarmKey,
  isTaskAlarm,
  parsePrefs,
  TASK_KIND,
  wantedAlarms,
  type Activity,
  type Alarm,
  type NotifyPrefs,
} from '@/utils/alarms';
import { pushAvailable, syncPush } from './push';

/**
 * Sets the phone's own alarms for tasks (rules in src/utils/alarms.ts). Android keeps them while the app
 * is closed and expo-notifications sets them again after a restart.
 */
const PREFS_KEY = 'wedo.notify';
const ASKED_KEY = 'wedo.notifyAsked';

/** The channel ids are also used by the push server (server/push/src/tasks.ts). */
const CHANNELS = {
  remind: 'task-reminders',
  upcoming: 'task-reminders',
  overdue: 'overdue-tasks',
  activity: 'task-activity',
} as const;

let channels: Promise<unknown> | null = null;
/** Reminders pop up on screen; activity only goes to the tray. People can change both in the phone's settings. */
function ensureChannels() {
  if (Platform.OS !== 'android') return Promise.resolve();
  const add = (id: string, name: string, description: string, importance: AndroidImportance) =>
    Notifications.setNotificationChannelAsync(id, { name, description, importance, sound: 'default' });
  channels ??= Promise.all([
    add(CHANNELS.remind, 'Task reminders', 'Reminders you set, and tasks coming up', AndroidImportance.HIGH),
    add(CHANNELS.overdue, 'Overdue tasks', 'When a task passes its due time', AndroidImportance.HIGH),
    add(CHANNELS.activity, 'Task activity', 'Tasks added, changed or completed', AndroidImportance.DEFAULT),
  ]).catch((e) => {
    channels = null;
    throw e;
  });
  return channels;
}

/* --------------------------------- Switches --------------------------------- */

const listeners = new Set<() => void>();
export const getPrefs = async () => parsePrefs(await AsyncStorage.getItem(PREFS_KEY));
export async function savePrefs(prefs: NotifyPrefs) {
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  listeners.forEach((l) => l());
}
export function onPrefsChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Android 13+ needs permission. It's asked for once by itself; `ask` (a switch being turned on) asks again. */
export async function notificationsAllowed(ask = false) {
  await ensureChannels(); // Android 13 only shows the prompt once a channel exists
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return true;
  if (!p.canAskAgain || (!ask && (await AsyncStorage.getItem(ASKED_KEY)))) return false;
  await AsyncStorage.setItem(ASKED_KEY, '1');
  return (await Notifications.requestPermissionsAsync()).granted;
}

/* ---------------------------------- Alarms ---------------------------------- */

const setAlarm = (a: Alarm) =>
  Notifications.scheduleNotificationAsync({
    identifier: a.id,
    content: {
      title: a.title,
      body: a.body,
      sound: 'default',
      data: { kind: TASK_KIND, taskId: a.taskId, project: a.project ? '1' : '', key: alarmKey(a) },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: a.at,
      channelId: CHANNELS[a.type],
      // A time the user chose must not be moved by battery savers; it shows a small alarm icon.
      delivery: a.type === 'remind' ? 'alarmClock' : 'bestEffort',
    },
  });

export type TaskList = {
  tasks: (Task | ProjectTask)[];
  /** The server has confirmed the list, so a task that isn't in it is really gone. */
  complete: boolean;
};

async function apply({ tasks, complete }: TaskList) {
  const allowed = await notificationsAllowed();
  const prefs = await getPrefs();
  const now = Date.now();
  const set = (await Notifications.getAllScheduledNotificationsAsync()).map((n) => ({
    identifier: n.identifier,
    taskId: n.content.data?.taskId,
    key: n.content.data?.key,
  }));
  const { cancel, add } = alarmChanges(set, wantedAlarms(tasks, prefs, now), new Set(tasks.map((t) => t.id)), complete, now);
  for (const id of cancel) await Notifications.cancelScheduledNotificationAsync(id);
  for (const a of add) await setAlarm(a);
  // Only once every alarm is really set: from here the server leaves these tasks to the phone.
  if (pushAvailable()) tellServer({ allowed, prefs, alarmsSet: complete });
}

/** Not waited for: alarms never depend on the network. While one is under way, only the newest waits. */
type Registration = Parameters<typeof syncPush>[0];
let telling = false;
let untold: Registration | null = null;
let retry: ReturnType<typeof setTimeout> | undefined;
async function tellServer(registration: Registration) {
  clearTimeout(retry);
  untold = registration;
  if (telling) return;
  telling = true;
  while (untold && !signedOut) {
    const next: Registration = untold;
    untold = null;
    try {
      await syncPush(next);
    } catch (e) {
      console.warn('push registration failed', e); // offline, most likely
      const again = untold ?? next;
      untold = null;
      retry = setTimeout(() => tellServer(again), 30_000);
    }
  }
  telling = false;
}

/** One change at a time; while one runs, only the newest list waits. */
let running = false;
let waiting: TaskList | null = null;
let signedOut = false;
export async function syncAlarms(list: TaskList) {
  signedOut = false;
  waiting = list;
  if (running) return;
  running = true;
  try {
    while (waiting) {
      const next: TaskList = waiting;
      waiting = null;
      await apply(next).catch((e) => console.warn('notification sync failed', e));
    }
  } finally {
    running = false;
    if (signedOut) await cancelTaskAlarms();
  }
}

/** Signed out: nothing of this account may show on the phone any more. */
export async function cancelTaskAlarms() {
  signedOut = true;
  clearTimeout(retry);
  waiting = null;
  untold = null;
  for (const n of await Notifications.getAllScheduledNotificationsAsync()) {
    if (isTaskAlarm(n.identifier)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
}

/** Shows what was just done to a task. One per task: a newer one replaces it. */
export async function showActivity(items: Activity[]) {
  if (!items.length || !(await getPrefs()).activity) return;
  await ensureChannels();
  for (const a of items) {
    await Notifications.scheduleNotificationAsync({
      identifier: `wedo-activity-${a.taskId}`,
      content: {
        title: a.title,
        body: a.body,
        sound: 'default',
        data: { kind: TASK_KIND, taskId: a.taskId, project: a.project ? '1' : '' },
      },
      trigger: { channelId: CHANNELS.activity },
    });
  }
}
