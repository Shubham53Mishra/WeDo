import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { logger } from 'firebase-functions';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { sweep } from './sweep';

// Runs with the project's own service account: no keys in the app or in this repository.
initializeApp();

const TIMEOUT_SECONDS = 300;
/** New devices stop being started this long before the timeout, so a run never ends half way. */
const SAFETY_MS = 60_000;

/**
 * Every 5 minutes: sends the daily planner reminders that are due. In Mumbai, next to the database.
 * Not retried by Cloud Scheduler: anything left over (temporary FCM errors, a run cut short) is
 * still due and is picked up by the next run, and each reminder is claimed before it's sent.
 */
export const sendDailyReminders = onSchedule(
  {
    schedule: 'every 5 minutes',
    timeZone: 'Etc/UTC',
    region: 'asia-south1',
    timeoutSeconds: TIMEOUT_SECONDS,
    memory: '256MiB',
    maxInstances: 1,
    retryCount: 0,
  },
  async () => {
    const started = Date.now();
    const result = await sweep(getFirestore(), getMessaging(), started, {
      deadline: started + TIMEOUT_SECONDS * 1000 - SAFETY_MS,
    });
    const problems = result.failed + result.retrying + result.deferred;
    (problems ? logger.warn : logger.info)('daily reminders', { ...result, ms: Date.now() - started });
  },
);
