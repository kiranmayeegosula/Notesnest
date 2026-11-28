import { lazy, Suspense, useState } from 'react';
import { Bell, CheckCircle2, Download, LogOut, UserCheck } from 'lucide-react';
import type { NoteItem } from '../types/note';
import { exportAllNotesFile } from '../lib/exportUtils';

const OwnerAccessControls = lazy(() => import('./OwnerAccessControls'));

interface SettingsViewProps {
  user: {
    uid: string;
    displayName: string;
    email: string;
    photoURL: string;
    isAdmin?: boolean;
  };
  notes: NoteItem[];
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotificationPermission: () => Promise<void>;
  onSendTestNotification: () => void;
  onUpdateDisplayName: (name: string) => Promise<void>;
  onSignOut: () => void;
  onNotify: (text: string) => void;
}

export function SettingsView({
  user,
  notes,
  notificationPermission,
  onRequestNotificationPermission,
  onSendTestNotification,
  onUpdateDisplayName,
  onSignOut,
  onNotify,
}: SettingsViewProps) {
  const [nameInput, setNameInput] = useState(user.displayName);
  const [savingName, setSavingName] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    setSavingName(true);
    try {
      await onUpdateDisplayName(trimmed);
      onNotify('Profile display name updated');
    } catch {
      onNotify('Could not update display name.');
    } finally {
      setSavingName(false);
    }
  };

  const handleExportAll = async (format: 'markdown' | 'json') => {
    setExporting(true);
    try {
      await exportAllNotesFile(
        notes.filter((n) => !n.isTrashed),
        format,
      );
      onNotify(`Workspace exported as ${format.toUpperCase()}`);
    } catch {
      onNotify('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Profile Settings */}
      <section className="bg-white rounded-2xl p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] space-y-4">
        <div className="flex items-center gap-2.5">
          <UserCheck className="w-5 h-5 text-violet-600" />
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Profile &amp; Account
          </h2>
        </div>

        <form onSubmit={handleSaveName} className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label htmlFor="settings-display-name" className="block text-xs font-medium text-slate-600 mb-1.5">
              Display Name
            </label>
            <input
              id="settings-display-name"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={100}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Connected Email
            </label>
            <input
              type="email"
              value={user.email}
              disabled
              className="w-full px-3.5 py-2.5 text-sm bg-slate-100 border border-slate-200 rounded-xl text-slate-500"
            />
          </div>

          <div className="sm:col-span-2 flex items-center justify-between pt-1">
            <button
              type="submit"
              disabled={savingName || !nameInput.trim()}
              className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-60 cursor-pointer"
            >
              {savingName ? 'Saving...' : 'Save Profile'}
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-medium hover:bg-slate-200 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </form>
      </section>

      {/* Browser Notifications */}
      <section className="bg-white rounded-2xl p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] space-y-4">
        <div className="flex items-center gap-2.5">
          <Bell className="w-5 h-5 text-violet-600" />
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Reminder Notifications
          </h2>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          Receive desktop browser notifications when a scheduled reminder becomes due while NoteNest is open.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <CheckCircle2
              className={`w-4 h-4 ${
                notificationPermission === 'granted' ? 'text-emerald-600' : 'text-slate-400'
              }`}
            />
            <span>
              Status:{' '}
              {notificationPermission === 'granted'
                ? 'Enabled'
                : notificationPermission === 'denied'
                  ? 'Blocked in browser settings'
                  : notificationPermission === 'unsupported'
                    ? 'Not supported in this browser'
                    : 'Not enabled yet'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={() => void onRequestNotificationPermission()}
                className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 cursor-pointer"
              >
                Enable Notifications
              </button>
            )}
            {notificationPermission === 'granted' && (
              <button
                type="button"
                onClick={onSendTestNotification}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Send Test Notification
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Workspace Data Export */}
      <section className="bg-white rounded-2xl p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] space-y-4">
        <div className="flex items-center gap-2.5">
          <Download className="w-5 h-5 text-violet-600" />
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Workspace Backup &amp; Export
          </h2>
        </div>

        <p className="text-sm text-slate-600">
          Download all active notes and checklists through the NoteNest Node.js REST API.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportAll('markdown')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export All as Markdown
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportAll('json')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export All as JSON
          </button>
        </div>
      </section>

      {user.isAdmin === true && (
        <Suspense fallback={null}>
          <OwnerAccessControls onNotify={onNotify} />
        </Suspense>
      )}
    </div>
  );
}
