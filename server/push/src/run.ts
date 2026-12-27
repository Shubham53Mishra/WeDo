import type { Firestore } from 'firebase-admin/firestore';
import { sweep, type Sender } from './sweep.js';
import { taskSweep, TASK_MARK } from './tasks.js';

export type RunOptions = {
  /** Epoch ms after which nothing new is started. */
  deadline: number;
  /** Do nothing if a complete run finished less than this long ago (the backup schedule). */
  skipIfWithinMs?: number;
};

/**
 * One check of everything that is due: the daily planner reminders (for app versions that
 * don't set them on the phone), then the task notifications the phones can't know about yet. Both claim
 * each message before sending it, so any number of schedulers can call this, also at the same time.
 * A failure in one never stops the other.
 */
export async function runPush(db: Firestore, sender: Sender, now: number, { deadline, skipIfWithinMs }: RunOptions) {
  if (skipIfWithinMs) {
    const checkedTo = (await db.doc(TASK_MARK).get()).data()?.checkedTo as number | undefined;
    if (checkedTo && now - checkedTo < skipIfWithinMs) return { ok: true, skipped: true as const };
  }
  const failures: string[] = [];
  const attempt = <T>(name: string, job: Promise<T>) =>
    job.catch((e: unknown) => {
      console.error(`${name} failed`, e);
      failures.push(name);
      return null;
    });
  const daily = await attempt('daily', sweep(db, sender, now, { deadline }));
  const tasks = await attempt(
    'tasks',
    taskSweep(db, sender, now, {
      deadline,
      // FCM's own id for each accepted push, to trace a delivery. No titles or tokens are logged.
      onSent: (messageId) => console.log(JSON.stringify({ event: 'task alert accepted by FCM', messageId })),
    }),
  );
  console.log(JSON.stringify({ event: 'push run', daily, tasks, failures, ms: Date.now() - now }));
  return { ok: failures.length === 0, daily, tasks };
}
