import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BarChart } from '@/components/charts/BarChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { LineChart } from '@/components/charts/LineChart';
import { ProgressBar, ProgressRing } from '@/components/charts/ProgressRing';
import { IconTile } from '@/components/IconTile';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { PillTabs } from '@/components/ui/Chips';
import { Header } from '@/components/ui/Header';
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
  const catColors = [colors.primary, colors.pink, colors.orange, colors.teal, colors.success];

  const weekLabel = offset === 0 ? 'This Week' : 'Last Week';
  const { start, end } = weekRange(offset);
  const completedThisWeek = bars.reduce((a, b) => a + b, 0);
  const bestIdx = bars.indexOf(Math.max(...bars));

  const message =
    current.total === 0
      ? 'No tasks scheduled this week yet.'
      : current.score >= 70
        ? "You're on the right track!"
        : current.score >= 40
          ? 'Good progress, keep pushing!'
          : "Let's pick up the pace!";

  const WeekPicker = (
    <Pressable
      onPress={() => setOffset((o) => (o === 0 ? -1 : 0))}
      style={[styles.weekPill, { borderColor: colors.border, backgroundColor: colors.surface }]}
      accessibilityLabel={`Showing ${weekLabel}. Tap to switch.`}
    >
      <Feather name="calendar" size={13} color={colors.textSecondary} />
      <AppText size={12} weight="medium" style={{ marginHorizontal: 6 }}>
        {weekLabel}
      </AppText>
      <Feather name="chevron-down" size={14} color={colors.textSecondary} />
    </Pressable>
  );

  return (
    <Screen>
      <Header title="Analytics" back right={WeekPicker} />
      <View style={{ marginBottom: 16 }}>
        <PillTabs<Tab>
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
          <Card style={{ marginBottom: 14 }}>
            <AppText weight="semibold" size={15}>
              Productivity Score
            </AppText>
            <View style={[styles.row, { marginTop: 14 }]}>
              <ProgressRing percent={current.score} size={104} stroke={12} labelSize={24} />
              <View style={{ marginLeft: 22, flex: 1 }}>
                <View style={styles.row}>
                  <Feather
                    name={delta >= 0 ? 'arrow-up' : 'arrow-down'}
                    size={16}
                    color={delta >= 0 ? colors.success : colors.danger}
                  />
                  <AppText size={16} weight="semibold" color={delta >= 0 ? colors.success : colors.danger} style={{ marginLeft: 4 }}>
                    {Math.abs(delta)}%
                  </AppText>
                </View>
                <AppText size={12} tone="secondary" style={{ marginTop: 2 }}>
                  vs {offset === 0 ? 'last week' : 'the week before'}
                </AppText>
                <AppText size={12} tone="secondary" style={{ marginTop: 10 }}>
                  {message}
                </AppText>
              </View>
            </View>
          </Card>

          <Card style={{ marginBottom: 14 }}>
            <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 12 }]}>
              <AppText weight="semibold" size={15}>
                Task Completion
              </AppText>
              <AppText size={12} tone="muted">
                {weekLabel}
              </AppText>
            </View>
            <LineChart values={line} labels={WEEKDAYS_SHORT} />
          </Card>

          <Card>
            <AppText weight="semibold" size={15} style={{ marginBottom: 14 }}>
              Category Breakdown
            </AppText>
            {tasks.length === 0 ? (
              <EmptyState icon="pie-chart" title="No data yet" message="Create tasks to see your category mix." />
            ) : (
              <View style={styles.row}>
                <DonutChart data={categories.map((c, i) => ({ value: c.count, color: catColors[i] }))} size={124} stroke={24} />
                <View style={{ flex: 1, marginLeft: 22 }}>
                  {categories.map((c, i) => (
                    <View key={c.key} style={[styles.row, { marginBottom: 8 }]}>
                      <View style={[styles.legendDot, { backgroundColor: catColors[i] }]} />
                      <AppText size={12.5} style={{ flex: 1 }}>
                        {c.label}
                      </AppText>
                      <AppText size={12.5} weight="medium">
                        {c.percent}%
                      </AppText>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </Card>
        </>
      ) : tab === 'productivity' ? (
        <>
          <View style={styles.statGrid}>
            {[
              { label: 'Completed', value: completedThisWeek, icon: 'check-circle', c: colors.success, bg: colors.successSoft },
              { label: 'Scheduled', value: current.total, icon: 'list', c: colors.primary, bg: colors.primarySoft },
              { label: 'Avg / day', value: (completedThisWeek / 7).toFixed(1), icon: 'activity', c: colors.orange, bg: colors.orangeSoft },
              { label: 'Day streak', value: dayStreak(tasks), icon: 'zap', c: colors.pink, bg: colors.pinkSoft },
            ].map((s) => (
              <Card key={s.label} style={styles.statCard}>
                <IconTile icon={s.icon} color={s.c} background={s.bg} size={38} round />
                <View style={{ marginLeft: 10 }}>
                  <AppText size={11.5} tone="secondary">
                    {s.label}
                  </AppText>
                  <AppText size={17} weight="bold">
                    {s.value}
                  </AppText>
                </View>
              </Card>
            ))}
          </View>
          <Card>
            <AppText weight="semibold" size={15}>
              Tasks completed per day
            </AppText>
            <AppText size={12} tone="muted" style={{ marginBottom: 14 }}>
              {start.toDateString().slice(4, 10)} – {new Date(end.getTime() - 1).toDateString().slice(4, 10)}
            </AppText>
            <BarChart values={bars} labels={WEEKDAYS_SHORT} />
            {completedThisWeek > 0 && (
              <AppText size={12.5} tone="secondary" style={{ marginTop: 14 }}>
                Your most productive day was{' '}
                <AppText size={12.5} weight="semibold" tone="primary">
                  {WEEKDAYS_SHORT[bestIdx]}
                </AppText>{' '}
                with {bars[bestIdx]} task{bars[bestIdx] === 1 ? '' : 's'} completed.
              </AppText>
            )}
          </Card>
        </>
      ) : goals.length === 0 ? (
        <Card>
          <EmptyState icon="target" title="No goals yet" message="Set a goal to track your progress here." actionLabel="New Goal" onAction={() => router.push('/goals/new')} />
        </Card>
      ) : (
        <>
          <Card style={{ marginBottom: 14 }}>
            <AppText weight="semibold" size={15}>
              Overall goal progress
            </AppText>
            <View style={[styles.row, { marginTop: 14 }]}>
              <ProgressRing
                percent={
                  (goals.reduce((s, g) => s + goalProgress(g).done, 0) /
                    Math.max(1, goals.reduce((s, g) => s + goalProgress(g).total, 0))) *
                  100
                }
                size={96}
                stroke={11}
              />
              <View style={{ marginLeft: 22 }}>
                <AppText size={13} weight="medium">
                  {goals.filter((g) => goalProgress(g).total > 0 && goalProgress(g).ratio === 1).length} of {goals.length} goals
                  complete
                </AppText>
                <AppText size={12} tone="secondary" style={{ marginTop: 4 }}>
                  {goals.reduce((s, g) => s + goalProgress(g).done, 0)} steps done in total
                </AppText>
              </View>
            </View>
          </Card>
          {goals.map((g) => {
            const p = goalProgress(g);
            const c = accentColor(colors, g.color);
            return (
              <Card key={g.id} style={{ marginBottom: 12 }} onPress={() => router.push({ pathname: '/goals/[id]', params: { id: g.id } })}>
                <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
                  <AppText weight="semibold" size={14} style={{ flex: 1 }} numberOfLines={1}>
                    {g.title}
                  </AppText>
                  <AppText size={12} weight="semibold" color={c.solid}>
                    {Math.round(p.ratio * 100)}%
                  </AppText>
                </View>
                <ProgressBar ratio={p.ratio} color={c.solid} />
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  weekPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    height: 34,
  },
  legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginBottom: 14 },
  statCard: { width: '48%', flexDirection: 'row', alignItems: 'center', padding: 14 },
});
