import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Tally } from '@/components/charts/Tally';
import { GOAL_ICONS } from '@/components/IconTile';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CheckBox } from '@/components/ui/CheckBox';
import { Header, IconButton, SectionTitle } from '@/components/ui/Header';
import { ColorPicker } from '@/components/ui/Select';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { goalsApi, newStepId } from '@/services/data';
import { authErrorMessage } from '@/services/users';
import { accentColor } from '@/theme/colors';
import { fonts, radius } from '@/theme/typography';
import type { GoalStep } from '@/types';
import { goalProgress } from '@/utils/stats';

export default function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { goals, loading } = useData();
  if (id === 'new') return <GoalForm />;
  if (loading.goals) return <LoadingView fill />;
  const goal = goals.find((g) => g.id === id);
  if (!goal) {
    return (
      <Screen>
        <Header title="Goal" back />
        <EmptyState icon="alert-circle" title="Goal not found" message="It may have been deleted." />
      </Screen>
    );
  }
  return <GoalDetail goalId={goal.id} />;
}

/* --------------------------------- Detail -------------------------------- */

function GoalDetail({ goalId }: { goalId: string }) {
  const { colors } = useTheme();
  const { uid } = useUser();
  const { goals } = useData();
  const goal = goals.find((g) => g.id === goalId)!;
  const [newStep, setNewStep] = useState('');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = accentColor(colors, goal.color);
  const p = goalProgress(goal);

  const save = async (steps: GoalStep[]) => {
    setError(null);
    try {
      await goalsApi.setSteps(uid, goal.id, steps);
    } catch (e) {
      setError(authErrorMessage(e));
    }
  };

  const addStep = () => {
    if (!newStep.trim()) return;
    save([...goal.steps, { id: newStepId(), title: newStep.trim(), done: false }]);
    setNewStep('');
  };

  const remove = () =>
    Alert.alert('Delete goal', `Delete "${goal.title}" and all its steps?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await goalsApi.remove(uid, goal.id);
            router.back();
          } catch (e) {
            setError(authErrorMessage(e));
          }
        },
      },
    ]);

  if (editing) return <GoalForm existingId={goal.id} onDone={() => setEditing(false)} />;

  return (
    <Screen>
      <Header
        title={goal.title}
        back
        right={
          <View style={{ flexDirection: 'row' }}>
            <IconButton icon="edit-2" label="Edit goal" onPress={() => setEditing(true)} />
            <IconButton icon="trash-2" label="Delete goal" onPress={remove} />
          </View>
        }
      />
      <ErrorBanner message={error} />
      <View style={[styles.summary, { backgroundColor: c.soft }]}>
        <View style={styles.summaryRow}>
          <AppText size={52} weight="bold" maxFontSizeMultiplier={1.1} style={{ letterSpacing: -2 }}>
            {Math.round(p.ratio * 100)}%
          </AppText>
          <MaterialCommunityIcons
            name={goal.icon as keyof typeof MaterialCommunityIcons.glyphMap}
            size={36}
            color={c.solid}
          />
        </View>
        <AppText size={16} tone="secondary" style={{ marginBottom: 18 }}>
          {p.done} of {p.total} steps completed
        </AppText>
        <Tally done={p.done} total={p.total} color={c.solid} track={colors.background} />
      </View>

      <SectionTitle title="Steps" />
      <View>
        {goal.steps.length === 0 && (
          <AppText tone="secondary" size={15} style={{ paddingVertical: 12 }}>
            No steps yet. Add the first one below.
          </AppText>
        )}
        {goal.steps.map((s) => (
          <View key={s.id} style={styles.step}>
            <CheckBox
              checked={s.done}
              onPress={() => save(goal.steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
              label={`Mark ${s.title} ${s.done ? 'incomplete' : 'complete'}`}
            />
            <AppText
              size={17}
              weight="medium"
              style={[
                { flex: 1, marginLeft: 14 },
                s.done && { textDecorationLine: 'line-through', color: colors.textMuted },
              ]}
            >
              {s.title}
            </AppText>
            <Pressable
              onPress={() => save(goal.steps.filter((x) => x.id !== s.id))}
              hitSlop={8}
              accessibilityLabel="Remove step"
            >
              <Feather name="x" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
        <View style={[styles.addRow, { backgroundColor: colors.surfaceAlt }]}>
          <Feather name="plus" size={18} color={colors.textMuted} />
          <TextInput
            placeholder="Add a step"
            placeholderTextColor={colors.textMuted}
            value={newStep}
            onChangeText={setNewStep}
            onSubmitEditing={addStep}
            returnKeyType="done"
            style={[styles.addInput, { color: colors.text }]}
          />
          {!!newStep.trim() && (
            <Pressable onPress={addStep} hitSlop={8}>
              <AppText weight="semibold" tone="primary">
                Add
              </AppText>
            </Pressable>
          )}
        </View>
      </View>
    </Screen>
  );
}

/* ---------------------------------- Form --------------------------------- */

function GoalForm({ existingId, onDone }: { existingId?: string; onDone?: () => void }) {
  const { colors } = useTheme();
  const { uid } = useUser();
  const { goals } = useData();
  const existing = goals.find((g) => g.id === existingId);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? 'school');
  const [color, setColor] = useState(existing?.color ?? 'primary');
  const [steps, setSteps] = useState<string[]>(existing ? [] : ['']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!title.trim()) return setError('Please give your goal a name.');
    setSaving(true);
    try {
      if (existing) {
        await goalsApi.update(uid, existing.id, { title: title.trim(), icon, color });
        onDone?.();
      } else {
        await goalsApi.create(uid, {
          title,
          icon,
          color,
          steps: steps.filter((s) => s.trim()).map((s) => ({ id: newStepId(), title: s.trim(), done: false })),
        });
        router.back();
      }
    } catch (e) {
      setError(authErrorMessage(e));
      setSaving(false);
    }
  };

  const c = accentColor(colors, color);
  return (
    <Screen>
      <Header
        title={existing ? 'Edit goal' : 'New goal'}
        back={!existing}
        right={existing ? <IconButton icon="x" label="Cancel" onPress={() => onDone?.()} /> : undefined}
      />
      <ErrorBanner message={error} />
      <TextField
        label="Goal"
        placeholder="e.g. Learn New Skills"
        value={title}
        onChangeText={(v) => {
          setTitle(v);
          setError(null);
        }}
        maxLength={200}
      />

      <AppText size={14} weight="semibold" style={{ marginBottom: 8 }}>
        Icon
      </AppText>
      <View style={styles.iconGrid}>
        {GOAL_ICONS.map((name) => {
          const sel = name === icon;
          return (
            <Pressable
              key={name}
              onPress={() => setIcon(name)}
              accessibilityLabel={`Icon ${name}`}
              style={[
                styles.iconOption,
                { backgroundColor: sel ? c.soft : colors.surfaceAlt, borderColor: sel ? c.solid : colors.surfaceAlt },
              ]}
            >
              <MaterialCommunityIcons name={name} size={22} color={sel ? c.solid : colors.textSecondary} />
            </Pressable>
          );
        })}
      </View>

      <AppText size={14} weight="semibold" style={{ marginTop: 16, marginBottom: 10 }}>
        Colour
      </AppText>
      <ColorPicker value={color} onChange={setColor} />

      {!existing && (
        <>
          <AppText size={14} weight="semibold" style={{ marginTop: 20, marginBottom: 8 }}>
            Steps
          </AppText>
          {steps.map((s, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <TextField
                  placeholder={`Step ${i + 1}`}
                  value={s}
                  onChangeText={(v) => setSteps(steps.map((x, j) => (j === i ? v : x)))}
                />
              </View>
              {steps.length > 1 && (
                <Pressable
                  onPress={() => setSteps(steps.filter((_, j) => j !== i))}
                  style={{ marginLeft: 10, marginBottom: 18 }}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove step ${i + 1}`}
                >
                  <Feather name="x" size={18} color={colors.textMuted} />
                </Pressable>
              )}
            </View>
          ))}
          <Pressable
            onPress={() => setSteps([...steps, ''])}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}
          >
            <Feather name="plus" size={16} color={colors.primary} />
            <AppText size={16} weight="bold" tone="primary" style={{ marginLeft: 6 }}>
              Add step
            </AppText>
          </Pressable>
        </>
      )}

      <Button
        title={existing ? 'Save changes' : 'Create goal'}
        onPress={submit}
        loading={saving}
        style={{ marginTop: 28 }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { borderRadius: radius.xl, padding: 20 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  step: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8 },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    marginTop: 8,
    paddingHorizontal: 16,
    borderRadius: radius.md,
  },
  addInput: { flex: 1, marginLeft: 10, fontFamily: fonts.regular, fontSize: 16, paddingVertical: 6 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  iconOption: {
    width: 50,
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
