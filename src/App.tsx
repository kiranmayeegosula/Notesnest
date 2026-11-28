import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckSquare,
  ChevronDown,
  Clock,
  FileText,
  FolderKanban,
  Layers,
  LogOut,
  Menu,
  Pin,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {
  createCategory,
  createNote,
  createReminder,
  createTask,
  deleteCategory,
  deleteNoteForever,
  deleteReminder,
  deleteTask,
  emptyTrash,
  fetchCurrentUser,
  fetchWorkspaceData,
  logoutAccount,
  moveNoteToTrash,
  renameCategory,
  restoreNoteFromTrash,
  toggleReminderCompleted,
  updateNoteChecklist,
  updateNoteDetails,
  updateNoteFlags,
  updateReminder,
  updateReminderCompletion,
  updateTask,
  updateUserDisplayName,
  type AuthUser,
} from './lib/notesService';
import {
  NOTE_COLOR_TOKENS,
  type CategoryItem,
  type ChecklistTaskItem,
  type NavSection,
  type NoteColor,
  type NoteDraft,
  type NoteItem,
  type ReminderDraft,
  type ReminderItem,
  type TaskPriority,
} from './types/note';
import { formatReminderLabel } from './lib/exportUtils';
import { CategoriesView } from './components/CategoriesView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ForgotPasswordView } from './components/ForgotPasswordView';
import { LoginView } from './components/LoginView';
import { NoteCard } from './components/NoteCard';
import { NoteEditorModal } from './components/NoteEditorModal';
import { ProductivitySummaryCards } from './components/ProductivitySummaryCards';
import { QuickChecklistCard } from './components/QuickChecklistCard';
import { RegisterView } from './components/RegisterView';
import { RemindersPanel } from './components/RemindersPanel';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { Toast, type ToastMessage } from './components/Toast';

type AuthPage = 'login' | 'register' | 'forgot-password';

function getAuthPageFromPath(): AuthPage {
  if (typeof window === 'undefined') return 'login';
  const p = window.location.pathname.toLowerCase();
  if (p === '/register') return 'register';
  if (p === '/forgot-password') return 'forgot-password';
  return 'login';
}

