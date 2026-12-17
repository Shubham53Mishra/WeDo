import { useState } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/context/ThemeContext';

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** Large number, a bar to drag, minus and plus 5, and exact entry. Saves once, on "Save". */
export function ProgressSheet({
  visible,
  value,
  title,
  onClose,
  onSave,
}: {
  visible: boolean;
  value: number;
  title: string;
  onClose: () => void;
  onSave: (v: number) => Promise<unknown>;
}) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState(value);
  const [text, setText] = useState(String(value));
  const [width, setWidth] = useState(1);
  const [saving, setSaving] = useState(false);
  const set = (n: number) => {
    const v = clamp(n);
    setDraft(v);
    setText(String(v));
  };
  const drag = (e: GestureResponderEvent) => set((e.nativeEvent.locationX / width) * 100);

  const save = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} title="Progress" onClose={onClose}>
      <AppText size={15} tone="secondary" numberOfLines={2} style={{ marginTop: -8, marginBottom: 12 }}>
        {title}
      </AppText>
      <AppText size={56} weight="bold" align="center" accessibilityLiveRegion="polite">
        {draft}%
      </AppText>
      <View
        onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width))}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={drag}
        onResponderMove={drag}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Progress"
        accessibilityValue={{ min: 0, max: 100, now: draft, text: `${draft}%` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(draft + (e.nativeEvent.actionName === 'increment' ? 5 : -5))}
        style={styles.hit}
      >
        <View pointerEvents="none" style={[styles.track, { backgroundColor: colors.border }]}>
          <View style={{ width: `${draft}%`, height: '100%', backgroundColor: colors.panel }} />
        </View>
        <View
          pointerEvents="none"
          style={[styles.knob, { left: (draft / 100) * width - 14, backgroundColor: colors.panel, borderColor: colors.surface }]}
        />
      </View>
      <View style={styles.steps}>
        {[-5, 5].map((d) => (
          <Pressable
            key={d}
            onPress={() => set(draft + d)}
            accessibilityRole="button"
            accessibilityLabel={d < 0 ? 'Minus 5' : 'Plus 5'}
            style={({ pressed }) => [styles.step, { backgroundColor: colors.surfaceAlt }, pressed && { opacity: 0.7 }]}
          >
            <AppText size={17} weight="semibold">
              {d < 0 ? '−5' : '+5'}
            </AppText>
          </Pressable>
        ))}
        <View style={{ flex: 1 }}>
          <TextField
            value={text}
            onChangeText={(t) => {
              const digits = t.replace(/[^0-9]/g, '').slice(0, 3);
              setText(digits);
              if (digits) setDraft(clamp(Number(digits)));
            }}
            onBlur={() => setText(String(draft))}
            keyboardType="number-pad"
            accessibilityLabel="Exact progress"
            placeholder="0 to 100"
          />
        </View>
      </View>
      <Button title={draft === value ? 'Close' : `Save ${draft}%`} onPress={draft === value ? onClose : save} loading={saving} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hit: { height: 44, justifyContent: 'center', marginVertical: 16 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  knob: { position: 'absolute', width: 28, height: 28, borderRadius: 14, borderWidth: 3 },
  steps: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  step: { width: 64, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
