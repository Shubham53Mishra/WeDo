import { Feather } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/context/ThemeContext';
import { getReminder, setReminderTime, turnOffReminder, turnOnReminder } from '@/services/reminder';
import { radius, spacing } from '@/theme/typography';
import { reminderLabel, type ReminderResult, type ReminderSettings } from '@/utils/reminder';

const atTime = (s: ReminderSettings) => {
  const d = new Date();
  d.setHours(s.hour, s.minute, 0, 0);
  return d.getTime();
};

/** The daily reminder: on or off, at any time the user picks. Saved on this phone. */
export function ReminderCard() {
  const { colors } = useTheme();
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getReminder().then(setSettings, () => setFailed(true));
  }, []);

  const run = async (job: () => Promise<ReminderResult>) => {
    setBusy(true);
    setFailed(false);
    try {
      const r = await job();
      setSettings(r.settings);
      setDenied(r.status === 'denied');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (!settings) return null;
  const on = settings.enabled;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.primary }]}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: colors.panelSoft }]}>
          <Feather name="bell" size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText size={16} weight="semibold">
            Daily reminder
          </AppText>
          <AppText size={14} tone="secondary" numberOfLines={2}>
            {on ? `Every day at ${reminderLabel(settings.hour, settings.minute)}` : 'Off'}
          </AppText>
        </View>
        <Switch
          value={on}
          disabled={busy}
          onValueChange={(v) => run(() => (v ? turnOnReminder(settings.hour, settings.minute) : turnOffReminder()))}
          trackColor={{ true: colors.panel, false: colors.gray }}
          thumbColor="#fff"
          accessibilityLabel="Daily reminder"
        />
      </View>

      <View style={{ marginTop: spacing.xl }}>
        <DateTimeField
          label="Reminder time"
          mode="time"
          value={atTime(settings)}
          onChange={(ms) => {
            const d = new Date(ms);
            run(() => setReminderTime(d.getHours(), d.getMinutes()));
          }}
        />
      </View>

      {denied && (
        <View style={[styles.note, { backgroundColor: colors.dangerSoft }]}>
          <AppText size={14} color={colors.danger}>
            {"Notifications are off for this app, so the reminder can't be shown."}
          </AppText>
          <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button" style={styles.link}>
            <AppText size={14} weight="semibold" color={colors.danger}>
              Open settings
            </AppText>
          </Pressable>
        </View>
      )}
      {failed && (
        <AppText size={14} tone="danger" style={{ marginTop: spacing.md }}>
          {"Couldn't update the reminder. Please try again."}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  note: { marginTop: spacing.md, borderRadius: radius.md, padding: 12 },
  link: { minHeight: 44, justifyContent: 'center' },
});
