import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { ImageField } from '@/components/ImageField';
import { ReminderField } from '@/components/ReminderField';
import { priorityColors } from '@/components/TaskItem';
import { ProgressBar } from '@/components/charts/ProgressBar';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Header, IconButton } from '@/components/ui/Header';
import { Segmented } from '@/components/ui/Select';
import { ErrorBanner } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/context/ThemeContext';
import { draftFrom, saveWithImage, type DraftImage } from '@/services/imageDraft';
import {
  createProjectTask,
  deleteProjectTask,
  editProjectTask,
  leaveProject,
  moveProjectTask,
  setProjectTaskCompleted,
  setProjectTaskProgress,
} from '@/services/projectTasks';
import { authErrorMessage } from '@/services/users';
import { accentColor } from '@/theme/colors';
import type { Category, Priority, Project, ProjectTask } from '@/types';
import { reminderError } from '@/utils/alarms';
import { CATEGORIES } from '@/utils/stats';
import { ProgressSheet } from './ProgressSheet';
import { ProjectPicker } from './ProjectPicker';

function defaultDue() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d.getTime();
}

/**
 * Looks like the normal task form, plus the project and the task's own progress.
 * Completion, progress, moving and removing each save straight away with their own history entry.
 */
export function ProjectTaskForm({
  uid,
  task,
  project,
  projects,
}: {
  uid: string;
  task?: ProjectTask;
  project: Project;
  projects: Project[];
}) {
  const { colors } = useTheme();
  const live = project.state === 'live';
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [category, setCategory] = useState<Category>(task?.category ?? 'work');
  const [due, setDue] = useState(task?.dueAt ?? defaultDue());
  const [hasTime, setHasTime] = useState(task?.hasTime ?? true);
  const [remindAt, setRemindAt] = useState<number | null>(task?.remindAt ?? null);
  const [image, setImage] = useState<DraftImage>(draftFrom(task?.imageUrl, task?.imagePublicId));
  const [newProgress, setNewProgress] = useState(0);
  const [upload, setUpload] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progressOpen, setProgressOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const progress = task ? task.progress : newProgress;

  const setDate = (ms: number) => {
    const d = new Date(due);
    const n = new Date(ms);
    d.setFullYear(n.getFullYear(), n.getMonth(), n.getDate());
    setDue(d.getTime());
  };
  const setTime = (ms: number) => {
    const d = new Date(due);
    const n = new Date(ms);
    d.setHours(n.getHours(), n.getMinutes(), 0, 0);
    setDue(d.getTime());
  };
  const fail = (e: unknown) => setError(authErrorMessage(e));

  const submit = async () => {
    if (!title.trim()) return setError('Please enter a task title.');
    const saved = task?.remindAt ?? null;
    const wrong = reminderError(remindAt, saved, Date.now());
    if (wrong) return setError(wrong);
    setError(null);
    setSaving(true);
    const dueAt = hasTime ? due : new Date(new Date(due).setHours(0, 0, 0, 0)).getTime();
    const details = { title, description, priority, category, dueAt, hasTime, ...(remindAt === saved ? {} : { remindAt }) };
    try {
      await saveWithImage(
        image,
        task?.imagePublicId,
        'task',
        async (img) => {
          if (task) await editProjectTask(uid, task, { ...details, ...img });
          else await createProjectTask(uid, project.id, { ...details, ...img, progress: newProgress });
        },
        setUpload,
      );
      router.back();
    } catch (e) {
      fail(e);
      setSaving(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete task', `Delete "${task?.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteProjectTask(uid, task!);
            router.back();
          } catch (e) {
            fail(e);
          }
        },
      },
    ]);

  const takeOut = () =>
    Alert.alert('Remove from project', `"${task?.title}" becomes an ordinary task again and shows in Tasks and Calendar.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        onPress: async () => {
          try {
            await leaveProject(uid, task!);
            router.back();
          } catch (e) {
            fail(e);
          }
        },
      },
    ]);

  const move = async (to: Project) => {
    setPickerOpen(false);
    try {
      const result = await moveProjectTask(uid, task!, to.id);
      if (result === 'stayed') {
        Alert.alert('Task not moved', `"${to.name}" was deleted, so the task is an ordinary task now.`);
      }
      router.back();
    } catch (e) {
      fail(e);
    }
  };

  const projectColor = accentColor(colors, project.color).solid;

  return (
    <Screen>
      <Header
        title={task ? (live ? 'Edit task' : 'Task') : 'New task'}
        back
        right={task && live ? <IconButton icon="trash-2" label="Delete task" onPress={remove} /> : undefined}
      />
      <ErrorBanner message={error} />

      <Pressable
        onPress={task && live ? () => setPickerOpen(true) : undefined}
        disabled={!task || !live}
        accessibilityRole={task && live ? 'button' : undefined}
        accessibilityLabel={`Project: ${project.name}${task && live ? '. Move to another project' : ''}`}
        style={styles.project}
      >
        <View style={[styles.dot, { backgroundColor: projectColor }]} />
        <AppText size={16} weight="semibold" numberOfLines={1} style={{ flex: 1 }}>
          {project.name}
        </AppText>
        {task && live && (
          <AppText size={15} weight="semibold" tone="primary">
            Move
          </AppText>
        )}
      </Pressable>

      {task && live && (
        <Pressable
          onPress={() => setProjectTaskCompleted(uid, task, !task.completed).catch(fail)}
          accessibilityRole="switch"
          accessibilityState={{ checked: task.completed }}
          style={[styles.done, { backgroundColor: task.completed ? colors.successSoft : colors.surfaceAlt }]}
        >
          <AppText size={17} weight="semibold" color={task.completed ? colors.success : colors.text} style={{ flex: 1 }}>
            {task.completed ? 'Completed' : 'Mark as completed'}
          </AppText>
          <Switch
            value={task.completed}
            onValueChange={(v) => setProjectTaskCompleted(uid, task, v).catch(fail)}
            trackColor={{ true: colors.panel, false: colors.gray }}
            thumbColor="#fff"
          />
        </Pressable>
      )}

      <Pressable
        onPress={live ? () => setProgressOpen(true) : undefined}
        disabled={!live}
        accessibilityRole={live ? 'button' : undefined}
        accessibilityLabel={`Progress ${progress}%${task?.completed ? ', counted as 100% while completed' : ''}`}
        style={[styles.progress, { backgroundColor: colors.surfaceAlt }]}
      >
        <View style={styles.progressTop}>
          <AppText size={17} weight="semibold" style={{ flex: 1 }}>
            Progress
          </AppText>
          <AppText size={22} weight="bold">
            {progress}%
          </AppText>
        </View>
        <ProgressBar ratio={progress / 100} color={colors.panel} height={8} />
        {task?.completed && (
          <AppText size={14} tone="secondary" style={{ marginTop: 8 }}>
            Counts as 100% while completed. Reopening brings back {progress}%.
          </AppText>
        )}
      </Pressable>

      <TextField label="Title" placeholder="e.g. Review homepage copy" value={title} onChangeText={setTitle} maxLength={200} editable={live} />
      <TextField
        label="Description"
        placeholder="Add details (optional)"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={2000}
        editable={live}
      />
      {live && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
            <DateTimeField label="Date" mode="date" value={due} onChange={setDate} />
            {hasTime && <DateTimeField label="Time" mode="time" value={due} onChange={setTime} />}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20 }}>
            <AppText size={17} weight="medium" style={{ flex: 1 }}>
              Specific time
            </AppText>
            <Switch value={hasTime} onValueChange={setHasTime} trackColor={{ true: colors.panel, false: colors.gray }} thumbColor="#fff" />
          </View>
          <ReminderField value={remindAt} onChange={setRemindAt} dueAt={due} hasTime={hasTime} />
          <Segmented<Priority>
            label="Priority"
            value={priority}
            onChange={setPriority}
            colorFor={(k) => priorityColors(colors, k)}
            options={[
              { key: 'high', label: 'High' },
              { key: 'medium', label: 'Medium' },
              { key: 'low', label: 'Low' },
            ]}
          />
          <Segmented<Category> label="Category" value={category} onChange={setCategory} options={CATEGORIES} />
          <ImageField label="Image (optional)" value={image} onChange={setImage} progress={upload} onError={setError} />
          <Button
            title={upload !== null ? `Uploading ${Math.round(upload * 100)}%` : task ? 'Save changes' : 'Create task'}
            onPress={submit}
            loading={saving && upload === null}
            disabled={saving}
            style={{ marginTop: 12 }}
          />
          {task && (
            <Button title="Remove from project" variant="soft" icon="log-out" onPress={takeOut} style={{ marginTop: 12 }} />
          )}
        </>
      )}

      {progressOpen && (
        <ProgressSheet
          visible
          value={progress}
          title={title || 'New task'}
          onClose={() => setProgressOpen(false)}
          onSave={async (v) => {
            if (!task) return setNewProgress(v);
            try {
              await setProjectTaskProgress(uid, task, v);
            } catch (e) {
              fail(e);
              throw e;
            }
          }}
        />
      )}
      {task && (
        <ProjectPicker
          visible={pickerOpen}
          projects={projects}
          exclude={project.id}
          title="Move to project"
          onClose={() => setPickerOpen(false)}
          onPick={move}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  project: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginBottom: 16 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  done: { flexDirection: 'row', alignItems: 'center', padding: 18, borderRadius: 18, marginBottom: 16 },
  progress: { padding: 18, borderRadius: 18, marginBottom: 24 },
  progressTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
});
