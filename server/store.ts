import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'notenest-store.json');

export type NoteColor = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'slate';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  rememberMe: boolean;
  expiresAt: number;
  createdAt: string;
}

export interface StoredCategory {
  id: string;
  ownerId: string;
  name: string;
  color: NoteColor;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface StoredNote {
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
  checklist: StoredChecklistItem[];
  reminderAt: string;
  reminderCompleted: boolean;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredReminder {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  remindAt: string;
  completed: boolean;
  noteId: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredTask {
  id: string;
  ownerId: string;
  title: string;
  completed: boolean;
  priority: TaskPriority;
  createdAt: string;
  updatedAt: string;
}

export type SecurityEventType =
  | 'register'
  | 'registration_rejected'
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'admin_action';

export interface StoredAppSettings {
  allowPublicRegistration: boolean;
  updatedAt: string;
}

export interface StoredSecurityEvent {
  id: string;
  type: SecurityEventType;
  email: string;
  detail: string;
  createdAt: string;
}

export interface NoteNestDatabase {
  users: StoredUser[];
  sessions: StoredSession[];
  categories: StoredCategory[];
  notes: StoredNote[];
  reminders: StoredReminder[];
  tasks: StoredTask[];
  settings: StoredAppSettings;
  securityEvents: StoredSecurityEvent[];
}

function createEmptyDb(): NoteNestDatabase {
  return {
    users: [],
    sessions: [],
    categories: [],
    notes: [],
    reminders: [],
    tasks: [],
    settings: {
      allowPublicRegistration: true,
      updatedAt: new Date().toISOString(),
    },
    securityEvents: [],
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readDatabase(): NoteNestDatabase {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const empty = createEmptyDb();
    writeDatabase(empty);
    return empty;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<NoteNestDatabase>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      settings:
        parsed.settings && typeof parsed.settings === 'object'
          ? {
              allowPublicRegistration:
                typeof parsed.settings.allowPublicRegistration === 'boolean'
                  ? parsed.settings.allowPublicRegistration
                  : true,
              updatedAt:
                typeof parsed.settings.updatedAt === 'string'
                  ? parsed.settings.updatedAt
                  : new Date().toISOString(),
            }
          : {
              allowPublicRegistration: true,
              updatedAt: new Date().toISOString(),
            },
      securityEvents: Array.isArray(parsed.securityEvents) ? parsed.securityEvents : [],
    };
  } catch {
    return createEmptyDb();
  }
}

export function writeDatabase(db: NoteNestDatabase): void {
  ensureDataDir();
  const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function recordSecurityEvent(
  db: NoteNestDatabase,
  type: SecurityEventType,
  email: string,
  detail: string,
): void {
  db.securityEvents.unshift({
    id: createId('evt'),
    type,
    email: email.trim().toLowerCase().slice(0, 160),
    detail: detail.slice(0, 240),
    createdAt: new Date().toISOString(),
  });
  if (db.securityEvents.length > 100) {
    db.securityEvents = db.securityEvents.slice(0, 100);
  }
}

export function seedStarterWorkspaceForUser(db: NoteNestDatabase, userId: string): void {
  const nowIso = new Date().toISOString();

  const defaults: Array<{ name: string; color: NoteColor }> = [
    { name: 'Personal', color: 'sky' },
    { name: 'Work', color: 'indigo' },
    { name: 'Study', color: 'emerald' },
    { name: 'Ideas', color: 'amber' },
    { name: 'Projects', color: 'rose' },
    { name: 'Other', color: 'slate' },
  ];

  const catIds: Record<string, string> = {};
  for (const d of defaults) {
    const id = createId('cat');
    catIds[d.name] = id;
    db.categories.push({
      id,
      ownerId: userId,
      name: d.name,
      color: d.color,
      isDefault: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setHours(9, 30, 0, 0);
  const laterToday = new Date(Date.now() + 3 * 60 * 60 * 1000);

  db.notes.push(
    {
      id: createId('note'),
      ownerId: userId,
      title: 'Q4 Product Launch Plan',
      description: 'Coordinate release milestones, QA verification, and launch checklist.',
      content:
        'Coordinate final launch assets across design, engineering, and onboarding documentation before Friday review.',
      categoryId: catIds['Projects'],
      categoryName: 'Projects',
      color: 'indigo',
      isFavorite: true,
      isPinned: true,
      isArchived: false,
      isTrashed: false,
      checklist: [
        { id: 'chk-1', text: 'Finalize dashboard hero & onboarding copy', done: true },
        { id: 'chk-2', text: 'Verify mobile responsive breakpoints', done: true },
        { id: 'chk-3', text: 'Run QA sign-off with team', done: false },
        { id: 'chk-4', text: 'Publish release summary notes', done: false },
      ],
      reminderAt: tomorrow.toISOString(),
      reminderCompleted: false,
      trashedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: createId('note'),
      ownerId: userId,
      title: 'Weekly Team Sync Agenda',
      description: 'Sprint velocity check-in, customer themes, and upcoming deliverables.',
      content:
        '1. Review sprint velocity and active blockers.\n2. Align on customer feedback themes from this week.\n3. Confirm next milestone owners and dates.',
      categoryId: catIds['Work'],
      categoryName: 'Work',
      color: 'emerald',
      isFavorite: true,
      isPinned: true,
      isArchived: false,
      isTrashed: false,
      checklist: [],
      reminderAt: laterToday.toISOString(),
      reminderCompleted: false,
      trashedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: createId('note'),
      ownerId: userId,
      title: 'Distributed Systems Study Notes',
      description: 'Key takeaways on consensus algorithms, Raft leader election, and replication.',
      content:
        'Raft decomposes consensus into leader election, log replication, and safety. Term numbers act as logical clocks to detect stale leaders.',
      categoryId: catIds['Study'],
      categoryName: 'Study',
      color: 'sky',
      isFavorite: false,
      isPinned: false,
      isArchived: false,
      isTrashed: false,
      checklist: [
        { id: 'chk-s1', text: 'Summarize Raft Section 5.4 safety proof', done: true },
        { id: 'chk-s2', text: 'Review Paxos vs Raft trade-offs', done: false },
      ],
      reminderAt: '',
      reminderCompleted: false,
      trashedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: createId('note'),
      ownerId: userId,
      title: 'Productivity Workflow Ideas',
      description: 'Morning review routine and weekly reflection prompts.',
      content:
        'Start each morning by picking 3 high-impact tasks, reviewing due reminders, and archiving completed project notes.',
      categoryId: catIds['Ideas'],
      categoryName: 'Ideas',
      color: 'amber',
      isFavorite: false,
      isPinned: false,
      isArchived: false,
      isTrashed: false,
      checklist: [],
      reminderAt: '',
      reminderCompleted: false,
      trashedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  );

  db.reminders.push(
    {
      id: createId('rem'),
      ownerId: userId,
      title: 'Submit Weekly Project Status',
      description: 'Send updated sprint metrics and release readiness summary.',
      remindAt: laterToday.toISOString(),
      completed: false,
      noteId: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: createId('rem'),
      ownerId: userId,
      title: 'Prepare Design Presentation Deck',
      description: 'Review slide flow and demo walkthrough notes.',
      remindAt: tomorrow.toISOString(),
      completed: false,
      noteId: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  );

  db.tasks.push(
    {
      id: createId('task'),
      ownerId: userId,
      title: 'Review pinned notes for today',
      completed: true,
      priority: 'high',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: createId('task'),
      ownerId: userId,
      title: 'Organize Study & Ideas categories',
      completed: false,
      priority: 'medium',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: createId('task'),
      ownerId: userId,
      title: 'Clear completed weekly tasks',
      completed: false,
      priority: 'low',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  );
}
