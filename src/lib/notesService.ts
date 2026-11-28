import type {
  CategoryItem,
  ChecklistItem,
  ChecklistTaskItem,
  NoteColor,
  NoteDraft,
  NoteItem,
  ReminderDraft,
  ReminderItem,
  TaskPriority,
} from '../types/note';

export interface AuthUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  isAdmin?: boolean;
}

export interface OwnerUserSummary {
  id: string;
  fullName: string;
  email: string;
  isAdmin: boolean;
  activeSessionCount: number;
  noteCount: number;
  createdAt: string;
}

export interface OwnerSecurityEvent {
  id: string;
  type: 'register' | 'registration_rejected' | 'login_success' | 'login_failed' | 'logout' | 'admin_action';
  email: string;
  detail: string;
  createdAt: string;
}

export interface OwnerAccessOverview {
  authorizedAdminEmail: string;
  settings: {
    allowPublicRegistration: boolean;
    envLocked: boolean;
    updatedAt: string;
  };
  stats: {
    totalUsers: number;
    activeSessions: number;
    totalNotes: number;
    totalReminders: number;
    totalTasks: number;
  };
  users: OwnerUserSummary[];
  securityEvents: OwnerSecurityEvent[];
}

export interface WorkspaceSnapshot {
  categories: CategoryItem[];
  notes: NoteItem[];
  reminders: ReminderItem[];
  tasks: ChecklistTaskItem[];
}

export interface ForgotPasswordResponse {
  configured: boolean;
  message: string;
  requiredConfig?: string[];
  instructions?: string;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '');

