import { Bell, CheckCircle2, FileText, Star } from 'lucide-react';
import type {
  ChecklistTaskItem,
  NavSection,
  NoteItem,
  ReminderItem,
} from '../types/note';
import { formatReminderLabel } from '../lib/exportUtils';

interface ProductivitySummaryCardsProps {
  activeNotes: NoteItem[];
  reminders: ReminderItem[];
  tasks: ChecklistTaskItem[];
  onNavigate: (section: NavSection) => void;
}

export function ProductivitySummaryCards({
  activeNotes,
  reminders,
  tasks,
  onNavigate,
}: ProductivitySummaryCardsProps) {
  const totalNotes = activeNotes.length;
  const pinnedCount = activeNotes.filter((n) => n.isPinned).length;
  const favoriteCount = activeNotes.filter((n) => n.isFavorite).length;

  const noteChecklistItems = activeNotes.flatMap((n) => n.checklist);
  const totalTaskCount = tasks.length + noteChecklistItems.length;
  const completedTaskCount =
    tasks.filter((t) => t.completed).length +
    noteChecklistItems.filter((item) => item.done).length;

  const completionPct =
    totalTaskCount > 0 ? Math.round((completedTaskCount / totalTaskCount) * 100) : 0;

  const combinedPendingReminders = [
    ...reminders
      .filter((r) => !r.completed)
      .map((r) => ({ id: r.id, at: r.remindAt })),
    ...activeNotes
      .filter((n) => Boolean(n.reminderAt) && !n.reminderCompleted)
      .map((n) => ({ id: n.id, at: n.reminderAt })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  const overdueCount = combinedPendingReminders.filter(
    (r) => new Date(r.at).getTime() < Date.now(),
  ).length;
  const nextReminder = combinedPendingReminders[0] || null;
  const nextReminderMeta = nextReminder ? formatReminderLabel(nextReminder.at) : null;

  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (completionPct / 100) * ringCircumference;

  return (
    <section
      aria-label="Productivity summary"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      <button
        type="button"
        onClick={() => onNavigate('all')}
        className="group text-left bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] hover:shadow-[0_10px_28px_rgba(15,23,42,0.08)] transition-all cursor-pointer"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Notes</p>
            <p className="font-display text-3xl font-bold text-[#0F172A] mt-1.5 tabular-nums">
              {totalNotes}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">{pinnedCount} pinned notes</span>
          <span className="text-violet-600 font-semibold group-hover:translate-x-0.5 transition-transform">
            Open
          </span>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('favorites')}
        className="group text-left bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] hover:shadow-[0_10px_28px_rgba(15,23,42,0.08)] transition-all cursor-pointer"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">Favorite Notes</p>
            <p className="font-display text-3xl font-bold text-[#0F172A] mt-1.5 tabular-nums">
              {favoriteCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 fill-amber-500/20" />
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Starred quick access</span>
          <span className="text-amber-600 font-semibold group-hover:translate-x-0.5 transition-transform">
            View
          </span>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('reminders')}
        className="group text-left bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] hover:shadow-[0_10px_28px_rgba(15,23,42,0.08)] transition-all cursor-pointer"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">Upcoming Reminders</p>
            <p className="font-display text-3xl font-bold text-[#0F172A] mt-1.5 tabular-nums">
              {combinedPendingReminders.length}
            </p>
          </div>
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              overdueCount > 0 ? 'bg-rose-50 text-rose-600' : 'bg-sky-50 text-sky-600'
            }`}
          >
            <Bell className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
          <span className="truncate tabular-nums">
            {nextReminderMeta
              ? overdueCount > 0
                ? `${overdueCount} overdue · Next ${nextReminderMeta.label}`
                : `Next: ${nextReminderMeta.label}`
              : 'No pending reminders'}
          </span>
          <span className="text-sky-600 font-semibold shrink-0 group-hover:translate-x-0.5 transition-transform">
            Schedule
          </span>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('checklists')}
        className="group text-left bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] hover:shadow-[0_10px_28px_rgba(15,23,42,0.08)] transition-all cursor-pointer"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">Completed Tasks</p>
            <p className="font-display text-3xl font-bold text-[#0F172A] mt-1.5 tabular-nums">
              {completedTaskCount}
              <span className="text-sm font-normal text-slate-400 ml-1">
                / {totalTaskCount}
              </span>
            </p>
          </div>
          <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
            <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
              <circle
                cx="22"
                cy="22"
                r={ringRadius}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="4"
              />
              <circle
                cx="22"
                cy="22"
                r={ringRadius}
                fill="none"
                stroke="#7C3AED"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <CheckCircle2 className="w-4 h-4 text-violet-600 absolute" />
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">{completionPct}% overall progress</span>
          <span className="text-violet-600 font-semibold group-hover:translate-x-0.5 transition-transform">
            Checklist
          </span>
        </div>
      </button>
    </section>
  );
}
