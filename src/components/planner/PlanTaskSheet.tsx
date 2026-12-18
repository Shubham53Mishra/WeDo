import { Feather } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { ProjectPicker } from '@/components/projects/ProjectPicker';
import { priorityColors } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Sheet';
import { ErrorBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/context/ThemeContext';
import type { PlanInput } from '@/services/planner';
import { isProjectTask } from '@/services/projectTasks';
import { authErrorMessage } from '@/services/users';
import { radius } from '@/theme/typography';
import type { Priority, Project, Task } from '@/types';
import { liveProjects } from '@/utils/projects';

const PRIORITIES: { key: Priority; label: string }[] = [
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
];

/** Add or edit a planned task: title, optional description, priority, and Personal or a project. */
export function PlanTaskSheet({
  task,
  projects,
  onClose,
  onSave,
  onDelete,
}: {
  task?: Task;
  projects: Project[];
  onClose: () => void;
  onSave: (input: PlanInput) => Promise<unknown>;
  onDelete?: () => Promise<unknown>;
}) {
  const { colors } = useTheme();
  const live = useMemo(() => liveProjects(projects), [projects]);
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [projectId, setProjectId] = useState<string | null>(task && isProjectTask(task) ? task.projectId : null);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const project = live.find((p) => p.id === projectId) ?? null;

  const run = async (job: () => Promise<unknown>) => {
    setError(null);
    setSaving(true);
    try {
      await job();
      onClose();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const save = () => {
    if (!title.trim()) return setError('Give the task a title.');
    run(() => onSave({ title, description, priority, projectId }));
  };

  const confirmDelete = () =>
    Alert.alert('Delete task?', `"${task?.title}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => onDelete && run(onDelete) },
    ]);

  return (
    <Sheet visible title={task ? 'Edit task' : 'Plan a task'} onClose={onClose}>
      <ErrorBanner message={error} />
      <TextField label="Title" placeholder="e.g. Call the bank" value={title} onChangeText={setTitle} maxLength={200} />
      <TextField
        label="Description"
        placeholder="Details (optional)"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={2000}
      />
      <Segmented<Priority>
        label="Priority"
        value={priority}
        onChange={setPriority}
        colorFor={(k) => priorityColors(colors, k)}
        options={PRIORITIES}
      />

      <AppText size={14} weight="semibold" style={{ marginBottom: 10 }}>
        For
      </AppText>
      <View style={styles.choices}>
        <Choice label="Personal" icon="user" selected={!project} onPress={() => setProjectId(null)} />
        <Choice
          label={project ? project.name : 'A project'}
          icon="briefcase"
          selected={!!project}
          disabled={live.length === 0}
          onPress={() => setPicking(true)}
        />
      </View>
      {live.length === 0 && (
        <AppText size={14} tone="secondary" style={{ marginTop: 8 }}>
          No projects yet. Create one in Projects to link tasks to it.
        </AppText>
      )}

      <Button title={task ? 'Save changes' : 'Add to plan'} onPress={save} loading={saving} style={{ marginTop: 24 }} />
      {task && onDelete && (
        <Button title="Delete task" variant="danger" icon="trash-2" onPress={confirmDelete} style={{ marginTop: 32 }} />
      )}

      <ProjectPicker
        visible={picking}
        projects={live}
        onClose={() => setPicking(false)}
        onPick={(p) => {
          setProjectId(p.id);
          setPicking(false);
        }}
      />
    </Sheet>
  );
}

function Choice({
  label,
  icon,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const fg = selected ? colors.onInk : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.choice,
        { backgroundColor: selected ? colors.ink : colors.surfaceAlt, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
      ]}
    >
      <Feather name={icon} size={16} color={fg} />
      <AppText size={15} weight="semibold" color={fg} numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
