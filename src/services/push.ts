import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { firebaseAuth } from '@/lib/firebase';
import type { DeviceEnv } from '@/utils/devices';
import type { ReminderSettings } from '@/utils/reminder';
import { removeDevice, syncDevice, updateDeviceToken } from './devices';

/**
 * FCM push for the daily reminder: the phone's part is only its registration (src/services/devices.ts);
 * a scheduled Cloud Function sends the reminder. Nothing secret lives here: the server sends with its
 * own service account.
 *
 * Expo Go can't receive FCM on Android, so there (and on iOS, not set up) the reminder stays a local
 * scheduled notification instead. See src/services/reminder.ts.
 */
export const pushAvailable = () =>
  Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

const INSTALL_KEY = 'wedo.installId';

/** A random id for this installation, kept across restarts; it names the device document. */
async function installId() {
  const saved = await AsyncStorage.getItem(INSTALL_KEY);
  if (saved) return saved;
  const id = `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  await AsyncStorage.setItem(INSTALL_KEY, id);
  return id;
}

/** The phone's IANA time zone, for example "Asia/Kolkata". */
const phoneTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const env = (): DeviceEnv => ({
  token: async () => String((await Notifications.getDevicePushTokenAsync()).data),
  timeZone: phoneTimeZone(),
  now: Date.now(),
});

/** Saves the reminder settings (on at hour:minute, or off) where the server reads them. */
export async function syncPushReminder(settings: ReminderSettings) {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid) return;
  await syncDevice(uid, await installId(), settings, env());
}

/** On sign-out: this phone stops getting the signed-out user's reminders. Never blocks signing out. */
export async function forgetDevice() {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid || !pushAvailable()) return;
  await removeDevice(uid, await installId());
}

/** FCM may replace the token; the stored one is updated, keeping the reminder as it is. */
export async function refreshToken(token: string) {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid) return;
  await updateDeviceToken(uid, await installId(), token, Date.now());
}
