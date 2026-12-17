import { Feather } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { noteTitle } from '@/services/data';
import { isProjectTask } from '@/services/projectTasks';
import type { Task } from '@/types';
import type { Activity } from '@/utils/activity';
import { formatTime, SHORT_MONTHS } from '@/utils/date';
import { CATEGORIES } from '@/utils/stats';
import { AppText } from '../ui/AppText';
import { CheckBox } from '../ui/CheckBox';

/** Entries shown before "Show all". */
const FIRST = 6;

const ICONS = { created: 'plus', update: 'edit-3', goal: 'target' } as const;

/** Project tasks open in their own form; everything else as before. */
const taskHref = (task: Task): Href =>
  isProjectTask(task)
    ? { pathname: '/projects/task/[id]', params: { id: task.id } }
    : { pathname: '/task/[id]', params: { id: task.id } };

function details(item: Activity): { title: string; meta: string; href: Href } {
  switch (item.kind) {
    case 'done': {
      const category = CATEGORIES.find((c) => c.key === item.task.category)?.label ?? 'Others';
      return {
        title: item.task.title,
        meta: `Completed, ${category}`,
        href: taskHref(item.task),
      };
    }
    case 'created':
      return {
        title: item.task.title,
        meta: 'Task added',
        href: taskHref(item.task),
      };
    case 'update': {
      const d = new Date(item.at);
      return {
        title: item.note.content.trim() || noteTitle(item.note.content),
        meta: `Update, ${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`,
        href: { pathname: '/note', params: { id: item.note.id } },
      };
    }
    case 'goal':
      return {
        title: item.goal.title,
        meta: 'Goal set',
        href: { pathname: '/goals/[id]', params: { id: item.goal.id } },
      };
  }
}

/** What happened on a day, latest first. Every entry opens the task, note or goal it came from. */
export function Timeline({ items, onToggle }: { items: Activity[]; onToggle: (t: Task) => void }) {
  const { colors } = useTheme();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, FIRST);
  return (
    <View>
      {shown.map((item, i) => {
        const { title, meta, href } = details(item);
        return (
          <View key={item.key} style={styles.row}>
            <View style={styles.rail}>
              {item.kind === 'done' ? (
                <CheckBox checked onPress={() => onToggle(item.task)} label={`Mark ${title} incomplete`} />
              ) : (
                <View style={styles.marker}>
                  <Feather
                    name={ICONS[item.kind]}
                    size={18}
                    color={item.kind === 'update' ? colors.text : colors.textMuted}
                  />
                </View>
              )}
              {i < shown.length - 1 && <View style={[styles.line, { backgroundColor: colors.border }]} />}
            </View>
            <Pressable
              onPress={() => router.push(href)}
              accessibilityRole="button"
              accessibilityLabel={`${title}. ${meta}, ${formatTime(item.at)}`}
              style={({ pressed }) => [styles.body, pressed && { opacity: 0.6 }]}
            >
              <View style={{ flex: 1 }}>
                <AppText
                  size={16}
                  weight={item.kind === 'created' ? 'regular' : 'medium'}
                  tone={item.kind === 'created' ? 'secondary' : 'default'}
                  numberOfLines={item.kind === 'update' ? 4 : 2}
                >
                  {title}
                </AppText>
                <AppText size={13} tone="muted">
                  {meta}
                </AppText>
              </View>
              <AppText size={14} tone="secondary" style={{ marginTop: 1 }}>
                {formatTime(item.at)}
              </AppText>
            </Pressable>
          </View>
        );
      })}
      {items.length > FIRST && (
        <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button" style={styles.more}>
          <AppText size={15} weight="semibold" tone="primary">
            {all ? 'Show less' : `Show all ${items.length}`}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14 },
  rail: { width: 26, alignItems: 'center', paddingTop: 4 },
  marker: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, width: 2, borderRadius: 1, marginTop: 4 },
  body: { flex: 1, flexDirection: 'row', gap: 12, paddingTop: 4, paddingBottom: 16 },
  more: { minHeight: 44, justifyContent: 'center', marginLeft: 40 },
});
