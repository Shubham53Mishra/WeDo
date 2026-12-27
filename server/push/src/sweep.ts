import type { DocumentReference, Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import type { Message } from 'firebase-admin/messaging';
import { isValidTimeZone, nextSendAt, slotKey } from './schedule.js';

/** What the sweep needs from FCM: the Admin SDK's messaging(), or a stand-in in tests. */
export interface Sender {
  send(message: Message): Promise<string>;
}

export const REMINDER = {
  title: 'Daily Planner Reminder',
  body: 'What are your plans for today? Add your daily tasks and stay productive.',
  channelId: 'daily-reminders',
  kind: 'daily-planner',
  url: '/planner',
};

/** A reminder more than this late (e.g. after an outage) is skipped, not sent at an odd hour. */
export const STALE_MS = 2 * 60 * 60 * 1000;

/** A normal notification: the phone's "Daily reminders" channel and default sound; tapping opens the planner. */
export const reminderMessage = (token: string): Message => ({
  token,
  notification: { title: REMINDER.title, body: REMINDER.body },
  data: { kind: REMINDER.kind, url: REMINDER.url },
  android: {
    priority: 'normal',
    notification: { channelId: REMINDER.channelId, sound: 'default' },
  },
});

/** The token will never work again: the device registration is removed. */
export const GONE = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);
/** FCM or the network failed for now: the claim is undone so the next run tries again. */
export const RETRY = new Set([
  'messaging/internal-error',
  'messaging/server-unavailable',
  'messaging/unknown-error',
  'messaging/message-rate-exceeded',
  'messaging/device-message-rate-exceeded',
  'app/network-error',
  'app/network-timeout',
]);

export type SweepResult = {
  due: number;
  sent: number;
  skipped: number;
  stale: number;
  removed: number;
  retrying: number;
  failed: number;
  deferred: number;
  errors: Record<string, number>;
};

export type SweepOptions = {
  /** Devices read per query. */
  pageSize?: number;
  /** How many devices are handled at the same time. */
  concurrency?: number;
  /** Epoch ms after which no new device is started, so the run ends before its timeout. */
  deadline?: number;
  /** The clock used for the deadline (the tests' `now` is a fixed date). */
  clock?: () => number;
};

type Device = { token: string; timeZone: string; enabled: boolean; hour: number; minute: number; nextSendAt: number | null; lastSent?: string | null };
type Claim = { token: string; before: { nextSendAt: number; lastSent: string | null }; next: number; key: string };
type Outcome = { claim: Claim } | { skip: 'not-due' | 'sent-already' | 'stale' | 'bad-zone' };

/**
 * Sends every reminder that is due. Each device is first claimed in a transaction: its nextSendAt
 * moves to the next day and lastSent records the slot (local day and time). A retry, an overlapping
 * run or the app saving the same settings again can't send that slot twice, while a new time is a
 * new slot and is still sent the same day. A token in several registrations gets one message per run.
 */
export async function sweep(db: Firestore, sender: Sender, now: number, options: SweepOptions = {}): Promise<SweepResult> {
  const { pageSize = 200, concurrency = 10, deadline = Infinity, clock = Date.now } = options;
  const result: SweepResult = { due: 0, sent: 0, skipped: 0, stale: 0, removed: 0, retrying: 0, failed: 0, deferred: 0, errors: {} };
  const tokens = new Set<string>();
  let cursor: QueryDocumentSnapshot | undefined;

  for (;;) {
    let query = db.collectionGroup('devices').where('nextSendAt', '<=', now).orderBy('nextSendAt').limit(pageSize);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    result.due += page.size;

    for (let i = 0; i < page.docs.length; i += concurrency) {
      if (clock() >= deadline) {
        result.deferred += page.docs.length - i; // still due: the next run picks them up
        return result;
      }
      await Promise.all(page.docs.slice(i, i + concurrency).map((d) => handle(db, sender, d.ref, now, tokens, result)));
    }
    if (page.size < pageSize) return result;
    cursor = page.docs[page.docs.length - 1];
  }
}

async function handle(db: Firestore, sender: Sender, ref: DocumentReference, now: number, tokens: Set<string>, result: SweepResult) {
  const outcome = await claim(db, ref, now);
  if ('skip' in outcome) {
    if (outcome.skip === 'stale') result.stale++;
    else result.skipped++;
    return;
  }
  const { claim: c } = outcome;
  if (tokens.has(c.token)) {
    result.skipped++;
    return;
  }
  tokens.add(c.token);

  try {
    await sender.send(reminderMessage(c.token));
    result.sent++;
  } catch (e) {
    const code = (e as { code?: string }).code ?? 'unknown';
    result.errors[code] = (result.errors[code] ?? 0) + 1;
    if (GONE.has(code)) {
      if (await removeIfToken(db, ref, c.token)) result.removed++;
    } else if (RETRY.has(code)) {
      await unclaim(db, ref, c);
      result.retrying++;
    } else {
      result.failed++; // e.g. a malformed message: not retried, so it can't repeat every run
    }
  }
}

function claim(db: Firestore, ref: DocumentReference, now: number): Promise<Outcome> {
  return db.runTransaction(async (tx): Promise<Outcome> => {
    const d = (await tx.get(ref)).data() as Device | undefined;
    if (!d || !d.enabled || d.nextSendAt == null || d.nextSendAt > now) return { skip: 'not-due' };
    if (!isValidTimeZone(d.timeZone)) {
      tx.update(ref, { enabled: false, nextSendAt: null });
      return { skip: 'bad-zone' };
    }
    const next = nextSendAt(d.timeZone, d.hour, d.minute, now);
    if (now - d.nextSendAt > STALE_MS) {
      tx.update(ref, { nextSendAt: next });
      return { skip: 'stale' };
    }
    const key = slotKey(d.timeZone, d.hour, d.minute, d.nextSendAt);
    if (d.lastSent === key) {
      tx.update(ref, { nextSendAt: next });
      return { skip: 'sent-already' };
    }
    tx.update(ref, { nextSendAt: next, lastSent: key });
    return { claim: { token: d.token, before: { nextSendAt: d.nextSendAt, lastSent: d.lastSent ?? null }, next, key } };
  });
}

/** Puts the device back as it was, unless the phone changed it in the meantime. */
function unclaim(db: Firestore, ref: DocumentReference, c: Claim) {
  return db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() as Device | undefined;
    if (d && d.nextSendAt === c.next && d.lastSent === c.key && d.token === c.token) {
      tx.update(ref, { nextSendAt: c.before.nextSendAt, lastSent: c.before.lastSent });
    }
  });
}

/** Deletes the registration only if it still holds the dead token (the phone may have sent a new one). */
export function removeIfToken(db: Firestore, ref: DocumentReference, token: string) {
  return db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() as Device | undefined;
    if (!d || d.token !== token) return false;
    tx.delete(ref);
    return true;
  });
}
