import { handleSchedule } from '@vercel/schedules';
import { firebase } from '../src/firebase.js';
import { runPush } from '../src/run.js';

const LIMIT_MS = 45_000;
/** With the 5-minute scheduler working, this has nothing to do and stops after one read. */
const RECENT_MS = 8 * 60_000;

/** Vercel's own free schedule, every 15 minutes. Private: it has no public address. */
export const POST = handleSchedule(async () => {
  const { db, messaging } = firebase();
  const now = Date.now();
  const { ok } = await runPush(db, messaging, now, { deadline: now + LIMIT_MS, skipIfWithinMs: RECENT_MS });
  if (!ok) throw new Error('push run failed'); // shown as failed in Vercel's schedule history
});
