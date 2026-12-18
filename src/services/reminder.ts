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
import { pushAvailable, saveDevice } from './push';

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

/** Local transport: a scheduled notification on the phone (Expo Go, and wherever push is not available). */
const localApi: ReminderApi = {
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
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL_ID },
    });
  },
};

const store: ReminderStore = {
  get: () => AsyncStorage.getItem(STORAGE_KEY),
  set: (value) => AsyncStorage.setItem(STORAGE_KEY, value),
};

/**
 * Push transport (installed app on Android): the server sends the reminder through FCM. The phone
 * only saves its registration. The FCM reminder is listed as "ours" so every change first turns it
 * off, exactly like the local one, and any local reminder left from Expo Go is cancelled too, so
 * the two never both arrive.
 */
const pushApi: ReminderApi = {
  permission: localApi.permission,
  request: localApi.request,
  async scheduled() {
    return [...(await localApi.scheduled()), { identifier: REMINDER_ID, kind: REMINDER_KIND }];
  },
  async cancel(identifier) {
    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined);
    if (identifier === REMINDER_ID) {
      const s = await loadReminder(store);
      await saveDevice({ enabled: false, hour: s.hour, minute: s.minute }, true);
    }
  },
  async scheduleDaily(_identifier, hour, minute) {
    await ensureChannel(); // the FCM message names this channel
    await saveDevice({ enabled: true, hour, minute });
  },
};

const api = pushAvailable() ? pushApi : localApi;

export const getReminder = () => loadReminder(store);
export const turnOnReminder = (hour: number, minute: number) => enableReminder(api, store, hour, minute);
export const setReminderTime = (hour: number, minute: number) => changeReminderTime(api, store, hour, minute);
export const turnOffReminder = () => disableReminder(api, store);
export const syncDailyReminder = () => syncReminder(api, store);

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

/** True for a tap on our reminder (not a dismiss or another app's notification). */
export function isReminderTap(r: Notifications.NotificationResponse | null) {
  if (!r || r.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return false;
  const { content, trigger } = r.notification.request;
  // A local reminder carries it in content.data; an FCM one shown by Android in remoteMessage.data.
  const remote = trigger && 'remoteMessage' in trigger ? trigger.remoteMessage?.data : undefined;
  return content.data?.kind === REMINDER_KIND || remote?.kind === REMINDER_KIND;
}

/** Push transport only: keeps the stored FCM token current when Android replaces it. */
export const usesPush = () => api === pushApi;
