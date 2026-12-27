import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Switch, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { AppText } from '@/components/ui/AppText';
import { Segmented } from '@/components/ui/Select';
import { useTheme } from '@/context/ThemeContext';
import { getPrefs, notificationsAllowed, savePrefs } from '@/services/alarms';
import { getReminder, setReminderTime, turnOffReminder, turnOnReminder } from '@/services/reminder';
import { radius } from '@/theme/typography';
import { UPCOMING_MINS, type NotifyPrefs } from '@/utils/alarms';
import { reminderLabel, type ReminderSettings } from '@/utils/reminder';

/** Which notifications this phone shows. Each switch works on its own; they're saved on this phone. */
export function NotificationSettings() {
  const { colors } = useTheme();
  const [prefs, setPrefs] = useState<NotifyPrefs | null>(null);
  const [daily, setDaily] = useState<ReminderSettings | null>(null);
  const [allowed, setAllowed] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const load = () =>
      Promise.all([getPrefs().then(setPrefs), getReminder().then(setDaily), notificationsAllowed().then(setAllowed)]).catch(() =>
        setFailed(true),
      );
    load();
    // Back from the phone's settings, notifications may have been allowed or blocked.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') load();
    });
    return () => sub.remove();
  }, []);

  if (!prefs || !daily) return null;

  const run = async (job: () => Promise<unknown>) => {
    setFailed(false);
    try {
      await job();
    } catch {
      setFailed(true);
    }
  };
  const change = (next: Partial<NotifyPrefs>) =>
    run(async () => {
      const all = { ...prefs, ...next };
      setPrefs(all);
      if (Object.values(next).includes(true)) setAllowed(await notificationsAllowed(true));
      await savePrefs(all);
    });
  const changeDaily = (job: () => ReturnType<typeof turnOnReminder>) =>
    run(async () => {
      const r = await job();
      setDaily(r.settings);
      if (r.status !== 'off') setAllowed(r.status !== 'denied');
    });

  const row = (title: string, text: string, value: boolean, onChange: (on: boolean) => void) => (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <AppText size={17} weight="medium">
          {title}
        </AppText>
        <AppText size={14} tone="secondary">
          {text}
        </AppText>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.panel, false: colors.gray }}
        thumbColor="#fff"
        accessibilityLabel={title}
      />
    </View>
  );

  return (
    <View style={{ marginBottom: 48 }}>
      <AppText weight="bold" size={22} accessibilityRole="header" style={{ marginBottom: 16 }}>
        Notifications
      </AppText>
      {!allowed && (
        <View style={[styles.note, { backgroundColor: colors.dangerSoft }]}>
          <AppText size={14} color={colors.danger}>
            {"Notifications are off for WeDo on this phone, so nothing can be shown."}
          </AppText>
          <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button" style={styles.link}>
            <AppText size={14} weight="semibold" color={colors.danger}>
              Open settings
            </AppText>
          </Pressable>
        </View>
      )}
      {row('Task reminders', 'At the time you set on a task', prefs.reminders, (reminders) => change({ reminders }))}
      {row('Upcoming tasks', 'Shortly before a task is due', prefs.upcoming, (upcoming) => change({ upcoming }))}
      {prefs.upcoming && (
        <Segmented
          options={UPCOMING_MINS.map((m) => ({ key: String(m), label: m === 60 ? '1 hour before' : `${m} min before` }))}
          value={String(prefs.upcomingMins)}
          onChange={(m) => change({ upcomingMins: Number(m) })}
        />
      )}
      {row('Overdue alerts', 'When a task passes its due time, or at 9:00 AM the next day if it has no time', prefs.overdue, (overdue) =>
        change({ overdue }),
      )}
      {row(
        'Daily reminder',
        daily.enabled ? `Every day at ${reminderLabel(daily.hour, daily.minute)}` : 'Plan your day, at a time you choose',
        daily.enabled,
        (on) => changeDaily(() => (on ? turnOnReminder(daily.hour, daily.minute) : turnOffReminder())),
      )}
      {daily.enabled && (
        <DateTimeField
          label="Daily reminder time"
          mode="time"
          value={new Date().setHours(daily.hour, daily.minute, 0, 0)}
          onChange={(ms) => {
            const d = new Date(ms);
            changeDaily(() => setReminderTime(d.getHours(), d.getMinutes()));
          }}
        />
      )}
      {row('Task activity', 'When you add, change or complete a task', prefs.activity, (activity) => change({ activity }))}
      {failed && (
        <AppText size={14} tone="danger">
          {"Couldn't update notifications. Please try again."}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, marginBottom: 12 },
  note: { borderRadius: radius.md, padding: 12, marginBottom: 12 },
  link: { minHeight: 44, justifyContent: 'center' },
});
