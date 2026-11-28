import {
  Archive,
  Bell,
  CheckSquare,
  FileText,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LogOut,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  NOTE_COLOR_TOKENS,
  type CategoryItem,
  type NavSection,
} from '../types/note';

interface SidebarProps {
  activeSection: NavSection;
  selectedCategoryId: string | null;
  onSelectSection: (section: NavSection) => void;
  onSelectCategory: (categoryId: string | null) => void;
  categories: CategoryItem[];
  counts: {
    active: number;
    categories: number;
    favorites: number;
    reminders: number;
    tasksPending: number;
    archive: number;
    trash: number;
    byCategory: Record<string, number>;
  };
  user: {
    displayName: string;
    email: string;
    photoURL: string;
  };
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  selectedCategoryId,
  onSelectSection,
  onSelectCategory,
  categories,
  counts,
  user,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'all', label: 'All Notes', icon: FileText, count: counts.active },
    { id: 'categories', label: 'My Categories', icon: FolderKanban, count: counts.categories },
    { id: 'favorites', label: 'Favorites', icon: Star, count: counts.favorites },
    { id: 'reminders', label: 'Reminders', icon: Bell, count: counts.reminders },
    { id: 'checklists', label: 'Checklist', icon: CheckSquare, count: counts.tasksPending },
    { id: 'archive', label: 'Archive', icon: Archive, count: counts.archive },
    { id: 'trash', label: 'Trash', icon: Trash2, count: counts.trash },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNavClick = (section: NavSection) => {
    onSelectSection(section);
    onSelectCategory(null);
    onCloseMobile();
  };

  const handleCategoryClick = (categoryId: string) => {
    onSelectSection('all');
    onSelectCategory(selectedCategoryId === categoryId ? null : categoryId);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/80 w-[264px]">
      <div className="px-5 py-5 flex items-center justify-between border-b border-slate-100">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(15,23,42,0.18)]">
            <Layers className="w-4 h-4 text-violet-300" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
            NoteNest
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6">
        <nav aria-label="Workspace navigation" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id && selectedCategoryId === null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-violet-50 text-violet-700'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#0F172A]'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-violet-600' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isActive ? 'text-violet-700 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div>
          <div className="px-3 mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Quick Categories</span>
            <button
              type="button"
              onClick={() => handleNavClick('categories')}
              className="text-xs font-medium text-violet-600 hover:text-violet-700 cursor-pointer"
            >
              Manage
            </button>
          </div>

          <div className="space-y-0.5">
            {categories.map((cat) => {
              const isSelected = selectedCategoryId === cat.id;
              const token = NOTE_COLOR_TOKENS[cat.color] || NOTE_COLOR_TOKENS.indigo;
              const count = counts.byCategory[cat.id] || 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryClick(cat.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${token.dot}`} />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isSelected ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="p-3.5 border-t border-slate-100">
        <div className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-slate-50">
          <button
            type="button"
            onClick={() => handleNavClick('settings')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-violet-100 text-violet-700 font-semibold text-xs flex items-center justify-center shrink-0">
                {user.displayName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0F172A] truncate">
                {user.displayName}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="p-2 rounded-lg text-slate-400 hover:text-[#0F172A] hover:bg-white transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