function NoteNestWorkspace() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authPage, setAuthPage] = useState<AuthPage>(getAuthPageFromPath);
  const [dataLoading, setDataLoading] = useState(true);

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [tasks, setTasks] = useState<ChecklistTaskItem[]>([]);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [editorChecklistMode, setEditorChecklistMode] = useState(false);
  const [editorReminderMode, setEditorReminderMode] = useState(false);

  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  });

  const notifiedReminderIds = useRef<Set<string>>(new Set());

  const showToast = (text: string, actionLabel?: string, onAction?: () => void) => {
    setToast({
      id: `${Date.now()}`,
      text,
      actionLabel,
      onAction,
    });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const navigateAuthPage = useCallback((page: AuthPage) => {
    setAuthPage(page);
    if (typeof window !== 'undefined') {
      const targetPath =
        page === 'register'
          ? '/register'
          : page === 'forgot-password'
            ? '/forgot-password'
            : '/login';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setAuthPage(getAuthPageFromPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadWorkspace = useCallback(async () => {
    setDataLoading(true);
    try {
      const snapshot = await fetchWorkspaceData();
      setCategories(snapshot.categories);
      setNotes(snapshot.notes);
      setReminders(snapshot.reminders);
      setTasks(snapshot.tasks);
    } catch {
      showToast('Could not load workspace data. Please try refreshing.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((currentUser) => {
        if (!active) return;
        setUser(currentUser);
        setAuthReady(true);
        if (currentUser) {
          if (
            typeof window !== 'undefined' &&
            ['/login', '/register', '/forgot-password'].includes(
              window.location.pathname.toLowerCase(),
            )
          ) {
            window.history.replaceState({}, '', '/');
          }
          void loadWorkspace();
        } else {
          setDataLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setAuthReady(true);
          setDataLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadWorkspace]);

  const handleAuthSuccess = (authenticatedUser: AuthUser) => {
    setUser(authenticatedUser);
    setActiveSection('dashboard');
    setSelectedCategoryId(null);
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    void loadWorkspace();
  };

  const handleSignOut = async () => {
    try {
      await logoutAccount();
    } catch {
      // clear local state even if network call fails
    }
    setUser(null);
    setNotes([]);
    setCategories([]);
    setReminders([]);
    setTasks([]);
    setActiveSection('dashboard');
    setSelectedCategoryId(null);
    navigateAuthPage('login');
  };

  // Browser notification checker for due reminders while app is open
  useEffect(() => {
    if (
      !user ||
      notificationPermission !== 'granted' ||
      typeof window === 'undefined' ||
      !('Notification' in window)
    ) {
      return;
    }

    const checkDueReminders = () => {
      const now = Date.now();
      for (const rem of reminders) {
        if (rem.completed || notifiedReminderIds.current.has(rem.id)) continue;
        const ts = new Date(rem.remindAt).getTime();
        if (!Number.isNaN(ts) && ts <= now && now - ts <= 15 * 60 * 1000) {
          notifiedReminderIds.current.add(rem.id);
          new Notification(`NoteNest Reminder: ${rem.title}`, {
            body: rem.description || 'Scheduled reminder is due now.',
          });
        }
      }
      for (const note of notes) {
        if (
          note.isTrashed ||
          note.isArchived ||
          !note.reminderAt ||
          note.reminderCompleted ||
          notifiedReminderIds.current.has(note.id)
        ) {
          continue;
        }
        const ts = new Date(note.reminderAt).getTime();
        if (!Number.isNaN(ts) && ts <= now && now - ts <= 15 * 60 * 1000) {
          notifiedReminderIds.current.add(note.id);
          new Notification(`NoteNest Note Reminder: ${note.title || 'Untitled Note'}`, {
            body: note.description || 'A scheduled note reminder is due now.',
          });
        }
      }
    };

    checkDueReminders();
    const interval = setInterval(checkDueReminders, 30000);
    return () => clearInterval(interval);
  }, [user, notificationPermission, reminders, notes]);

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    const result = await Notification.requestPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      showToast('Browser notifications enabled');
    }
  };

  const handleSendTestNotification = () => {
    if (notificationPermission === 'granted' && 'Notification' in window) {
      new Notification('NoteNest Notifications Active', {
        body: 'You will receive alerts here when scheduled reminders become due.',
      });
    }
  };

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) {
      map[c.id] = c.name;
    }
    return map;
  }, [categories]);

  const activeNotes = useMemo(
    () => notes.filter((n) => !n.isTrashed && !n.isArchived),
    [notes],
  );
  const archivedNotes = useMemo(
    () => notes.filter((n) => !n.isTrashed && n.isArchived),
    [notes],
  );
  const trashedNotes = useMemo(() => notes.filter((n) => n.isTrashed), [notes]);

  const pendingRemindersCount = useMemo(() => {
    const standalone = reminders.filter((r) => !r.completed).length;
    const fromNotes = activeNotes.filter(
      (n) => Boolean(n.reminderAt) && !n.reminderCompleted,
    ).length;
    return standalone + fromNotes;
  }, [reminders, activeNotes]);

  const dueAlerts = useMemo(() => {
    const now = Date.now();
    const list: Array<{ id: string; title: string; at: string; isOverdue: boolean }> = [];
    for (const r of reminders) {
      if (!r.completed) {
        const ts = new Date(r.remindAt).getTime();
        list.push({ id: `r-${r.id}`, title: r.title, at: r.remindAt, isOverdue: ts < now });
      }
    }
    for (const n of activeNotes) {
      if (n.reminderAt && !n.reminderCompleted) {
        const ts = new Date(n.reminderAt).getTime();
        list.push({
          id: `n-${n.id}`,
          title: n.title || 'Untitled Note',
          at: n.reminderAt,
          isOverdue: ts < now,
        });
      }
    }
    list.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
    return list;
  }, [reminders, activeNotes]);

  const counts = useMemo(() => {
    const byCategory: Record<string, number> = {};
    for (const note of activeNotes) {
      if (note.categoryId) {
        byCategory[note.categoryId] = (byCategory[note.categoryId] || 0) + 1;
      }
    }
    return {
      active: activeNotes.length,
      categories: categories.length,
      favorites: activeNotes.filter((n) => n.isFavorite).length,
      reminders: pendingRemindersCount,
      tasksPending: tasks.filter((t) => !t.completed).length,
      archive: archivedNotes.length,
      trash: trashedNotes.length,
      byCategory,
    };
  }, [activeNotes, categories.length, pendingRemindersCount, tasks, archivedNotes.length, trashedNotes.length]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesSearchAndCategory = (note: NoteItem) => {
    if (selectedCategoryId && note.categoryId !== selectedCategoryId) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const resolvedCat = categoryNameMap[note.categoryId] || note.categoryName;
    const inTitle = note.title.toLowerCase().includes(normalizedQuery);
    const inDesc = note.description.toLowerCase().includes(normalizedQuery);
    const inContent = note.content.toLowerCase().includes(normalizedQuery);
    const inCategory = resolvedCat.toLowerCase().includes(normalizedQuery);
    const inChecklist = note.checklist.some((item) =>
      item.text.toLowerCase().includes(normalizedQuery),
    );
    return inTitle || inDesc || inContent || inCategory || inChecklist;
  };

  const filteredSectionNotes = useMemo(() => {
    let base: NoteItem[] = [];
    switch (activeSection) {
      case 'dashboard':
      case 'all':
        base = activeNotes;
        break;
      case 'favorites':
        base = activeNotes.filter((n) => n.isFavorite);
        break;
      case 'reminders':
        base = activeNotes.filter((n) => Boolean(n.reminderAt));
        break;
      case 'checklists':
        base = activeNotes.filter((n) => n.checklist.length > 0);
        break;
      case 'archive':
        base = archivedNotes;
        break;
      case 'trash':
        base = trashedNotes;
        break;
      case 'categories':
      case 'settings':
        base = [];
        break;
    }
    return base.filter(matchesSearchAndCategory);
  }, [
    activeSection,
    activeNotes,
    archivedNotes,
    trashedNotes,
    selectedCategoryId,
    normalizedQuery,
    categoryNameMap,
  ]);

  const pinnedDashboardNotes = useMemo(
    () =>
      activeNotes
        .filter((n) => n.isPinned)
        .filter(matchesSearchAndCategory)
        .slice(0, 4),
    [activeNotes, selectedCategoryId, normalizedQuery, categoryNameMap],
  );

  const recentlyCreatedNotes = useMemo(
    () =>
      [...activeNotes]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .filter(matchesSearchAndCategory)
        .slice(0, 4),
    [activeNotes, selectedCategoryId, normalizedQuery, categoryNameMap],
  );

  const sortNotesList = (list: NoteItem[]) =>
    [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.updatedAt.getTime() - a.updatedAt.getTime();
    });

  const openNewNoteModal = (options?: { checklist?: boolean; reminder?: boolean }) => {
    setEditingNote(null);
    setEditorChecklistMode(Boolean(options?.checklist));
    setEditorReminderMode(Boolean(options?.reminder));
    setEditorOpen(true);
  };

  const openEditNoteModal = (note: NoteItem) => {
    setEditingNote(note);
    setEditorChecklistMode(false);
    setEditorReminderMode(false);
    setEditorOpen(true);
  };

  const handleSaveNote = async (draft: NoteDraft, existingId?: string) => {
    if (existingId) {
      const updated = await updateNoteDetails(existingId, draft);
      setNotes((prev) => sortNotesList(prev.map((n) => (n.id === existingId ? updated : n))));
      showToast('Note updated');
    } else {
      const created = await createNote(draft);
      setNotes((prev) => sortNotesList([created, ...prev]));
      showToast('Note created');
    }
  };

  const handleTogglePin = async (note: NoteItem) => {
    const updated = await updateNoteFlags(note.id, { isPinned: !note.isPinned });
    setNotes((prev) => sortNotesList(prev.map((n) => (n.id === note.id ? updated : n))));
    showToast(updated.isPinned ? 'Note pinned to top' : 'Note unpinned');
  };

  const handleToggleFavorite = async (note: NoteItem) => {
    const updated = await updateNoteFlags(note.id, { isFavorite: !note.isFavorite });
    setNotes((prev) => sortNotesList(prev.map((n) => (n.id === note.id ? updated : n))));
    showToast(updated.isFavorite ? 'Added to Favorites' : 'Removed from Favorites');
  };

  const handleToggleArchive = async (note: NoteItem) => {
    const nextArchived = !note.isArchived;
    const updated = await updateNoteFlags(note.id, { isArchived: nextArchived });
    setNotes((prev) => sortNotesList(prev.map((n) => (n.id === note.id ? updated : n))));
    showToast(nextArchived ? 'Note archived' : 'Note restored from Archive', 'Undo', () => {
      void updateNoteFlags(note.id, { isArchived: !nextArchived }).then((reverted) => {
        setNotes((prev) => sortNotesList(prev.map((n) => (n.id === note.id ? reverted : n))));
      });
    });
  };

  const handleToggleChecklistItem = async (note: NoteItem, itemId: string) => {
    const nextChecklist = note.checklist.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item,
    );
    const updated = await updateNoteChecklist(note.id, nextChecklist);
    setNotes((prev) => sortNotesList(prev.map((n) => (n.id === note.id ? updated : n))));
  };

  const handleToggleNoteReminderDone = async (note: NoteItem) => {
    const nextDone = !note.reminderCompleted;
    const updated = await updateReminderCompletion(note.id, nextDone);
    setNotes((prev) => sortNotesList(prev.map((n) => (n.id === note.id ? updated : n))));
    showToast(nextDone ? 'Reminder marked complete' : 'Reminder reopened');
  };

  const handleMoveToTrash = async (noteId: string) => {
    const updated = await moveNoteToTrash(noteId);
    setNotes((prev) => sortNotesList(prev.map((n) => (n.id === noteId ? updated : n))));
    showToast('Moved to Trash', 'Restore', () => {
      void restoreNoteFromTrash(noteId).then((restored) => {
        setNotes((prev) => sortNotesList(prev.map((n) => (n.id === noteId ? restored : n))));
      });
    });
  };

  const handleRestoreNote = async (note: NoteItem) => {
    const updated = await restoreNoteFromTrash(note.id);
    setNotes((prev) => sortNotesList(prev.map((n) => (n.id === note.id ? updated : n))));
    showToast('Note restored');
  };

  const handleDeleteForever = async (note: NoteItem) => {
    await deleteNoteForever(note.id);
    setNotes((prev) => prev.filter((n) => n.id !== note.id));
    showToast('Note permanently deleted');
  };

  const handleEmptyTrash = async () => {
    if (trashedNotes.length === 0) return;
    await emptyTrash();
    setNotes((prev) => prev.filter((n) => !n.isTrashed));
    setConfirmEmptyTrash(false);
    showToast('Trash emptied');
  };

  const handleCreateCategory = async (name: string, color: NoteColor) => {
    const created = await createCategory(name, color);
    setCategories((prev) =>
      [...prev, created].sort((a, b) => {
        if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
        return a.name.localeCompare(b.name);
      }),
    );
    showToast(`Category "${name}" created`);
  };

  const handleRenameCategory = async (
    categoryId: string,
    name: string,
    color: NoteColor,
  ) => {
    const updated = await renameCategory(categoryId, name, color);
    setCategories((prev) => prev.map((c) => (c.id === categoryId ? updated : c)));
    showToast(`Category updated to "${name}"`);
  };

  const handleDeleteCategory = async (categoryId: string) => {
    if (selectedCategoryId === categoryId) {
      setSelectedCategoryId(null);
    }
    await deleteCategory(categoryId);
    setCategories((prev) => prev.filter((c) => c.id !== categoryId));
    showToast('Category deleted');
  };

  const handleCreateReminder = async (draft: ReminderDraft) => {
    const created = await createReminder(draft);
    setReminders((prev) =>
      [...prev, created].sort(
        (a, b) => new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime(),
      ),
    );
  };

  const handleUpdateReminder = async (id: string, draft: ReminderDraft) => {
    const updated = await updateReminder(id, draft);
    setReminders((prev) => prev.map((r) => (r.id === id ? updated : r)));
  };

  const handleToggleReminderItem = async (rem: ReminderItem) => {
    const updated = await toggleReminderCompleted(rem.id, !rem.completed);
    setReminders((prev) => prev.map((r) => (r.id === rem.id ? updated : r)));
    showToast(updated.completed ? 'Reminder marked complete' : 'Reminder reopened');
  };

  const handleDeleteReminder = async (id: string) => {
    await deleteReminder(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
    showToast('Reminder deleted');
  };

  const handleAddTask = async (title: string, priority: TaskPriority) => {
    const created = await createTask(title, priority);
    setTasks((prev) => [created, ...prev]);
    showToast('Task added');
  };

  const handleToggleTask = async (task: ChecklistTaskItem) => {
    const updated = await updateTask(task.id, { completed: !task.completed });
    setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
  };

  const handleEditTask = async (
    taskId: string,
    title: string,
    priority: TaskPriority,
  ) => {
    const updated = await updateTask(taskId, { title, priority });
    setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    showToast('Task updated');
  };

  const handleDeleteTask = async (taskId: string) => {
    await deleteTask(taskId);
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    showToast('Task deleted');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-600">
          <div className="w-8 h-8 rounded-xl bg-[#0F172A] text-white flex items-center justify-center">
            <Layers className="w-4 h-4 text-violet-300" />
          </div>
          <span className="font-display font-semibold text-[#0F172A]">Loading NoteNest...</span>
        </div>
      </div>
    );
  }

  // Protected Dashboard Gate: Unauthenticated visitors see Login, Create Account, or Forgot Password
  if (!user) {
    if (authPage === 'register') {
      return (
        <RegisterView
          onSuccess={handleAuthSuccess}
          onNavigateLogin={() => navigateAuthPage('login')}
        />
      );
    }
    if (authPage === 'forgot-password') {
      return (
        <ForgotPasswordView
          onNavigateLogin={() => navigateAuthPage('login')}
        />
      );
    }
    return (
      <LoginView
        onSuccess={handleAuthSuccess}
        onNavigateRegister={() => navigateAuthPage('register')}
        onNavigateForgotPassword={() => navigateAuthPage('forgot-password')}
      />
    );
  }

  const resolvedDisplayName = user.displayName || user.email.split('@')[0] || 'NoteNest User';
  const selectedCategoryObj =
    categories.find((c) => c.id === selectedCategoryId) || null;

  const sectionHeadingMap: Record<NavSection, { title: string; subtitle: string }> = {
    dashboard: {
      title: 'Good to see you!',
      subtitle: `Welcome back, ${resolvedDisplayName.split(' ')[0]}. Stay organized with your notes, reminders, and tasks.`,
    },
    all: {
      title: selectedCategoryObj ? selectedCategoryObj.name : 'All Notes',
      subtitle: selectedCategoryObj
        ? `Showing active notes in ${selectedCategoryObj.name}.`
        : 'Create, search, pin, favorite, and organize all your active notes.',
    },
    categories: {
      title: 'My Categories',
      subtitle: 'Manage default and custom categories to keep every note structured.',
    },
    favorites: {
      title: 'Favorites',
      subtitle: 'Your starred notes for instant access and high-priority focus.',
    },
    reminders: {
      title: 'Reminders',
      subtitle: 'Manage upcoming and overdue reminders with browser alerts and calendar export.',
    },
    checklists: {
      title: 'Checklist',
      subtitle: 'Track daily tasks, priorities, and note checklists in one place.',
    },
    archive: {
      title: 'Archive',
      subtitle: 'Reference notes archived out of your active workspace.',
    },
    trash: {
      title: 'Trash',
      subtitle: 'Restore deleted notes anytime or delete them permanently.',
    },
    settings: {
      title: 'Settings',
      subtitle: 'Configure your NoteNest profile, browser notifications, and workspace backups.',
    },
  };

  const currentHeading = sectionHeadingMap[activeSection];

  return (
    <div className="min-h-screen bg-[#F5F6FA] flex">
      <Sidebar
        activeSection={activeSection}
        selectedCategoryId={selectedCategoryId}
        onSelectSection={setActiveSection}
        onSelectCategory={setSelectedCategoryId}
        categories={categories}
        counts={counts}
        user={{
          displayName: resolvedDisplayName,
          email: user.email,
          photoURL: user.photoURL,
        }}
        onSignOut={() => void handleSignOut()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 bg-[#F5F6FA]/92 backdrop-blur-md border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl bg-white border border-slate-200 text-[#0F172A] hover:bg-slate-50 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-violet-700">
                  Good to see you!
                </p>
                <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0F172A] truncate">
                  {activeSection === 'dashboard'
                    ? `${resolvedDisplayName.split(' ')[0]}'s Workspace`
                    : currentHeading.title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
              {/* Search Bar */}
              <div className="relative flex-1 sm:w-64 md:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search notes..."
                  aria-label="Search notes by title and content"
                  className="w-full pl-10 pr-8 py-2 text-sm bg-white border border-slate-200/90 rounded-xl placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Notification Icon & Popover */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setNotifPopoverOpen((prev) => !prev);
                    setProfileMenuOpen(false);
                  }}
                  aria-label="View reminder notifications"
                  className="relative p-2.5 rounded-xl bg-white border border-slate-200/90 text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {dueAlerts.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                      {dueAlerts.length > 9 ? '9+' : dueAlerts.length}
                    </span>
                  )}
                </button>

                {notifPopoverOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setNotifPopoverOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-[0_16px_40px_rgba(15,23,42,0.14)] p-4 z-30 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                          Reminders &amp; Alerts
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifPopoverOpen(false);
                            setActiveSection('reminders');
                          }}
                          className="text-xs font-semibold text-violet-600 hover:text-violet-700 cursor-pointer"
                        >
                          View all
                        </button>
                      </div>

                      {dueAlerts.length > 0 ? (
                        <ul className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                          {dueAlerts.slice(0, 5).map((alert) => {
                            const meta = formatReminderLabel(alert.at);
                            return (
                              <li key={alert.id} className="py-2.5">
                                <p className="text-xs font-semibold text-[#0F172A] line-clamp-1">
                                  {alert.title}
                                </p>
                                <p
                                  className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                                    alert.isOverdue ? 'text-rose-600 font-medium' : 'text-slate-500'
                                  }`}
                                >
                                  {meta.label} · {alert.isOverdue ? 'Overdue' : 'Upcoming'}
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-500 py-2">
                          No pending reminders right now.
                        </p>
                      )}

                      {notificationPermission === 'default' && (
                        <button
                          type="button"
                          onClick={() => void handleRequestNotificationPermission()}
                          className="w-full py-2 px-3 rounded-xl bg-violet-50 text-violet-700 text-xs font-semibold hover:bg-violet-100 cursor-pointer"
                        >
                          Enable Browser Notifications
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Profile Section */}
              <div className="relative hidden md:block shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((prev) => !prev);
                    setNotifPopoverOpen(false);
                  }}
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-xl bg-white border border-slate-200/90 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-full bg-violet-100 text-violet-700 text-[10px] font-bold flex items-center justify-center">
                    {resolvedDisplayName.slice(0, 2).toUpperCase()}
                  </div>
                  <span className="text-xs font-semibold text-[#0F172A] max-w-[100px] truncate">
                    {resolvedDisplayName.split(' ')[0]}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {profileMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setProfileMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl border border-slate-200 shadow-[0_12px_30px_rgba(15,23,42,0.12)] py-1.5 z-30">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setActiveSection('settings');
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-400" />
                        Settings &amp; Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          void handleSignOut();
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Logout
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Prominent Create New Note Button */}
              <button
                type="button"
                onClick={() => openNewNoteModal()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold shadow-[0_6px_16px_rgba(109,40,217,0.26)] hover:bg-violet-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Note</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-8">
          {(activeSection === 'dashboard' ||
            activeSection === 'all' ||
            activeSection === 'favorites' ||
            activeSection === 'checklists') &&
            categories.length > 0 && (
              <div
                className="flex items-center gap-2 overflow-x-auto pb-1"
                role="tablist"
                aria-label="Category filters"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategoryId === null}
                  onClick={() => setSelectedCategoryId(null)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategoryId === null
                      ? 'bg-[#0F172A] text-white shadow-sm'
                      : 'bg-white text-slate-600 hover:text-[#0F172A] border border-slate-200/80'
                  }`}
                >
                  All Categories
                </button>
                {categories.map((cat) => {
                  const isSelected = selectedCategoryId === cat.id;
                  const token = NOTE_COLOR_TOKENS[cat.color] || NOTE_COLOR_TOKENS.indigo;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() =>
                        setSelectedCategoryId(isSelected ? null : cat.id)
                      }
                      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#0F172A] text-white shadow-sm'
                          : 'bg-white text-slate-600 hover:text-[#0F172A] border border-slate-200/80'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${token.dot}`} />
                      <span>{cat.name}</span>
                      <span
                        className={`font-mono tabular-nums ${
                          isSelected ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        {counts.byCategory[cat.id] || 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

          {dataLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-36 bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] animate-pulse"
                />
              ))}
            </div>
          ) : activeSection === 'dashboard' ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
                    Productivity Overview
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    {currentHeading.subtitle}
                  </p>
                </div>
                <p className="text-xs font-mono tabular-nums text-slate-400">
                  {new Date().toLocaleDateString(undefined, {
                    weekday: 'long',
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
              </div>

              <ProductivitySummaryCards
                activeNotes={activeNotes}
                reminders={reminders}
                tasks={tasks}
                onNavigate={(section) => {
                  setActiveSection(section);
                  setSelectedCategoryId(null);
                }}
              />

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
                <div className="xl:col-span-8 space-y-8">
                  <section aria-labelledby="pinned-heading" className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <Pin className="w-4 h-4 text-violet-600" />
                        <h3
                          id="pinned-heading"
                          className="font-display text-base font-semibold text-[#0F172A]"
                        >
                          Pinned Notes
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('all')}
                        className="text-xs font-semibold text-violet-600 hover:text-violet-700 whitespace-nowrap cursor-pointer"
                      >
                        View all notes
                      </button>
                    </div>

                    {pinnedDashboardNotes.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {pinnedDashboardNotes.map((note) => (
                          <NoteCard
                            key={note.id}
                            note={note}
                            categoryNameOverride={categoryNameMap[note.categoryId]}
                            onOpen={openEditNoteModal}
                            onTogglePin={(n) => void handleTogglePin(n)}
                            onToggleFavorite={(n) => void handleToggleFavorite(n)}
                            onToggleArchive={(n) => void handleToggleArchive(n)}
                            onToggleChecklistItem={(n, id) => void handleToggleChecklistItem(n, id)}
                            onToggleReminderDone={(n) => void handleToggleNoteReminderDone(n)}
                            onMoveToTrash={(n) => void handleMoveToTrash(n.id)}
                            onRestore={(n) => void handleRestoreNote(n)}
                            onDeleteForever={(n) => void handleDeleteForever(n)}
                            onNotify={(msg) => showToast(msg)}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="bg-white rounded-2xl p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-[#0F172A]">
                            No pinned notes yet
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            Click the pin icon on any note to keep important references anchored here.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openNewNoteModal()}
                          className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Create New Note
                        </button>
                      </div>
                    )}
                  </section>

                  <section aria-labelledby="recent-heading" className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-violet-600" />
                        <h3
                          id="recent-heading"
                          className="font-display text-base font-semibold text-[#0F172A]"
                        >
                          Recently Created Notes
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('all')}
                        className="text-xs font-semibold text-violet-600 hover:text-violet-700 whitespace-nowrap cursor-pointer"
                      >
                        Browse all
                      </button>
                    </div>

                    {recentlyCreatedNotes.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {recentlyCreatedNotes.map((note) => (
                          <NoteCard
                            key={note.id}
                            note={note}
                            categoryNameOverride={categoryNameMap[note.categoryId]}
                            onOpen={openEditNoteModal}
                            onTogglePin={(n) => void handleTogglePin(n)}
                            onToggleFavorite={(n) => void handleToggleFavorite(n)}
                            onToggleArchive={(n) => void handleToggleArchive(n)}
                            onToggleChecklistItem={(n, id) => void handleToggleChecklistItem(n, id)}
                            onToggleReminderDone={(n) => void handleToggleNoteReminderDone(n)}
                            onMoveToTrash={(n) => void handleMoveToTrash(n.id)}
                            onRestore={(n) => void handleRestoreNote(n)}
                            onDeleteForever={(n) => void handleDeleteForever(n)}
                            onNotify={(msg) => showToast(msg)}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="bg-white rounded-2xl p-8 shadow-[0_2px_12px_rgba(15,23,42,0.04)] text-center">
                        <p className="text-sm font-semibold text-[#0F172A]">
                          No matching notes found
                        </p>
                        <p className="text-xs text-slate-500 mt-1 mb-4">
                          Try clearing your search or create a fresh note.
                        </p>
                        <button
                          type="button"
                          onClick={() => openNewNoteModal()}
                          className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 cursor-pointer"
                        >
                          Create First Note
                        </button>
                      </div>
                    )}
                  </section>

                  <section aria-labelledby="by-cat-heading" className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <FolderKanban className="w-4 h-4 text-violet-600" />
                        <h3
                          id="by-cat-heading"
                          className="font-display text-base font-semibold text-[#0F172A]"
                        >
                          Notes by Category
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('categories')}
                        className="text-xs font-semibold text-violet-600 hover:text-violet-700 whitespace-nowrap cursor-pointer"
                      >
                        Manage categories
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                      {categories.map((cat) => {
                        const count = counts.byCategory[cat.id] || 0;
                        const pct =
                          activeNotes.length > 0
                            ? Math.round((count / activeNotes.length) * 100)
                            : 0;
                        const token =
                          NOTE_COLOR_TOKENS[cat.color] || NOTE_COLOR_TOKENS.indigo;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setActiveSection('all');
                              setSelectedCategoryId(cat.id);
                            }}
                            className="text-left bg-white rounded-2xl p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] hover:shadow-[0_8px_22px_rgba(15,23,42,0.08)] transition-all space-y-3 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-2 min-w-0">
                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${token.dot}`} />
                                <span className="text-sm font-semibold text-[#0F172A] truncate">
                                  {cat.name}
                                </span>
                              </span>
                              <span className="text-xs font-mono tabular-nums font-semibold text-slate-500">
                                {count}
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${token.bar}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>

                <aside className="xl:col-span-4 space-y-8">
                  <section aria-labelledby="reminders-heading" className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-violet-600" />
                        <h3
                          id="reminders-heading"
                          className="font-display text-base font-semibold text-[#0F172A]"
                        >
                          Upcoming Reminders
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('reminders')}
                        className="text-xs font-semibold text-violet-600 hover:text-violet-700 whitespace-nowrap cursor-pointer"
                      >
                        Manage all
                      </button>
                    </div>

                    <RemindersPanel
                      notes={notes}
                      reminders={reminders}
                      onOpenNote={openEditNoteModal}
                      onToggleNoteReminderDone={(n) => void handleToggleNoteReminderDone(n)}
                      onCreateReminder={handleCreateReminder}
                      onUpdateReminder={handleUpdateReminder}
                      onToggleReminderCompleted={handleToggleReminderItem}
                      onDeleteReminder={handleDeleteReminder}
                      notificationPermission={notificationPermission}
                      onRequestNotificationPermission={handleRequestNotificationPermission}
                      onNotify={(msg) => showToast(msg)}
                      compact
                    />
                  </section>

                  <section aria-labelledby="quick-checklist-heading" className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CheckSquare className="w-4 h-4 text-violet-600" />
                        <h3
                          id="quick-checklist-heading"
                          className="font-display text-base font-semibold text-[#0F172A]"
                        >
                          Quick Checklist
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('checklists')}
                        className="text-xs font-semibold text-violet-600 hover:text-violet-700 whitespace-nowrap cursor-pointer"
                      >
                        Open full list
                      </button>
                    </div>

                    <QuickChecklistCard
                      tasks={tasks}
                      onAddTask={handleAddTask}
                      onToggleTask={handleToggleTask}
                      onEditTask={handleEditTask}
                      onDeleteTask={handleDeleteTask}
                      compact
                    />
                  </section>
                </aside>
              </div>
            </>
          ) : activeSection === 'categories' ? (
            <CategoriesView
              categories={categories}
              countsByCategory={counts.byCategory}
              totalActiveNotes={activeNotes.length}
              onCreateCategory={handleCreateCategory}
              onRenameCategory={handleRenameCategory}
              onDeleteCategory={handleDeleteCategory}
              onSelectCategory={(catId) => {
                setSelectedCategoryId(catId);
                setActiveSection('all');
              }}
            />
          ) : activeSection === 'settings' ? (
            <SettingsView
              user={{
                uid: user.uid,
                displayName: resolvedDisplayName,
                email: user.email,
                photoURL: user.photoURL,
                isAdmin: user.isAdmin,
              }}
              notes={notes}
              notificationPermission={notificationPermission}
              onRequestNotificationPermission={handleRequestNotificationPermission}
              onSendTestNotification={handleSendTestNotification}
              onUpdateDisplayName={async (name) => {
                const updatedUser = await updateUserDisplayName(name);
                setUser(updatedUser);
              }}
              onSignOut={() => void handleSignOut()}
              onNotify={(msg) => showToast(msg)}
            />
          ) : (
            <div className="space-y-6">
              {activeSection === 'trash' && trashedNotes.length > 0 && (
                <div className="bg-white rounded-2xl p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-4">
                  <p className="text-sm text-slate-600">
                    Notes in Trash can be restored anytime or permanently deleted.
                  </p>
                  {confirmEmptyTrash ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmEmptyTrash(false)}
                        className="px-3 py-1.5 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEmptyTrash()}
                        className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        Confirm Empty Trash
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmEmptyTrash(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Empty Trash
                    </button>
                  )}
                </div>
              )}

              {activeSection === 'reminders' && (
                <RemindersPanel
                  notes={notes}
                  reminders={reminders}
                  onOpenNote={openEditNoteModal}
                  onToggleNoteReminderDone={(n) => void handleToggleNoteReminderDone(n)}
                  onCreateReminder={handleCreateReminder}
                  onUpdateReminder={handleUpdateReminder}
                  onToggleReminderCompleted={handleToggleReminderItem}
                  onDeleteReminder={handleDeleteReminder}
                  notificationPermission={notificationPermission}
                  onRequestNotificationPermission={handleRequestNotificationPermission}
                  onNotify={(msg) => showToast(msg)}
                />
              )}

              {activeSection === 'checklists' && (
                <div className="space-y-4">
                  <QuickChecklistCard
                    tasks={tasks}
                    onAddTask={handleAddTask}
                    onToggleTask={handleToggleTask}
                    onEditTask={handleEditTask}
                    onDeleteTask={handleDeleteTask}
                  />
                  {filteredSectionNotes.length > 0 && (
                    <h2 className="font-display text-base font-semibold text-[#0F172A] pt-2">
                      Notes with Checklists
                    </h2>
                  )}
                </div>
              )}

              {filteredSectionNotes.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredSectionNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      categoryNameOverride={categoryNameMap[note.categoryId]}
                      onOpen={openEditNoteModal}
                      onTogglePin={(n) => void handleTogglePin(n)}
                      onToggleFavorite={(n) => void handleToggleFavorite(n)}
                      onToggleArchive={(n) => void handleToggleArchive(n)}
                      onToggleChecklistItem={(n, id) => void handleToggleChecklistItem(n, id)}
                      onToggleReminderDone={(n) => void handleToggleNoteReminderDone(n)}
                      onMoveToTrash={(n) => void handleMoveToTrash(n.id)}
                      onRestore={(n) => void handleRestoreNote(n)}
                      onDeleteForever={(n) => void handleDeleteForever(n)}
                      onNotify={(msg) => showToast(msg)}
                    />
                  ))}
                </div>
              ) : activeSection !== 'reminders' && activeSection !== 'checklists' ? (
                <div className="bg-white rounded-2xl p-10 shadow-[0_2px_12px_rgba(15,23,42,0.04)] text-center max-w-lg mx-auto">
                  <div className="w-11 h-11 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center mx-auto mb-3">
                    <FileText className="w-5 h-5" />
                  </div>
                  <p className="font-display text-base font-semibold text-[#0F172A]">
                    {normalizedQuery
                      ? 'No notes match your search'
                      : `No notes in ${currentHeading.title}`}
                  </p>
                  <p className="text-sm text-slate-500 mt-1.5 mb-5">
                    {normalizedQuery
                      ? 'Try another keyword or clear your category filter.'
                      : activeSection === 'trash'
                        ? 'Deleted notes will appear here so you can restore them.'
                        : activeSection === 'archive'
                          ? 'Archive completed notes to keep your active workspace uncluttered.'
                          : 'Create a note to capture ideas, checklists, or scheduled reminders.'}
                  </p>
                  {activeSection !== 'trash' && activeSection !== 'archive' && (
                    <button
                      type="button"
                      onClick={() => openNewNoteModal()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Create New Note
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </main>
      </div>

      <NoteEditorModal
        isOpen={editorOpen}
        initialNote={editingNote}
        categories={categories}
        defaultCategory={selectedCategoryObj}
        defaultChecklistMode={editorChecklistMode}
        defaultReminderMode={editorReminderMode}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveNote}
        onTrash={handleMoveToTrash}
        onNotify={(msg) => showToast(msg)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NoteNestWorkspace />
    </ErrorBoundary>
  );
}
