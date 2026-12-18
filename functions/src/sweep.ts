import type { DocumentReference, Firestore } from 'firebase-admin/firestore';
import type { Message } from 'firebase-admin/messaging';
import { isValidTimeZone, localDay, nextSendAt } from './schedule';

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

/** FCM errors that mean the token will never work again: the device registration is removed. */
const GONE = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

export type SweepResult = { due: number; sent: number; skipped: number; removed: number; failed: number };

type Device = { token: string; timeZone: string; enabled: boolean; hour: number; minute: number; nextSendAt: number | null; lastSentDay: string | null };

/**
 * Sends every reminder that is due. Each device is first claimed in a transaction that moves its
 * nextSendAt to the following day and records the local day, so a retry, an overlapping run or a
 * client resetting nextSendAt can't send it twice on the same day. A token shared by several
 * registrations gets one message per run.
 */
export async function sweep(db: Firestore, sender: Sender, now: number, limit = 500): Promise<SweepResult> {
  const result: SweepResult = { due: 0, sent: 0, skipped: 0, removed: 0, failed: 0 };
  const snap = await db.collectionGroup('devices').where('nextSendAt', '<=', now).orderBy('nextSendAt').limit(limit).get();
  result.due = snap.size;
  const tokens = new Set<string>();

  for (const docSnap of snap.docs) {
    const ref = docSnap.ref as DocumentReference;
    const claim = await db.runTransaction(async (tx) => {
      const fresh = await tx.get(ref);
      const d = fresh.data() as Device | undefined;
      if (!d || !d.enabled || d.nextSendAt == null || d.nextSendAt > now) return null;
      if (!isValidTimeZone(d.timeZone)) {
        tx.update(ref, { enabled: false, nextSendAt: null });
        return null;
      }
      const next = nextSendAt(d.timeZone, d.hour, d.minute, now);
      const day = localDay(d.timeZone, now);
      if (d.lastSentDay === day) {
        tx.update(ref, { nextSendAt: next }); // already sent today
        return null;
      }
      tx.update(ref, { nextSendAt: next, lastSentDay: day });
      return d.token;
    });

    if (!claim || tokens.has(claim)) {
      result.skipped++;
      continue;
    }
    tokens.add(claim);
    try {
      await sender.send(reminderMessage(claim));
      result.sent++;
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (GONE.has(code)) {
        await ref.delete();
        result.removed++;
      } else {
        result.failed++; // e.g. FCM unavailable; it's tried again tomorrow
      }
    }
  }
  return result;
}
