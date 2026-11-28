import { useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarPlus,
  Check,
  Clock,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  NOTE_COLOR_TOKENS,
  type NoteItem,
  type ReminderDraft,
  type ReminderItem,
} from '../types/note';
import {
  downloadReminderIcs,
  formatReminderLabel,
  toLocalDateTimeInputValue,
} from '../lib/exportUtils';

interface RemindersPanelProps {
  notes: NoteItem[];
  reminders: ReminderItem[];
  onOpenNote: (note: NoteItem) => void;
  onToggleNoteReminderDone: (note: NoteItem) => void;
  onCreateReminder: (draft: ReminderDraft) => Promise<void>;
  onUpdateReminder: (id: string, draft: ReminderDraft) => Promise<void>;
  onToggleReminderCompleted: (reminder: ReminderItem) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotificationPermission: () => Promise<void>;
  onNotify: (text: string) => void;
  compact?: boolean;
}

export function RemindersPanel({
  notes,
  reminders,
  onOpenNote,
  onToggleNoteReminderDone,
  onCreateReminder,
  onUpdateReminder,
  onToggleReminderCompleted,
  onDeleteReminder,
  notificationPermission,
  onRequestNotificationPermission,
  onNotify,
  compact = false,
}: RemindersPanelProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [remindAtLocal, setRemindAtLocal] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openNewForm = () => {
    setEditingReminderId(null);
    setTitle('');
    setDescription('');
    const soon = new Date(Date.now() + 2 * 60 * 60 * 1000);
    soon.setMinutes(0, 0, 0);
    setRemindAtLocal(toLocalDateTimeInputValue(soon.toISOString()));
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (rem: ReminderItem) => {
    setEditingReminderId(rem.id);
    setTitle(rem.title);
    setDescription(rem.description);
    setRemindAtLocal(toLocalDateTimeInputValue(rem.remindAt));
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Please enter a reminder title.');
      return;
    }
    if (!remindAtLocal) {
      setFormError('Please select a date and time.');
      return;
    }
    const parsedDate = new Date(remindAtLocal);
    if (Number.isNaN(parsedDate.getTime())) {
      setFormError('Invalid reminder date and time.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload: ReminderDraft = {
        title: trimmedTitle,
        description: description.trim(),
        remindAt: parsedDate.toISOString(),
        completed: false,
      };
      if (editingReminderId) {
        await onUpdateReminder(editingReminderId, payload);
        onNotify('Reminder updated');
      } else {
        await onCreateReminder(payload);
        onNotify('Reminder scheduled');
      }
      setShowForm(false);
      setEditingReminderId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save reminder.');
    } finally {
      setSaving(false);
    }
  };

  type UnifiedReminder =
    | {
        kind: 'standalone';
        id: string;
        title: string;
        description: string;
        at: string;
        completed: boolean;
        raw: ReminderItem;
      }
    | {
        kind: 'note';
        id: string;
        title: string;
        description: string;
        categoryName: string;
        color: NoteItem['color'];
        at: string;
        completed: boolean;
        raw: NoteItem;
      };

  const unified: UnifiedReminder[] = [
    ...reminders.map((r) => ({
      kind: 'standalone' as const,
      id: `rem-${r.id}`,
      title: r.title,
      description: r.description,
      at: r.remindAt,
      completed: r.completed,
      raw: r,
    })),
    ...notes
      .filter((n) => !n.isTrashed && !n.isArchived && Boolean(n.reminderAt))
      .map((n) => ({
        kind: 'note' as const,
        id: `note-${n.id}`,
        title: n.title || 'Untitled Note',
        description: n.description || n.categoryName,
        categoryName: n.categoryName || 'Other',
        color: n.color,
        at: n.reminderAt,
        completed: n.reminderCompleted,
        raw: n,
      })),
  ].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return new Date(a.at).getTime() - new Date(b.at).getTime();
  });

  const overdueItems = unified.filter(
    (item) => !item.completed && new Date(item.at).getTime() < Date.now(),
  );
  const visibleItems = compact ? unified.slice(0, 5) : unified;

  const handleDownloadIcs = async (item: UnifiedReminder) => {
    try {
      await downloadReminderIcs({
        title: item.title,
        content: item.description,
        categoryName: item.kind === 'note' ? item.categoryName : 'Reminder',
        reminderAt: item.at,
      });
      onNotify('Calendar reminder (.ics) downloaded');
    } catch {
      onNotify('Could not export calendar event.');
    }
  };

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Scheduled Reminders
            </h2>
            <p className="text-xs text-slate-500">
              {overdueItems.length > 0
                ? `${overdueItems.length} overdue reminder${overdueItems.length === 1 ? '' : 's'} need attention.`
                : 'Create standalone reminders or attach due times directly to notes.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={() => void onRequestNotificationPermission()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-violet-600" />
                Enable Browser Alerts
              </button>
            )}
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Reminder
            </button>
          </div>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.08)] border border-violet-100 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              {editingReminderId ? 'Edit Reminder' : 'New Reminder'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Close reminder form"
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rem-title" className="block text-xs font-medium text-slate-600 mb-1">
                Reminder Title
              </label>
              <input
                id="rem-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Submit project milestone"
                maxLength={200}
                autoFocus
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-violet-500"
              />
            </div>

            <div>
              <label htmlFor="rem-date" className="block text-xs font-medium text-slate-600 mb-1">
                Date &amp; Time
              </label>
              <input
                id="rem-date"
                type="datetime-local"
                value={remindAtLocal}
                onChange={(e) => setRemindAtLocal(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-violet-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="rem-desc" className="block text-xs font-medium text-slate-600 mb-1">
                Description
              </label>
              <input
                id="rem-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional details or link..."
                maxLength={500}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-violet-500"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-rose-600">{formError}</p>}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : editingReminderId ? 'Update Reminder' : 'Save Reminder'}
            </button>
          </div>
        </form>
      )}

      {visibleItems.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#0F172A]">No scheduled reminders</p>
            <p className="text-xs text-slate-500 mt-1">
              Schedule a reminder or attach a date and time to any note.
            </p>
          </div>
          {!compact && (
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Reminder
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-[0_2px_12px_rgba(15,23,42,0.04)] divide-y divide-slate-100">
          {visibleItems.map((item) => {
            const meta = formatReminderLabel(item.at);
            const isConfirming = confirmDeleteId === item.id;
            const colorToken =
              item.kind === 'note'
                ? NOTE_COLOR_TOKENS[item.color] || NOTE_COLOR_TOKENS.indigo
                : NOTE_COLOR_TOKENS.indigo;

            return (
              <div
                key={item.id}
                className="p-4 flex items-start justify-between gap-3 hover:bg-slate-50/60 transition-colors first:rounded-t-2xl last:rounded-b-2xl"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (item.kind === 'standalone') {
                        void onToggleReminderCompleted(item.raw);
                      } else {
                        onToggleNoteReminderDone(item.raw);
                      }
                    }}
                    aria-label={item.completed ? 'Mark reminder pending' : 'Mark reminder completed'}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      item.completed
                        ? 'bg-emerald-500 border-emerald-500 text-white'
                        : 'border-slate-300 bg-white hover:border-violet-600'
                    }`}
                  >
                    {item.completed && <Check className="w-3 h-3 stroke-[3]" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {item.kind === 'note' ? (
                        <button
                          type="button"
                          onClick={() => onOpenNote(item.raw)}
                          className={`text-sm font-semibold text-left hover:text-violet-600 transition-colors line-clamp-1 cursor-pointer ${
                            item.completed ? 'line-through text-slate-400' : 'text-[#0F172A]'
                          }`}
                        >
                          {item.title}
                        </button>
                      ) : (
                        <p
                          className={`text-sm font-semibold line-clamp-1 ${
                            item.completed ? 'line-through text-slate-400' : 'text-[#0F172A]'
                          }`}
                        >
                          {item.title}
                        </p>
                      )}
                      {!item.completed && meta.status === 'overdue' && (
                        <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      )}
                    </div>

                    {item.description && item.kind === 'standalone' && (
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {item.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs">
                      <span className={`font-medium ${colorToken.text}`}>
                        {item.kind === 'note' ? item.categoryName : 'Reminder'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-500">
                        <Clock className="w-3 h-3" />
                        {meta.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`font-medium ${
                          item.completed
                            ? 'text-emerald-600'
                            : meta.status === 'overdue'
                              ? 'text-rose-600'
                              : meta.status === 'soon'
                                ? 'text-amber-600'
                                : 'text-slate-500'
                        }`}
                      >
                        {item.completed
                          ? 'Completed'
                          : meta.status === 'overdue'
                            ? 'Overdue'
                            : meta.status === 'soon'
                              ? 'Due soon'
                              : 'Upcoming'}
                      </span>
                    </div>
                  </div>
                </div>

                {isConfirming && item.kind === 'standalone' ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 rounded-lg text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void onDeleteReminder(item.raw.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleDownloadIcs(item)}
                      title="Download calendar (.ics)"
                      aria-label="Download calendar file"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-violet-600 hover:bg-violet-50 transition-colors cursor-pointer"
                    >
                      <CalendarPlus className="w-4 h-4" />
                    </button>

                    {item.kind === 'standalone' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditForm(item.raw)}
                          title="Edit reminder"
                          aria-label="Edit reminder"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          title="Delete reminder"
                          aria-label="Delete reminder"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenNote(item.raw)}
                        title="Open linked note"
                        aria-label="Open note"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
