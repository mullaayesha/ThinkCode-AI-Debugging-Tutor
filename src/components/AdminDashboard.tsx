import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  BookOpen,
  FileCode,
  History,
  LogOut,
  Plus,
  Settings,
  Trash2,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  DIFFICULTY_LEVELS,
  type DebuggingSession,
  type Diagnosis,
  type LearningMaterial,
  type LearningRecord,
  type MaterialType,
  type PlatformSettings,
  type PublicUser,
  type Question,
  type SkillLevel,
  type TestCase,
} from '../shared/types';

type AdminSection = 'overview' | 'students' | 'questions' | 'materials' | 'sessions' | 'settings';

interface AdminDashboardProps {
  user: PublicUser;
  onLogout: () => void;
}

interface AdminOverviewResponse {
  kpis: {
    totalStudents: number;
    activeStudents: number;
    totalQuestions: number;
    totalMaterials: number;
    totalSessions: number;
    completedSessions: number;
    pendingSessions: number;
    totalAttempts: number;
    resolvedAttempts: number;
  };
  errorBreakdown: { category: string; count: number }[];
  languageUsage: { language: string; count: number }[];
  weeklyActivity: { date: string; count: number }[];
  struggleTopics: LearningRecord[];
}

interface ManagedUser extends PublicUser {
  sessionCount: number;
  completedCount: number;
  avgProgress: number;
  accuracyPercent: number;
  totalHintsUsed: number;
  avgCompletionTimeSec: number;
  struggling?: boolean;
}