function buildApiUrl(path: string): string {
  if (!API_BASE_URL) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'NoteNest',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(buildApiUrl(url), {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch {
    throw new Error('Unable to reach the NoteNest API server. Please check your connection.');
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? ((await response.json().catch(() => ({}))) as Record<string, unknown>)
    : ({} as Record<string, unknown>);

  if (!response.ok) {
    const errMsg =
      typeof data.error === 'string'
        ? data.error
        : response.status === 404
          ? `API route not found (${url}). Verify the backend API is deployed.`
          : `Request failed with status ${response.status}`;
    const err = new Error(errMsg) as Error & { payload?: Record<string, unknown>; status?: number };
    err.payload = data;
    err.status = response.status;
    throw err;
  }
  return data as T;
}

function hydrateCategory(raw: Record<string, unknown>): CategoryItem {
  return {
    id: String(raw.id || ''),
    ownerId: String(raw.ownerId || ''),
    name: String(raw.name || ''),
    color: (String(raw.color || 'indigo') as NoteColor),
    isDefault: Boolean(raw.isDefault),
    createdAt: new Date(String(raw.createdAt || Date.now())),
    updatedAt: new Date(String(raw.updatedAt || Date.now())),
  };
}

function hydrateNote(raw: Record<string, unknown>): NoteItem {
  return {
    id: String(raw.id || ''),
    ownerId: String(raw.ownerId || ''),
    title: String(raw.title || ''),
    description: String(raw.description || ''),
    content: String(raw.content || ''),
    categoryId: String(raw.categoryId || ''),
    categoryName: String(raw.categoryName || 'Other'),
    color: (String(raw.color || 'indigo') as NoteColor),
    isFavorite: Boolean(raw.isFavorite),
    isPinned: Boolean(raw.isPinned),
    isArchived: Boolean(raw.isArchived),
    isTrashed: Boolean(raw.isTrashed),
    checklist: Array.isArray(raw.checklist)
      ? raw.checklist.map((item: Record<string, unknown>) => ({
          id: String(item.id || ''),
          text: String(item.text || ''),
          done: Boolean(item.done),
        }))
      : [],
    reminderAt: String(raw.reminderAt || ''),
    reminderCompleted: Boolean(raw.reminderCompleted),
    trashedAt: raw.trashedAt ? new Date(String(raw.trashedAt)) : null,
    createdAt: new Date(String(raw.createdAt || Date.now())),
    updatedAt: new Date(String(raw.updatedAt || Date.now())),
  };
}

function hydrateReminder(raw: Record<string, unknown>): ReminderItem {
  return {
    id: String(raw.id || ''),
    ownerId: String(raw.ownerId || ''),
    title: String(raw.title || ''),
    description: String(raw.description || ''),
    remindAt: String(raw.remindAt || ''),
    completed: Boolean(raw.completed),
    noteId: String(raw.noteId || ''),
    createdAt: new Date(String(raw.createdAt || Date.now())),
    updatedAt: new Date(String(raw.updatedAt || Date.now())),
  };
}

function hydrateTask(raw: Record<string, unknown>): ChecklistTaskItem {
  const prio = String(raw.priority || 'medium');
  return {
    id: String(raw.id || ''),
    ownerId: String(raw.ownerId || ''),
    title: String(raw.title || ''),
    completed: Boolean(raw.completed),
    priority: prio === 'high' || prio === 'low' ? prio : 'medium',
    createdAt: new Date(String(raw.createdAt || Date.now())),
    updatedAt: new Date(String(raw.updatedAt || Date.now())),
  };
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const res = await apiRequest<{ user: AuthUser }>('/api/auth/me');
    return res.user;
  } catch {
    return null;
  }
}

export async function registerAccount(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<AuthUser> {
  const res = await apiRequest<{ user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.user;
}

export async function loginAccount(input: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<AuthUser> {
  const res = await apiRequest<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.user;
}

export async function logoutAccount(): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export async function requestPasswordReset(email: string): Promise<ForgotPasswordResponse> {
  const response = await fetch(buildApiUrl('/api/auth/forgot-password'), {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'NoteNest',
    },
    body: JSON.stringify({ email }),
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.status === 503 && data.configured === false) {
    return {
      configured: false,
      message: String(data.error || 'Password reset email delivery is not configured.'),
      requiredConfig: Array.isArray(data.requiredConfig)
        ? data.requiredConfig.map(String)
        : [],
      instructions: String(data.instructions || ''),
    };
  }
  if (!response.ok) {
    throw new Error(String(data.error || 'Unable to process password reset request.'));
  }
  return {
    configured: Boolean(data.configured),
    message: String(data.message || 'Verification instructions sent.'),
  };
}

export async function updateUserDisplayName(fullName: string): Promise<AuthUser> {
  const res = await apiRequest<{ user: AuthUser }>('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify({ fullName }),
  });
  return res.user;
}

export async function fetchWorkspaceData(): Promise<WorkspaceSnapshot> {
  const res = await apiRequest<{
    categories: Array<Record<string, unknown>>;
    notes: Array<Record<string, unknown>>;
    reminders: Array<Record<string, unknown>>;
    tasks: Array<Record<string, unknown>>;
  }>('/api/workspace');

  return {
    categories: res.categories.map(hydrateCategory),
    notes: res.notes.map(hydrateNote),
    reminders: res.reminders.map(hydrateReminder),
    tasks: res.tasks.map(hydrateTask),
  };
}

export async function createNote(draft: NoteDraft): Promise<NoteItem> {
  const res = await apiRequest<{ note: Record<string, unknown> }>('/api/notes', {
    method: 'POST',
    body: JSON.stringify(draft),
  });
  return hydrateNote(res.note);
}

export async function updateNoteDetails(noteId: string, draft: NoteDraft): Promise<NoteItem> {
  const res = await apiRequest<{ note: Record<string, unknown> }>(`/api/notes/${noteId}`, {
    method: 'PUT',
    body: JSON.stringify(draft),
  });
  return hydrateNote(res.note);
}

export async function updateNoteFlags(
  noteId: string,
  flags: Partial<Pick<NoteItem, 'isPinned' | 'isFavorite' | 'isArchived'>>,
): Promise<NoteItem> {
  const res = await apiRequest<{ note: Record<string, unknown> }>(`/api/notes/${noteId}/flags`, {
    method: 'PATCH',
    body: JSON.stringify(flags),
  });
  return hydrateNote(res.note);
}

export async function updateNoteChecklist(
  noteId: string,
  checklist: ChecklistItem[],
): Promise<NoteItem> {
  const res = await apiRequest<{ note: Record<string, unknown> }>(
    `/api/notes/${noteId}/checklist`,
    {
      method: 'PATCH',
      body: JSON.stringify({ checklist }),
    },
  );
  return hydrateNote(res.note);
}

export async function updateReminderCompletion(
  noteId: string,
  reminderCompleted: boolean,
): Promise<NoteItem> {
  const res = await apiRequest<{ note: Record<string, unknown> }>(
    `/api/notes/${noteId}/reminder`,
    {
      method: 'PATCH',
      body: JSON.stringify({ reminderCompleted }),
    },
  );
  return hydrateNote(res.note);
}

export async function moveNoteToTrash(noteId: string): Promise<NoteItem> {
  const res = await apiRequest<{ note: Record<string, unknown> }>(`/api/notes/${noteId}/trash`, {
    method: 'POST',
  });
  return hydrateNote(res.note);
}

export async function restoreNoteFromTrash(noteId: string): Promise<NoteItem> {
  const res = await apiRequest<{ note: Record<string, unknown> }>(
    `/api/notes/${noteId}/restore`,
    {
      method: 'POST',
    },
  );
  return hydrateNote(res.note);
}

export async function deleteNoteForever(noteId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/notes/${noteId}`, {
    method: 'DELETE',
  });
}

export async function emptyTrash(): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/notes/trash/empty', {
    method: 'DELETE',
  });
}

export async function createCategory(name: string, color: NoteColor): Promise<CategoryItem> {
  const res = await apiRequest<{ category: Record<string, unknown> }>('/api/categories', {
    method: 'POST',
    body: JSON.stringify({ name, color }),
  });
  return hydrateCategory(res.category);
}

export async function renameCategory(
  categoryId: string,
  name: string,
  color: NoteColor,
): Promise<CategoryItem> {
  const res = await apiRequest<{ category: Record<string, unknown> }>(
    `/api/categories/${categoryId}`,
    {
      method: 'PUT',
      body: JSON.stringify({ name, color }),
    },
  );
  return hydrateCategory(res.category);
}

export async function deleteCategory(categoryId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/categories/${categoryId}`, {
    method: 'DELETE',
  });
}

export async function createReminder(draft: ReminderDraft): Promise<ReminderItem> {
  const res = await apiRequest<{ reminder: Record<string, unknown> }>('/api/reminders', {
    method: 'POST',
    body: JSON.stringify(draft),
  });
  return hydrateReminder(res.reminder);
}

export async function updateReminder(
  reminderId: string,
  draft: ReminderDraft,
): Promise<ReminderItem> {
  const res = await apiRequest<{ reminder: Record<string, unknown> }>(
    `/api/reminders/${reminderId}`,
    {
      method: 'PUT',
      body: JSON.stringify(draft),
    },
  );
  return hydrateReminder(res.reminder);
}

export async function toggleReminderCompleted(
  reminderId: string,
  completed: boolean,
): Promise<ReminderItem> {
  const res = await apiRequest<{ reminder: Record<string, unknown> }>(
    `/api/reminders/${reminderId}/toggle`,
    {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    },
  );
  return hydrateReminder(res.reminder);
}

export async function deleteReminder(reminderId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/reminders/${reminderId}`, {
    method: 'DELETE',
  });
}

export async function createTask(
  title: string,
  priority: TaskPriority = 'medium',
): Promise<ChecklistTaskItem> {
  const res = await apiRequest<{ task: Record<string, unknown> }>('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ title, priority }),
  });
  return hydrateTask(res.task);
}

export async function updateTask(
  taskId: string,
  updates: Partial<{ title: string; completed: boolean; priority: TaskPriority }>,
): Promise<ChecklistTaskItem> {
  const res = await apiRequest<{ task: Record<string, unknown> }>(`/api/tasks/${taskId}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
  return hydrateTask(res.task);
}

export async function deleteTask(taskId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/tasks/${taskId}`, {
    method: 'DELETE',
  });
}

export async function fetchOwnerAccessOverview(): Promise<OwnerAccessOverview> {
  return apiRequest<OwnerAccessOverview>('/api/admin/overview');
}

export async function updateRegistrationPolicy(
  allowPublicRegistration: boolean,
): Promise<{ allowPublicRegistration: boolean; envLocked: boolean; updatedAt: string }> {
  const res = await apiRequest<{
    settings: { allowPublicRegistration: boolean; envLocked: boolean; updatedAt: string };
  }>('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify({ allowPublicRegistration }),
  });
  return res.settings;
}

export async function revokeOtherOwnerSessions(): Promise<number> {
  const res = await apiRequest<{ ok: boolean; revokedCount: number }>(
    '/api/admin/sessions/revoke-others',
    { method: 'POST' },
  );
  return res.revokedCount;
}

export async function revokeManagedUserSessions(userId: string): Promise<number> {
  const res = await apiRequest<{ ok: boolean; revokedCount: number }>(
    `/api/admin/users/${userId}/revoke`,
    { method: 'POST' },
  );
  return res.revokedCount;
}

export async function removeManagedUser(userId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/admin/users/${userId}`, {
    method: 'DELETE',
  });
}
