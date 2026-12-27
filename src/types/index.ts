import type { Timestamp } from 'firebase/firestore';

export type Priority = 'high' | 'medium' | 'low';
export type Category = 'work' | 'personal' | 'health' | 'learning' | 'others';

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  category: Category;
  /** Due date/time in epoch ms. */
  dueAt: number;
  /** Whether the user picked a specific time (otherwise it's an all-day task). */
  hasTime: boolean;
  completed: boolean;
  completedAt: number | null;
  /** The exact moment the user asked to be reminded, in epoch ms, or null. */
  remindAt: number | null;
  /** Optional Cloudinary image attachment. */
  imageUrl: string | null;
  imagePublicId: string | null;
  createdAt: number;
}

export interface CalendarEvent {
  id: string;
  title: string;
  /** Start in epoch ms. */
  startAt: number;
  durationMins: number;
  location: string;
  color: string;
  createdAt: number;
}

export interface GoalStep {
  id: string;
  title: string;
  done: boolean;
}

export interface Goal {
  id: string;
  title: string;
  icon: string;
  color: string;
  steps: GoalStep[];
  createdAt: number;
}

export interface NoteFormat {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
}

export interface Note {
  id: string;
  content: string;
  color: string;
  format: NoteFormat;
  imageUrl: string | null;
  imagePublicId: string | null;
  createdAt: number;
  updatedAt: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL: string | null;
  photoPublicId: string | null;
  theme: ThemeMode;
  createdAt: number;
}

export type FirestoreDate = Timestamp | number | null | undefined;

/* -------------------------------- Projects -------------------------------- */

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';
/** live → archived → deleting → erased, forward only. */
export type ProjectState = 'live' | 'archived' | 'deleting' | 'erased';

export interface Project {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  startAt: number | null;
  dueAt: number | null;
  color: string;
  createdAt: number;
  completedAt: number | null;
  state: ProjectState;
  /** Server time the project was archived or deletion started, in epoch ms. */
  deletedAt: number | null;
  deleteTasks: boolean | null;
  historyId: string;
}

/** A task that belongs to a project. Never part of useData().tasks, so Calendar and Tasks don't see it. */
export interface ProjectTask extends Task {
  projectId: string;
  /** The user's own 0-100 number. Ticking a task doesn't change it. */
  progress: number;
  historyId: string | null;
}

/** An ordinary task on its way to another project (a move that was interrupted). */
export interface PendingMove {
  taskId: string;
  title: string;
  moveTo: string;
}

export interface ProjectUpdate {
  id: string;
  projectId: string;
  worked: string;
  /** Titles of the tasks finished for this update. */
  tasks: string[];
  blockers: string;
  next: string;
  createdAt: number;
  historyId: string;
}

export type HistoryKind =
  | 'created'
  | 'edited'
  | 'status'
  | 'archived'
  | 'deleting'
  | 'added'
  | 'progress'
  | 'completed'
  | 'reopened'
  | 'removed'
  | 'deleted';

export interface HistoryEntry {
  id: string;
  projectId: string;
  itemType: 'project' | 'task' | 'update';
  itemId: string;
  kind: HistoryKind;
  title: string;
  fields: string[];
  from: string | number | null;
  to: string | number | null;
  /** Server time in epoch ms. */
  at: number;
}
