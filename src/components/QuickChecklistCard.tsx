import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ChecklistTaskItem, TaskPriority } from '../types/note';

interface QuickChecklistCardProps {
  tasks: ChecklistTaskItem[];
  onAddTask: (title: string, priority: TaskPriority) => Promise<void>;
  onToggleTask: (task: ChecklistTaskItem) => Promise<void>;
  onEditTask: (taskId: string, title: string, priority: TaskPriority) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  compact?: boolean;
}

export function QuickChecklistCard({
  tasks,
  onAddTask,
  onToggleTask,
  onEditTask,
  onDeleteTask,
  compact = false,
}: QuickChecklistCardProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('medium');

  const completedCount = tasks.filter((t) => t.completed).length;
  const pendingCount = tasks.length - completedCount;
  const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const visibleTasks = compact ? tasks.slice(0, 6) : tasks;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a task description.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onAddTask(trimmed, newPriority);
      setNewTitle('');
      setNewPriority('medium');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add task.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (task: ChecklistTaskItem) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditPriority(task.priority);
  };

  const saveEdit = async (taskId: string) => {
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    await onEditTask(taskId, trimmed, editPriority);
    setEditingId(null);
  };

  return (
    <div className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] space-y-4">
      {/* Progress & Counts Header */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#0F172A] tabular-nums">
              {completedCount} completed
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{pendingCount} pending</span>
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-violet-700">
            {progressPct}%
          </span>
        </div>

        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-violet-600 rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Add Task Form */}
      <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => {
            setNewTitle(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="Add a quick task..."
          maxLength={300}
          aria-label="New task title"
          className="flex-1 min-w-[160px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
        />
        <select
          value={newPriority}
          onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
          aria-label="Task priority"
          className="px-2.5 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Task
        </button>
      </form>

      {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}

      {/* Task List */}
      {visibleTasks.length > 0 ? (
        <ul className="divide-y divide-slate-100">
          {visibleTasks.map((task) => {
            const isEditing = editingId === task.id;
            return (
              <li
                key={task.id}
                className="py-2.5 flex items-center justify-between gap-2.5 group"
              >
                {isEditing ? (
                  <div className="flex-1 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void saveEdit(task.id);
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                        }
                      }}
                      autoFocus
                      maxLength={300}
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-violet-500"
                    />
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                      className="px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void saveEdit(task.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel editing"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => void onToggleTask(task)}
                        aria-label={task.completed ? 'Mark task pending' : 'Mark task completed'}
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          task.completed
                            ? 'bg-violet-600 border-violet-600 text-white'
                            : 'bg-white border-slate-300 hover:border-violet-500'
                        }`}
                      >
                        {task.completed && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>

                      <div className="min-w-0">
                        <p
                          className={`text-sm leading-snug ${
                            task.completed
                              ? 'line-through text-slate-400'
                              : 'text-[#0F172A] font-medium'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 capitalize">
                          {task.priority} priority
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => startEdit(task)}
                        aria-label="Edit task"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteTask(task.id)}
                        aria-label="Delete task"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-slate-500 text-center py-4">
          No tasks yet. Add your first action item above to start tracking progress.
        </p>
      )}
    </div>
  );
}
