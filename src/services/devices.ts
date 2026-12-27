import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import type { NotifyPrefs } from '@/utils/alarms';
import { planDevice, type DeviceEnv, type StoredDevice } from '@/utils/devices';

/**
 * The phone's FCM registration in Firestore (users/{uid}/devices/{installId}). Kept free of Expo so it
 * runs against the emulator in tests; src/services/push.ts passes in the token, time zone and ids.
 */
const deviceRef = (uid: string, installId: string) => doc(firestore(), 'users', uid, 'devices', installId);

/**
 * Makes the stored registration match this phone. `alarmsSet` also records, in server time, that the
 * phone's own alarms cover every task change up to now, so the server doesn't send those again.
 */
export async function syncDevice(
  uid: string, installId: string, wanted: { allowed: boolean; prefs: NotifyPrefs; alarmsSet: boolean }, env: DeviceEnv,
) {
  const ref = deviceRef(uid, installId);
  const snap = await getDoc(ref);
  const stored = snap.exists() ? (snap.data() as StoredDevice) : null;
  const plan = await planDevice(stored, wanted.allowed, wanted.prefs, env);
  const synced = wanted.alarmsSet && wanted.allowed ? { syncedAt: serverTimestamp() } : {};
  if (plan.kind === 'create') await setDoc(ref, { ...plan.data, ...synced });
  else if (plan.kind === 'update') await updateDoc(ref, { ...plan.data, ...synced });
  else if (stored && 'syncedAt' in synced) await updateDoc(ref, { ...synced, updatedAt: env.now });
  return plan.kind;
}

/** FCM replaced the token: the stored one follows. */
export async function updateDeviceToken(uid: string, installId: string, token: string, now: number) {
  const ref = deviceRef(uid, installId);
  const snap = await getDoc(ref);
  if (!snap.exists() || snap.data().token === token) return false;
  await updateDoc(ref, { token, updatedAt: now });
  return true;
}

/**
 * On sign-out. Firestore only confirms a delete once the server has it, which never happens offline,
 * so this waits at most `waitMs`: the delete stays queued and is sent when the phone is back online,
 * and signing out is never held up.
 */
export async function removeDevice(uid: string, installId: string, waitMs = 4000): Promise<'removed' | 'queued' | 'failed'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'queued'>((resolve) => {
    timer = setTimeout(() => resolve('queued'), waitMs);
  });
  try {
    return await Promise.race([deleteDoc(deviceRef(uid, installId)).then(() => 'removed' as const), timeout]);
  } catch {
    return 'failed';
  } finally {
    clearTimeout(timer);
  }
}
