import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { refreshToken } from '@/services/push';
import { isReminderTap, PLANNER_URL, setForegroundBehaviour, syncDailyReminder, usesPush } from '@/services/reminder';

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
    const tokens = usesPush()
      ? Notifications.addPushTokenListener((t) => {
          refreshToken(String(t.data)).catch(() => undefined);
        })
      : null;
    return () => {
      active = false;
      sub.remove();
      tokens?.remove();
    };
  }, [signedIn]);
}
