import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Layers, Lock, Mail } from 'lucide-react';
import { loginAccount, type AuthUser } from '../lib/notesService';
import heroImage from '../assets/images/notenest_workspace_hero_1795855351748.jpg';

interface LoginViewProps {
  onSuccess: (user: AuthUser) => void;
  onNavigateRegister: () => void;
  onNavigateForgotPassword: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function LoginView({
  onSuccess,
  onNavigateRegister,
  onNavigateForgotPassword,
}: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const user = await loginAccount({
        email: normalizedEmail,
        password,
        rememberMe,
      });
      setSuccessMsg('Login successful. Opening your workspace...');
      onSuccess(user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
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
          onClick={onNavigateRegister}
          className="text-sm font-semibold text-violet-600 hover:text-violet-700 transition-colors cursor-pointer"
        >
          Create Account
        </button>
      </header>

      <main className="w-full max-w-5xl mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6">
          <div className="bg-white rounded-3xl p-7 sm:p-9 shadow-[0_12px_40px_rgba(15,23,42,0.07)] space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
                Welcome back
              </h1>
              <p className="text-sm text-slate-500">
                Sign in with your email address and password to access your NoteNest workspace.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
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

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Enter your password"
                    required
                    className="w-full pl-10 pr-11 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-violet-500/20 focus:border-violet-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0F172A] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                  />
                  Remember me
                </label>

                <button
                  type="button"
                  onClick={onNavigateForgotPassword}
                  className="text-xs font-semibold text-violet-600 hover:text-violet-700 cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
                >
                  {errorMsg}
                </div>
              )}

              {successMsg && (
                <div
                  role="status"
                  className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5"
                >
                  {successMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-violet-600 text-white text-sm font-semibold shadow-[0_8px_20px_rgba(109,40,217,0.25)] hover:bg-violet-700 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <span>{submitting ? 'Signing in...' : 'Login'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={onNavigateRegister}
                className="font-semibold text-violet-600 hover:text-violet-700 cursor-pointer"
              >
                Create Account
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 hidden lg:block space-y-5">
          <div className="bg-white rounded-3xl p-3 shadow-[0_12px_40px_rgba(15,23,42,0.06)]">
            <img
              src={heroImage}
              alt="NoteNest productivity index cards and stationery workspace"
              referrerPolicy="no-referrer"
              className="w-full aspect-[4/3] object-cover rounded-2xl"
            />
          </div>
          <div className="px-2">
            <p className="font-display text-lg font-semibold text-[#0F172A]">
              Structured cards for notes, checklists, and reminders
            </p>
            <p className="text-sm text-slate-500 mt-1 leading-relaxed">
              Keep your daily priorities pinned, organize ideas into categories, and track every task with calm clarity.
            </p>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-6xl mx-auto text-center text-xs text-slate-400">
        NoteNest Personal Productivity Workspace
      </footer>
    </div>
  );
}
