/**
 * The daily planner reminder's rules, kept apart from expo-notifications and AsyncStorage so they can
 * be tested: the app passes in the real ones (src/services/reminder.ts), the tests pass in fakes.
 *
 * Only one reminder ever exists. It always has the same identifier, and every change first cancels
 * anything of ours that is scheduled (also a copy left by an older version) before scheduling again.
 * Nothing else that is scheduled is touched: Expo Go shares notifications between projects.
 */
export type ReminderSettings = { enabled: boolean; hour: number; minute: number };

export const REMINDER_ID = 'wedo-daily-planner-reminder';
export const REMINDER_KIND = 'daily-planner';
export const DEFAULT_REMINDER: ReminderSettings = { enabled: false, hour: 8, minute: 0 };

export type Permission = 'granted' | 'denied' | 'undetermined';

export interface ReminderApi {
  permission(): Promise<Permission>;
  /** Asks the user; true when allowed. */
  request(): Promise<boolean>;
  scheduled(): Promise<{ identifier: string; kind?: unknown }[]>;
  cancel(identifier: string): Promise<void>;
  /** Repeats every day at hour:minute in the phone's own time zone. */
  scheduleDaily(identifier: string, hour: number, minute: number): Promise<unknown>;
  /**
   * Present when a server sends the reminder (FCM push): it gets the wanted settings, on or off, in
   * one call, and nothing is scheduled on the phone. Local leftovers are still cancelled first.
   */
  remote?(settings: ReminderSettings): Promise<void>;
}

export interface ReminderStore {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
}

const validHour = (h: unknown): h is number => Number.isInteger(h) && (h as number) >= 0 && (h as number) <= 23;
const validMinute = (m: unknown): m is number => Number.isInteger(m) && (m as number) >= 0 && (m as number) <= 59;

/** Saved settings, or the defaults when nothing (or something unreadable) is saved. */
export function parseReminder(raw: string | null): ReminderSettings {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v.enabled === 'boolean' && validHour(v.hour) && validMinute(v.minute)) {
      return { enabled: v.enabled, hour: v.hour, minute: v.minute };
    }
  } catch {
    // fall through to the defaults
  }
  return { ...DEFAULT_REMINDER };
}

export const loadReminder = async (store: ReminderStore) => parseReminder(await store.get());

const save = (store: ReminderStore, s: ReminderSettings) => store.set(JSON.stringify(s));

/** Cancels every reminder of ours, then schedules the one the settings ask for. */
async function apply(api: ReminderApi, s: ReminderSettings) {
  for (const n of await api.scheduled()) {
    if (n.identifier === REMINDER_ID || n.kind === REMINDER_KIND) await api.cancel(n.identifier);
  }
  if (api.remote) await api.remote(s);
  else if (s.enabled) await api.scheduleDaily(REMINDER_ID, s.hour, s.minute);
}

export type ReminderResult = { settings: ReminderSettings; status: 'on' | 'off' | 'denied' };

/** Turns the reminder on at hour:minute, asking for permission first if needed. */
export async function enableReminder(api: ReminderApi, store: ReminderStore, hour: number, minute: number): Promise<ReminderResult> {
  if (!validHour(hour) || !validMinute(minute)) throw new Error('Invalid reminder time');
  const allowed = (await api.permission()) === 'granted' || (await api.request());
  if (!allowed) {
    const settings = { enabled: false, hour, minute };
    await save(store, settings);
    await apply(api, settings);
    return { settings, status: 'denied' };
  }
  const settings = { enabled: true, hour, minute };
  await save(store, settings);
  await apply(api, settings);
  return { settings, status: 'on' };
}

/** A new time: reschedules when the reminder is on, otherwise only remembers it. */
export async function changeReminderTime(api: ReminderApi, store: ReminderStore, hour: number, minute: number): Promise<ReminderResult> {
  const current = await loadReminder(store);
  if (current.enabled) return enableReminder(api, store, hour, minute);
  if (!validHour(hour) || !validMinute(minute)) throw new Error('Invalid reminder time');
  const settings = { enabled: false, hour, minute };
  await save(store, settings);
  return { settings, status: 'off' };
}

export async function disableReminder(api: ReminderApi, store: ReminderStore): Promise<ReminderResult> {
  const settings = { ...(await loadReminder(store)), enabled: false };
  await save(store, settings);
  await apply(api, settings);
  return { settings, status: 'off' };
}

/**
 * On app start: makes what's scheduled match what's saved, so a restart or an update never leaves
 * zero or two reminders. If notifications were blocked since, nothing is scheduled and it says so.
 */
export async function syncReminder(api: ReminderApi, store: ReminderStore): Promise<ReminderResult> {
  const settings = await loadReminder(store);
  if (!settings.enabled) {
    await apply(api, settings);
    return { settings, status: 'off' };
  }
  if ((await api.permission()) !== 'granted') {
    await apply(api, { ...settings, enabled: false });
    return { settings, status: 'denied' };
  }
  await apply(api, settings);
  return { settings, status: 'on' };
}

/** "8:00 AM" style label for hour:minute. */
export function reminderLabel(hour: number, minute: number) {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
