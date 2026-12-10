import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { ProgressBar } from '@/components/charts/ProgressRing';
import { IconTile } from '@/components/IconTile';
import { MountainArt } from '@/components/illustrations/MountainArt';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Header, IconButton } from '@/components/ui/Header';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { accentColor } from '@/theme/colors';
import { goalProgress } from '@/utils/stats';

export default function Goals() {
  const { colors } = useTheme();
  const { goals, loading, error } = useData();

  return (
    <Screen>
      <Header title="Goals" back large right={<IconButton icon="plus" label="New goal" onPress={() => router.push('/goals/new')} />} />

      <LinearGradient colors={['#1B2341', '#2B2F6B', '#4A3FB0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <AppText size={19} weight="bold" color="#FFFFFF">
            Build a Better You
          </AppText>
          <AppText size={12.5} color="#C9CCF5" style={{ marginTop: 6, lineHeight: 18 }}>
            Set goals, track progress,{'\n'}make it happen!
          </AppText>
        </View>
        <View style={{ position: 'absolute', right: 6, bottom: 0 }}>
          <MountainArt width={140} height={92} />
        </View>
      </LinearGradient>

      <AppText weight="semibold" size={16} style={{ marginTop: 22, marginBottom: 12 }}>
        My Goals
      </AppText>
      <ErrorBanner message={error} />

      {loading.goals ? (
        <LoadingView label="Loading goals…" />
      ) : goals.length === 0 ? (
        <Card>
          <EmptyState
            icon="target"
            title="No goals yet"
            message="Break a big goal into small steps and track it here."
            actionLabel="Create Goal"
            onAction={() => router.push('/goals/new')}
          />
        </Card>
      ) : (
        goals.map((g) => {
          const p = goalProgress(g);
          const c = accentColor(colors, g.color);
          return (
            <Card
              key={g.id}
              style={styles.goal}
              onPress={() => router.push({ pathname: '/goals/[id]', params: { id: g.id } })}
            >
              <IconTile icon={g.icon} mci color={c.solid} background={c.soft} size={48} round />
              <View style={{ flex: 1, marginHorizontal: 14 }}>
                <AppText weight="semibold" size={14} numberOfLines={1}>
                  {g.title}
                </AppText>
                <AppText size={12} tone="muted" style={{ marginTop: 2, marginBottom: 8 }}>
                  {p.done}/{p.total} completed
                </AppText>
                <ProgressBar ratio={p.ratio} color={c.solid} height={5} />
              </View>
              <Feather name="chevron-right" size={18} color={colors.textMuted} />
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: 20, padding: 20, minHeight: 112, justifyContent: 'center', overflow: 'hidden' },
  goal: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, paddingVertical: 16 },
});
