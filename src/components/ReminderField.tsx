import { Switch, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/context/ThemeContext';
import { useNow } from '@/hooks/useNow';
import { suggestReminder } from '@/utils/alarms';

/** "Remind me" on a task: off, or at one exact date and time. */
export function ReminderField({
  value,
  onChange,
  dueAt,
  hasTime,
}: {
  value: number | null;
  onChange: (ms: number | null) => void;
  dueAt: number;
  hasTime: boolean;
}) {
  const { colors } = useTheme();
  const now = useNow();
  return (
    <View style={{ marginBottom: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: value === null ? 0 : 16 }}>
        <AppText size={17} weight="medium" style={{ flex: 1 }}>
          Remind me
        </AppText>
        <Switch
          value={value !== null}
          onValueChange={(on) => onChange(on ? suggestReminder(dueAt, hasTime, Date.now()) : null)}
          trackColor={{ true: colors.panel, false: colors.gray }}
          thumbColor="#fff"
          accessibilityLabel="Remind me"
        />
      </View>
      {value !== null && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
          <DateTimeField label="Reminder date" mode="date" value={value} onChange={(ms) => onChange(new Date(ms).setSeconds(0, 0))} />
          <DateTimeField label="Reminder time" mode="time" value={value} onChange={(ms) => onChange(new Date(ms).setSeconds(0, 0))} />
        </View>
      )}
      {value !== null && value <= now && (
        <AppText size={14} tone="secondary">
          This time has passed. Choose a later one to be reminded again.
        </AppText>
      )}
    </View>
  );
}
