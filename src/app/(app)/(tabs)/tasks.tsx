import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TaskItem } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PillTabs } from '@/components/ui/Chips';
import { Header, IconButton } from '@/components/ui/Header';
import { Segmented } from '@/components/ui/Select';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { tasksApi } from '@/services/data';
import { fonts, radius } from '@/theme/typography';
import type { Priority, Task } from '@/types';
import { endOfDay, isSameDay } from '@/utils/date';
import { CATEGORIES } from '@/utils/stats';

type Filter = 'all' | 'today' | 'upcoming' | 'completed';
type PriorityFilter = 'any' | Priority;
type Sort = 'due' | 'priority' | 'created';

const priorityRank: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

export default function Tasks() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { uid } = useUser();
  const { tasks, loading, error } = useData();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState(false);
  const [priority, setPriority] = useState<PriorityFilter>('any');
  const [category, setCategory] = useState<string>('any');
  const [sort, setSort] = useState<Sort>('due');

  const list = useMemo(() => {
    const now = Date.now();
    const q = search.trim().toLowerCase();
    let out: Task[] = tasks.filter((t) => {
      if (filter === 'today' && !isSameDay(t.dueAt, now)) return false;
      if (filter === 'upcoming' && (t.completed || t.dueAt <= endOfDay(now).getTime())) return false;
      if (filter === 'completed' && !t.completed) return false;
      if (priority !== 'any' && t.priority !== priority) return false;
      if (category !== 'any' && t.category !== category) return false;
      if (q && !`${t.title} ${t.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
    out = [...out].sort((a, b) => {
      if (sort === 'priority') return priorityRank[a.priority] - priorityRank[b.priority] || a.dueAt - b.dueAt;
      if (sort === 'created') return b.createdAt - a.createdAt;
      // Due date: incomplete first.
      return Number(a.completed) - Number(b.completed) || a.dueAt - b.dueAt;
    });
    return out;
  }, [tasks, filter, search, priority, category, sort]);

  const activeFilters = Number(priority !== 'any') + Number(category !== 'any') + Number(sort !== 'due');

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: 20 }}>
        <Header title="My Tasks" large />
        <View style={styles.searchRow}>
          <View style={[styles.search, { backgroundColor: colors.surfaceAlt }]}>
            <Feather name="search" size={17} color={colors.textMuted} />
            <TextInput
              placeholder="Search tasks..."
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
              style={[styles.searchInput, { color: colors.text }]}
              returnKeyType="search"
            />
            {!!search && (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <Feather name="x" size={16} color={colors.textMuted} />
              </Pressable>
            )}
          </View>
          <View>
            <IconButton icon="filter" label="Filter tasks" onPress={() => setSheet(true)} />
            {activeFilters > 0 && <View style={[styles.filterDot, { backgroundColor: colors.primary }]} />}
          </View>
        </View>
        <View style={{ marginVertical: 14 }}>
          <PillTabs<Filter>
            scroll
            value={filter}
            onChange={setFilter}
            options={[
              { key: 'all', label: 'All' },
              { key: 'today', label: 'Today' },
              { key: 'upcoming', label: 'Upcoming' },
              { key: 'completed', label: 'Completed' },
            ]}
          />
        </View>
        <ErrorBanner message={error} />
      </View>

      {loading.tasks ? (
        <LoadingView label="Loading tasks…" />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, paddingTop: 2 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TaskItem
              task={item}
              onToggle={() => tasksApi.setCompleted(uid, item.id, !item.completed)}
              onPress={() => router.push({ pathname: '/task/[id]', params: { id: item.id } })}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon={search ? 'search' : 'check-square'}
              title={search ? 'No matching tasks' : filter === 'completed' ? 'No completed tasks yet' : 'No tasks here'}
              message={search ? 'Try a different search.' : 'Tap below to create your first task.'}
              actionLabel={search ? undefined : 'Add Task'}
              onAction={() => router.push('/task/new')}
            />
          }
        />
      )}

      <Modal visible={sheet} transparent animationType="fade" onRequestClose={() => setSheet(false)} statusBarTranslucent>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={() => setSheet(false)} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 20 }]}>
          <AppText size={18} weight="bold" style={{ marginBottom: 14 }}>
            Filter & Sort
          </AppText>
          <Segmented<PriorityFilter>
            label="Priority"
            value={priority}
            onChange={setPriority}
            options={[
              { key: 'any', label: 'Any' },
              { key: 'high', label: 'High' },
              { key: 'medium', label: 'Medium' },
              { key: 'low', label: 'Low' },
            ]}
          />
          <Segmented<string>
            label="Category"
            value={category}
            onChange={setCategory}
            options={[{ key: 'any', label: 'Any' }, ...CATEGORIES]}
          />
          <Segmented<Sort>
            label="Sort by"
            value={sort}
            onChange={setSort}
            options={[
              { key: 'due', label: 'Due date' },
              { key: 'priority', label: 'Priority' },
              { key: 'created', label: 'Newest' },
            ]}
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <Button
              title="Reset"
              variant="soft"
              style={{ flex: 1 }}
              onPress={() => {
                setPriority('any');
                setCategory('any');
                setSort('due');
              }}
            />
            <Button title="Apply" style={{ flex: 1 }} onPress={() => setSheet(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: {
    flex: 1,
    height: 46,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, marginLeft: 10, fontFamily: fonts.regular, fontSize: 14, paddingVertical: 0 },
  filterDot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
  },
});
