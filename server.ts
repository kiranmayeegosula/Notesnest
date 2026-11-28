import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import express from 'express';
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  createId,
  getStorageMode,
  hashToken,
  readDatabase,
  recordSecurityEvent,
  seedStarterWorkspaceForUser,
  writeDatabase,
  type NoteColor,
  type StoredChecklistItem,
  type StoredUser,
  type TaskPriority,
} from './server/store.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_VERCEL = Boolean(process.env.VERCEL);
const isProduction = process.env.NODE_ENV === 'production';
const SESSION_COOKIE_NAME = 'notenest_session';
const ALLOWED_COLORS: NoteColor[] = ['indigo', 'emerald', 'amber', 'rose', 'sky', 'slate'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
  sessionTokenHash?: string;
}

function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void> | void,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function sanitizeColor(value: unknown): NoteColor {
  return typeof value === 'string' && ALLOWED_COLORS.includes(value as NoteColor)
    ? (value as NoteColor)
    : 'indigo';
}

function sanitizeChecklist(value: unknown): StoredChecklistItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, 50)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id:
        (typeof item.id === 'string' ? item.id : createId('chk'))
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 64) || createId('chk'),
      text: typeof item.text === 'string' ? item.text.trim().slice(0, 300) : '',
      done: Boolean(item.done),
    }))
    .filter((item) => item.text.length > 0);
}

function getAuthorizedAdminEmail(): string {
  const configured = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return configured || 'kiranmayeegosula@gmail.com';
}

function isAuthorizedAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const target = getAuthorizedAdminEmail();
  if (!normalized || !target) return false;
  const a = crypto.createHash('sha256').update(normalized).digest();
  const b = crypto.createHash('sha256').update(target).digest();
  return crypto.timingSafeEqual(a, b);
}

function sanitizePublicUser(user: StoredUser) {
  return {
    uid: user.id,
    displayName: user.fullName,
    email: user.email,
    photoURL: '',
    isAdmin: isAuthorizedAdminEmail(user.email),
  };
}

function setSessionCookie(
  req: Request,
  res: Response,
  rawToken: string,
  rememberMe: boolean,
): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const maxAgeMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;

  if (isHttps) {
    res.cookie(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      maxAge: maxAgeMs,
      path: '/',
    });
  } else {
    res.cookie(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      maxAge: maxAgeMs,
      path: '/',
    });
  }
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  if (isHttps) {
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      path: '/',
    });
  } else {
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    });
  }
}

function verifyMutationOrigin(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const xRequestedWith = req.get('x-requested-with');
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');

  if (xRequestedWith === 'NoteNest') {
    next();
    return;
  }
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'Cross-site request rejected.' });
}

const requireAuth: RequestHandler = asyncHandler(
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (!rawToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const tokenHash = hashToken(rawToken);
    const db = await readDatabase();
    const now = Date.now();

    const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > now);
    if (!session) {
      res.status(401).json({ error: 'Session expired or invalid.' });
      return;
    }

    const user = db.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(401).json({ error: 'User account not found.' });
      return;
    }

    req.authUser = user;
    req.sessionTokenHash = tokenHash;
    next();
  },
);

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || !isAuthorizedAdminEmail(req.authUser.email)) {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  next();
}

function sanitizeIcsText(value: string, maxLen: number): string {
  return value
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .trim()
    .slice(0, maxLen);
}

