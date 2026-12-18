import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { firebaseAuth, firestore } from '@/lib/firebase';

/**
 * FCM push registration for the daily reminder. The phone stores its FCM token, time zone and chosen
 * time in users/{uid}/devices/{installId}; a scheduled Cloud Function sends the reminder from there.
 * Nothing secret lives here: the server sends with its own service account.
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

const deviceRef = (uid: string, id: string) => doc(firestore(), 'users', uid, 'devices', id);

/** The phone's IANA time zone, for example "Asia/Kolkata". */
export const phoneTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** The next time it is hour:minute on this phone, in UTC ms. */
export function nextLocal(hour: number, minute: number, now = Date.now()) {
  const d = new Date(now);
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/**
 * Saves this phone's registration: a fresh token and time zone, and the reminder on (at hour:minute)
 * or off. lastSentDay is the server's, so the stored value is kept as it is.
 */
export async function saveDevice(reminder: { enabled: boolean; hour: number; minute: number }, onlyIfSaved = false) {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid) return;
  const ref = deviceRef(uid, await installId());
  const stored = await getDoc(ref);
  if (onlyIfSaved && !stored.exists()) return; // turning off a reminder this phone never registered
  const token = await Notifications.getDevicePushTokenAsync();
  await setDoc(ref, {
    token: String(token.data),
    platform: 'android',
    timeZone: phoneTimeZone(),
    enabled: reminder.enabled,
    hour: reminder.hour,
    minute: reminder.minute,
    nextSendAt: reminder.enabled ? nextLocal(reminder.hour, reminder.minute) : null,
    lastSentDay: stored.exists() ? (stored.data().lastSentDay ?? null) : null,
    updatedAt: Date.now(),
  });
}

/** On sign-out: this phone stops getting the signed-out user's reminders. */
export async function forgetDevice() {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid || !pushAvailable()) return;
  await deleteDoc(deviceRef(uid, await installId()));
}

/** FCM may replace the token; the stored one is updated (keeping the reminder as it is). */
export async function refreshToken(token: string) {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid) return;
  const ref = deviceRef(uid, await installId());
  const stored = await getDoc(ref);
  if (!stored.exists()) return;
  const d = stored.data();
  await setDoc(ref, { ...d, token, timeZone: phoneTimeZone(), updatedAt: Date.now() });
}
