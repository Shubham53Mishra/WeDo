import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Switch, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { ImageField } from '@/components/ImageField';
import { ReminderField } from '@/components/ReminderField';
import { priorityColors } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Header, IconButton } from '@/components/ui/Header';
import { Segmented } from '@/components/ui/Select';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { tasksApi } from '@/services/data';
import { draftFrom, saveWithImage, type DraftImage } from '@/services/imageDraft';
import { authErrorMessage } from '@/services/users';
import type { Category, Priority, Task } from '@/types';
import { reminderError } from '@/utils/alarms';
import { CATEGORIES } from '@/utils/stats';

export default function TaskScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const { tasks, loading } = useData();
  if (id === 'new') return <TaskForm initialDate={date ? Number(date) : undefined} />;
  if (loading.tasks) return <LoadingView fill />;
  const task = tasks.find((t) => t.id === id);
  if (!task) {
    return (
      <Screen>
        <Header title="Task" back />
        <EmptyState icon="alert-circle" title="Task not found" message="It may have been deleted." />
      </Screen>
    );
  }
  return <TaskForm task={task} />;
}

/** The next full hour, or 9 AM when a day was chosen before opening the form. */
function defaultDue(day?: number) {
  if (day) return new Date(day).setHours(9, 0, 0, 0);
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d.getTime();
}

function TaskForm({ task, initialDate }: { task?: Task; initialDate?: number }) {
  const { colors } = useTheme();
  const { uid } = useUser();
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [category, setCategory] = useState<Category>(task?.category ?? 'work');
  const [due, setDue] = useState(task?.dueAt ?? defaultDue(initialDate));
  const [hasTime, setHasTime] = useState(task?.hasTime ?? true);
  const [remindAt, setRemindAt] = useState<number | null>(task?.remindAt ?? null);
  const [image, setImage] = useState<DraftImage>(draftFrom(task?.imageUrl, task?.imagePublicId));
  const [progress, setProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const submit = async () => {
    if (!title.trim()) return setError('Please enter a task title.');
    const saved = task?.remindAt ?? null;
    const wrong = reminderError(remindAt, saved, Date.now());
    if (wrong) return setError(wrong);
    setError(null);
    setSaving(true);
    const dueAt = hasTime ? due : new Date(new Date(due).setHours(0, 0, 0, 0)).getTime();
    const reminder = remindAt === saved ? {} : { remindAt };
    try {
      await saveWithImage(
        image,
        task?.imagePublicId,
        'task',
        async (img) => {
          if (task) {
            await tasksApi.update(uid, task.id, {
              title: title.trim(),
              description: description.trim(),
              priority,
              category,
              dueAt,
              hasTime,
              ...reminder,
              ...img,
            });
          } else {
            await tasksApi.create(uid, { title, description, priority, category, dueAt, hasTime, ...reminder, ...img });
          }
        },
        setProgress,
      );
      router.back();
    } catch (e) {
      setError(authErrorMessage(e));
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
            await tasksApi.remove(uid, task!);
            router.back();
          } catch (e) {
            setError(authErrorMessage(e));
          }
        },
      },
    ]);

  return (
    <Screen>
      <Header
        title={task ? 'Edit task' : 'New task'}
        back
        right={task ? <IconButton icon="trash-2" label="Delete task" onPress={remove} /> : undefined}
      />
      <ErrorBanner message={error} />

      {task && (
        <Pressable
          onPress={() =>
            tasksApi.setCompleted(uid, task.id, !task.completed).catch((e) => setError(authErrorMessage(e)))
          }
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: 18,
            borderRadius: 18,
            marginBottom: 24,
            backgroundColor: task.completed ? colors.successSoft : colors.surfaceAlt,
          }}
        >
          <AppText
            size={17}
            weight="semibold"
            color={task.completed ? colors.success : colors.text}
            style={{ flex: 1 }}
          >
            {task.completed ? 'Completed' : 'Mark as completed'}
          </AppText>
          <Switch
            value={task.completed}
            onValueChange={(v) => tasksApi.setCompleted(uid, task.id, v).catch((e) => setError(authErrorMessage(e)))}
            trackColor={{ true: colors.panel, false: colors.gray }}
            thumbColor="#fff"
          />
        </Pressable>
      )}

      <TextField
        label="Title"
        placeholder="e.g. Design landing page"
        value={title}
        onChangeText={setTitle}
        maxLength={200}
      />
      <TextField
        label="Description"
        placeholder="Add details (optional)"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={2000}
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
        <DateTimeField label="Date" mode="date" value={due} onChange={setDate} />
        {hasTime && <DateTimeField label="Time" mode="time" value={due} onChange={setTime} />}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20 }}>
        <AppText size={17} weight="medium" style={{ flex: 1 }}>
          Specific time
        </AppText>
        <Switch
          value={hasTime}
          onValueChange={setHasTime}
          trackColor={{ true: colors.panel, false: colors.gray }}
          thumbColor="#fff"
        />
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
      <ImageField label="Image (optional)" value={image} onChange={setImage} progress={progress} onError={setError} />

      <Button
        title={progress !== null ? `Uploading ${Math.round(progress * 100)}%` : task ? 'Save changes' : 'Create task'}
        onPress={submit}
        loading={saving && progress === null}
        disabled={saving}
        style={{ marginTop: 12 }}
      />
    </Screen>
  );
}
