import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { firebaseAuth } from '@/lib/firebase';
import type { NotifyPrefs } from '@/utils/alarms';
import type { DeviceEnv } from '@/utils/devices';
import { removeDevice, syncDevice, updateDeviceToken } from './devices';

/**
 * FCM push, the backup for the alarms the phone sets itself (src/services/alarms.ts). The phone's part is
 * only its registration (src/services/devices.ts); the push server (server/push) sends the messages with
 * its own service account, so nothing secret lives here.
 *
 * Expo Go can't receive FCM on Android, so there (and on iOS, not set up) only the alarms are used.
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

/** One registration change at a time. */
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const next = last.then(job, job);
  last = next.catch(() => undefined);
  return next;
}

/** Registers this phone with the push server, the backup for the alarms it sets itself. */
export const syncPush = (wanted: { allowed: boolean; prefs: NotifyPrefs; alarmsSet: boolean }) =>
  inTurn(async () => {
    const uid = firebaseAuth().currentUser?.uid;
    if (!uid) return;
    await syncDevice(uid, await installId(), wanted, env());
  });

/** On sign-out: this phone stops getting the signed-out user's notifications. Never blocks signing out. */
export async function forgetDevice() {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid || !pushAvailable()) return;
  await removeDevice(uid, await installId());
  // Drops the token itself as well, so nothing more arrives here even if the delete is still queued.
  // The next sign-in gets a new one.
  await Promise.race([
    Notifications.unregisterForNotificationsAsync().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
}

/** FCM may replace the token; the stored one is updated. */
export async function refreshToken(token: string) {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid) return;
  await updateDeviceToken(uid, await installId(), token, Date.now());
}
