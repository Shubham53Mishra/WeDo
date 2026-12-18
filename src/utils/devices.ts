/**
 * What a phone writes to users/{uid}/devices/{installId} for the FCM daily reminder, decided without
 * Firestore or Expo so it can be tested. src/services/devices.ts carries the decision out.
 *
 * - Nothing changed: nothing is written (one read per app start, no writes).
 * - Only the FCM token changed: just the token, so a reminder that is due keeps its time.
 * - Turning it off never needs the token, so it works even when FCM is unavailable.
 * - lastSent belongs to the server and is never written here.
 */
import type { ReminderSettings } from './reminder';

export type StoredDevice = {
  token: string;
  platform: string;
  timeZone: string;
  enabled: boolean;
  hour: number;
  minute: number;
  nextSendAt: number | null;
  lastSent: string | null;
  updatedAt: number;
};

export type DeviceEnv = {
  /** The FCM token; only asked for when the reminder is on. */
  token: () => Promise<string>;
  /** The phone's IANA time zone, e.g. "Asia/Kolkata". */
  timeZone: string;
  now: number;
};

export type DevicePlan =
  | { kind: 'none' }
  | { kind: 'create'; data: StoredDevice }
  | { kind: 'update'; data: Partial<StoredDevice> };

/** The next time it is hour:minute on this phone (strictly after `now`), in UTC ms. */
export function nextLocal(hour: number, minute: number, now: number) {
  const d = new Date(now);
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

export async function planDevice(stored: StoredDevice | null, wanted: ReminderSettings, env: DeviceEnv): Promise<DevicePlan> {
  if (!wanted.enabled) {
    // Off: only a registration that is on needs a change. No token needed.
    if (!stored || !stored.enabled) return { kind: 'none' };
    return { kind: 'update', data: { enabled: false, nextSendAt: null, updatedAt: env.now } };
  }

  const token = await env.token();
  const sameSchedule =
    !!stored && stored.enabled && stored.nextSendAt != null &&
    stored.hour === wanted.hour && stored.minute === wanted.minute && stored.timeZone === env.timeZone;

  if (sameSchedule) {
    // Keep nextSendAt as the server left it, so opening the app never skips a reminder that is due.
    return stored!.token === token ? { kind: 'none' } : { kind: 'update', data: { token, updatedAt: env.now } };
  }

  const schedule = {
    token,
    timeZone: env.timeZone,
    enabled: true,
    hour: wanted.hour,
    minute: wanted.minute,
    nextSendAt: nextLocal(wanted.hour, wanted.minute, env.now),
    updatedAt: env.now,
  };
  if (stored) return { kind: 'update', data: schedule };
  return { kind: 'create', data: { ...schedule, platform: 'android', lastSent: null } };
}
