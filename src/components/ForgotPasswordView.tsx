import { useState } from 'react';
import { AlertCircle, ArrowLeft, Layers, Mail } from 'lucide-react';
import { requestPasswordReset, type ForgotPasswordResponse } from '../lib/notesService';

interface ForgotPasswordViewProps {
  onNavigateLogin: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function ForgotPasswordView({ onNavigateLogin }: ForgotPasswordViewProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ForgotPasswordResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalized)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setResult(null);

    try {
      const response = await requestPasswordReset(normalized);
      setResult(response);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F6FA] flex flex-col justify-between p-6 sm:p-10">
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(15,23,42,0.2)]">
            <Layers className="w-4 h-4 text-violet-300" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
            NoteNest
          </span>
        </div>

        <button
          type="button"
          onClick={onNavigateLogin}
          className="text-sm font-semibold text-violet-600 hover:text-violet-700 cursor-pointer"
        >
          Back to Login
        </button>
      </header>

      <main className="w-full max-w-md mx-auto my-10">
        <div className="bg-white rounded-3xl p-7 sm:p-9 shadow-[0_12px_40px_rgba(15,23,42,0.07)] space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
              Reset Password
            </h1>
            <p className="text-sm text-slate-500">
              Enter your registered email address to request a password reset verification email.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="you@example.com"
                  required
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-violet-500/20 focus:border-violet-600"
                />
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
              >
                {errorMsg}
              </div>
            )}

            {result && !result.configured && (
              <div
                role="status"
                className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-xs text-amber-900"
              >
                <div className="flex items-start gap-2 font-semibold">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{result.message}</span>
                </div>
                {result.instructions && (
                  <p className="text-amber-800 leading-relaxed">{result.instructions}</p>
                )}
                {result.requiredConfig && result.requiredConfig.length > 0 && (
                  <p className="font-mono text-[11px] text-amber-900 bg-white/70 rounded-lg px-2.5 py-1.5 border border-amber-200/80">
                    Required variables: {result.requiredConfig.join(', ')}
                  </p>
                )}
              </div>
            )}

            {result && result.configured && (
              <div
                role="status"
                className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5"
              >
                {result.message}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-violet-600 text-white text-sm font-semibold shadow-[0_8px_20px_rgba(109,40,217,0.25)] hover:bg-violet-700 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Checking email service...' : 'Send Verification Email'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={onNavigateLogin}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F172A] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Login
            </button>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-6xl mx-auto text-center text-xs text-slate-400">
        NoteNest Personal Productivity Workspace
      </footer>
    </div>
  );
}
