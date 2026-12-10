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
