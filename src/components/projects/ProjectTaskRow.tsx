import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { taskWhen } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { CheckBox } from '@/components/ui/CheckBox';
import type { ProjectTask } from '@/types';
import { isOverdue } from '@/utils/stats';

/** One project task: tick, title, time, priority and its own progress. */
export const ProjectTaskRow = memo(function ProjectTaskRow({
  task,
  onToggle,
  onPress,
  readOnly,
}: {
  task: ProjectTask;
  onToggle: () => void;
  onPress: () => void;
  readOnly?: boolean;
}) {
  const late = isOverdue(task);
  const done = task.completed;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      {readOnly ? (
        <View style={{ width: 26 }} />
      ) : (
        <CheckBox checked={done} onPress={onToggle} label={`Mark ${task.title} ${done ? 'incomplete' : 'complete'}`} />
      )}
      <View style={{ flex: 1 }}>
        <AppText
          size={17}
          weight="medium"
          numberOfLines={2}
          tone={done ? 'muted' : 'default'}
          style={done && { textDecorationLine: 'line-through' }}
        >
          {task.title}
        </AppText>
        <AppText size={14} tone={late ? 'danger' : 'muted'} numberOfLines={1}>
          {`${late ? 'Overdue, ' : ''}${taskWhen(task)}, ${task.priority} priority`}
        </AppText>
      </View>
      <AppText size={15} weight="semibold" tone={done ? 'success' : 'secondary'} accessibilityLabel={`${done ? 100 : task.progress}% done`}>
        {done ? '100%' : `${task.progress}%`}
      </AppText>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 8 },
});
