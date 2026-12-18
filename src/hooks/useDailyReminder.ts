import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { isReminderTap, PLANNER_URL, setForegroundBehaviour, syncDailyReminder } from '@/services/reminder';

setForegroundBehaviour();

/**
 * Once signed in: re-checks the saved reminder (a restart never leaves zero or two scheduled), and
 * opens the Daily Planner when the reminder is tapped, also when the tap launched the app.
 */
export function useDailyReminder(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    syncDailyReminder().catch(() => undefined);

    const open = (r: Notifications.NotificationResponse | null) => {
      if (!active || !isReminderTap(r)) return;
      router.push(PLANNER_URL);
      Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    };
    Notifications.getLastNotificationResponseAsync().then(open, () => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      active = false;
      sub.remove();
    };
  }, [signedIn]);
}
