import type { DocumentData } from 'firebase/firestore';
import type {
  CalendarEvent,
  Category,
  Goal,
  GoalStep,
  Note,
  NoteFormat,
  Priority,
  Task,
} from '@/types';
import { createItem, deleteItem, updateItem } from './collections';
import { deleteImageQuietly } from './images';

const num = (v: unknown, fallback = 0) => (typeof v === 'number' ? v : fallback);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

/* ---------------------------------- Tasks --------------------------------- */

export const mapTask = (id: string, d: DocumentData): Task => ({
  id,
  title: str(d.title),
  description: str(d.description),
  priority: (['high', 'medium', 'low'].includes(d.priority) ? d.priority : 'medium') as Priority,
  category: (str(d.category, 'others') || 'others') as Category,
  dueAt: num(d.dueAt, Date.now()),
  hasTime: !!d.hasTime,
  completed: !!d.completed,
  completedAt: typeof d.completedAt === 'number' ? d.completedAt : null,
  remindAt: typeof d.remindAt === 'number' ? d.remindAt : null,
  imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : null,
  imagePublicId: typeof d.imagePublicId === 'string' ? d.imagePublicId : null,
  createdAt: num(d.createdAt),
});

/** remindAt is only sent when it's set or changed, so tasks without a reminder are stored as before. */
export type TaskInput = Omit<Task, 'id' | 'createdAt' | 'completed' | 'completedAt' | 'remindAt'> & Partial<Pick<Task, 'remindAt'>>;

export const tasksApi = {
  create: (uid: string, input: TaskInput) =>
    createItem(uid, 'tasks', {
      ...input,
      title: input.title.trim(),
      description: input.description.trim(),
      completed: false,
      completedAt: null,
      createdAt: Date.now(),
    }),
  update: (uid: string, id: string, input: Partial<TaskInput>) => updateItem(uid, 'tasks', id, input),
  setCompleted: (uid: string, id: string, completed: boolean) =>
    updateItem(uid, 'tasks', id, { completed, completedAt: completed ? Date.now() : null }),
  remove: async (uid: string, task: Pick<Task, 'id' | 'imagePublicId'>) => {
    await deleteItem(uid, 'tasks', task.id);
    deleteImageQuietly(task.imagePublicId);
  },
};

/* --------------------------------- Events --------------------------------- */

export const mapEvent = (id: string, d: DocumentData): CalendarEvent => ({
  id,
  title: str(d.title),
  startAt: num(d.startAt, Date.now()),
  durationMins: num(d.durationMins, 60),
  location: str(d.location),
  color: str(d.color, 'primary'),
  createdAt: num(d.createdAt),
});

export type EventInput = Omit<CalendarEvent, 'id' | 'createdAt'>;

export const eventsApi = {
  create: (uid: string, input: EventInput) =>
    createItem(uid, 'events', { ...input, title: input.title.trim(), createdAt: Date.now() }),
  update: (uid: string, id: string, input: Partial<EventInput>) => updateItem(uid, 'events', id, input),
  remove: (uid: string, id: string) => deleteItem(uid, 'events', id),
};

/* ---------------------------------- Goals --------------------------------- */

export const mapGoal = (id: string, d: DocumentData): Goal => ({
  id,
  title: str(d.title),
  icon: str(d.icon, 'flag'),
  color: str(d.color, 'primary'),
  steps: Array.isArray(d.steps)
    ? d.steps.map((s: DocumentData) => ({ id: str(s.id), title: str(s.title), done: !!s.done }))
    : [],
  createdAt: num(d.createdAt),
});

export type GoalInput = Omit<Goal, 'id' | 'createdAt'>;

export const newStepId = () => Math.random().toString(36).slice(2, 10);

export const goalsApi = {
  create: (uid: string, input: GoalInput) =>
    createItem(uid, 'goals', { ...input, title: input.title.trim(), createdAt: Date.now() }),
  update: (uid: string, id: string, input: Partial<GoalInput>) => updateItem(uid, 'goals', id, input),
  setSteps: (uid: string, id: string, steps: GoalStep[]) => updateItem(uid, 'goals', id, { steps }),
  remove: (uid: string, id: string) => deleteItem(uid, 'goals', id),
};

/* ---------------------------------- Notes --------------------------------- */

export const defaultFormat: NoteFormat = { bold: false, italic: false, underline: false, strike: false };

export const mapNote = (id: string, d: DocumentData): Note => ({
  id,
  content: str(d.content),
  color: str(d.color, 'primary'),
  format: { ...defaultFormat, ...(d.format ?? {}) },
  imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : null,
  imagePublicId: typeof d.imagePublicId === 'string' ? d.imagePublicId : null,
  createdAt: num(d.createdAt),
  updatedAt: num(d.updatedAt),
});

export type NoteInput = Pick<Note, 'content' | 'color' | 'format' | 'imageUrl' | 'imagePublicId'>;

export const notesApi = {
  create: (uid: string, input: NoteInput) =>
    createItem(uid, 'notes', { ...input, createdAt: Date.now(), updatedAt: Date.now() }),
  update: (uid: string, id: string, input: Partial<NoteInput>) =>
    updateItem(uid, 'notes', id, { ...input, updatedAt: Date.now() }),
  remove: async (uid: string, note: Note) => {
    await deleteItem(uid, 'notes', note.id);
    deleteImageQuietly(note.imagePublicId);
  },
};

export const noteTitle = (content: string) => {
  const first = content.split('\n').find((l) => l.trim().length > 0) ?? '';
  const clean = first.replace(/^(•|\d+\.)\s*/, '').trim();
  return clean || 'Untitled note';
};

/* -------------------------------- Feedback -------------------------------- */

export const feedbackApi = {
  send: (uid: string, message: string) =>
    createItem(uid, 'feedback', { message: message.trim(), createdAt: Date.now() }),
};
