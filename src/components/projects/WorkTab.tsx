import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { taskWhen } from '@/components/TaskItem';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { EmptyState } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { useData } from '@/context/DataContext';
import { createProjectTask, joinProject, setProjectTaskCompleted } from '@/services/projectTasks';
import { authErrorMessage } from '@/services/users';
import type { Project, ProjectTask, Task } from '@/types';
import { groupWork, WORK_GROUPS } from '@/utils/projects';
import { ProjectTaskRow } from './ProjectTaskRow';

const openTask = (t: ProjectTask) => router.push({ pathname: '/projects/task/[id]', params: { id: t.id } });

/** The next full hour, like the normal task form. */
const nextHour = () => {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d.getTime();
};

/** Quick add, "Add an existing task", then Overdue, Today, Upcoming and Completed. */
export function WorkTab({ uid, project, tasks, now }: { uid: string; project: Project; tasks: ProjectTask[]; now: number }) {
  const { tasks: ordinary } = useData();
  const [title, setTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [picker, setPicker] = useState(false);
  const groups = useMemo(() => groupWork(tasks, now), [tasks, now]);
  const live = project.state === 'live';
  const candidates = useMemo(() => [...ordinary].filter((t) => !t.completed).sort((a, b) => a.dueAt - b.dueAt), [ordinary]);

  const fail = (what: string) => (e: unknown) => Alert.alert(what, authErrorMessage(e));

  const quickAdd = async () => {
    const text = title.trim();
    if (!text) return;
    setAdding(true);
    try {
      await createProjectTask(uid, project.id, {
        title: text,
        description: '',
        priority: 'medium',
        category: 'work',
        dueAt: nextHour(),
        hasTime: true,
        imageUrl: null,
        imagePublicId: null,
        progress: 0,
      });
      setTitle('');
    } catch (e) {
      fail("Couldn't add the task")(e);
    } finally {
      setAdding(false);
    }
  };

  const addExisting = (t: Task) =>
    Alert.alert('Add to this project?', `"${t.title}" will leave Tasks and Calendar while it's in "${project.name}".`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Add',
        onPress: () => {
          setPicker(false);
          joinProject(uid, t, project.id).catch(fail("Couldn't add the task"));
        },
      },
    ]);

  return (
    <View>
      {live && (
        <>
          <View style={styles.quick}>
            <View style={{ flex: 1 }}>
              <TextField
                placeholder="Add a task"
                value={title}
                onChangeText={setTitle}
                onSubmitEditing={quickAdd}
                returnKeyType="done"
                maxLength={200}
                accessibilityLabel="New task title"
              />
            </View>
            <Button title="Add" onPress={quickAdd} loading={adding} disabled={!title.trim()} style={{ height: 56 }} />
          </View>
          <View style={styles.links}>
            <Pressable
              onPress={() => router.push({ pathname: '/projects/task/[id]', params: { id: 'new', projectId: project.id } })}
              hitSlop={8}
              accessibilityRole="button"
              style={styles.link}
            >
              <AppText size={15} weight="semibold" tone="primary">
                New task with details
              </AppText>
            </Pressable>
            <Pressable onPress={() => setPicker(true)} hitSlop={8} accessibilityRole="button" style={styles.link}>
              <AppText size={15} weight="semibold" tone="primary">
                Add an existing task
              </AppText>
            </Pressable>
          </View>
        </>
      )}

      {tasks.length === 0 && (
        <EmptyState icon="check-square" title="No tasks yet" message={live ? 'Add the first piece of work above.' : undefined} />
      )}
      {WORK_GROUPS.map(({ key, label }) =>
        groups[key].length ? (
          <View key={key} style={{ marginTop: 18 }}>
            <AppText size={16} weight="bold" tone={key === 'overdue' ? 'danger' : 'default'} accessibilityRole="header">
              {label}
            </AppText>
            {groups[key].map((t) => (
              <ProjectTaskRow
                key={t.id}
                task={t}
                readOnly={!live}
                onPress={() => openTask(t)}
                onToggle={() => setProjectTaskCompleted(uid, t, !t.completed).catch(fail("Couldn't update the task"))}
              />
            ))}
          </View>
        ) : null,
      )}

      <Sheet visible={picker} title="Add an existing task" onClose={() => setPicker(false)}>
        <AppText size={15} tone="secondary" style={{ marginTop: -8, marginBottom: 8 }}>
          {"It leaves Tasks and Calendar while it's in this project."}
        </AppText>
        {candidates.length === 0 && (
          <AppText size={15} tone="secondary" style={{ paddingVertical: 12 }}>
            You have no open tasks to add.
          </AppText>
        )}
        {candidates.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => addExisting(t)}
            accessibilityRole="button"
            accessibilityLabel={`Add ${t.title}`}
            style={({ pressed }) => [styles.pick, pressed && { opacity: 0.6 }]}
          >
            <AppText size={17} weight="medium" numberOfLines={2}>
              {t.title}
            </AppText>
            <AppText size={14} tone="muted">
              {taskWhen(t)}
            </AppText>
          </Pressable>
        ))}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  quick: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, marginTop: -6 },
  link: { minHeight: 44, justifyContent: 'center' },
  pick: { minHeight: 56, justifyContent: 'center', paddingVertical: 8 },
});
