import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Pressable, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TaskItem } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FilterTabs } from '@/components/ui/Chips';
import { Header, IconButton } from '@/components/ui/Header';
import { Segmented } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Sheet';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useNow } from '@/hooks/useNow';
import { toggleTask } from '@/services/taskActions';
import { fonts, MAX_CONTENT_WIDTH, radius } from '@/theme/typography';
import type { Priority, Task } from '@/types';
import { endOfDay, isSameDay, relativeDay } from '@/utils/date';
import type { TaskFilter } from '@/utils/day';
import { CATEGORIES, isOverdue } from '@/utils/stats';

type PriorityFilter = 'any' | Priority;
type Sort = 'due' | 'priority' | 'created';

const priorityRank: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

export default function Tasks() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { uid } = useUser();
  const { tasks, loading, error } = useData();
  const now = useNow();
  const params = useLocalSearchParams<{ filter?: TaskFilter; at?: string }>();
  const [filter, setFilter] = useState<TaskFilter>(params.filter ?? 'all');
  const [appliedAt, setAppliedAt] = useState(params.at);
  // Links from Home carry a filter; apply it once per visit, then the tabs take over.
  if (params.at !== appliedAt) {
    setAppliedAt(params.at);
    if (params.filter) setFilter(params.filter);
  }
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState(false);
  const [priority, setPriority] = useState<PriorityFilter>('any');
  const [category, setCategory] = useState<string>('any');
  const [sort, setSort] = useState<Sort>('due');

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    let out: Task[] = tasks.filter((t) => {
      if (filter === 'today' && !isSameDay(t.dueAt, now)) return false;
      if (filter === 'overdue' && !isOverdue(t, now)) return false;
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
  }, [tasks, filter, search, priority, category, sort, now]);

  /** By due date, tasks are grouped under the day they belong to; other orders stay one list. */
  const sections = useMemo(() => {
    if (sort !== 'due') return list.length ? [{ title: '', data: list }] : [];
    const groups = new Map<string, Task[]>();
    for (const t of list) {
      const key = t.completed ? 'Completed' : isOverdue(t, now) ? 'Overdue' : relativeDay(t.dueAt);
      groups.set(key, [...(groups.get(key) ?? []), t]);
    }
    const order = (k: string) => (k === 'Overdue' ? 0 : k === 'Completed' ? 2 : 1);
    return [...groups].map(([title, data]) => ({ title, data })).sort((a, b) => order(a.title) - order(b.title));
  }, [list, sort, now]);

  const open = tasks.filter((t) => !t.completed).length;
  const overdue = tasks.filter((t) => isOverdue(t, now)).length;

  const activeFilters = Number(priority !== 'any') + Number(category !== 'any') + Number(sort !== 'due');

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{ flex: 1, overflow: 'hidden', backgroundColor: colors.background, paddingTop: insets.top + 8 }}
    >
      <View style={styles.column}>
        <Header
          title="Tasks"
          large
          subtitle={loading.tasks ? undefined : `${open} open${overdue ? `, ${overdue} overdue` : ''}`}
          right={
            <View>
              <IconButton icon="sliders" label="Filter tasks" onPress={() => setSheet(true)} />
              {activeFilters > 0 && <View style={[styles.filterDot, { backgroundColor: colors.panel }]} />}
            </View>
          }
        />
        <View style={[styles.search, { backgroundColor: colors.surfaceAlt }]}>
          <Feather name="search" size={18} color={colors.textMuted} />
          <TextInput
            placeholder="Search tasks"
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
            style={[styles.searchInput, { color: colors.text }]}
            returnKeyType="search"
          />
          {!!search && (
            <Pressable
              onPress={() => setSearch('')}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Feather name="x" size={16} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
        <View style={{ marginTop: 8 }}>
          <FilterTabs<TaskFilter>
            scroll
            value={filter}
            onChange={setFilter}
            options={[
              { key: 'all', label: 'All' },
              { key: 'today', label: 'Today' },
              { key: 'overdue', label: 'Overdue' },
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
        <SectionList
          sections={sections}
          stickySectionHeadersEnabled={false}
          keyExtractor={(t) => t.id}
          contentContainerStyle={[styles.column, { paddingBottom: 24 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          renderSectionHeader={({ section }) =>
            section.title ? (
              <AppText
                size={20}
                weight="bold"
                accessibilityRole="header"
                style={styles.group}
                tone={section.title === 'Overdue' ? 'danger' : 'default'}
              >
                {section.title}
              </AppText>
            ) : null
          }
          renderItem={({ item, section }) => (
            <TaskItem
              showDay={!section.title || section.title === 'Overdue' || section.title === 'Completed'}
              task={item}
              onToggle={() => toggleTask(uid, item)}
              onPress={() => router.push({ pathname: '/task/[id]', params: { id: item.id } })}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon={search ? 'search' : 'check-square'}
              title={
                search
                  ? 'No matching tasks'
                  : filter === 'completed'
                    ? 'No completed tasks yet'
                    : filter === 'overdue'
                      ? 'Nothing overdue'
                      : 'No tasks here'
              }
              message={search ? 'Try a different search.' : 'New tasks will show up here.'}
              actionLabel={search ? undefined : 'Add task'}
              onAction={() => router.push('/task/new')}
            />
          }
        />
      )}

      <Sheet visible={sheet} title="Filter and sort" onClose={() => setSheet(false)}>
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
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: 24, marginBottom: 4 },
  search: {
    height: 52,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, marginLeft: 10, fontFamily: fonts.regular, fontSize: 16, paddingVertical: 0 },
  filterDot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4 },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 24 },
});
