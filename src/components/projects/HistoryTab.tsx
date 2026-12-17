import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { FilterTabs } from '@/components/ui/Chips';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { useProjectHistory } from '@/hooks/useProjectHistory';
import type { Project } from '@/types';
import { formatTime } from '@/utils/date';
import { describeEntry, groupHistory, type HistoryFilter } from '@/utils/projects';

const FILTERS: { key: HistoryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'task', label: 'Tasks' },
  { key: 'update', label: 'Updates' },
  { key: 'project', label: 'Changes' },
];

/** Every recorded change, grouped by day. Entries can't be edited or deleted. */
export function HistoryTab({ uid, project }: { uid: string; project: Project }) {
  const { items, loading, error } = useProjectHistory(uid, project.id);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const groups = groupHistory(items, filter);
  return (
    <View>
      <FilterTabs options={FILTERS} value={filter} onChange={setFilter} scroll />
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingView label="Loading history…" />
      ) : groups.length === 0 ? (
        <EmptyState icon="clock" title="Nothing here yet" />
      ) : (
        groups.map((g) => (
          <View key={g.day} style={{ marginTop: 18 }}>
            <AppText size={14} weight="semibold" tone="secondary" accessibilityRole="header">
              {g.day}
            </AppText>
            {g.items.map((e) => (
              <View key={e.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <AppText size={16} weight="medium">
                    {describeEntry(e)}
                  </AppText>
                  {!!e.title && e.itemType !== 'project' && (
                    <AppText size={14} tone="muted" numberOfLines={2}>
                      {e.title}
                    </AppText>
                  )}
                </View>
                <AppText size={14} tone="secondary">
                  {formatTime(e.at)}
                </AppText>
              </View>
            ))}
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingVertical: 10, minHeight: 44 },
});
