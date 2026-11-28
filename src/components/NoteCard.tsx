import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Bell,
  CalendarPlus,
  Check,
  Download,
  MoreHorizontal,
  Pencil,
  Pin,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import {
  NOTE_COLOR_TOKENS,
  type ChecklistItem,
  type NoteItem,
} from '../types/note';
import {
  downloadReminderIcs,
  exportNoteFile,
  formatReminderLabel,
  formatShortDate,
} from '../lib/exportUtils';

interface NoteCardProps {
  note: NoteItem;
  categoryNameOverride?: string;
  onOpen: (note: NoteItem) => void;
  onTogglePin: (note: NoteItem) => void;
  onToggleFavorite: (note: NoteItem) => void;
  onToggleArchive: (note: NoteItem) => void;
  onToggleChecklistItem: (note: NoteItem, itemId: string) => void;
  onToggleReminderDone: (note: NoteItem) => void;
  onMoveToTrash: (note: NoteItem) => void;
  onRestore: (note: NoteItem) => void;
  onDeleteForever: (note: NoteItem) => void;
  onNotify: (text: string) => void;
}

export function NoteCard({
  note,
  categoryNameOverride,
  onOpen,
  onTogglePin,
  onToggleFavorite,
  onToggleArchive,
  onToggleChecklistItem,
  onToggleReminderDone,
  onMoveToTrash,
  onRestore,
  onDeleteForever,
  onNotify,
}: NoteCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmPermanentDelete, setConfirmPermanentDelete] = useState(false);
  const colorToken = NOTE_COLOR_TOKENS[note.color] || NOTE_COLOR_TOKENS.indigo;
  const displayCategory = categoryNameOverride || note.categoryName || 'Other';

  const totalTasks = note.checklist.length;
  const doneTasks = note.checklist.filter((item) => item.done).length;
  const taskProgress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const reminderMeta = note.reminderAt ? formatReminderLabel(note.reminderAt) : null;

  const handleCardKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.target === e.currentTarget && !note.isTrashed) {
      onOpen(note);
    }
  };

  const handleExportMarkdown = async () => {
    setMenuOpen(false);
    try {
      await exportNoteFile({ ...note, categoryName: displayCategory }, 'markdown');
      onNotify('Note exported as Markdown');
    } catch {
      onNotify('Export failed. Please try again.');
    }
  };

  const handleExportIcs = async () => {
    setMenuOpen(false);
    if (!note.reminderAt) return;
    try {
      await downloadReminderIcs({ ...note, categoryName: displayCategory });
      onNotify('Calendar reminder (.ics) downloaded');
    } catch {
      onNotify('Could not export calendar file.');
    }
  };

  return (
    <article
      tabIndex={0}
      onClick={() => {
        if (!note.isTrashed) {
          onOpen(note);
        }
      }}
      onKeyDown={handleCardKeyDown}
      className={`group relative bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition-all flex flex-col justify-between gap-4 ${
        note.isTrashed
          ? 'opacity-95'
          : 'hover:shadow-[0_10px_28px_rgba(15,23,42,0.08)] cursor-pointer'
      } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600`}
    >
      <div className="space-y-3">
        <div className={`h-1 w-10 rounded-full ${colorToken.bar}`} aria-hidden="true" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 min-w-0">
            <span className={`font-semibold truncate ${colorToken.text}`}>
              {displayCategory}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap" title={`Created ${note.createdAt.toLocaleString()}`}>
              {formatShortDate(note.updatedAt)}
            </span>
          </div>

          {!note.isTrashed && (
            <div
              className="flex items-center gap-0.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => onTogglePin(note)}
                aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
                title={note.isPinned ? 'Unpin note' : 'Pin note'}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  note.isPinned
                    ? 'text-violet-600 bg-violet-50'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Pin className={`w-3.5 h-3.5 ${note.isPinned ? 'fill-violet-600' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => onToggleFavorite(note)}
                aria-label={note.isFavorite ? 'Remove from favorites' : 'Mark as favorite'}
                title={note.isFavorite ? 'Remove from favorites' : 'Mark as favorite'}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  note.isFavorite
                    ? 'text-amber-500 bg-amber-50'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${note.isFavorite ? 'fill-amber-500' : ''}`} />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label="More note actions"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>

                {menuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 mt-1 w-48 bg-white rounded-xl border border-slate-200 shadow-[0_12px_30px_rgba(15,23,42,0.12)] py-1.5 z-20">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpen(note);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-slate-400" />
                        Edit note
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onToggleArchive(note);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        {note.isArchived ? (
                          <>
                            <ArchiveRestore className="w-3.5 h-3.5 text-slate-400" />
                            Unarchive
                          </>
                        ) : (
                          <>
                            <Archive className="w-3.5 h-3.5 text-slate-400" />
                            Archive note
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleExportMarkdown}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-400" />
                        Export Markdown
                      </button>

                      {note.reminderAt && (
                        <button
                          type="button"
                          onClick={handleExportIcs}
                          className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 text-slate-400" />
                          Download Calendar (.ics)
                        </button>
                      )}

                      <div className="my-1 border-t border-slate-100" />

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onMoveToTrash(note);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Move to Trash
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Title, Description & Body */}
        <div className="space-y-1.5">
          <h3 className="font-display text-base font-semibold text-[#0F172A] leading-snug line-clamp-2">
            {note.title || 'Untitled Note'}
          </h3>
          {note.description && (
            <p className="text-xs font-medium text-slate-500 line-clamp-2">
              {note.description}
            </p>
          )}
          {note.content && (
            <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 whitespace-pre-line">
              {note.content}
            </p>
          )}
        </div>

        {/* Interactive Checklist Preview */}
        {totalTasks > 0 && (
          <div className="pt-1 space-y-2.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Checklist</span>
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {doneTasks}/{totalTasks}
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  taskProgress === 100 ? 'bg-emerald-500' : colorToken.bar
                }`}
                style={{ width: `${taskProgress}%` }}
              />
            </div>

            <ul className="space-y-1.5 pt-0.5">
              {note.checklist.slice(0, 3).map((item: ChecklistItem) => (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={note.isTrashed}
                    onClick={() => onToggleChecklistItem(note, item.id)}
                    className="w-full flex items-start gap-2 text-left text-xs group/chk cursor-pointer disabled:cursor-default"
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        item.done
                          ? 'bg-violet-600 border-violet-600 text-white'
                          : 'border-slate-300 bg-white group-hover/chk:border-violet-500'
                      }`}
                    >
                      {item.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                    <span
                      className={`leading-snug line-clamp-1 ${
                        item.done ? 'line-through text-slate-400' : 'text-slate-700'
                      }`}
                    >
                      {item.text}
                    </span>
                  </button>
                </li>
              ))}
              {totalTasks > 3 && (
                <li className="text-[11px] text-slate-400 pl-6">
                  +{totalTasks - 3} more {totalTasks - 3 === 1 ? 'item' : 'items'}
                </li>
              )}
            </ul>
          </div>
        )}
      </div>

      {/* Footer: Reminder or Trash Controls */}
      {note.isTrashed ? (
        <div className="pt-3 border-t border-slate-100 space-y-2">
          {confirmPermanentDelete ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-rose-600">Delete permanently?</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmPermanentDelete(false)}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteForever(note)}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                >
                  Delete Forever
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onRestore(note)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-violet-50 text-violet-700 text-xs font-semibold hover:bg-violet-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </button>
              <button
                type="button"
                onClick={() => setConfirmPermanentDelete(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-400">
          {reminderMeta ? (
            <div
              className="flex items-center justify-between gap-2 w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-1.5 min-w-0 text-xs">
                <Bell
                  className={`w-3.5 h-3.5 shrink-0 ${
                    note.reminderCompleted
                      ? 'text-emerald-600'
                      : reminderMeta.status === 'overdue'
                        ? 'text-rose-600'
                        : reminderMeta.status === 'soon'
                          ? 'text-amber-600'
                          : 'text-slate-400'
                  }`}
                />
                <span
                  className={`truncate font-mono tabular-nums ${
                    note.reminderCompleted ? 'line-through text-slate-400' : 'text-slate-600'
                  }`}
                >
                  {reminderMeta.label}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span
                  className={`font-medium whitespace-nowrap ${
                    note.reminderCompleted
                      ? 'text-emerald-600'
                      : reminderMeta.status === 'overdue'
                        ? 'text-rose-600'
                        : reminderMeta.status === 'soon'
                          ? 'text-amber-600'
                          : 'text-slate-500'
                  }`}
                >
                  {note.reminderCompleted
                    ? 'Done'
                    : reminderMeta.status === 'overdue'
                      ? 'Overdue'
                      : reminderMeta.status === 'soon'
                        ? 'Due soon'
                        : 'Scheduled'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onToggleReminderDone(note)}
                aria-label={note.reminderCompleted ? 'Mark reminder pending' : 'Mark reminder done'}
                className={`p-1 rounded-lg transition-colors shrink-0 cursor-pointer ${
                  note.reminderCompleted
                    ? 'text-emerald-600 bg-emerald-50'
                    : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full font-mono tabular-nums">
              <span>Created {formatShortDate(note.createdAt)}</span>
              <span>Edited {formatShortDate(note.updatedAt)}</span>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
