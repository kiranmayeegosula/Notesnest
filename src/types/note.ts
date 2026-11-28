export type NoteColor = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'slate';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteItem {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  content: string;
  categoryId: string;
  categoryName: string;
  color: NoteColor;
  isFavorite: boolean;
  isPinned: boolean;
  isArchived: boolean;
  isTrashed: boolean;
  checklist: ChecklistItem[];
  reminderAt: string;
  reminderCompleted: boolean;
  trashedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoryItem {
  id: string;
  ownerId: string;
  name: string;
  color: NoteColor;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReminderItem {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  remindAt: string;
  completed: boolean;
  noteId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReminderDraft {
  title: string;
  description: string;
  remindAt: string;
  completed?: boolean;
  noteId?: string;
}

export type TaskPriority = 'low' | 'medium' | 'high';

export interface ChecklistTaskItem {
  id: string;
  ownerId: string;
  title: string;
  completed: boolean;
  priority: TaskPriority;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  createdAt: Date;
  updatedAt: Date;
}

export type NavSection =
  | 'dashboard'
  | 'all'
  | 'categories'
  | 'favorites'
  | 'reminders'
  | 'checklists'
  | 'archive'
  | 'trash'
  | 'settings';

export interface NoteDraft {
  id?: string;
  title: string;
  description: string;
  content: string;
  categoryId: string;
  categoryName: string;
  color: NoteColor;
  isFavorite: boolean;
  isPinned: boolean;
  isArchived: boolean;
  checklist: ChecklistItem[];
  reminderAt: string;
  reminderCompleted: boolean;
}

export const DEFAULT_CATEGORIES: Array<{ name: string; color: NoteColor }> = [
  { name: 'Personal', color: 'sky' },
  { name: 'Work', color: 'indigo' },
  { name: 'Study', color: 'emerald' },
  { name: 'Ideas', color: 'amber' },
  { name: 'Projects', color: 'rose' },
  { name: 'Other', color: 'slate' },
];

export const NOTE_COLOR_TOKENS: Record<
  NoteColor,
  {
    label: string;
    dot: string;
    bar: string;
    softBg: string;
    text: string;
    ring: string;
  }
> = {
  indigo: {
    label: 'Violet',
    dot: 'bg-violet-600',
    bar: 'bg-violet-600',
    softBg: 'bg-violet-50/80',
    text: 'text-violet-700',
    ring: 'ring-violet-600',
  },
  emerald: {
    label: 'Emerald',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500',
    softBg: 'bg-emerald-50/70',
    text: 'text-emerald-700',
    ring: 'ring-emerald-500',
  },
  amber: {
    label: 'Amber',
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
    softBg: 'bg-amber-50/70',
    text: 'text-amber-700',
    ring: 'ring-amber-500',
  },
  rose: {
    label: 'Rose',
    dot: 'bg-rose-500',
    bar: 'bg-rose-500',
    softBg: 'bg-rose-50/70',
    text: 'text-rose-700',
    ring: 'ring-rose-500',
  },
  sky: {
    label: 'Sky',
    dot: 'bg-sky-500',
    bar: 'bg-sky-500',
    softBg: 'bg-sky-50/70',
    text: 'text-sky-700',
    ring: 'ring-sky-500',
  },
  slate: {
    label: 'Navy',
    dot: 'bg-slate-700',
    bar: 'bg-slate-700',
    softBg: 'bg-slate-100',
    text: 'text-slate-700',
    ring: 'ring-slate-700',
  },
};
