import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BarChart } from '@/components/charts/BarChart';
import { LineChart } from '@/components/charts/LineChart';
import { ProgressBar } from '@/components/charts/ProgressBar';
import { Tally } from '@/components/charts/Tally';
import { AppText } from '@/components/ui/AppText';
import { FilterTabs } from '@/components/ui/Chips';
import { Header, SectionTitle } from '@/components/ui/Header';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { accentColor } from '@/theme/colors';
import { radius } from '@/theme/typography';
import { WEEKDAYS_SHORT } from '@/utils/date';
import {
  categoryBreakdown,
  dailyCompletedCounts,
  dailyCompletion,
  dayStreak,
  goalProgress,
  weekRange,
  weekScore,
} from '@/utils/stats';

type Tab = 'overview' | 'productivity' | 'goals';

export default function Analytics() {
  const { colors } = useTheme();
  const { tasks, goals, loading, error } = useData();
  const [tab, setTab] = useState<Tab>('overview');
  const [offset, setOffset] = useState(0); // 0 = this week, -1 = last week

  const current = useMemo(() => weekScore(tasks, offset), [tasks, offset]);
  const previous = useMemo(() => weekScore(tasks, offset - 1), [tasks, offset]);
  const delta = current.score - previous.score;
  const line = useMemo(() => dailyCompletion(tasks, offset), [tasks, offset]);
  const bars = useMemo(() => dailyCompletedCounts(tasks, offset), [tasks, offset]);
  const categories = useMemo(() => categoryBreakdown(tasks), [tasks]);
  const stepsDone = goals.reduce((s, g) => s + goalProgress(g).done, 0);
  const stepsTotal = goals.reduce((s, g) => s + goalProgress(g).total, 0);

  const weekLabel = offset === 0 ? 'This week' : 'Last week';
  const { start, end } = weekRange(offset);
  const completedThisWeek = bars.reduce((a, b) => a + b, 0);
  const bestIdx = bars.indexOf(Math.max(...bars));

  const message =
    current.total === 0
      ? 'No tasks scheduled this week yet.'
      : current.score >= 70
        ? "You're on the right track."
        : current.score >= 40
          ? 'Good progress so far.'
          : "There's still room to catch up.";

  const WeekPicker = (
    <Pressable
      onPress={() => setOffset((o) => (o === 0 ? -1 : 0))}
      style={[styles.weekPill, { backgroundColor: colors.surfaceAlt }]}
      accessibilityRole="button"
      accessibilityLabel={`Showing ${weekLabel}. Tap to switch.`}
    >
      <AppText size={14} weight="semibold" style={{ marginRight: 6 }}>
        {weekLabel}
      </AppText>
      <Feather name="repeat" size={14} color={colors.text} />
    </Pressable>
  );

  return (
    <Screen>
      <Header title="Analytics" back right={WeekPicker} />
      <View style={{ marginTop: -12, marginBottom: 24 }}>
        <FilterTabs<Tab>
          scroll
          value={tab}
          onChange={setTab}
          options={[
            { key: 'overview', label: 'Overview' },
            { key: 'productivity', label: 'Productivity' },
            { key: 'goals', label: 'Goals' },
          ]}
        />
      </View>
      <ErrorBanner message={error} />

      {loading.tasks ? (
        <LoadingView />
      ) : tab === 'overview' ? (
        <>
          <View style={[styles.score, { backgroundColor: colors.panel }]}>
            <View style={styles.between}>
              <AppText size={15} weight="semibold" color={colors.onPanel}>
                Productivity score
              </AppText>
              <View style={styles.row}>
                <Feather
                  name={delta > 0 ? 'arrow-up' : delta < 0 ? 'arrow-down' : 'minus'}
                  size={16}
                  color={colors.onPanel}
                />
                <AppText size={15} weight="semibold" color={colors.onPanel} style={{ marginLeft: 4 }}>
                  {Math.abs(delta)}%
                </AppText>
              </View>
            </View>
            <AppText
              size={84}
              weight="bold"
              color={colors.onPanel}
              maxFontSizeMultiplier={1.1}
              style={{ letterSpacing: -4, marginVertical: 8 }}
            >
              {current.score}%
            </AppText>
            <Tally done={current.done} total={current.total} color={colors.onPanel} track={colors.panelTrack} />
            <AppText size={15} color={colors.onPanelMuted} style={{ marginTop: 14 }}>
              {current.total ? `${current.done} of ${current.total} tasks done. ` : ''}
              {message}
            </AppText>
          </View>

          <SectionTitle title="Task completion" />
          <LineChart values={line} labels={WEEKDAYS_SHORT} height={170} />

          <SectionTitle title="By category" />
          {tasks.length === 0 ? (
            <EmptyState icon="pie-chart" title="No data yet" message="Create tasks to see your category mix." />
          ) : (
            categories.map((c) => (
              <View key={c.key} style={styles.category}>
                <View style={[styles.between, { marginBottom: 8 }]}>
                  <AppText size={17} weight="medium">
                    {c.label}
                  </AppText>
                  <AppText size={15} tone="secondary">
                    {c.count} {c.count === 1 ? 'task' : 'tasks'}, {c.percent}%
                  </AppText>
                </View>
                <ProgressBar ratio={c.percent / 100} color={colors.ink} height={8} />
              </View>
            ))
          )}
        </>
      ) : tab === 'productivity' ? (
        <>
          <View style={styles.stats}>
            {[
              { label: 'Completed', value: completedThisWeek },
              { label: 'Scheduled', value: current.total },
              { label: 'Per day', value: (completedThisWeek / 7).toFixed(1) },
              { label: 'Day streak', value: dayStreak(tasks) },
            ].map((s) => (
              <View key={s.label} style={styles.stat}>
                <AppText size={44} weight="bold" maxFontSizeMultiplier={1.1} style={{ letterSpacing: -1.5 }}>
                  {s.value}
                </AppText>
                <AppText size={15} tone="secondary">
                  {s.label}
                </AppText>
              </View>
            ))}
          </View>
          <SectionTitle title="Completed per day" />
          <AppText size={15} tone="secondary" style={{ marginTop: -8, marginBottom: 16 }}>
            {start.toDateString().slice(4, 10)} to {new Date(end.getTime() - 1).toDateString().slice(4, 10)}
          </AppText>
          <BarChart values={bars} labels={WEEKDAYS_SHORT} height={170} />
          {completedThisWeek > 0 && (
            <AppText size={15} tone="secondary" style={{ marginTop: 18 }}>
              Your most productive day was{' '}
              <AppText size={15} weight="bold">
                {WEEKDAYS_SHORT[bestIdx]}
              </AppText>{' '}
              with {bars[bestIdx]} task{bars[bestIdx] === 1 ? '' : 's'} completed.
            </AppText>
          )}
        </>
      ) : goals.length === 0 ? (
        <EmptyState
          icon="target"
          title="No goals yet"
          message="Set a goal to track your progress here."
          actionLabel="New goal"
          onAction={() => router.push('/goals/new')}
        />
      ) : (
        <>
          <AppText size={44} weight="bold" maxFontSizeMultiplier={1.1} style={{ letterSpacing: -1.5 }}>
            {stepsDone} of {stepsTotal}
          </AppText>
          <AppText size={16} tone="secondary" style={{ marginBottom: 18 }}>
            steps done, {goals.filter((g) => goalProgress(g).total > 0 && goalProgress(g).ratio === 1).length} of{' '}
            {goals.length} goals complete
          </AppText>
          <Tally done={stepsDone} total={stepsTotal} />
          <SectionTitle title="Each goal" />
          {goals.map((g) => {
            const p = goalProgress(g);
            const c = accentColor(colors, g.color);
            return (
              <Pressable
                key={g.id}
                style={({ pressed }) => [styles.category, pressed && { opacity: 0.6 }]}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/goals/[id]', params: { id: g.id } })}
              >
                <View style={[styles.between, { marginBottom: 8 }]}>
                  <AppText weight="medium" size={17} style={{ flex: 1 }} numberOfLines={1}>
                    {g.title}
                  </AppText>
                  <AppText size={15} tone="secondary">
                    {Math.round(p.ratio * 100)}%
                  </AppText>
                </View>
                <Tally done={p.done} total={p.total} color={c.solid} />
              </Pressable>
            );
          })}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  weekPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    height: 44,
  },
  score: { borderRadius: radius.xl, padding: 22 },
  category: { paddingVertical: 10 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 20 },
  stat: { width: '50%' },
});
