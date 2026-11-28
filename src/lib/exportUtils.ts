import type { NoteItem } from '../types/note';

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadReminderIcs(note: {
  title: string;
  content: string;
  categoryName: string;
  reminderAt: string;
}): Promise<void> {
  const response = await fetch('/api/reminders/ics', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'NoteNest',
    },
    body: JSON.stringify({
      title: note.title,
      content: note.content,
      categoryName: note.categoryName,
      reminderAt: note.reminderAt,
    }),
  });

  if (!response.ok) {
    throw new Error('Could not generate calendar reminder file.');
  }

  const blob = await response.blob();
  const slug =
    note.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'notenest-reminder';
  triggerBlobDownload(blob, `${slug}.ics`);
}

export async function exportNoteFile(
  note: Pick<NoteItem, 'title' | 'description' | 'content' | 'categoryName' | 'checklist' | 'reminderAt'>,
  format: 'markdown' | 'json',
): Promise<void> {
  const response = await fetch('/api/notes/export', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'NoteNest',
    },
    body: JSON.stringify({
      title: note.title,
      description: note.description,
      content: note.content,
      categoryName: note.categoryName,
      checklist: note.checklist,
      reminderAt: note.reminderAt,
      format,
    }),
  });

  if (!response.ok) {
    throw new Error('Could not export note.');
  }

  const blob = await response.blob();
  const slug =
    note.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'notenest-note';
  const ext = format === 'json' ? 'json' : 'md';
  triggerBlobDownload(blob, `${slug}.${ext}`);
}

export async function exportAllNotesFile(
  notes: NoteItem[],
  format: 'markdown' | 'json',
): Promise<void> {
  const response = await fetch('/api/notes/export-all', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'NoteNest',
    },
    body: JSON.stringify({
      format,
      notes: notes.map((n) => ({
        title: n.title,
        description: n.description,
        content: n.content,
        categoryName: n.categoryName,
        isFavorite: n.isFavorite,
        isPinned: n.isPinned,
        reminderAt: n.reminderAt,
      })),
    }),
  });

  if (!response.ok) {
    throw new Error('Could not export workspace.');
  }

  const blob = await response.blob();
  triggerBlobDownload(blob, format === 'json' ? 'notenest-workspace.json' : 'notenest-workspace.md');
}

export function formatShortDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDateTime(date: Date): string {
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatReminderLabel(isoString: string): {
  label: string;
  status: 'overdue' | 'soon' | 'upcoming';
} {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return { label: 'Invalid date', status: 'upcoming' };
  }

  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);

  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow =
    date.getFullYear() === tomorrow.getFullYear() &&
    date.getMonth() === tomorrow.getMonth() &&
    date.getDate() === tomorrow.getDate();

  const timePart = date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });

  let dayPart: string;
  if (isToday) {
    dayPart = 'Today';
  } else if (isTomorrow) {
    dayPart = 'Tomorrow';
  } else {
    dayPart = date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  }

  const status: 'overdue' | 'soon' | 'upcoming' =
    diffMs < 0 ? 'overdue' : diffHours <= 24 ? 'soon' : 'upcoming';

  return {
    label: `${dayPart}, ${timePart}`,
    status,
  };
}

export function toLocalDateTimeInputValue(isoString: string): string {
  if (!isoString) {
    return '';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
