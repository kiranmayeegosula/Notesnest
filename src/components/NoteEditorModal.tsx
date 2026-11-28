import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Bell,
  CalendarPlus,
  Check,
  CheckSquare,
  Clock,
  Download,
  Heading2,
  List,
  ListOrdered,
  Pin,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  NOTE_COLOR_TOKENS,
  type CategoryItem,
  type ChecklistItem,
  type NoteColor,
  type NoteDraft,
  type NoteItem,
} from '../types/note';
import {
  downloadReminderIcs,
  exportNoteFile,
  formatFullDateTime,
  toLocalDateTimeInputValue,
} from '../lib/exportUtils';

interface NoteEditorModalProps {
  isOpen: boolean;
  initialNote: NoteItem | null;
  categories: CategoryItem[];
  defaultCategory?: CategoryItem | null;
  defaultChecklistMode?: boolean;
  defaultReminderMode?: boolean;
  onClose: () => void;
  onSave: (draft: NoteDraft, existingId?: string) => Promise<void>;
  onTrash: (noteId: string) => Promise<void>;
  onNotify: (text: string) => void;
}

const COLOR_OPTIONS: NoteColor[] = ['indigo', 'emerald', 'amber', 'rose', 'sky', 'slate'];

export function NoteEditorModal({
  isOpen,
  initialNote,
  categories,
  defaultCategory,
  defaultChecklistMode = false,
  defaultReminderMode = false,
  onClose,
  onSave,
  onTrash,
  onNotify,
}: NoteEditorModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [content, setContent] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [color, setColor] = useState<NoteColor>('indigo');
  const [isPinned, setIsPinned] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isArchived, setIsArchived] = useState(false);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newTaskText, setNewTaskText] = useState('');
  const [reminderLocal, setReminderLocal] = useState('');
  const [reminderCompleted, setReminderCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setNewTaskText('');
    if (initialNote) {
      setTitle(initialNote.title);
      setDescription(initialNote.description);
      setContent(initialNote.content);
      setCategoryId(initialNote.categoryId);
      setColor(initialNote.color);
      setIsPinned(initialNote.isPinned);
      setIsFavorite(initialNote.isFavorite);
      setIsArchived(initialNote.isArchived);
      setChecklist(initialNote.checklist);
      setReminderLocal(toLocalDateTimeInputValue(initialNote.reminderAt));
      setReminderCompleted(initialNote.reminderCompleted);
    } else {
      const cat = defaultCategory || categories[0] || null;
      setTitle('');
      setDescription('');
      setContent('');
      setCategoryId(cat ? cat.id : '');
      setColor(cat ? cat.color : 'indigo');
      setIsPinned(false);
      setIsFavorite(false);
      setIsArchived(false);
      setChecklist(
        defaultChecklistMode
          ? [{ id: `chk-${Date.now()}`, text: '', done: false }]
          : [],
      );
      if (defaultReminderMode) {
        const soon = new Date(Date.now() + 2 * 60 * 60 * 1000);
        soon.setMinutes(0, 0, 0);
        setReminderLocal(toLocalDateTimeInputValue(soon.toISOString()));
      } else {
        setReminderLocal('');
      }
      setReminderCompleted(false);
    }
  }, [isOpen, initialNote, categories, defaultCategory, defaultChecklistMode, defaultReminderMode]);

  if (!isOpen) return null;

  const selectedCategory = categories.find((c) => c.id === categoryId) || null;

  const insertContentSnippet = (snippet: string) => {
    const el = contentRef.current;
    if (!el) {
      setContent((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n' : ''}${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const prefix = start > 0 && content[start - 1] !== '\n' ? '\n' : '';
    const next = content.slice(0, start) + prefix + snippet + content.slice(end);
    setContent(next.slice(0, 20000));
    requestAnimationFrame(() => {
      el.focus();
      const cursor = Math.min(start + prefix.length + snippet.length, 20000);
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleAddTask = () => {
    const trimmed = newTaskText.trim();
    if (!trimmed || checklist.length >= 50) return;
    setChecklist((prev) => [
      ...prev,
      {
        id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: trimmed.slice(0, 300),
        done: false,
      },
    ]);
    setNewTaskText('');
  };

  const handleToggleTask = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
    );
  };

  const handleUpdateTaskText = (id: string, text: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text: text.slice(0, 300) } : item)),
    );
  };

  const handleRemoveTask = (id: string) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  const applyReminderPreset = (hoursFromNow: number, tomorrowMorning = false) => {
    const target = new Date();
    if (tomorrowMorning) {
      target.setDate(target.getDate() + 1);
      target.setHours(9, 0, 0, 0);
    } else {
      target.setTime(target.getTime() + hoursFromNow * 60 * 60 * 1000);
      target.setMinutes(0, 0, 0);
    }
    setReminderLocal(toLocalDateTimeInputValue(target.toISOString()));
    setReminderCompleted(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanedChecklist = checklist
      .map((item) => ({ ...item, text: item.text.trim() }))
      .filter((item) => item.text.length > 0);

    if (!title.trim() && !content.trim() && cleanedChecklist.length === 0) {
      setErrorMsg('Please enter a title, note content, or at least one checklist item.');
      return;
    }

    let reminderIso = '';
    if (reminderLocal) {
      const parsed = new Date(reminderLocal);
      if (Number.isNaN(parsed.getTime())) {
        setErrorMsg('Please choose a valid reminder date and time.');
        return;
      }
      reminderIso = parsed.toISOString();
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave(
        {
          title: title.trim(),
          description: description.trim(),
          content: content.trim(),
          categoryId: selectedCategory ? selectedCategory.id : '',
          categoryName: selectedCategory ? selectedCategory.name : 'Other',
          color,
          isPinned,
          isFavorite,
          isArchived,
          checklist: cleanedChecklist,
          reminderAt: reminderIso,
          reminderCompleted: reminderIso ? reminderCompleted : false,
        },
        initialNote?.id,
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save note.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportMd = async () => {
    try {
      await exportNoteFile(
        {
          title: title || 'Untitled Note',
          description,
          content,
          categoryName: selectedCategory ? selectedCategory.name : 'Other',
          checklist: checklist.filter((i) => i.text.trim().length > 0),
          reminderAt: reminderLocal ? new Date(reminderLocal).toISOString() : '',
        },
        'markdown',
      );
      onNotify('Note exported as Markdown');
    } catch {
      onNotify('Could not export note.');
    }
  };

  const handleExportIcs = async () => {
    if (!reminderLocal) return;
    try {
      await downloadReminderIcs({
        title: title || 'NoteNest Reminder',
        content: description || content,
        categoryName: selectedCategory ? selectedCategory.name : 'Other',
        reminderAt: new Date(reminderLocal).toISOString(),
      });
      onNotify('Calendar reminder (.ics) downloaded');
    } catch {
      onNotify('Could not export calendar event.');
    }
  };

  const doneCount = checklist.filter((i) => i.done).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-editor-title"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl bg-white rounded-3xl shadow-[0_24px_60px_rgba(15,23,42,0.22)] flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h2 id="note-editor-title" className="font-display text-base font-semibold text-[#0F172A]">
              {initialNote ? 'Edit Note' : 'Create New Note'}
            </h2>
            <div className="flex items-center gap-1.5">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Set card color to ${c}`}
                  className={`w-4 h-4 rounded-full ${NOTE_COLOR_TOKENS[c].dot} transition-transform cursor-pointer ${
                    color === c
                      ? 'ring-2 ring-offset-1 ring-[#0F172A] scale-110'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsPinned((prev) => !prev)}
              aria-label={isPinned ? 'Unpin note' : 'Pin note'}
              title={isPinned ? 'Pinned' : 'Pin note'}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isPinned
                  ? 'bg-violet-50 text-violet-600'
                  : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Pin className={`w-4 h-4 ${isPinned ? 'fill-violet-600' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setIsFavorite((prev) => !prev)}
              aria-label={isFavorite ? 'Remove favorite' : 'Mark favorite'}
              title={isFavorite ? 'Favorite' : 'Mark favorite'}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isFavorite
                  ? 'bg-amber-50 text-amber-500'
                  : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setIsArchived((prev) => !prev)}
              aria-label={isArchived ? 'Unarchive note' : 'Archive note'}
              title={isArchived ? 'Archived' : 'Archive note'}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isArchived
                  ? 'bg-[#0F172A] text-white'
                  : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Archive className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleExportMd}
              title="Export Markdown"
              aria-label="Export note as Markdown"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close editor"
              className="p-2 rounded-xl text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-2">
              <label htmlFor="note-title-input" className="sr-only">
                Note Title
              </label>
              <input
                id="note-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Note title..."
                maxLength={200}
                autoFocus
                className="w-full font-display text-xl font-semibold text-[#0F172A] placeholder:text-slate-400 bg-transparent focus:outline-none"
              />
              <label htmlFor="note-desc-input" className="sr-only">
                Short Description
              </label>
              <input
                id="note-desc-input"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a short description or summary..."
                maxLength={500}
                className="w-full text-sm text-slate-600 placeholder:text-slate-400 bg-transparent focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="note-category-select" className="block text-[11px] font-medium text-slate-400 mb-1">
                Category
              </label>
              <select
                id="note-category-select"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-sm font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
              >
                <option value="">Other</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Multiline Content Editor with Formatting Helpers */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => insertContentSnippet('## Section Heading\n')}
                  title="Insert heading"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                >
                  <Heading2 className="w-3.5 h-3.5" />
                  Heading
                </button>
                <button
                  type="button"
                  onClick={() => insertContentSnippet('- ')}
                  title="Insert bullet item"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                >
                  <List className="w-3.5 h-3.5" />
                  Bullet
                </button>
                <button
                  type="button"
                  onClick={() => insertContentSnippet('1. ')}
                  title="Insert numbered item"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                  Numbered
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertContentSnippet(`[${new Date().toLocaleDateString()}] `)
                  }
                  title="Insert today's date"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Date
                </button>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {content.length}/20000
              </span>
            </div>

            <label htmlFor="note-content-textarea" className="sr-only">
              Note Content
            </label>
            <textarea
              ref={contentRef}
              id="note-content-textarea"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your full notes, meeting minutes, study summaries, or ideas..."
              rows={5}
              maxLength={20000}
              className="w-full px-4 py-3 text-sm text-slate-700 leading-relaxed bg-slate-50/70 border border-slate-200/80 rounded-2xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 resize-y"
            />
          </div>

          {/* Checklist Section */}
          <div className="bg-slate-50/70 rounded-2xl p-4 space-y-3 border border-slate-200/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <CheckSquare className="w-4 h-4 text-violet-600" />
                <span>Note Checklist</span>
                {checklist.length > 0 && (
                  <span className="font-mono tabular-nums text-slate-400 font-normal">
                    {doneCount}/{checklist.length} done
                  </span>
                )}
              </div>
              {doneCount > 0 && (
                <button
                  type="button"
                  onClick={() => setChecklist((prev) => prev.filter((item) => !item.done))}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Clear completed
                </button>
              )}
            </div>

            {checklist.length > 0 && (
              <ul className="space-y-2">
                {checklist.map((item) => (
                  <li key={item.id} className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleTask(item.id)}
                      aria-label={item.done ? 'Mark task incomplete' : 'Mark task complete'}
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        item.done
                          ? 'bg-violet-600 border-violet-600 text-white'
                          : 'bg-white border-slate-300 hover:border-violet-500'
                      }`}
                    >
                      {item.done && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) => handleUpdateTaskText(item.id, e.target.value)}
                      placeholder="Checklist item..."
                      maxLength={300}
                      className={`flex-1 text-sm bg-transparent border-b border-transparent focus:border-slate-300 focus:outline-none py-0.5 ${
                        item.done ? 'line-through text-slate-400' : 'text-slate-800'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveTask(item.id)}
                      aria-label="Remove checklist item"
                      className="p-1 rounded-md text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTask();
                  }
                }}
                placeholder="Add a task..."
                maxLength={300}
                className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
              />
              <button
                type="button"
                onClick={handleAddTask}
                disabled={!newTaskText.trim() || checklist.length >= 50}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add item
              </button>
            </div>
          </div>

          {/* Reminder Scheduler */}
          <div className="bg-slate-50/70 rounded-2xl p-4 space-y-3 border border-slate-200/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Bell className="w-4 h-4 text-violet-600" />
                <span>Reminder Date &amp; Time</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyReminderPreset(3, false)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  In 3 hours
                </button>
                <button
                  type="button"
                  onClick={() => applyReminderPreset(0, true)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Tomorrow 9 AM
                </button>
                {reminderLocal && (
                  <button
                    type="button"
                    onClick={() => {
                      setReminderLocal('');
                      setReminderCompleted(false);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="datetime-local"
                value={reminderLocal}
                onChange={(e) => {
                  setReminderLocal(e.target.value);
                  setReminderCompleted(false);
                }}
                aria-label="Reminder date and time"
                className="px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
              />

              {reminderLocal && (
                <>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reminderCompleted}
                      onChange={(e) => setReminderCompleted(e.target.checked)}
                      className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                    />
                    Mark reminder done
                  </label>
                  <button
                    type="button"
                    onClick={handleExportIcs}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-violet-600" />
                    Export .ics
                  </button>
                </>
              )}
            </div>
          </div>

          {initialNote && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400 px-1">
              <span>Created: {formatFullDateTime(initialNote.createdAt)}</span>
              <span>Last modified: {formatFullDateTime(initialNote.updatedAt)}</span>
            </div>
          )}

          {errorMsg && (
            <p className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
              {errorMsg}
            </p>
          )}

          {/* Footer Actions */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            <div>
              {initialNote && (
                <button
                  type="button"
                  onClick={async () => {
                    await onTrash(initialNote.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Move to Trash
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold shadow-[0_6px_16px_rgba(109,40,217,0.24)] hover:bg-violet-700 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving...' : initialNote ? 'Save Changes' : 'Save Note'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
