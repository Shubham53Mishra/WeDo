import { memo } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { cldThumb } from '@/services/images';
import type { Palette } from '@/theme/colors';
import type { Priority, Task } from '@/types';
import { formatTime, relativeDay } from '@/utils/date';
import { CATEGORIES, isOverdue } from '@/utils/stats';
import { AppText } from './ui/AppText';
import { CheckBox } from './ui/CheckBox';

export const priorityColors = (c: Palette, p: Priority) =>
  ({
    high: { solid: c.danger, soft: c.dangerSoft },
    medium: { solid: c.orange, soft: c.orangeSoft },
    low: { solid: c.success, soft: c.successSoft },
  })[p];

export function taskWhen(t: Task) {
  const day = relativeDay(t.dueAt);
  if (!t.hasTime) return day;
  return day === 'Today' ? formatTime(t.dueAt) : `${day}, ${formatTime(t.dueAt)}`;
}

/** "Work, high priority" */
export const describeTask = (t: Task) =>
  `${CATEGORIES.find((c) => c.key === t.category)?.label ?? 'Others'}, ${t.priority} priority`;

interface Props {
  task: Task;
  onToggle: () => void;
  onPress: () => void;
  /** Adds the day, for lists that aren't already grouped by it. */
  showDay?: boolean;
}

/** One task in any list: tick on the left, time on the right, nothing boxed in. */
export const TaskItem = memo(function TaskItem({ task, onToggle, onPress, showDay }: Props) {
  const { colors } = useTheme();
  const finished = task.completed;
  const overdue = isOverdue(task);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <CheckBox
        checked={finished}
        onPress={onToggle}
        label={`Mark ${task.title} ${finished ? 'incomplete' : 'complete'}`}
      />
      <View style={{ flex: 1 }}>
        <AppText
          size={17}
          weight="medium"
          numberOfLines={2}
          tone={finished ? 'muted' : 'default'}
          style={finished && { textDecorationLine: 'line-through' }}
        >
          {task.title}
        </AppText>
        {(!finished || showDay) && (
          <AppText size={14} tone={overdue && showDay ? 'danger' : 'muted'}>
            {showDay ? `${overdue ? 'Overdue, ' : ''}${taskWhen(task)}` : describeTask(task)}
          </AppText>
        )}
      </View>
      {task.imageUrl && (
        <Image
          source={{ uri: cldThumb(task.imageUrl, 96) ?? undefined }}
          style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]}
          accessibilityLabel="Task image"
        />
      )}
      {!showDay && task.hasTime && !finished && (
        <AppText size={15} tone={overdue ? 'danger' : 'secondary'}>
          {formatTime(task.dueAt)}
        </AppText>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 8 },
  thumb: { width: 40, height: 40, borderRadius: 10 },
});
