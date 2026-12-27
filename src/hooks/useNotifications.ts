import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { useData } from '@/context/DataContext';
import { cancelTaskAlarms, onPrefsChange, syncAlarms } from '@/services/alarms';
import { pushAvailable, refreshToken } from '@/services/push';
import {
  cancelDailyReminder,
  isReminderTap,
  PLANNER_URL,
  setForegroundBehaviour,
  syncDailyReminder,
  tapData,
} from '@/services/reminder';
import { taskHref } from '@/utils/alarms';

setForegroundBehaviour();

const failed = (what: string) => (e: unknown) => console.warn(`${what} failed`, e);

/**
 * Once signed in: keeps the phone's alarms matching the tasks and the saved switches, and opens the
 * planner or the task when a notification is tapped, also when the tap launched the app.
 */
export function useNotifications(signedIn: boolean, initializing: boolean) {
  const { tasks, projectTasks, projects, loading, complete } = useData();

  const list = useMemo(() => {
    const live = new Set(projects.filter((p) => p.state === 'live').map((p) => p.id));
    // Tasks of archived projects are out of sight, so they don't remind.
    return { tasks: [...tasks, ...projectTasks.filter((t) => live.has(t.projectId))], complete };
  }, [tasks, projectTasks, projects, complete]);
  const ready = signedIn && !loading.tasks && !loading.projects;

  useEffect(() => {
    if (!ready) return;
    const sync = () => {
      syncAlarms(list);
    };
    // Changes that arrive together (a task and its history entry) are handled once.
    const timer = setTimeout(sync, 250);
    const prefs = onPrefsChange(sync);
    // Back in the app: the time zone or the notification permission may have changed.
    const state = AppState.addEventListener('change', (s) => {
      if (s === 'active') sync();
    });
    return () => {
      clearTimeout(timer);
      prefs();
      state.remove();
    };
  }, [ready, list]);

  useEffect(() => {
    if (initializing) return;
    if (!signedIn) {
      cancelTaskAlarms().catch(failed('cancelling task alarms'));
      cancelDailyReminder().catch(failed('cancelling the daily reminder'));
      return;
    }
    let active = true;
    const syncDaily = () => {
      syncDailyReminder().catch(failed('daily reminder sync'));
    };
    syncDaily();
    const state = AppState.addEventListener('change', (s) => {
      if (s === 'active') syncDaily();
    });

    const open = (r: Notifications.NotificationResponse | null) => {
      if (!active) return;
      const href = isReminderTap(r) ? PLANNER_URL : taskHref(tapData(r));
      if (!href) return;
      router.push(href);
      Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    };
    Notifications.getLastNotificationResponseAsync().then(open, () => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    const tokens = pushAvailable()
      ? Notifications.addPushTokenListener((t) => {
          refreshToken(String(t.data)).catch(failed('push token refresh'));
        })
      : null;
    return () => {
      active = false;
      state.remove();
      sub.remove();
      tokens?.remove();
    };
  }, [signedIn, initializing]);
}
