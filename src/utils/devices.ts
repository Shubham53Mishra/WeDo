/**
 * What a phone writes to users/{uid}/devices/{installId}, decided without Firestore or Expo so it can
 * be tested. src/services/devices.ts carries the decision out.
 *
 * The phone sets its own exact alarms (src/utils/alarms.ts). The push server (server/push) is the backup:
 * it only sends for tasks changed after `syncedAt`, the last time this phone's alarms matched them.
 */
import { DEFAULT_REMINDER } from './reminder';
import type { NotifyPrefs } from './alarms';

/** The switches the server follows. */
export type ServerPrefs = Omit<NotifyPrefs, 'activity'>;

export type StoredDevice = {
  token: string;
  platform: string;
  timeZone: string;
  /** The daily reminder sent by the server, for app versions that don't set it on the phone themselves. */
  enabled: boolean;
  hour: number;
  minute: number;
  nextSendAt: number | null;
  lastSent: string | null;
  /** 'new' asks the server for one summary of what is already overdue; the server then sets 'on'. */
  alerts?: 'new' | 'on' | 'off';
  notify?: ServerPrefs;
  updatedAt: number;
};

export type DeviceEnv = {
  /** The FCM token; only asked for when notifications are allowed. */
  token: () => Promise<string>;
  /** The phone's IANA time zone, e.g. "Asia/Kolkata". */
  timeZone: string;
  now: number;
};

export type DevicePlan =
  | { kind: 'none' }
  | { kind: 'create'; data: StoredDevice }
  | { kind: 'update'; data: Partial<StoredDevice> };

const serverPrefs = ({ reminders, upcoming, upcomingMins, overdue }: NotifyPrefs): ServerPrefs => ({ reminders, upcoming, upcomingMins, overdue });
const samePrefs = (a: ServerPrefs | undefined, b: ServerPrefs) =>
  !!a && a.reminders === b.reminders && a.upcoming === b.upcoming && a.upcomingMins === b.upcomingMins && a.overdue === b.overdue;

/** Nothing changed: nothing is written. lastSent belongs to the server and is never written here. */
export async function planDevice(stored: StoredDevice | null, allowed: boolean, prefs: NotifyPrefs, env: DeviceEnv): Promise<DevicePlan> {
  const data: Partial<StoredDevice> = {};
  // The daily reminder is an alarm on this phone now, so the server must not send it as well.
  if (stored?.enabled) Object.assign(data, { enabled: false, nextSendAt: null });

  if (!allowed) {
    // Notifications are blocked. Works without FCM, so no token is asked for.
    if (stored?.alerts && stored.alerts !== 'off') data.alerts = 'off';
  } else {
    const token = await env.token();
    const notify = serverPrefs(prefs);
    if (!stored) {
      return {
        kind: 'create',
        data: {
          token, platform: 'android', timeZone: env.timeZone, ...DEFAULT_REMINDER, nextSendAt: null, lastSent: null,
          alerts: 'new', notify, updatedAt: env.now,
        },
      };
    }
    if (stored.token !== token) data.token = token;
    if (stored.timeZone !== env.timeZone) data.timeZone = env.timeZone;
    if (stored.alerts !== 'new' && stored.alerts !== 'on') data.alerts = 'new';
    if (!samePrefs(stored.notify, notify)) data.notify = notify;
  }
  return Object.keys(data).length ? { kind: 'update', data: { ...data, updatedAt: env.now } } : { kind: 'none' };
}
