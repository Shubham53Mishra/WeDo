import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { logger } from 'firebase-functions';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { sweep } from './sweep';

// Runs with the project's own service account: no keys in the app or in this repository.
initializeApp();

/** Every 5 minutes: sends the daily planner reminders that are due. */
export const sendDailyReminders = onSchedule({ schedule: 'every 5 minutes', timeZone: 'Etc/UTC', retryCount: 0 }, async () => {
  const result = await sweep(getFirestore(), getMessaging(), Date.now());
  logger.info('daily reminders', result);
});
