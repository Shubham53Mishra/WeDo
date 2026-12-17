import { Alert } from 'react-native';
import type { Task } from '@/types';
import { tasksApi } from './data';
import { authErrorMessage } from './users';

/** Flips a task's completed state from a list and tells the user if it could not be saved. */
export const toggleTask = (uid: string, task: Task) =>
  tasksApi
    .setCompleted(uid, task.id, !task.completed)
    .catch((e) => Alert.alert("Couldn't update task", authErrorMessage(e)));