function sanitizeFilename(value: string, fallback: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

function formatIcsUtcDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

export async function createApp(): Promise<Express> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'notenest-server',
      runtime: IS_VERCEL ? 'vercel' : 'node',
      storage: getStorageMode(),
    });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'notenest-server',
      runtime: IS_VERCEL ? 'vercel' : 'node',
      storage: getStorageMode(),
      adminEmailConfigured: Boolean(process.env.ADMIN_EMAIL?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  // --- Authentication Routes ---
  app.post(
    '/api/auth/register',
    verifyMutationOrigin,
    asyncHandler(async (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }

      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const confirmPassword =
        typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

      if (fullName.length < 2 || fullName.length > 100) {
        res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
        return;
      }
      if (!EMAIL_REGEX.test(email) || email.length > 160) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'Password and confirm password do not match.' });
        return;
      }

      const db = await readDatabase();
      const ownerOnlyActive =
        process.env.ALLOW_PUBLIC_REGISTRATION === 'false' || !db.settings.allowPublicRegistration;
      if (ownerOnlyActive && !isAuthorizedAdminEmail(email)) {
        recordSecurityEvent(
          db,
          'registration_rejected',
          email,
          'Blocked registration while owner-only access mode is active.',
        );
        await writeDatabase(db);
        res.status(403).json({
          error: 'Account registration is currently restricted to the authorized owner.',
        });
        return;
      }

      const existing = db.users.find((u) => u.email === email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email address already exists.' });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const nowIso = new Date().toISOString();
      const newUser: StoredUser = {
        id: createId('usr'),
        fullName,
        email,
        passwordHash,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      db.users.push(newUser);
      seedStarterWorkspaceForUser(db, newUser.id);

      const rawToken = crypto.randomBytes(32).toString('hex');
      const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
      db.sessions.push({
        tokenHash: hashToken(rawToken),
        userId: newUser.id,
        rememberMe: true,
        expiresAt,
        createdAt: nowIso,
      });

      recordSecurityEvent(
        db,
        'register',
        newUser.email,
        isAuthorizedAdminEmail(newUser.email)
          ? 'Authorized owner account registered.'
          : 'Standard user account registered.',
      );
      await writeDatabase(db);
      setSessionCookie(req, res, rawToken, true);
      res.status(201).json({
        user: sanitizePublicUser(newUser),
        message: 'Account created successfully.',
      });
    }),
  );

  app.post(
    '/api/auth/login',
    verifyMutationOrigin,
    asyncHandler(async (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }

      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const rememberMe = Boolean(body.rememberMe);

      if (!EMAIL_REGEX.test(email) || !password) {
        res.status(400).json({ error: 'Please enter a valid email address and password.' });
        return;
      }

      const db = await readDatabase();
      const user = db.users.find((u) => u.email === email);
      if (!user) {
        recordSecurityEvent(db, 'login_failed', email, 'Login failed: unknown email.');
        await writeDatabase(db);
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const passwordMatches = await bcrypt.compare(password, user.passwordHash);
      if (!passwordMatches) {
        recordSecurityEvent(db, 'login_failed', email, 'Login failed: incorrect password.');
        await writeDatabase(db);
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const now = Date.now();
      db.sessions = db.sessions.filter((s) => s.expiresAt > now);

      const rawToken = crypto.randomBytes(32).toString('hex');
      const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
      db.sessions.push({
        tokenHash: hashToken(rawToken),
        userId: user.id,
        rememberMe,
        expiresAt: now + ttlMs,
        createdAt: new Date().toISOString(),
      });

      recordSecurityEvent(
        db,
        'login_success',
        user.email,
        isAuthorizedAdminEmail(user.email)
          ? 'Authorized owner authenticated.'
          : 'Standard user authenticated.',
      );
      await writeDatabase(db);
      setSessionCookie(req, res, rawToken, rememberMe);
      res.json({
        user: sanitizePublicUser(user),
        message: 'Signed in successfully.',
      });
    }),
  );

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: sanitizePublicUser(req.authUser!) });
  });

  app.post(
    '/api/auth/logout',
    verifyMutationOrigin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const cookies = parseCookies(req.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (rawToken) {
        const tokenHash = hashToken(rawToken);
        const db = await readDatabase();
        const existingSession = db.sessions.find((s) => s.tokenHash === tokenHash);
        const sessionUser = existingSession
          ? db.users.find((u) => u.id === existingSession.userId)
          : undefined;
        db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
        if (sessionUser) {
          recordSecurityEvent(db, 'logout', sessionUser.email, 'Signed out and ended session.');
        }
        await writeDatabase(db);
      }
      clearSessionCookie(req, res);
      res.json({ ok: true, message: 'Logged out successfully.' });
    }),
  );

  app.patch(
    '/api/auth/profile',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as Record<string, unknown> | undefined;
      const fullName = typeof body?.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
      if (fullName.length < 2) {
        res.status(400).json({ error: 'Display name must be at least 2 characters.' });
        return;
      }

      const db = await readDatabase();
      const target = db.users.find((u) => u.id === req.authUser!.id);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      target.fullName = fullName;
      target.updatedAt = new Date().toISOString();
      await writeDatabase(db);
      res.json({ user: sanitizePublicUser(target) });
    }),
  );

  app.post('/api/auth/forgot-password', verifyMutationOrigin, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const smtpConfigured = Boolean(
      process.env.SMTP_HOST &&
        process.env.SMTP_PORT &&
        process.env.SMTP_USER &&
        process.env.SMTP_PASS &&
        process.env.SMTP_FROM,
    );

    if (!smtpConfigured) {
      res.status(503).json({
        configured: false,
        error:
          'Password reset email delivery is not configured yet. No email was sent.',
        requiredConfig: [
          'SMTP_HOST',
          'SMTP_PORT',
          'SMTP_USER',
          'SMTP_PASS',
          'SMTP_FROM',
        ],
        instructions:
          'Configure an SMTP email provider in your server environment variables (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM) to send verification codes for password resets.',
      });
      return;
    }

    res.json({
      configured: true,
      message: 'If an account exists for that email, a verification link has been queued.',
    });
  });

  // --- Protected Workspace Data Routes ---
  app.get(
    '/api/workspace',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const db = await readDatabase();

      const categories = db.categories
        .filter((c) => c.ownerId === userId)
        .sort((a, b) => {
          if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
          return a.name.localeCompare(b.name);
        });

      const notes = db.notes
        .filter((n) => n.ownerId === userId)
        .sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        });

      const reminders = db.reminders
        .filter((r) => r.ownerId === userId)
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          return new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime();
        });

      const tasks = db.tasks
        .filter((t) => t.ownerId === userId)
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });

      res.json({ categories, notes, reminders, tasks });
    }),
  );

  // --- Notes CRUD ---
  app.post(
    '/api/notes',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid note payload.' });
        return;
      }

      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
      const description =
        typeof body.description === 'string' ? body.description.trim().slice(0, 500) : '';
      const content = typeof body.content === 'string' ? body.content.trim().slice(0, 20000) : '';
      const checklist = sanitizeChecklist(body.checklist);
      const safeTitle =
        title.length === 0 && content.length === 0 && checklist.length === 0
          ? 'Untitled Note'
          : title;

      const nowIso = new Date().toISOString();
      const note = {
        id: createId('note'),
        ownerId: userId,
        title: safeTitle,
        description,
        content,
        categoryId: typeof body.categoryId === 'string' ? body.categoryId.slice(0, 128) : '',
        categoryName:
          typeof body.categoryName === 'string' && body.categoryName.trim()
            ? body.categoryName.trim().slice(0, 50)
            : 'Other',
        color: sanitizeColor(body.color),
        isFavorite: Boolean(body.isFavorite),
        isPinned: Boolean(body.isPinned),
        isArchived: Boolean(body.isArchived),
        isTrashed: false,
        checklist,
        reminderAt: typeof body.reminderAt === 'string' ? body.reminderAt.slice(0, 40) : '',
        reminderCompleted: Boolean(body.reminderCompleted),
        trashedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const db = await readDatabase();
      db.notes.push(note);
      await writeDatabase(db);
      res.status(201).json({ note });
    }),
  );

  app.put(
    '/api/notes/:id',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const db = await readDatabase();
      const note = db.notes.find((n) => n.id === req.params.id && n.ownerId === userId);
      if (!note) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      if (note.isTrashed) {
        res.status(400).json({ error: 'Restore note from Trash before editing.' });
        return;
      }

      const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 200) : '';
      const description =
        typeof body?.description === 'string' ? body.description.trim().slice(0, 500) : '';
      const content = typeof body?.content === 'string' ? body.content.trim().slice(0, 20000) : '';
      const checklist = sanitizeChecklist(body?.checklist);
      const safeTitle =
        title.length === 0 && content.length === 0 && checklist.length === 0
          ? 'Untitled Note'
          : title;

      note.title = safeTitle;
      note.description = description;
      note.content = content;
      note.categoryId = typeof body?.categoryId === 'string' ? body.categoryId.slice(0, 128) : '';
      note.categoryName =
        typeof body?.categoryName === 'string' && body.categoryName.trim()
          ? body.categoryName.trim().slice(0, 50)
          : 'Other';
      note.color = sanitizeColor(body?.color);
      note.isFavorite = Boolean(body?.isFavorite);
      note.isPinned = Boolean(body?.isPinned);
      note.isArchived = Boolean(body?.isArchived);
      note.checklist = checklist;
      note.reminderAt = typeof body?.reminderAt === 'string' ? body.reminderAt.slice(0, 40) : '';
      note.reminderCompleted = Boolean(body?.reminderCompleted);
      note.updatedAt = new Date().toISOString();

      await writeDatabase(db);
      res.json({ note });
    }),
  );

  app.patch(
    '/api/notes/:id/flags',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const db = await readDatabase();
      const note = db.notes.find((n) => n.id === req.params.id && n.ownerId === userId);
      if (!note) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      if (typeof body?.isPinned === 'boolean') note.isPinned = body.isPinned;
      if (typeof body?.isFavorite === 'boolean') note.isFavorite = body.isFavorite;
      if (typeof body?.isArchived === 'boolean') note.isArchived = body.isArchived;
      note.updatedAt = new Date().toISOString();
      await writeDatabase(db);
      res.json({ note });
    }),
  );

  app.patch(
    '/api/notes/:id/checklist',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const db = await readDatabase();
      const note = db.notes.find((n) => n.id === req.params.id && n.ownerId === userId);
      if (!note) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      note.checklist = sanitizeChecklist(body?.checklist);
      note.updatedAt = new Date().toISOString();
      await writeDatabase(db);
      res.json({ note });
    }),
  );

  app.patch(
    '/api/notes/:id/reminder',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const db = await readDatabase();
      const note = db.notes.find((n) => n.id === req.params.id && n.ownerId === userId);
      if (!note) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      note.reminderCompleted = Boolean(body?.reminderCompleted);
      note.updatedAt = new Date().toISOString();
      await writeDatabase(db);
      res.json({ note });
    }),
  );

  app.post(
    '/api/notes/:id/trash',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const db = await readDatabase();
      const note = db.notes.find((n) => n.id === req.params.id && n.ownerId === userId);
      if (!note) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      const nowIso = new Date().toISOString();
      note.isTrashed = true;
      note.isPinned = false;
      note.trashedAt = nowIso;
      note.updatedAt = nowIso;
      await writeDatabase(db);
      res.json({ note });
    }),
  );

  app.post(
    '/api/notes/:id/restore',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const db = await readDatabase();
      const note = db.notes.find((n) => n.id === req.params.id && n.ownerId === userId);
      if (!note) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      note.isTrashed = false;
      note.trashedAt = null;
      note.updatedAt = new Date().toISOString();
      await writeDatabase(db);
      res.json({ note });
    }),
  );

  app.delete(
    '/api/notes/trash/empty',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const db = await readDatabase();
      db.notes = db.notes.filter((n) => !(n.ownerId === userId && n.isTrashed));
      await writeDatabase(db);
      res.json({ ok: true });
    }),
  );

  app.delete(
    '/api/notes/:id',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const db = await readDatabase();
      const before = db.notes.length;
      db.notes = db.notes.filter((n) => !(n.id === req.params.id && n.ownerId === userId));
      if (db.notes.length === before) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      await writeDatabase(db);
      res.json({ ok: true });
    }),
  );

  // --- Categories CRUD ---
  app.post(
    '/api/categories',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 50) : '';
      if (!name) {
        res.status(400).json({ error: 'Category name cannot be empty.' });
        return;
      }
      const db = await readDatabase();
      const nowIso = new Date().toISOString();
      const category = {
        id: createId('cat'),
        ownerId: userId,
        name,
        color: sanitizeColor(body?.color),
        isDefault: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.categories.push(category);
      await writeDatabase(db);
      res.status(201).json({ category });
    }),
  );

  app.put(
    '/api/categories/:id',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 50) : '';
      if (!name) {
        res.status(400).json({ error: 'Category name cannot be empty.' });
        return;
      }
      const db = await readDatabase();
      const category = db.categories.find(
        (c) => c.id === req.params.id && c.ownerId === userId,
      );
      if (!category) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      category.name = name;
      category.color = sanitizeColor(body?.color);
      category.updatedAt = new Date().toISOString();
      await writeDatabase(db);
      res.json({ category });
    }),
  );

  app.delete(
    '/api/categories/:id',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const db = await readDatabase();
      const category = db.categories.find(
        (c) => c.id === req.params.id && c.ownerId === userId,
      );
      if (!category) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      if (category.isDefault) {
        res.status(400).json({ error: 'Default categories cannot be deleted.' });
        return;
      }
      db.categories = db.categories.filter((c) => c.id !== category.id);
      await writeDatabase(db);
      res.json({ ok: true });
    }),
  );

  // --- Reminders CRUD ---
  app.post(
    '/api/reminders',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 200) : '';
      const description =
        typeof body?.description === 'string' ? body.description.trim().slice(0, 500) : '';
      const remindAt =
        typeof body?.remindAt === 'string' ? body.remindAt.trim().slice(0, 40) : '';
      if (!title || !remindAt) {
        res.status(400).json({ error: 'Reminder title and date/time are required.' });
        return;
      }

      const db = await readDatabase();
      const nowIso = new Date().toISOString();
      const reminder = {
        id: createId('rem'),
        ownerId: userId,
        title,
        description,
        remindAt,
        completed: Boolean(body?.completed),
        noteId: typeof body?.noteId === 'string' ? body.noteId.slice(0, 128) : '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.reminders.push(reminder);
      await writeDatabase(db);
      res.status(201).json({ reminder });
    }),
  );

  app.put(
    '/api/reminders/:id',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 200) : '';
      const description =
        typeof body?.description === 'string' ? body.description.trim().slice(0, 500) : '';
      const remindAt =
        typeof body?.remindAt === 'string' ? body.remindAt.trim().slice(0, 40) : '';
      if (!title || !remindAt) {
        res.status(400).json({ error: 'Reminder title and date/time are required.' });
        return;
      }

      const db = await readDatabase();
      const reminder = db.reminders.find(
        (r) => r.id === req.params.id && r.ownerId === userId,
      );
      if (!reminder) {
        res.status(404).json({ error: 'Reminder not found.' });
        return;
      }
      reminder.title = title;
      reminder.description = description;
      reminder.remindAt = remindAt;
      if (typeof body?.completed === 'boolean') reminder.completed = body.completed;
      reminder.updatedAt = new Date().toISOString();
      await writeDatabase(db);
      res.json({ reminder });
    }),
  );

  app.patch(
    '/api/reminders/:id/toggle',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const db = await readDatabase();
      const reminder = db.reminders.find(
        (r) => r.id === req.params.id && r.ownerId === userId,
      );
      if (!reminder) {
        res.status(404).json({ error: 'Reminder not found.' });
        return;
      }
      reminder.completed = Boolean(body?.completed);
      reminder.updatedAt = new Date().toISOString();
      await writeDatabase(db);
      res.json({ reminder });
    }),
  );

  app.delete(
    '/api/reminders/:id',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const db = await readDatabase();
      const before = db.reminders.length;
      db.reminders = db.reminders.filter(
        (r) => !(r.id === req.params.id && r.ownerId === userId),
      );
      if (db.reminders.length === before) {
        res.status(404).json({ error: 'Reminder not found.' });
        return;
      }
      await writeDatabase(db);
      res.json({ ok: true });
    }),
  );

  // --- Checklist Tasks CRUD ---
  app.post(
    '/api/tasks',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 300) : '';
      if (!title) {
        res.status(400).json({ error: 'Task title cannot be empty.' });
        return;
      }
      const priority: TaskPriority =
        body?.priority === 'high' || body?.priority === 'low' ? body.priority : 'medium';

      const db = await readDatabase();
      const nowIso = new Date().toISOString();
      const task = {
        id: createId('task'),
        ownerId: userId,
        title,
        completed: false,
        priority,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.tasks.push(task);
      await writeDatabase(db);
      res.status(201).json({ task });
    }),
  );

  app.put(
    '/api/tasks/:id',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const body = req.body as Record<string, unknown> | undefined;
      const db = await readDatabase();
      const task = db.tasks.find((t) => t.id === req.params.id && t.ownerId === userId);
      if (!task) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      if (typeof body?.title === 'string') {
        const trimmed = body.title.trim().slice(0, 300);
        if (!trimmed) {
          res.status(400).json({ error: 'Task title cannot be empty.' });
          return;
        }
        task.title = trimmed;
      }
      if (typeof body?.completed === 'boolean') task.completed = body.completed;
      if (body?.priority === 'high' || body?.priority === 'low' || body?.priority === 'medium') {
        task.priority = body.priority;
      }
      task.updatedAt = new Date().toISOString();
      await writeDatabase(db);
      res.json({ task });
    }),
  );

  app.delete(
    '/api/tasks/:id',
    verifyMutationOrigin,
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const db = await readDatabase();
      const before = db.tasks.length;
      db.tasks = db.tasks.filter((t) => !(t.id === req.params.id && t.ownerId === userId));
      if (db.tasks.length === before) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      await writeDatabase(db);
      res.json({ ok: true });
    }),
  );

  // --- Export Endpoints ---
  app.post('/api/reminders/ics', verifyMutationOrigin, requireAuth, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const remindAt = typeof body.remindAt === 'string' ? body.remindAt.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';

    if (!title || !remindAt) {
      res.status(400).json({ error: 'title and remindAt are required.' });
      return;
    }

    const startDate = new Date(remindAt);
    if (Number.isNaN(startDate.getTime())) {
      res.status(400).json({ error: 'Invalid remindAt date.' });
      return;
    }

    const endDate = new Date(startDate.getTime() + 30 * 60 * 1000);
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}@notenest.app`;
    const nowStamp = formatIcsUtcDate(new Date());

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//NoteNest//Productivity Reminders//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${formatIcsUtcDate(startDate)}`,
      `DTEND:${formatIcsUtcDate(endDate)}`,
      `SUMMARY:${sanitizeIcsText(title, 180)}`,
      `DESCRIPTION:${sanitizeIcsText(description || 'Scheduled NoteNest reminder', 400)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${sanitizeIcsText(title, 180)}`,
      'TRIGGER:-PT5M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const filename = `${sanitizeFilename(title, 'notenest-reminder')}.ics`;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(ics);
  });

  app.post('/api/notes/export', verifyMutationOrigin, requireAuth, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }

    const format = body.format === 'json' ? 'json' : 'markdown';
    const title = typeof body.title === 'string' ? body.title.slice(0, 200) : 'Untitled Note';
    const description = typeof body.description === 'string' ? body.description.slice(0, 500) : '';
    const content = typeof body.content === 'string' ? body.content.slice(0, 20000) : '';
    const categoryName = typeof body.categoryName === 'string' ? body.categoryName.slice(0, 50) : 'Other';
    const reminderAt = typeof body.reminderAt === 'string' ? body.reminderAt.slice(0, 40) : '';
    const rawChecklist = Array.isArray(body.checklist) ? body.checklist.slice(0, 50) : [];

    const checklist = rawChecklist
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        text: typeof item.text === 'string' ? item.text.slice(0, 300) : '',
        done: Boolean(item.done),
      }));

    const baseName = sanitizeFilename(title, 'notenest-note');

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.json"`);
      res.send(
        JSON.stringify(
          {
            title,
            description,
            category: categoryName,
            content,
            checklist,
            reminderAt: reminderAt || null,
            exportedAt: new Date().toISOString(),
          },
          null,
          2,
        ),
      );
      return;
    }

    const mdLines: string[] = [
      `# ${title || 'Untitled Note'}`,
      '',
      `**Category:** ${categoryName || 'Other'}`,
    ];

    if (description) mdLines.push(`**Summary:** ${description}`);
    if (reminderAt) {
      const parsed = new Date(reminderAt);
      mdLines.push(`**Reminder:** ${Number.isNaN(parsed.getTime()) ? reminderAt : parsed.toLocaleString()}`);
    }

    mdLines.push('');
    if (content) mdLines.push(content, '');
    if (checklist.length > 0) {
      mdLines.push('## Checklist', '');
      for (const item of checklist) {
        mdLines.push(`- [${item.done ? 'x' : ' '}] ${item.text}`);
      }
      mdLines.push('');
    }

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}.md"`);
    res.send(mdLines.join('\n'));
  });

  app.post('/api/notes/export-all', verifyMutationOrigin, requireAuth, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object' || !Array.isArray(body.notes)) {
      res.status(400).json({ error: 'notes array is required.' });
      return;
    }

    const format = body.format === 'json' ? 'json' : 'markdown';
    const rawNotes = body.notes.slice(0, 500);
    const cleaned = rawNotes
      .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
      .map((n) => ({
        title: typeof n.title === 'string' ? n.title.slice(0, 200) : 'Untitled Note',
        description: typeof n.description === 'string' ? n.description.slice(0, 500) : '',
        content: typeof n.content === 'string' ? n.content.slice(0, 20000) : '',
        categoryName: typeof n.categoryName === 'string' ? n.categoryName.slice(0, 50) : 'Other',
        isFavorite: Boolean(n.isFavorite),
        isPinned: Boolean(n.isPinned),
        reminderAt: typeof n.reminderAt === 'string' ? n.reminderAt.slice(0, 40) : '',
      }));

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="notenest-workspace.json"');
      res.send(
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            count: cleaned.length,
            notes: cleaned,
          },
          null,
          2,
        ),
      );
      return;
    }

    const sections = cleaned.map((n, idx) => {
      const lines = [
        `## ${idx + 1}. ${n.title || 'Untitled Note'}`,
        `Category: ${n.categoryName}${n.isPinned ? ' · Pinned' : ''}${n.isFavorite ? ' · Favorite' : ''}`,
      ];
      if (n.description) lines.push('', `> ${n.description}`);
      if (n.content) lines.push('', n.content);
      return lines.join('\n');
    });

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="notenest-workspace.md"');
    res.send(`# NoteNest Workspace Export\n\nExported: ${new Date().toLocaleString()}\n\n${sections.join('\n\n---\n\n')}\n`);
  });

  // --- Protected Hidden Admin Routes (Strictly Verified via ADMIN_EMAIL on Server) ---
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const db = await readDatabase();
      const now = Date.now();
      const activeSessions = db.sessions.filter((s) => s.expiresAt > now);

      const users = db.users
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          isAdmin: isAuthorizedAdminEmail(u.email),
          activeSessionCount: activeSessions.filter((s) => s.userId === u.id).length,
          noteCount: db.notes.filter((n) => n.ownerId === u.id && !n.isTrashed).length,
          createdAt: u.createdAt,
        }))
        .sort((a, b) =>
          a.isAdmin === b.isAdmin ? a.createdAt.localeCompare(b.createdAt) : a.isAdmin ? -1 : 1,
        );

      res.json({
        authorizedAdminEmail: req.authUser!.email,
        settings: {
          allowPublicRegistration: db.settings.allowPublicRegistration,
          envLocked: process.env.ALLOW_PUBLIC_REGISTRATION === 'false',
          updatedAt: db.settings.updatedAt,
        },
        stats: {
          totalUsers: db.users.length,
          activeSessions: activeSessions.length,
          totalNotes: db.notes.filter((n) => !n.isTrashed).length,
          totalReminders: db.reminders.length,
          totalTasks: db.tasks.length,
        },
        users,
        securityEvents: db.securityEvents.slice(0, 30),
      });
    }),
  );

  app.patch(
    '/api/admin/settings',
    verifyMutationOrigin,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body.allowPublicRegistration !== 'boolean') {
        res.status(400).json({ error: 'allowPublicRegistration boolean is required.' });
        return;
      }

      const db = await readDatabase();
      db.settings.allowPublicRegistration = body.allowPublicRegistration;
      db.settings.updatedAt = new Date().toISOString();
      recordSecurityEvent(
        db,
        'admin_action',
        req.authUser!.email,
        body.allowPublicRegistration
          ? 'Enabled standard user registration.'
          : 'Enabled owner-only registration lock.',
      );
      await writeDatabase(db);

      res.json({
        settings: {
          allowPublicRegistration: db.settings.allowPublicRegistration,
          envLocked: process.env.ALLOW_PUBLIC_REGISTRATION === 'false',
          updatedAt: db.settings.updatedAt,
        },
      });
    }),
  );

  app.post(
    '/api/admin/sessions/revoke-others',
    verifyMutationOrigin,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const db = await readDatabase();
      const before = db.sessions.length;
      db.sessions = db.sessions.filter(
        (s) => s.userId !== req.authUser!.id || s.tokenHash === req.sessionTokenHash,
      );
      const revokedCount = before - db.sessions.length;
      recordSecurityEvent(
        db,
        'admin_action',
        req.authUser!.email,
        `Revoked ${revokedCount} other session(s) for owner account.`,
      );
      await writeDatabase(db);
      res.json({ ok: true, revokedCount });
    }),
  );

  app.post(
    '/api/admin/users/:id/revoke',
    verifyMutationOrigin,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const db = await readDatabase();
      const targetUser = db.users.find((u) => u.id === req.params.id);
      if (!targetUser) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (targetUser.id === req.authUser!.id || isAuthorizedAdminEmail(targetUser.email)) {
        res.status(400).json({ error: 'Cannot revoke owner sessions from user management.' });
        return;
      }

      const before = db.sessions.length;
      db.sessions = db.sessions.filter((s) => s.userId !== targetUser.id);
      const revokedCount = before - db.sessions.length;
      recordSecurityEvent(
        db,
        'admin_action',
        req.authUser!.email,
        `Revoked ${revokedCount} session(s) for ${targetUser.email}.`,
      );
      await writeDatabase(db);
      res.json({ ok: true, revokedCount });
    }),
  );

  app.delete(
    '/api/admin/users/:id',
    verifyMutationOrigin,
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const db = await readDatabase();
      const targetUser = db.users.find((u) => u.id === req.params.id);
      if (!targetUser) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (targetUser.id === req.authUser!.id || isAuthorizedAdminEmail(targetUser.email)) {
        res.status(400).json({ error: 'Cannot delete the authorized owner account.' });
        return;
      }

      db.users = db.users.filter((u) => u.id !== targetUser.id);
      db.sessions = db.sessions.filter((s) => s.userId !== targetUser.id);
      db.categories = db.categories.filter((c) => c.ownerId !== targetUser.id);
      db.notes = db.notes.filter((n) => n.ownerId !== targetUser.id);
      db.reminders = db.reminders.filter((r) => r.ownerId !== targetUser.id);
      db.tasks = db.tasks.filter((t) => t.ownerId !== targetUser.id);
      recordSecurityEvent(
        db,
        'admin_action',
        req.authUser!.email,
        `Removed user account ${targetUser.email}.`,
      );
      await writeDatabase(db);
      res.json({ ok: true });
    }),
  );

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!IS_VERCEL) {
    if (!isProduction) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR !== 'true',
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(__dirname, 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        const indexFile = path.join(distDir, 'index.html');
        if (fs.existsSync(indexFile)) {
          res.sendFile(indexFile);
        } else {
          res.status(404).send('Production build not found.');
        }
      });
    }
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled NoteNest API error:', err);
    if (res.headersSent) return;
    res.status(500).json({ error: 'An internal server error occurred.' });
  });

  return app;
}

let cachedAppPromise: Promise<Express> | null = null;

export function getApp(): Promise<Express> {
  if (!cachedAppPromise) {
    cachedAppPromise = createApp();
  }
  return cachedAppPromise;
}

export async function handleApiRequest(req: Request, res: Response): Promise<void> {
  const app = await getApp();
  app(req, res);
}

if (!IS_VERCEL) {
  getApp()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`NoteNest server running on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start NoteNest server:', err);
      process.exit(1);
    });
}
