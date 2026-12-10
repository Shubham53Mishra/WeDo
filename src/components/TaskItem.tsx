import { Feather } from '@expo/vector-icons';
import { memo } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import type { Palette } from '@/theme/colors';
import { cldThumb } from '@/services/images';
import type { Priority, Task } from '@/types';
import { formatTime, relativeDay } from '@/utils/date';
import { isOverdue } from '@/utils/stats';
import { AppText } from './ui/AppText';
import { Card } from './ui/Card';

export const priorityColors = (c: Palette, p: Priority) =>
  ({
    high: { solid: c.danger, soft: c.dangerSoft, label: 'High' },
    medium: { solid: c.orange, soft: c.orangeSoft, label: 'Medium' },
    low: { solid: c.success, soft: c.successSoft, label: 'Low' },
  })[p];

export function taskWhen(t: Task) {
  const day = relativeDay(t.dueAt);
  if (!t.hasTime) return day;
  return day === 'Today' ? formatTime(t.dueAt) : `${day}, ${formatTime(t.dueAt)}`;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const { colors } = useTheme();
  const p = priorityColors(colors, priority);
  return (
    <View style={[styles.badge, { backgroundColor: p.soft }]}>
      <AppText size={11} weight="semibold" color={p.solid}>
        {p.label}
      </AppText>
    </View>
  );
}

function CheckCircle({ task, onToggle, variant }: { task: Task; onToggle: () => void; variant: 'priority' | 'success' }) {
  const { colors } = useTheme();
  const ring = variant === 'priority' ? priorityColors(colors, task.priority).solid : colors.gray;
  return (
    <Pressable
      onPress={onToggle}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: task.completed }}
      accessibilityLabel={`Mark ${task.title} ${task.completed ? 'incomplete' : 'complete'}`}
      style={[
        styles.check,
        task.completed
          ? { backgroundColor: colors.success, borderColor: colors.success }
          : { borderColor: ring },
      ]}
    >
      {task.completed && <Feather name="check" size={14} color="#fff" />}
    </Pressable>
  );
}

interface Props {
  task: Task;
  onToggle: () => void;
  onPress: () => void;
  /** "card" = My Tasks list; "row" = compact row inside Home's Today's Tasks card. */
  variant?: 'card' | 'row';
}

export const TaskItem = memo(function TaskItem({ task, onToggle, onPress, variant = 'card' }: Props) {
  const { colors } = useTheme();
  const overdue = isOverdue(task);
  const when = (
    <View style={styles.whenRow}>
      <Feather name={task.hasTime ? 'clock' : 'calendar'} size={11} color={overdue ? colors.danger : colors.textMuted} />
      <AppText size={12} color={overdue ? colors.danger : colors.textMuted} style={{ marginLeft: 4 }}>
        {overdue ? `Overdue · ${taskWhen(task)}` : taskWhen(task)}
      </AppText>
    </View>
  );
  const title = (
    <AppText
      size={14}
      weight="semibold"
      numberOfLines={1}
      style={task.completed && { textDecorationLine: 'line-through', color: colors.textMuted }}
    >
      {task.title}
    </AppText>
  );

  if (variant === 'row') {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
        <CheckCircle task={task} onToggle={onToggle} variant="success" />
        <View style={{ flex: 1, marginLeft: 14 }}>
          {title}
          {when}
        </View>
      </Pressable>
    );
  }

  return (
    <Card onPress={onPress} style={styles.card}>
      <CheckCircle task={task} onToggle={onToggle} variant="priority" />
      <View style={{ flex: 1, marginHorizontal: 14 }}>
        {title}
        {when}
      </View>
      {task.imageUrl && (
        <Image
          source={{ uri: cldThumb(task.imageUrl, 96) ?? undefined }}
          style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]}
          accessibilityLabel="Task image"
        />
      )}
      <PriorityBadge priority={task.priority} />
    </Card>
  );
});

const styles = StyleSheet.create({
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whenRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  card: { flexDirection: 'row', alignItems: 'center', paddingVertical: 18, marginBottom: 12 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  thumb: { width: 36, height: 36, borderRadius: 8, marginRight: 10 },
});
