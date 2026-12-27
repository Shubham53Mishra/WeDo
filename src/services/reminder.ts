import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import {
  changeReminderTime,
  disableReminder,
  enableReminder,
  loadReminder,
  REMINDER_ID,
  REMINDER_KIND,
  syncReminder,
  type ReminderApi,
  type ReminderStore,
} from '@/utils/reminder';

/** Where the planner opens when the reminder is tapped. */
export const PLANNER_URL = '/planner';

const CHANNEL_ID = 'daily-reminders';
const STORAGE_KEY = 'wedo.dailyPlannerReminder';

/** A normal channel: default importance (tray and the usual sound, no heads-up popup), the phone's own sound. */
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Daily reminders',
    description: 'Your daily planner reminder',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
  });
}

/** A daily alarm on the phone: exact, and it works with the app closed, offline and after a restart. */
const api: ReminderApi = {
  async permission() {
    const p = await Notifications.getPermissionsAsync();
    return p.granted ? 'granted' : p.status === 'denied' ? 'denied' : 'undetermined';
  },
  async request() {
    // Android 13 only shows the permission prompt once a channel exists.
    await ensureChannel();
    const p = await Notifications.requestPermissionsAsync();
    return p.granted;
  },
  async scheduled() {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    return all.map((n) => ({ identifier: n.identifier, kind: n.content.data?.kind }));
  },
  cancel: (identifier) => Notifications.cancelScheduledNotificationAsync(identifier),
  async scheduleDaily(identifier, hour, minute) {
    await ensureChannel();
    return Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: 'Daily Planner Reminder',
        body: 'What are your plans for today? Add your daily tasks and stay productive.',
        data: { kind: REMINDER_KIND, url: PLANNER_URL },
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: CHANNEL_ID,
        delivery: 'alarmClock', // not moved by battery savers
      },
    });
  },
};

const store: ReminderStore = {
  get: () => AsyncStorage.getItem(STORAGE_KEY),
  set: (value) => AsyncStorage.setItem(STORAGE_KEY, value),
};

export const getReminder = () => loadReminder(store);
export const turnOnReminder = (hour: number, minute: number) => enableReminder(api, store, hour, minute);
export const setReminderTime = (hour: number, minute: number) => changeReminderTime(api, store, hour, minute);
export const turnOffReminder = () => disableReminder(api, store);
export const syncDailyReminder = () => syncReminder(api, store);
/** Signed out: no reminder until the next sign-in. The saved time is kept. */
export const cancelDailyReminder = () => Notifications.cancelScheduledNotificationAsync(REMINDER_ID);

/** Shown while the app is open: in the tray like any notification, with the phone's usual sound. */
export function setForegroundBehaviour() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** The data of a tapped notification, or null when it wasn't a tap (for example a dismiss). */
export function tapData(r: Notifications.NotificationResponse | null): Record<string, unknown> | null {
  if (!r || r.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return null;
  const { content, trigger } = r.notification.request;
  // A local reminder carries it in content.data; an FCM one shown by Android in remoteMessage.data.
  const remote = trigger && 'remoteMessage' in trigger ? trigger.remoteMessage?.data : undefined;
  return { ...remote, ...content.data };
}

/** True for a tap on our reminder (not a dismiss or another app's notification). */
export const isReminderTap = (r: Notifications.NotificationResponse | null) => tapData(r)?.kind === REMINDER_KIND;

