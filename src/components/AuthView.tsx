import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Shield, Users } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { PublicUser } from '../shared/types';

export type AuthTab = 'student' | 'register' | 'instructor' | 'admin';

interface AuthViewProps {
  initialTab: AuthTab;
  onAuthenticated: (user: PublicUser) => void;
  onBackToLanding: () => void;
}

export default function AuthView({ initialTab, onAuthenticated, onBackToLanding }: AuthViewProps) {
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<{ adminClaimed: boolean; envPasscodeConfigured: boolean } | null>(
    null
  );

  // Login / Register state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('Python');

  useEffect(() => {
    setTab(initialTab);
    setError(null);
  }, [initialTab]);

  useEffect(() => {
    apiFetch<{ adminClaimed: boolean; envPasscodeConfigured: boolean }>('/api/auth/admin-status')
      .then(setAdminStatus)
      .catch(() => setAdminStatus({ adminClaimed: false, envPasscodeConfigured: false }));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (tab === 'register') {
        const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            password,
            preferredLanguages: [preferredLanguage],
          }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else if (tab === 'student' || tab === 'instructor') {
        const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else if (tab === 'admin') {
        const needsClaim = adminStatus && !adminStatus.adminClaimed && !adminStatus.envPasscodeConfigured;
        const endpoint = needsClaim ? '/api/auth/admin-claim' : '/api/auth/admin-login';
        const payload = needsClaim
          ? { name, email, password }
          : adminStatus?.envPasscodeConfigured
            ? { email: email || 'admin@thinkcode.local', passcode }
            : { email, password };
        const res = await apiFetch<{ token: string; user: PublicUser }>(endpoint, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoStudent = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/demo-student', {
        method: 'POST',
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start demo student session.');
    } finally {
      setLoading(false);
    }
  };

  const needsAdminClaim = tab === 'admin' && adminStatus && !adminStatus.adminClaimed && !adminStatus.envPasscodeConfigured;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to ThinkCode
          </button>
          <span className="text-sm font-bold text-slate-900">ThinkCode Access Portal</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-slate-950">
              {tab === 'register' && 'Create Student Account'}
              {tab === 'student' && 'Student Sign In'}
              {tab === 'instructor' && 'Instructor Sign In'}
              {tab === 'admin' && (needsAdminClaim ? 'Claim Initial Administrator Access' : 'Administrator Sign In')}
            </h1>
            <p className="text-sm text-slate-600">
              {tab === 'register' && 'Track your debugging progress, hints, and personalized coding practice.'}
              {tab === 'student' && 'Continue your Socratic debugging sessions and learning profile.'}
              {tab === 'instructor' && 'Monitor assigned students, recurring error patterns, and materials.'}
              {tab === 'admin' &&
                (needsAdminClaim
                  ? 'No administrator account exists yet. Set your initial admin credentials to unlock the control plane.'
                  : 'Sign in to manage students, coding questions, materials, and platform settings.')}
            </p>
          </div>

          {/* Role / Mode Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
            {(
              [
                { id: 'student', label: 'Student' },
                { id: 'register', label: 'Register' },
                { id: 'instructor', label: 'Instructor' },
                { id: 'admin', label: 'Admin' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`py-2 px-2 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === item.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(tab === 'register' || needsAdminClaim) && (
              <div>
                <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tab === 'admin' ? 'Dr. Priya Nair' : 'Alex Rivera'}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            {!(tab === 'admin' && adminStatus?.envPasscodeConfigured) && (
              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@university.edu"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            {tab === 'admin' && adminStatus?.envPasscodeConfigured ? (
              <div>
                <label htmlFor="auth-passcode" className="block text-sm font-medium text-slate-700 mb-1">
                  Administrator Passcode
                </label>
                <input
                  id="auth-passcode"
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter configured admin passcode"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 mb-1">
                  Password {tab === 'admin' && needsAdminClaim ? '(minimum 8 characters)' : ''}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={tab === 'admin' && needsAdminClaim ? 8 : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            {tab === 'register' && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="auth-lang" className="block text-sm font-medium text-slate-700 mb-1">
                    Primary Language
                  </label>
                  <select
                    id="auth-lang"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="Python">Python</option>
                    <option value="Java">Java</option>
                    <option value="C">C</option>
                    <option value="C++">C++</option>
                    <option value="JavaScript">JavaScript</option>
                  </select>
                </div>
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  Recommended Start: <strong className="text-slate-800">Beginner</strong> · All four levels (Beginner, Medium, Advanced, Extreme) are open for gradual practice.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading
                ? 'Authenticating...'
                : tab === 'register'
                  ? 'Create Student Account'
                  : needsAdminClaim
                    ? 'Claim Admin & Enter Dashboard'
                    : 'Sign In'}
            </button>
          </form>

          {(tab === 'student' || tab === 'register') && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <button
                type="button"
                onClick={handleDemoStudent}
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-60"
              >
                Continue as Demo Student (Alex Rivera)
              </button>
              <p className="text-xs text-slate-500 text-center">
                Creates or resumes a sandboxed learner profile with pre-loaded Python practice problems.
              </p>
            </div>
          )}

          {tab === 'instructor' && (
            <div className="pt-4 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-500">
              <Users className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Instructor access is granted by an Administrator in Student &amp; Role Management.
              </span>
            </div>
          )}

          {tab === 'admin' && (
            <div className="pt-4 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-500">
              <Shield className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {needsAdminClaim
                  ? 'First-run setup automatically locks after the first administrator is registered.'
                  : 'Administrator sessions verify credentials and issue scoped server-signed bearer tokens.'}
              </span>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
