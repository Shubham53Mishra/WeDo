import { Feather } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { useNow } from '@/hooks/useNow';
import { radius } from '@/theme/typography';
import { formatShortDate, formatTime, isSameDay, MONTHS, relativeDay, startOfDay, WEEKDAYS_SHORT } from '@/utils/date';
import { AppText } from './ui/AppText';
import { Button } from './ui/Button';
import { Sheet } from './ui/Sheet';

interface Props {
  label: string;
  value: number;
  onChange: (ms: number) => void;
  mode: 'date' | 'time';
}

/** "Today, Dec 17" for nearby days, otherwise "Dec 20, 2026"; short enough for a half-width field. */
function dateLabel(value: number) {
  const full = formatShortDate(value);
  const day = relativeDay(value);
  return full.startsWith(day) ? full : `${day}, ${full.split(',')[0]}`;
}

/** Field that opens an in-app calendar (date) or time grid (time) picker sheet. */
export function DateTimeField({ label, value, onChange, mode }: Props) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const display = mode === 'date' ? dateLabel(value) : formatTime(value);
  return (
    <View style={{ flexGrow: 1, flexBasis: mode === 'date' ? 185 : 130, marginBottom: 18 }}>
      <AppText size={14} weight="semibold" style={{ marginBottom: 8 }}>
        {label}
      </AppText>
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.field, { backgroundColor: colors.surfaceAlt }]}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${display}`}
      >
        <Feather name={mode === 'date' ? 'calendar' : 'clock'} size={18} color={colors.textMuted} />
        <AppText size={15} style={{ marginLeft: 10, flex: 1 }} numberOfLines={1}>
          {display}
        </AppText>
      </Pressable>
      {open && (
        <PickerSheet
          mode={mode}
          value={value}
          onClose={() => setOpen(false)}
          onConfirm={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      )}
    </View>
  );
}

function PickerSheet({
  mode,
  value,
  onClose,
  onConfirm,
}: {
  mode: 'date' | 'time';
  value: number;
  onClose: () => void;
  onConfirm: (v: number) => void;
}) {
  const { colors } = useTheme();
  const now = useNow();
  const [draft, setDraft] = useState(new Date(value));
  const [month, setMonth] = useState(new Date(draft.getFullYear(), draft.getMonth(), 1));

  const days = useMemo(() => {
    const first = new Date(month);
    const lead = (first.getDay() + 6) % 7;
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells: (Date | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= count; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d));
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [month]);

  const hours12 = Array.from({ length: 12 }, (_, i) => i + 1);
  // Every 5 minutes, or a single one picked with - and +.
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  const h = draft.getHours();
  const isPm = h >= 12;
  const setTime = (hour12: number, minute: number, pm: boolean) => {
    const x = new Date(draft);
    x.setHours((hour12 % 12) + (pm ? 12 : 0), minute, 0, 0);
    setDraft(x);
  };

  const chip = (selected: boolean) => [styles.chip, { backgroundColor: selected ? colors.ink : colors.surfaceAlt }];

  return (
    <Sheet visible onClose={onClose}>
      {mode === 'date' ? (
        <>
          <View style={styles.monthRow}>
            <Pressable
              hitSlop={10}
              onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              accessibilityLabel="Previous month"
            >
              <Feather name="chevron-left" size={22} color={colors.text} />
            </Pressable>
            <AppText weight="semibold" size={16}>
              {MONTHS[month.getMonth()]} {month.getFullYear()}
            </AppText>
            <Pressable
              hitSlop={10}
              onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              accessibilityLabel="Next month"
            >
              <Feather name="chevron-right" size={22} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.grid}>
            {WEEKDAYS_SHORT.map((d) => (
              <AppText key={d} size={12} tone="muted" align="center" style={styles.cell}>
                {d}
              </AppText>
            ))}
            {days.map((d, i) => {
              if (!d) return <View key={i} style={styles.cell} />;
              const sel = isSameDay(d, draft);
              const today = isSameDay(d, now);
              return (
                <Pressable
                  key={i}
                  style={styles.cell}
                  onPress={() => {
                    const x = new Date(draft);
                    x.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
                    setDraft(x);
                  }}
                >
                  <View
                    style={[
                      styles.dayDot,
                      sel && { backgroundColor: colors.ink },
                      !sel && today && { borderWidth: 1, borderColor: colors.gray },
                    ]}
                  >
                    <AppText size={14} weight="medium" color={sel ? colors.onInk : colors.text}>
                      {d.getDate()}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {[0, 1, 7].map((offset) => {
              const target = startOfDay(now);
              target.setDate(target.getDate() + offset);
              return (
                <Pressable
                  key={offset}
                  style={chip(isSameDay(target, draft))}
                  onPress={() => {
                    const x = new Date(draft);
                    x.setFullYear(target.getFullYear(), target.getMonth(), target.getDate());
                    setDraft(x);
                    setMonth(new Date(target.getFullYear(), target.getMonth(), 1));
                  }}
                >
                  <AppText size={13} weight="medium" color={isSameDay(target, draft) ? colors.onInk : colors.text}>
                    {offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : 'Next week'}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : (
        <>
          <AppText weight="semibold" size={16} style={{ marginBottom: 12 }}>
            {formatTime(draft)}
          </AppText>
          <AppText size={12} tone="muted" style={{ marginBottom: 6 }}>
            Hour
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {hours12.map((hr) => {
              const sel = (h % 12 || 12) === hr;
              return (
                <Pressable key={hr} style={chip(sel)} onPress={() => setTime(hr, draft.getMinutes(), isPm)}>
                  <AppText weight="semibold" color={sel ? colors.onInk : colors.text}>
                    {hr}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
          <AppText size={12} tone="muted" style={{ marginTop: 14, marginBottom: 6 }}>
            Minute
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {minutes.map((m) => {
              const sel = draft.getMinutes() === m;
              return (
                <Pressable key={m} style={chip(sel)} onPress={() => setTime(h % 12 || 12, m, isPm)}>
                  <AppText weight="semibold" color={sel ? colors.onInk : colors.text}>
                    {String(m).padStart(2, '0')}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            {[-1, 1].map((step) => (
              <Pressable
                key={step}
                style={[chip(false), { flex: 1 }]}
                onPress={() => setTime(h % 12 || 12, (draft.getMinutes() + step + 60) % 60, isPm)}
                accessibilityRole="button"
                accessibilityLabel={step < 0 ? 'One minute earlier' : 'One minute later'}
              >
                <AppText weight="semibold">{step < 0 ? '- 1 min' : '+ 1 min'}</AppText>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, marginBottom: 16 }}>
            {(['AM', 'PM'] as const).map((p) => {
              const sel = (p === 'PM') === isPm;
              return (
                <Pressable
                  key={p}
                  style={[chip(sel), { flex: 1 }]}
                  onPress={() => setTime(h % 12 || 12, draft.getMinutes(), p === 'PM')}
                >
                  <AppText weight="semibold" color={sel ? colors.onInk : colors.text}>
                    {p}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Cancel" variant="soft" onPress={onClose} style={{ flex: 1 }} />
        <Button title="Done" onPress={() => onConfirm(draft.getTime())} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  field: {
    height: 56,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4 },
  dayDot: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chip: {
    minWidth: 48,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
