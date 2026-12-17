import { useLocalSearchParams } from 'expo-router';
import { ProjectTaskForm } from '@/components/projects/ProjectTaskForm';
import { Header } from '@/components/ui/Header';
import { EmptyState, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';

/** A project task, or a new one with ?projectId=. */
export default function ProjectTaskScreen() {
  const { id, projectId } = useLocalSearchParams<{ id: string; projectId?: string }>();
  const { uid } = useUser();
  const { projects, projectTasks, loading } = useData();
  if (loading.tasks || loading.projects) return <LoadingView fill />;
  const task = id === 'new' ? undefined : projectTasks.find((t) => t.id === id);
  const project = projects.find((p) => p.id === (task?.projectId ?? projectId));
  if ((id !== 'new' && !task) || !project || (id === 'new' && project.state !== 'live')) {
    return (
      <Screen>
        <Header title="Task" back />
        <EmptyState
          icon="alert-circle"
          title="Task not found"
          message="It may have been deleted, or moved out of its project. Ordinary tasks are in Tasks."
        />
      </Screen>
    );
  }
  // Keyed by project, so the form starts fresh after the task moves to another one.
  return <ProjectTaskForm key={project.id} uid={uid} task={task} project={project} projects={projects} />;
}
