import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Tally } from '@/components/charts/Tally';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/context/ThemeContext';
import { radius, spacing } from '@/theme/typography';

/** Home's way into the Daily Planner: today's planned count and progress in one quiet row. */
export function PlannerCard({ done, total }: { done: number; total: number }) {
  const { colors } = useTheme();
  const line = total === 0 ? 'Plan your day' : done === total ? 'All planned tasks done' : `${done} of ${total} planned done`;
  return (
    <Pressable
      onPress={() => router.push('/planner')}
      accessibilityRole="button"
      accessibilityLabel={`Daily Planner, ${line}`}
      accessibilityHint="Opens the Daily Planner"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.primary },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.panelSoft }]}>
        <Feather name="sun" size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1, gap: spacing.sm }}>
        <AppText size={16} weight="semibold" numberOfLines={1}>
          Daily Planner
        </AppText>
        <AppText size={14} tone="secondary" numberOfLines={1}>
          {line}
        </AppText>
        {total > 0 && <Tally done={done} total={total} height={4} />}
      </View>
      <Feather name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    minHeight: 64,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  icon: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