export default function AdminDashboard({ user, onLogout }: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [students, setStudents] = useState<ManagedUser[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [sessions, setSessions] = useState<
    (DebuggingSession & { learnerName: string; diagnosis: Diagnosis | null; attemptCount: number })[]
  >([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Student filters & assignment modal/drawer inline state
  const [studentSearch, setStudentSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [assigningUserId, setAssigningUserId] = useState<string | null>(null);
  const [questionFilterDiff, setQuestionFilterDiff] = useState<string>('All');

  // Question form
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qTitle, setQTitle] = useState('');
  const [qDesc, setQDesc] = useState('');
  const [qLang, setQLang] = useState('Python');
  const [qDiff, setQDiff] = useState<SkillLevel>('Beginner');
  const [qOrder, setQOrder] = useState<number>(1);
  const [qTopic, setQTopic] = useState('');
  const [qSampleInput, setQSampleInput] = useState('');
  const [qStarter, setQStarter] = useState('');
  const [qExpectedOut, setQExpectedOut] = useState('');
  const [qAssertionCode, setQAssertionCode] = useState('');

  // Material form
  const [mTitle, setMTitle] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mType, setMType] = useState<MaterialType>('notes');
  const [mLang, setMLang] = useState('Python');
  const [mTopic, setMTopic] = useState('');
  const [mBody, setMBody] = useState('');
  const [mUrl, setMUrl] = useState('');

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [ov, st, qs, ms, se, cfg] = await Promise.all([
        apiFetch<AdminOverviewResponse>('/api/admin/overview'),
        apiFetch<{ users: ManagedUser[] }>('/api/admin/students'),
        apiFetch<{ questions: Question[] }>('/api/questions'),
        apiFetch<{ materials: LearningMaterial[] }>('/api/materials'),
        apiFetch<{
          sessions: (DebuggingSession & { learnerName: string; diagnosis: Diagnosis | null; attemptCount: number })[];
        }>('/api/admin/sessions'),
        apiFetch<{ settings: PlatformSettings }>('/api/admin/settings'),
      ]);
      setOverview(ov);
      setStudents(st.users);
      setQuestions(qs.questions);
      setMaterials(ms.materials);
      setSessions(se.sessions);
      setSettings(cfg.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleToggleAccountStatus = async (target: ManagedUser) => {
    const nextStatus = target.accountStatus === 'active' ? 'inactive' : 'active';
    try {
      await apiFetch(`/api/admin/students/${target.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ accountStatus: nextStatus }),
      });
      setBannerMsg(`Updated ${target.name} status to ${nextStatus}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleChangeUserRole = async (target: ManagedUser, nextRole: 'student' | 'instructor') => {
    try {
      await apiFetch(`/api/admin/students/${target.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          role: nextRole,
          instructorPermissions:
            nextRole === 'instructor' ? { canViewAllStudents: true, canAssignMaterials: true } : undefined,
        }),
      });
      setBannerMsg(`Updated ${target.name} role to ${nextRole}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleChangeProgrammingLevel = async (target: ManagedUser, level: SkillLevel) => {
    try {
      await apiFetch(`/api/admin/students/${target.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ programmingLevel: level }),
      });
      setBannerMsg(`Updated ${target.name} active level to ${level}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update difficulty level.');
    }
  };

  const handleToggleAssignedQuestion = async (target: ManagedUser, questionId: string) => {
    const current = target.assignedQuestionIds ?? [];
    const next = current.includes(questionId)
      ? current.filter((id) => id !== questionId)
      : [...current, questionId];
    try {
      await apiFetch(`/api/admin/students/${target.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedQuestionIds: next }),
      });
      setBannerMsg(`Updated assigned questions for ${target.name}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign question.');
    }
  };

  const handleSaveQuestion = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBannerMsg(null);
    const builtTests: TestCase[] = [];
    if (qAssertionCode.trim()) {
      builtTests.push({
        id: 'tc-assert-1',
        description: 'Automated assertion check',
        assertionCode: qAssertionCode.trim(),
      });
    } else if (qExpectedOut.trim()) {
      builtTests.push({
        id: 'tc-out-1',
        description: 'Matches expected output',
        assertionCode: '',
        expectedOutput: qExpectedOut.trim(),
      });
    }

    try {
      if (editingQuestionId) {
        await apiFetch(`/api/admin/questions/${editingQuestionId}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: qTitle,
            description: qDesc,
            programmingLanguage: qLang,
            difficulty: qDiff,
            orderIndex: qOrder,
            topic: qTopic,
            sampleInput: qSampleInput,
            starterCode: qStarter,
            expectedOutput: qExpectedOut,
            testCases: builtTests,
          }),
        });
        setBannerMsg('Coding question updated.');
      } else {
        await apiFetch('/api/admin/questions', {
          method: 'POST',
          body: JSON.stringify({
            title: qTitle,
            description: qDesc,
            programmingLanguage: qLang,
            difficulty: qDiff,
            orderIndex: qOrder,
            topic: qTopic,
            sampleInput: qSampleInput,
            starterCode: qStarter,
            expectedBehavior: qDesc,
            expectedOutput: qExpectedOut,
            testCases: builtTests,
          }),
        });
        setBannerMsg('New coding question added to the bank.');
      }
      setEditingQuestionId(null);
      setQTitle('');
      setQDesc('');
      setQTopic('');
      setQOrder(1);
      setQSampleInput('');
      setQStarter('');
      setQExpectedOut('');
      setQAssertionCode('');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save question.');
    }
  };

  const startEditQuestion = (q: Question) => {
    setEditingQuestionId(q.questionId);
    setQTitle(q.title);
    setQDesc(q.description);
    setQLang(q.programmingLanguage);
    setQDiff(q.difficulty);
    setQOrder(q.orderIndex ?? 1);
    setQTopic(q.topic);
    setQSampleInput(q.sampleInput ?? '');
    setQStarter(q.starterCode);
    setQExpectedOut(q.expectedOutput);
    setQAssertionCode(q.testCases[0]?.assertionCode ?? '');
  };

  const handleDeleteQuestion = async (questionId: string) => {
    try {
      await apiFetch(`/api/admin/questions/${questionId}`, { method: 'DELETE' });
      setBannerMsg('Question deleted.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete question.');
    }
  };

  const handleCreateMaterial = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBannerMsg(null);
    try {
      await apiFetch('/api/admin/materials', {
        method: 'POST',
        body: JSON.stringify({
          title: mTitle,
          description: mDesc,
          materialType: mType,
          programmingLanguage: mLang,
          topic: mTopic,
          contentBody: mBody,
          fileURL: mUrl,
        }),
      });
      setBannerMsg('Learning material published.');
      setMTitle('');
      setMDesc('');
      setMTopic('');
      setMBody('');
      setMUrl('');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish material.');
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    try {
      await apiFetch(`/api/admin/materials/${materialId}`, { method: 'DELETE' });
      setBannerMsg('Learning material removed.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete material.');
    }
  };

  const handleUpdateSettings = async (patch: Partial<PlatformSettings>) => {
    if (!settings) return;
    try {
      const res = await apiFetch<{ settings: PlatformSettings }>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setSettings(res.settings);
      setBannerMsg('Platform settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update settings.');
    }
  };

  const navItems: { id: AdminSection; label: string; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'Overview & Reports', icon: BarChart3 },
    { id: 'students', label: 'Student Management', icon: Users },
    { id: 'questions', label: 'Question Bank', icon: FileCode },
    { id: 'materials', label: 'Learning Materials', icon: BookOpen },
    { id: 'sessions', label: 'Session History', icon: History },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
  ];

  const filteredStudents = students.filter((s) => {
    if (statusFilter !== 'all' && s.accountStatus !== statusFilter) return false;
    if (
      studentSearch &&
      !s.name.toLowerCase().includes(studentSearch.toLowerCase()) &&
      !s.email.toLowerCase().includes(studentSearch.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const maxWeekly = overview ? Math.max(1, ...overview.weeklyActivity.map((w) => w.count)) : 1;
  const maxError = overview ? Math.max(1, ...overview.errorBreakdown.map((e) => e.count)) : 1;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <aside className="lg:w-64 bg-slate-950 text-slate-200 flex flex-col shrink-0">
        <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-lg font-bold tracking-tight text-white">ThinkCode</span>
            <p className="text-xs text-slate-400 mt-0.5">Administrator Console</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            className="lg:hidden p-2 text-slate-300 hover:text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-blue-700 text-white' : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block mt-auto p-4 border-t border-slate-800 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-white truncate">{user.name}</p>
            <p className="text-slate-400 truncate">Platform Administrator</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 border border-slate-700 rounded-lg hover:bg-slate-900 hover:text-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-950">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
            <p className="text-xs text-slate-500">Human Oversight &amp; Curriculum Control</p>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          {error && (
            <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}
          {bannerMsg && (
            <div role="status" className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
              {bannerMsg}
            </div>
          )}

          {loading ? (
            <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ) : (
            <>
              {section === 'overview' && overview && (
                <div className="space-y-6">
                  {/* KPIs */}
                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                    {[
                      { label: 'Total Students', val: overview.kpis.totalStudents },
                      { label: 'Active Students', val: overview.kpis.activeStudents },
                      { label: 'Coding Questions', val: overview.kpis.totalQuestions },
                      { label: 'Total Sessions', val: overview.kpis.totalSessions },
                      { label: 'Completed', val: overview.kpis.completedSessions },
                      { label: 'Pending / Active', val: overview.kpis.pendingSessions },
                    ].map((k) => (
                      <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
                        <p className="text-xs text-slate-500">{k.label}</p>
                        <p className="text-2xl font-bold text-slate-950 mt-1 tabular-nums">{k.val}</p>
                      </div>
                    ))}
                  </div>

                  {/* Charts */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-950">Weekly Debugging Activity</h2>
                      <svg viewBox="0 0 420 160" className="w-full h-44" role="img" aria-label="Weekly debugging activity chart">
                        {overview.weeklyActivity.map((d, idx) => {
                          const barH = Math.max(4, Math.round((d.count / maxWeekly) * 100));
                          const x = 18 + idx * 56;
                          const y = 125 - barH;
                          return (
                            <g key={d.date}>
                              <rect x={x} y={y} width={34} height={barH} rx={4} fill="#1d4ed8" />
                              <text x={x + 17} y={y - 6} textAnchor="middle" className="fill-slate-700 text-[11px] font-mono">
                                {d.count}
                              </text>
                              <text x={x + 17} y={145} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">
                                {d.date}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-950">Most Common Programming Errors</h2>
                      {overview.errorBreakdown.length === 0 ? (
                        <p className="text-sm text-slate-500">No session error records logged yet.</p>
                      ) : (
                        <div className="space-y-3">
                          {overview.errorBreakdown.map((item) => (
                            <div key={item.category} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="font-medium text-slate-800">{item.category}</span>
                                <span className="font-mono text-slate-600 tabular-nums">{item.count}</span>
                              </div>
                              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-700 rounded-full"
                                  style={{ width: `${Math.round((item.count / maxError) * 100)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="pt-4 border-t border-slate-200">
                        <h3 className="text-xs font-semibold text-slate-700 mb-2">Language Usage</h3>
                        {overview.languageUsage.length === 0 ? (
                          <p className="text-xs text-slate-500">No language activity yet.</p>
                        ) : (
                          <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                            {overview.languageUsage.map((l) => (
                              <span key={l.language} className="font-mono tabular-nums">
                                {l.language}: <strong>{l.count}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Topics Students Struggle With */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Topics &amp; Hint Usage Overview</h2>
                    {overview.struggleTopics.length === 0 ? (
                      <p className="text-sm text-slate-500">No concept performance records logged yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500">
                              <th className="py-2 pr-4">Concept</th>
                              <th className="py-2 pr-4">Observed Pattern</th>
                              <th className="py-2 pr-4 text-right">Attempts</th>
                              <th className="py-2 pr-4 text-right">Hints Used</th>
                              <th className="py-2 text-right">Progress</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {overview.struggleTopics.map((rec) => (
                              <tr key={rec.recordId}>
                                <td className="py-2.5 pr-4 font-semibold text-slate-900">{rec.concept}</td>
                                <td className="py-2.5 pr-4 text-slate-600">{rec.mistakePattern}</td>
                                <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{rec.attemptsCount}</td>
                                <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{rec.hintsUsed}</td>
                                <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-blue-700">
                                  {rec.progress}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {section === 'students' && (
                <div className="space-y-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-4">
                    <input
                      type="search"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search by name or email..."
                      aria-label="Search students"
                      className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg w-full sm:w-72"
                    />
                    <select
                      aria-label="Filter by account status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active Only</option>
                      <option value="inactive">Inactive Only</option>
                    </select>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                    {filteredStudents.length === 0 ? (
                      <div className="p-6 text-sm text-slate-500">No student or instructor accounts match your filter.</div>
                    ) : (
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                            <th className="py-3 px-4">Learner</th>
                            <th className="py-3 px-4">Role</th>
                            <th className="py-3 px-4">Active Level</th>
                            <th className="py-3 px-4 text-right">Accuracy · Hints · Time</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredStudents.map((s) => (
                            <tr key={s.userId}>
                              <td className="py-3 px-4">
                                <p className="font-semibold text-slate-900">{s.name}</p>
                                <p className="text-xs text-slate-500">{s.email}</p>
                              </td>
                              <td className="py-3 px-4">
                                <select
                                  aria-label={`Role for ${s.name}`}
                                  value={s.role}
                                  onChange={(e) =>
                                    handleChangeUserRole(s, e.target.value as 'student' | 'instructor')
                                  }
                                  className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                >
                                  <option value="student">Student</option>
                                  <option value="instructor">Instructor</option>
                                </select>
                              </td>
                              <td className="py-3 px-4">
                                <select
                                  aria-label={`Difficulty level for ${s.name}`}
                                  value={s.programmingLevel}
                                  onChange={(e) => handleChangeProgrammingLevel(s, e.target.value as SkillLevel)}
                                  className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                >
                                  {DIFFICULTY_LEVELS.map((lvl) => (
                                    <option key={lvl} value={lvl}>
                                      {lvl}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                                {s.accuracyPercent ?? 0}% · H{s.totalHintsUsed ?? 0} ·{' '}
                                {s.avgCompletionTimeSec ? `${s.avgCompletionTimeSec}s` : '—'}
                              </td>
                              <td className="py-3 px-4 text-xs font-semibold">
                                <span className={s.accountStatus === 'active' ? 'text-emerald-700' : 'text-red-700'}>
                                  {s.accountStatus}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAssigningUserId(assigningUserId === s.userId ? null : s.userId)
                                    }
                                    className="px-2.5 py-1 text-xs font-medium text-blue-700 border border-blue-200 bg-blue-50 rounded hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                                  >
                                    Assign ({(s.assignedQuestionIds ?? []).length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleAccountStatus(s)}
                                    className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                                  >
                                    {s.accountStatus === 'active' ? 'Deactivate' : 'Activate'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Admin Manual Question Assignment Drawer */}
                  {assigningUserId && (() => {
                    const target = students.find((st) => st.userId === assigningUserId);
                    if (!target) return null;
                    return (
                      <div className="bg-white border border-blue-200 rounded-xl p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-sm font-bold text-slate-950">
                              Assign Practice Questions to {target.name}
                            </h3>
                            <p className="text-xs text-slate-500">
                              Assigned problems become immediately accessible to the student regardless of level locks.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAssigningUserId(null)}
                            className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                          >
                            Done
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                          {questions.map((q) => {
                            const checked = (target.assignedQuestionIds ?? []).includes(q.questionId);
                            return (
                              <label
                                key={q.questionId}
                                className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 cursor-pointer ${
                                  checked ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleAssignedQuestion(target, q.questionId)}
                                  className="mt-0.5"
                                />
                                <span>
                                  <strong className="text-slate-900 block">{q.title}</strong>
                                  <span className="text-slate-500">
                                    {q.difficulty} · {q.topic}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {section === 'questions' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={handleSaveQuestion}
                    className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
                  >
                    <h2 className="text-base font-bold text-slate-950">
                      {editingQuestionId ? 'Edit Coding Question' : 'Add Coding Question'}
                    </h2>
                    <div>
                      <label htmlFor="aq-title" className="block text-xs font-semibold text-slate-700 mb-1">
                        Title
                      </label>
                      <input
                        id="aq-title"
                        required
                        value={qTitle}
                        onChange={(e) => setQTitle(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="aq-lang" className="block text-xs font-semibold text-slate-700 mb-1">
                          Language
                        </label>
                        <select
                          id="aq-lang"
                          value={qLang}
                          onChange={(e) => setQLang(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="Python">Python</option>
                          <option value="Java">Java</option>
                          <option value="C">C</option>
                          <option value="C++">C++</option>
                          <option value="JavaScript">JavaScript</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="aq-diff" className="block text-xs font-semibold text-slate-700 mb-1">
                          Difficulty
                        </label>
                        <select
                          id="aq-diff"
                          value={qDiff}
                          onChange={(e) => setQDiff(e.target.value as SkillLevel)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {DIFFICULTY_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="aq-order" className="block text-xs font-semibold text-slate-700 mb-1">
                          Order #
                        </label>
                        <input
                          id="aq-order"
                          type="number"
                          min={1}
                          value={qOrder}
                          onChange={(e) => setQOrder(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="aq-topic" className="block text-xs font-semibold text-slate-700 mb-1">
                          Topic
                        </label>
                        <input
                          id="aq-topic"
                          required
                          value={qTopic}
                          onChange={(e) => setQTopic(e.target.value)}
                          placeholder="e.g., Simple Loops"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label htmlFor="aq-sample-in" className="block text-xs font-semibold text-slate-700 mb-1">
                          Sample Input
                        </label>
                        <input
                          id="aq-sample-in"
                          value={qSampleInput}
                          onChange={(e) => setQSampleInput(e.target.value)}
                          placeholder="e.g., a = 5, b = 3"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="aq-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                        Description &amp; Expected Behaviour
                      </label>
                      <textarea
                        id="aq-desc"
                        rows={2}
                        required
                        value={qDesc}
                        onChange={(e) => setQDesc(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="aq-starter" className="block text-xs font-semibold text-slate-700 mb-1">
                        Starter / Buggy Code
                      </label>
                      <textarea
                        id="aq-starter"
                        rows={4}
                        value={qStarter}
                        onChange={(e) => setQStarter(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="aq-out" className="block text-xs font-semibold text-slate-700 mb-1">
                          Expected Output
                        </label>
                        <input
                          id="aq-out"
                          value={qExpectedOut}
                          onChange={(e) => setQExpectedOut(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label htmlFor="aq-assert" className="block text-xs font-semibold text-slate-700 mb-1">
                          Python Assert Test (Optional)
                        </label>
                        <input
                          id="aq-assert"
                          value={qAssertionCode}
                          onChange={(e) => setQAssertionCode(e.target.value)}
                          placeholder="assert solve(5) == 15"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        {editingQuestionId ? 'Update Question' : 'Add Question'}
                      </button>
                      {editingQuestionId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQuestionId(null);
                            setQTitle('');
                            setQDesc('');
                            setQTopic('');
                            setQOrder(1);
                            setQSampleInput('');
                            setQStarter('');
                            setQExpectedOut('');
                            setQAssertionCode('');
                          }}
                          className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="lg:col-span-7 space-y-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-slate-700">
                        Curriculum Bank ({questions.length} questions)
                      </span>
                      <select
                        aria-label="Filter question bank by difficulty"
                        value={questionFilterDiff}
                        onChange={(e) => setQuestionFilterDiff(e.target.value)}
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="All">All Difficulties</option>
                        {DIFFICULTY_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                    {questions
                      .filter((q) => questionFilterDiff === 'All' || q.difficulty === questionFilterDiff)
                      .map((q) => (
                        <div
                          key={q.questionId}
                          className="bg-white border border-slate-200 rounded-xl p-4 flex items-start justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <p className="text-sm font-bold text-slate-950">
                              <span className="font-mono text-xs text-slate-400 mr-1.5 tabular-nums">
                                #{q.orderIndex ?? 1}
                              </span>
                              {q.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {q.difficulty} · {q.programmingLanguage} · {q.topic} · {q.testCases.length} test(s)
                            </p>
                            <p className="text-xs text-slate-600">{q.description}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditQuestion(q)}
                              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${q.title}`}
                              onClick={() => handleDeleteQuestion(q.questionId)}
                              className="p-1.5 text-red-600 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {section === 'materials' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={handleCreateMaterial}
                    className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
                  >
                    <h2 className="text-base font-bold text-slate-950">Publish Learning Material</h2>
                    <div>
                      <label htmlFor="am-title" className="block text-xs font-semibold text-slate-700 mb-1">
                        Title
                      </label>
                      <input
                        id="am-title"
                        required
                        value={mTitle}
                        onChange={(e) => setMTitle(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="am-type" className="block text-xs font-semibold text-slate-700 mb-1">
                          Type
                        </label>
                        <select
                          id="am-type"
                          value={mType}
                          onChange={(e) => setMType(e.target.value as MaterialType)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="notes">Notes</option>
                          <option value="tutorial">Tutorial</option>
                          <option value="example">Example</option>
                          <option value="pdf">PDF Document</option>
                          <option value="exercise">Practice Exercise</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="am-lang" className="block text-xs font-semibold text-slate-700 mb-1">
                          Language
                        </label>
                        <select
                          id="am-lang"
                          value={mLang}
                          onChange={(e) => setMLang(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="Python">Python</option>
                          <option value="Java">Java</option>
                          <option value="C">C</option>
                          <option value="C++">C++</option>
                          <option value="JavaScript">JavaScript</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="am-topic" className="block text-xs font-semibold text-slate-700 mb-1">
                        Topic
                      </label>
                      <input
                        id="am-topic"
                        required
                        value={mTopic}
                        onChange={(e) => setMTopic(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="am-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                        Summary
                      </label>
                      <textarea
                        id="am-desc"
                        rows={2}
                        required
                        value={mDesc}
                        onChange={(e) => setMDesc(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="am-body" className="block text-xs font-semibold text-slate-700 mb-1">
                        Study Notes / Example Content
                      </label>
                      <textarea
                        id="am-body"
                        rows={3}
                        value={mBody}
                        onChange={(e) => setMBody(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="am-url" className="block text-xs font-semibold text-slate-700 mb-1">
                        PDF / Reference URL (Optional)
                      </label>
                      <input
                        id="am-url"
                        type="url"
                        value={mUrl}
                        onChange={(e) => setMUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                    >
                      Publish Material
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-3">
                    {materials.map((m) => (
                      <div key={m.materialId} className="bg-white border border-slate-200 rounded-xl p-4 flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-slate-950">{m.title}</p>
                          <p className="text-xs text-slate-500">
                            {m.materialType} · {m.programmingLanguage} · {m.topic}
                          </p>
                          <p className="text-xs text-slate-600">{m.description}</p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete ${m.title}`}
                          onClick={() => handleDeleteMaterial(m.materialId)}
                          className="p-1.5 text-red-600 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {section === 'sessions' && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  {sessions.length === 0 ? (
                    <div className="p-6 text-sm text-slate-500">No debugging sessions logged yet.</div>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                          <th className="py-3 px-4">Student</th>
                          <th className="py-3 px-4">Session</th>
                          <th className="py-3 px-4">Category</th>
                          <th className="py-3 px-4 text-right">Hints</th>
                          <th className="py-3 px-4 text-right">Attempts</th>
                          <th className="py-3 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sessions.map((s) => (
                          <tr key={s.sessionId}>
                            <td className="py-3 px-4 font-medium text-slate-900">{s.learnerName}</td>
                            <td className="py-3 px-4 text-slate-700">{s.title}</td>
                            <td className="py-3 px-4 text-slate-600">{s.diagnosis?.issueCategory ?? 'N/A'}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">L{s.currentHintLevel}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{s.attemptCount}</td>
                            <td className="py-3 px-4 text-xs font-semibold">
                              <span className={s.status === 'completed' ? 'text-emerald-700' : 'text-blue-700'}>
                                {s.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {section === 'settings' && settings && (
                <div className="max-w-xl bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <h2 className="text-base font-bold text-slate-950">Platform Governance &amp; Tutor Rules</h2>

                  <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-200">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Strict No-Answer Mode</p>
                      <p className="text-xs text-slate-500">
                        Prevents the AI tutor from revealing complete corrected code solutions.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateSettings({ strictNoAnswerMode: !settings.strictNoAnswerMode })}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        settings.strictNoAnswerMode
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {settings.strictNoAnswerMode ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-200">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Isolated Python Sandbox Execution</p>
                      <p className="text-xs text-slate-500">
                        Executes safe Python code in an isolated subprocess with CPU and memory limits.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSettings({ sandboxExecutionEnabled: !settings.sandboxExecutionEnabled })
                      }
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        settings.sandboxExecutionEnabled
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {settings.sandboxExecutionEnabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Maximum Hint Depth</p>
                      <p className="text-xs text-slate-500">Caps how far progressive hints can escalate.</p>
                    </div>
                    <select
                      aria-label="Maximum hint level"
                      value={settings.maxHintLevel}
                      onChange={(e) =>
                        handleUpdateSettings({ maxHintLevel: Number(e.target.value) as 1 | 2 | 3 | 4 })
                      }
                      className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value={2}>Level 2 (Concept)</option>
                      <option value={3}>Level 3 (Targeted Direction)</option>
                      <option value={4}>Level 4 (Worked Micro-example)</option>
                    </select>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
