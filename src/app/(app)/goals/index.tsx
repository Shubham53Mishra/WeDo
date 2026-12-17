import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Tally } from '@/components/charts/Tally';
import { AppText } from '@/components/ui/AppText';
import { Header, IconButton } from '@/components/ui/Header';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { accentColor } from '@/theme/colors';
import { radius } from '@/theme/typography';
import { goalProgress } from '@/utils/stats';

export default function Goals() {
  const { colors } = useTheme();
  const { goals, loading, error } = useData();

  const finished = goals.filter((g) => goalProgress(g).total > 0 && goalProgress(g).ratio === 1).length;
  return (
    <Screen>
      <Header
        title="Goals"
        back
        subtitle={goals.length ? `${finished} of ${goals.length} complete` : undefined}
        right={<IconButton icon="plus" label="New goal" onPress={() => router.push('/goals/new')} />}
      />
      <ErrorBanner message={error} />

      {loading.goals ? (
        <LoadingView label="Loading goals…" />
      ) : goals.length === 0 ? (
        <EmptyState
          icon="target"
          title="No goals yet"
          message="Break a big goal into small steps and track it here."
          actionLabel="Create goal"
          onAction={() => router.push('/goals/new')}
        />
      ) : (
        goals.map((g) => {
          const p = goalProgress(g);
          const c = accentColor(colors, g.color);
          const nextStep = g.steps.find((s) => !s.done);
          return (
            <Pressable
              key={g.id}
              onPress={() => router.push({ pathname: '/goals/[id]', params: { id: g.id } })}
              accessibilityRole="button"
              style={({ pressed }) => [styles.goal, { backgroundColor: c.soft, opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={styles.head}>
                <MaterialCommunityIcons
                  name={g.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                  size={26}
                  color={c.solid}
                />
                <AppText size={15} weight="semibold">
                  {p.total ? `${p.done} of ${p.total}` : 'No steps yet'}
                </AppText>
              </View>
              <AppText size={24} weight="bold" numberOfLines={2}>
                {g.title}
              </AppText>
              <AppText size={15} tone="secondary" numberOfLines={1} style={{ marginTop: 2, marginBottom: 18 }}>
                {nextStep ? `Next: ${nextStep.title}` : p.total ? 'Every step is done' : 'Add a first step'}
              </AppText>
              <Tally done={p.done} total={p.total} color={c.solid} track={colors.background} />
            </Pressable>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  goal: { borderRadius: radius.xl, padding: 20, marginBottom: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
});
