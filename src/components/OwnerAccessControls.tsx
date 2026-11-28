import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import {
  fetchOwnerAccessOverview,
  removeManagedUser,
  revokeManagedUserSessions,
  revokeOtherOwnerSessions,
  updateRegistrationPolicy,
  type OwnerAccessOverview,
} from '../lib/notesService';

interface OwnerAccessControlsProps {
  onNotify: (text: string) => void;
}

export default function OwnerAccessControls({ onNotify }: OwnerAccessControlsProps) {
  const [overview, setOverview] = useState<OwnerAccessOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingPolicy, setUpdatingPolicy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchOwnerAccessOverview();
      setOverview(data);
    } catch {
      onNotify('Unable to load workspace access controls.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleToggleRegistration = async () => {
    if (!overview || overview.settings.envLocked) return;
    setUpdatingPolicy(true);
    try {
      const nextAllow = !overview.settings.allowPublicRegistration;
      await updateRegistrationPolicy(nextAllow);
      onNotify(
        nextAllow
          ? 'Standard account registration enabled'
          : 'Owner-only registration lock enabled',
      );
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update registration policy.');
    } finally {
      setUpdatingPolicy(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      const count = await revokeOtherOwnerSessions();
      onNotify(`Revoked ${count} other active session(s)`);
      await loadOverview();
    } catch {
      onNotify('Could not revoke other sessions.');
    }
  };

  const handleRevokeUser = async (userId: string) => {
    setBusyUserId(userId);
    try {
      const count = await revokeManagedUserSessions(userId);
      onNotify(`Revoked ${count} session(s)`);
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not revoke sessions.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setBusyUserId(userId);
    try {
      await removeManagedUser(userId);
      setConfirmDeleteId(null);
      onNotify('User account removed');
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove account.');
    } finally {
      setBusyUserId(null);
    }
  };

  if (loading && !overview) {
    return (
      <section className="bg-white rounded-2xl p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] animate-pulse space-y-3">
        <div className="h-5 w-48 bg-slate-100 rounded" />
        <div className="h-16 bg-slate-50 rounded-xl" />
      </section>
    );
  }

  if (!overview) {
    return null;
  }

  const ownerOnlyActive =
    overview.settings.envLocked || !overview.settings.allowPublicRegistration;

  return (
    <section className="bg-white rounded-2xl p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] space-y-6 border border-violet-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-violet-600" />
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Owner Access &amp; Security Controls
            </h2>
            <p className="text-xs text-slate-500">
              Verified on server for <span className="font-medium text-slate-700">{overview.authorizedAdminEmail}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-medium hover:bg-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-slate-50 p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Accounts</p>
          <p className="font-display text-lg font-bold text-[#0F172A] mt-0.5 tabular-nums">
            {overview.stats.totalUsers}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Active Sessions</p>
          <p className="font-display text-lg font-bold text-[#0F172A] mt-0.5 tabular-nums">
            {overview.stats.activeSessions}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Active Notes</p>
          <p className="font-display text-lg font-bold text-[#0F172A] mt-0.5 tabular-nums">
            {overview.stats.totalNotes}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Reminders &amp; Tasks</p>
          <p className="font-display text-lg font-bold text-[#0F172A] mt-0.5 tabular-nums">
            {overview.stats.totalReminders + overview.stats.totalTasks}
          </p>
        </div>
      </div>

      {/* Registration Access Mode & Session Security */}
      <div className="rounded-xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {ownerOnlyActive ? (
              <Lock className="w-4 h-4 text-violet-600" />
            ) : (
              <Unlock className="w-4 h-4 text-emerald-600" />
            )}
            <p className="text-sm font-semibold text-[#0F172A]">
              {ownerOnlyActive
                ? 'Owner-Only Registration Lock Active'
                : 'Standard User Registration Open'}
            </p>
          </div>
          <p className="text-xs text-slate-500">
            {overview.settings.envLocked
              ? 'Locked by server environment configuration (ALLOW_PUBLIC_REGISTRATION=false).'
              : ownerOnlyActive
                ? 'New account registrations from other email addresses are rejected on the server.'
                : 'Other email addresses may register standard workspaces with zero administrative privileges.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!overview.settings.envLocked && (
            <button
              type="button"
              disabled={updatingPolicy}
              onClick={() => void handleToggleRegistration()}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                ownerOnlyActive
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'bg-violet-600 text-white hover:bg-violet-700'
              }`}
            >
              {ownerOnlyActive ? 'Allow Standard Signups' : 'Lock to Owner Only'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleRevokeOtherSessions()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Revoke Other Sessions
          </button>
        </div>
      </div>

      {/* Registered Accounts */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-violet-600" />
          <h3 className="text-sm font-semibold text-[#0F172A]">Registered Accounts</h3>
        </div>
        <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
          {overview.users.map((acct) => (
            <div
              key={acct.id}
              className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-[#0F172A] truncate">
                    {acct.fullName}
                  </p>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                      acct.isAdmin
                        ? 'bg-violet-50 text-violet-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {acct.isAdmin ? 'Owner' : 'User'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {acct.email} · {acct.noteCount} notes · {acct.activeSessionCount} active session(s)
                </p>
              </div>

              {!acct.isAdmin && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyUserId === acct.id || acct.activeSessionCount === 0}
                    onClick={() => void handleRevokeUser(acct.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    Revoke Sessions
                  </button>
                  {confirmDeleteId === acct.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg text-[11px] text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyUserId === acct.id}
                        onClick={() => void handleDeleteUser(acct.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(acct.id)}
                      aria-label={`Remove ${acct.email}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Recent Security Events */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-violet-600" />
          <h3 className="text-sm font-semibold text-[#0F172A]">Recent Access Log</h3>
        </div>
        {overview.securityEvents.length > 0 ? (
          <ul className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl max-h-56 overflow-y-auto">
            {overview.securityEvents.slice(0, 12).map((evt) => (
              <li key={evt.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#0F172A] truncate">{evt.detail}</p>
                  <p className="text-[11px] text-slate-500 truncate">{evt.email || 'unknown'}</p>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {new Date(evt.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-500">No access events recorded yet.</p>
        )}
      </div>
    </section>
  );
}
