import { useState } from 'react';
import { ArrowRight, FolderKanban, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  NOTE_COLOR_TOKENS,
  type CategoryItem,
  type NoteColor,
} from '../types/note';

interface CategoriesViewProps {
  categories: CategoryItem[];
  countsByCategory: Record<string, number>;
  totalActiveNotes: number;
  onCreateCategory: (name: string, color: NoteColor) => Promise<void>;
  onRenameCategory: (categoryId: string, name: string, color: NoteColor) => Promise<void>;
  onDeleteCategory: (categoryId: string) => Promise<void>;
  onSelectCategory: (categoryId: string) => void;
}

const COLOR_OPTIONS: NoteColor[] = ['indigo', 'emerald', 'amber', 'rose', 'sky', 'slate'];

export function CategoriesView({
  categories,
  countsByCategory,
  totalActiveNotes,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
  onSelectCategory,
}: CategoriesViewProps) {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<NoteColor>('indigo');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<NoteColor>('indigo');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a category name.');
      return;
    }
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg('A category with this name already exists.');
      return;
    }
    setCreating(true);
    setErrorMsg(null);
    try {
      await onCreateCategory(trimmed, newColor);
      setNewName('');
      setNewColor('indigo');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create category.');
    } finally {
      setCreating(false);
    }
  };

  const startEditing = (cat: CategoryItem) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color);
    setConfirmDeleteId(null);
  };

  const saveEdit = async (categoryId: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    await onRenameCategory(categoryId, trimmed, editColor);
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Create Category Card */}
      <div className="bg-white rounded-2xl p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Create Custom Category
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Organize notes beyond the default Personal, Work, Study, Ideas, Projects, and Other categories.
            </p>
          </div>

          <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="New category name..."
              maxLength={50}
              className="px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
            />
            <div className="flex items-center gap-1.5 px-2.5 py-2 bg-slate-50 rounded-xl border border-slate-200">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  aria-label={`Select ${c} color`}
                  className={`w-4 h-4 rounded-full ${NOTE_COLOR_TOKENS[c].dot} cursor-pointer ${
                    newColor === c ? 'ring-2 ring-offset-1 ring-[#0F172A] scale-110' : 'opacity-70 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Category
            </button>
          </form>
        </div>
        {errorMsg && <p className="text-xs text-rose-600 mt-2">{errorMsg}</p>}
      </div>

      {/* Category Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {categories.map((cat) => {
          const count = countsByCategory[cat.id] || 0;
          const sharePct =
            totalActiveNotes > 0 ? Math.round((count / totalActiveNotes) * 100) : 0;
          const token = NOTE_COLOR_TOKENS[cat.color] || NOTE_COLOR_TOKENS.indigo;
          const isEditing = editingId === cat.id;
          const isConfirmingDelete = confirmDeleteId === cat.id;

          return (
            <div
              key={cat.id}
              className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4"
            >
              {isEditing ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Rename Category</span>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    maxLength={50}
                    autoFocus
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {COLOR_OPTIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditColor(c)}
                          className={`w-4 h-4 rounded-full ${NOTE_COLOR_TOKENS[c].dot} cursor-pointer ${
                            editColor === c ? 'ring-2 ring-offset-1 ring-[#0F172A]' : 'opacity-70'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => void saveEdit(cat.id)}
                      className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl ${token.softBg} ${token.text} flex items-center justify-center shrink-0`}
                      >
                        <FolderKanban className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-[#0F172A] truncate">
                          {cat.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {count} {count === 1 ? 'note' : 'notes'} ·{' '}
                          {cat.isDefault ? 'Default' : 'Custom'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditing(cat)}
                        aria-label={`Rename ${cat.name}`}
                        title="Rename category"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {!cat.isDefault && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(isConfirmingDelete ? null : cat.id)}
                          aria-label={`Delete ${cat.name}`}
                          title="Delete custom category"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isConfirmingDelete ? (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs text-rose-600 font-medium">
                        Delete "{cat.name}"?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 rounded-lg text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteCategory(cat.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${token.bar}`}
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectCategory(cat.id)}
                        className="w-full flex items-center justify-between text-xs font-semibold text-violet-600 hover:text-violet-700 pt-1 cursor-pointer"
                      >
                        <span>View notes in {cat.name}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
