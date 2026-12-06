import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  History,
  LayoutDashboard,
  LogOut,
  TrendingUp,
  Unlock,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  DIFFICULTY_LEVELS,
  type DebuggingSession,
  type Diagnosis,
  type LearningMaterial,
  type LearningRecord,
  type LevelProgressSummary,
  type PublicUser,
  type Question,
  type SkillLevel,
} from '../shared/types';
import DebuggingWorkspace, { type WorkspaceQuestion } from './DebuggingWorkspace';

type StudentSection =
  | 'overview'
  | 'debug'
  | 'problems'
  | 'materials'
  | 'progress'
  | 'history'
  | 'profile';

interface StudentDashboardProps {
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onLogout: () => void;
}

interface DashboardResponse {
  stats: {
    totalSessions: number;
    completedExercises: number;
    resolvedAttempts: number;
    accuracyPercent: number;
    totalHintsUsed: number;
    currentLevel: SkillLevel;
    highestUnlockedLevel: SkillLevel;
    overallProgress: number;
    masteredConcepts: string[];
    inProgressConcepts: string[];
  };
  levelProgression: {
    levels: LevelProgressSummary[];
    unlockedLevels: SkillLevel[];
    highestUnlockedLevel: SkillLevel;
    recommendedLevel: SkillLevel;
    completedQuestionIds: string[];
    struggling: boolean;
  };
  assignedQuestions: WorkspaceQuestion[];
  recentSessions: DebuggingSession[];
  learningRecords: LearningRecord[];
  frequentMistakes: { category: string; count: number }[];
  recommendedExercise: WorkspaceQuestion | null;
  recommendedList: WorkspaceQuestion[];
}

export default function StudentDashboard({ user, onUserUpdated, onLogout }: StudentDashboardProps) {
  const [section, setSection] = useState<StudentSection>('overview');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [questions, setQuestions] = useState<WorkspaceQuestion[]>([]);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [sessions, setSessions] = useState<(DebuggingSession & { diagnosis: Diagnosis | null })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [diffFilter, setDiffFilter] = useState<string>('All');
  const [topicFilter, setTopicFilter] = useState<string>('All');

  // Workspace launch state
  const [workspaceQuestion, setWorkspaceQuestion] = useState<Question | null>(null);
  const [resumeSessionId, setResumeSessionId] = useState<string | null>(null);

  // Profile form
  const [profileName, setProfileName] = useState(user.name);
  const [profileLevel, setProfileLevel] = useState<SkillLevel>(user.programmingLevel);
  const [profileLang, setProfileLang] = useState(user.preferredLanguages[0] ?? 'Python');
  const [profileSaved, setProfileSaved] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [dashRes, qRes, mRes, sRes] = await Promise.all([
        apiFetch<DashboardResponse>('/api/student/dashboard'),
        apiFetch<{ questions: WorkspaceQuestion[] }>('/api/questions'),
        apiFetch<{ materials: LearningMaterial[] }>('/api/materials'),
        apiFetch<{ sessions: (DebuggingSession & { diagnosis: Diagnosis | null })[] }>('/api/sessions'),
      ]);
      setDashboard(dashRes);
      setQuestions(qRes.questions);
      setMaterials(mRes.materials);
      setSessions(sRes.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openProblemInWorkspace = (q: WorkspaceQuestion) => {
    setResumeSessionId(null);
    setWorkspaceQuestion(q);
    setSection('debug');
  };

  const openSessionInWorkspace = (sessionId: string) => {
    setWorkspaceQuestion(null);
    setResumeSessionId(sessionId);
    setSection('debug');
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSaved(null);
    try {
      const res = await apiFetch<{ user: PublicUser }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: profileName,
          programmingLevel: profileLevel,
          preferredLanguages: [profileLang],
        }),
      });
      onUserUpdated(res.user);
      setProfileSaved('Profile preferences updated.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    }
  };

  const navItems: { id: StudentSection; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'debug', label: 'Start Debugging', icon: Code2 },
    { id: 'problems', label: 'Practice Problems', icon: Compass },
    { id: 'materials', label: 'Learning Materials', icon: BookOpen },
    { id: 'progress', label: 'My Progress', icon: TrendingUp },
    { id: 'history', label: 'Session History', icon: History },
    { id: 'profile', label: 'My Profile', icon: UserIcon },
  ];

  const filteredQuestions = questions.filter((q) => {
    if (diffFilter !== 'All' && q.difficulty !== diffFilter) return false;
    if (topicFilter !== 'All' && q.topic !== topicFilter) return false;
    return true;
  });
  const uniqueTopics = Array.from(new Set(questions.map((q) => q.topic)));

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-slate-950 text-slate-200 flex flex-col shrink-0">
        <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-lg font-bold tracking-tight text-white">ThinkCode</span>
            <p className="text-xs text-slate-400 mt-0.5">Student Workspace</p>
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

        <nav aria-label="Student portal navigation" className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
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
            <p className="text-slate-400 truncate">
              {user.programmingLevel} · {user.preferredLanguages[0] ?? 'Python'}
            </p>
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

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-950">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
            <p className="text-xs text-slate-500">
              Welcome back, {user.name} · Level: {user.programmingLevel}
            </p>
          </div>

          {section !== 'debug' && (
            <button
              type="button"
              onClick={() => {
                setResumeSessionId(null);
                setWorkspaceQuestion(null);
                setSection('debug');
              }}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Open Debugging Workspace
            </button>
          )}
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          {error && (
            <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {section === 'overview' && dashboard && (
                <div className="space-y-6">
                  {/* 4 KPI Summary Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs text-slate-500">Total Debugging Sessions</p>
                      <p className="text-2xl font-bold text-slate-950 mt-1 tabular-nums">
                        {dashboard.stats.totalSessions}
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs text-slate-500">Completed Exercises</p>
                      <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                        {dashboard.stats.completedExercises}
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs text-slate-500">Fix Accuracy Rate</p>
                      <p className="text-2xl font-bold text-slate-950 mt-1 tabular-nums">
                        {dashboard.stats.accuracyPercent}%
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs text-slate-500">Active Difficulty Path</p>
                      <p className="text-2xl font-bold text-blue-700 mt-1">
                        {dashboard.stats.currentLevel}
                      </p>
                    </div>
                  </div>

                  {/* Struggle Reinforcement Banner */}
                  {dashboard.levelProgression.struggling && dashboard.recommendedExercise && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-amber-900">
                          Recommended Reinforcement · {dashboard.levelProgression.recommendedLevel} Level
                        </p>
                        <p className="text-sm text-amber-800 mt-0.5">
                          Extra practice in <strong>{dashboard.recommendedExercise.title}</strong> will strengthen fundamentals before moving up.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openProblemInWorkspace(dashboard.recommendedExercise!)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 cursor-pointer whitespace-nowrap"
                      >
                        Practice Reinforcement
                      </button>
                    </div>
                  )}

                  {/* 4-Level Progressive Difficulty Roadmap (All 4 Unlocked) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-slate-950">Progressive Coding Difficulty Path</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          All four difficulty levels are open. Start at Beginner and move gradually through Medium, Advanced, and Extreme.
                        </p>
                      </div>
                      <span className="text-xs font-mono text-blue-700 font-semibold tabular-nums">
                        All 4 levels unlocked
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                      {dashboard.levelProgression.levels.map((lvl) => (
                        <div
                          key={lvl.level}
                          className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-950">{lvl.level}</span>
                            {lvl.completed ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Completed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                                Unlocked
                              </span>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                              <span>
                                {lvl.completedQuestions} / {lvl.totalQuestions} exercises
                              </span>
                              <span className="font-mono font-semibold text-slate-900">{lvl.progressPercent}%</span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  lvl.completed ? 'bg-emerald-600' : 'bg-blue-700'
                                }`}
                                style={{ width: `${lvl.progressPercent}%` }}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
                            <div>
                              <p>Accuracy</p>
                              <p className="font-mono font-semibold text-slate-800">{lvl.accuracyPercent}%</p>
                            </div>
                            <div>
                              <p>Hints</p>
                              <p className="font-mono font-semibold text-slate-800">{lvl.hintsUsed}</p>
                            </div>
                            <div>
                              <p>Avg Time</p>
                              <p className="font-mono font-semibold text-slate-800">
                                {lvl.avgCompletionTimeSec > 0 ? `${lvl.avgCompletionTimeSec}s` : '—'}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Admin-Assigned Challenges (if any) */}
                  {dashboard.assignedQuestions.length > 0 && (
                    <div className="bg-white border border-blue-200 rounded-xl p-5 space-y-3">
                      <h2 className="text-sm font-bold text-slate-950">Assigned by Administrator</h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {dashboard.assignedQuestions.map((q) => (
                          <div
                            key={q.questionId}
                            className="p-3.5 rounded-lg border border-slate-200 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">{q.title}</p>
                              <p className="text-xs text-slate-500">
                                {q.difficulty} · {q.topic}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => openProblemInWorkspace(q)}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer shrink-0"
                            >
                              Debug
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recommended + Mistakes Split */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-slate-950">
                          Next Recommended Problems ({dashboard.levelProgression.recommendedLevel})
                        </h2>
                        <button
                          type="button"
                          onClick={() => setSection('problems')}
                          className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          View all
                        </button>
                      </div>

                      {dashboard.recommendedList.length === 0 ? (
                        <p className="text-sm text-slate-500">
                          You have completed all unlocked practice exercises!
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-200">
                          {dashboard.recommendedList.map((q) => (
                            <div key={q.questionId} className="py-3.5 flex items-center justify-between gap-4">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 truncate">{q.title}</p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {q.programmingLanguage} · {q.topic} · {q.difficulty}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => openProblemInWorkspace(q)}
                                className="px-3 py-1.5 text-xs font-semibold text-blue-700 border border-blue-200 bg-blue-50 rounded-lg hover:bg-blue-100 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Debug
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-950">Frequently Encountered Mistakes</h2>
                      {dashboard.frequentMistakes.length === 0 ? (
                        <div className="py-6 text-sm text-slate-500 space-y-2">
                          <p>No recorded mistakes yet. Start a debugging session to identify your patterns.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {dashboard.frequentMistakes.map((m) => (
                            <div key={m.category} className="flex items-center justify-between text-sm">
                              <span className="text-slate-700">{m.category}</span>
                              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                {m.count} session{m.count === 1 ? '' : 's'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="pt-4 border-t border-slate-200">
                        <h3 className="text-sm font-semibold text-slate-900 mb-2">Recent Coding Activity</h3>
                        {dashboard.recentSessions.length === 0 ? (
                          <p className="text-xs text-slate-500">No sessions started yet.</p>
                        ) : (
                          <div className="space-y-2">
                            {dashboard.recentSessions.slice(0, 3).map((s) => (
                              <button
                                key={s.sessionId}
                                type="button"
                                onClick={() => openSessionInWorkspace(s.sessionId)}
                                className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="text-xs font-medium text-slate-800 truncate">{s.title}</span>
                                <span className="text-xs font-mono text-slate-500 shrink-0">{s.status}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {section === 'debug' && (
                <DebuggingWorkspace
                  user={user}
                  questions={questions}
                  unlockedLevels={dashboard?.levelProgression.unlockedLevels ?? user.unlockedLevels}
                  initialQuestion={workspaceQuestion}
                  resumeSessionId={resumeSessionId}
                  onSessionUpdated={loadData}
                  onStartRecommendedQuestion={(q) => openProblemInWorkspace(q)}
                />
              )}

              {section === 'problems' && (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                      <label htmlFor="prob-diff" className="text-xs font-semibold text-slate-600">
                        Difficulty
                      </label>
                      <select
                        id="prob-diff"
                        value={diffFilter}
                        onChange={(e) => setDiffFilter(e.target.value)}
                        className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="All">All Levels (Ordered)</option>
                        {DIFFICULTY_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <label htmlFor="prob-topic" className="text-xs font-semibold text-slate-600">
                        Topic
                      </label>
                      <select
                        id="prob-topic"
                        value={topicFilter}
                        onChange={(e) => setTopicFilter(e.target.value)}
                        className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="All">All Topics</option>
                        {uniqueTopics.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Ordered Tier Grouping (Beginner -> Medium -> Advanced -> Extreme, all unlocked) */}
                  {DIFFICULTY_LEVELS.filter((lvl) => diffFilter === 'All' || diffFilter === lvl).map((lvl) => {
                    const tierQuestions = filteredQuestions.filter((q) => q.difficulty === lvl);
                    if (tierQuestions.length === 0) return null;
                    const tierMeta = dashboard?.levelProgression.levels.find((l) => l.level === lvl);

                    return (
                      <section key={lvl} className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                          <div className="flex items-center gap-2">
                            <Unlock className="w-4 h-4 text-blue-700" aria-hidden="true" />
                            <h2 className="text-base font-bold text-slate-950">{lvl} Level</h2>
                            {tierMeta && (
                              <span className="text-xs font-mono text-slate-500 tabular-nums">
                                · {tierMeta.completedQuestions}/{tierMeta.totalQuestions} completed ({tierMeta.progressPercent}%)
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-medium text-emerald-700">Unlocked</span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {tierQuestions.map((q) => (
                            <div
                              key={q.questionId}
                              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                            >
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between text-xs text-slate-500">
                                  <span>
                                    {q.programmingLanguage} · {q.topic}
                                    {q.assigned ? ' · Assigned' : ''}
                                  </span>
                                  <span
                                    className={`font-semibold ${
                                      q.completed ? 'text-emerald-700' : 'text-blue-700'
                                    }`}
                                  >
                                    {q.completed ? 'Completed' : q.difficulty}
                                  </span>
                                </div>
                                <h3 className="text-base font-bold text-slate-950">{q.title}</h3>
                                <p className="text-sm text-slate-600 leading-relaxed">{q.description}</p>
                                {(q.sampleInput || q.expectedOutput) && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                                    <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                                      <span className="font-semibold text-slate-500 block">Sample Input</span>
                                      <span className="font-mono text-slate-900">{q.sampleInput || 'None'}</span>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                                      <span className="font-semibold text-slate-500 block">Expected Output</span>
                                      <span className="font-mono text-slate-900 whitespace-pre-wrap">{q.expectedOutput}</span>
                                    </div>
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => openProblemInWorkspace(q)}
                                className="self-start px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                              >
                                {q.completed ? 'Practice Again' : 'Debug in Workspace'}
                              </button>
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}

              {section === 'materials' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {materials.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                      No learning materials published yet.
                    </div>
                  ) : (
                    materials.map((m) => (
                      <article key={m.materialId} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>
                            {m.programmingLanguage} · {m.topic}
                          </span>
                          <span className="uppercase font-mono">{m.materialType}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-950">{m.title}</h3>
                        <p className="text-sm text-slate-600">{m.description}</p>
                        {m.contentBody && (
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                            {m.contentBody}
                          </div>
                        )}
                        {m.fileURL && (
                          <a
                            href={m.fileURL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block text-xs font-semibold text-blue-700 hover:underline"
                          >
                            Open Resource Link
                          </a>
                        )}
                      </article>
                    ))
                  )}
                </div>
              )}

              {section === 'progress' && dashboard && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div>
                    <h2 className="text-base font-bold text-slate-950">Concept Mastery &amp; Evidence</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Concepts are marked Verified only after at least 2 independently resolved debugging attempts.
                    </p>
                  </div>

                  {dashboard.learningRecords.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Complete a debugging session to start building your concept record.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500">
                            <th className="py-2.5 pr-4">Concept</th>
                            <th className="py-2.5 pr-4">Common Pattern</th>
                            <th className="py-2.5 pr-4 text-right">Attempts</th>
                            <th className="py-2.5 pr-4 text-right">Hints</th>
                            <th className="py-2.5 pr-4 text-right">Progress</th>
                            <th className="py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dashboard.learningRecords.map((rec) => (
                            <tr key={rec.recordId}>
                              <td className="py-3 pr-4 font-semibold text-slate-900">{rec.concept}</td>
                              <td className="py-3 pr-4 text-slate-600">{rec.mistakePattern}</td>
                              <td className="py-3 pr-4 text-right font-mono tabular-nums">{rec.attemptsCount}</td>
                              <td className="py-3 pr-4 text-right font-mono tabular-nums">{rec.hintsUsed}</td>
                              <td className="py-3 pr-4 text-right font-mono tabular-nums">{rec.progress}%</td>
                              <td className="py-3 text-xs font-semibold">
                                {rec.evidenceCount >= 2 && rec.mastered ? (
                                  <span className="text-emerald-700">Verified</span>
                                ) : (
                                  <span className="text-blue-700">Practicing ({rec.evidenceCount}/2 checks)</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {section === 'history' && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {sessions.length === 0 ? (
                    <div className="p-6 text-sm text-slate-500">No debugging sessions recorded yet.</div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {sessions.map((s) => (
                        <div key={s.sessionId} className="p-4 flex flex-wrap items-center justify-between gap-4">
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-slate-950">{s.title}</p>
                            <p className="text-xs text-slate-500">
                              {s.language} · {s.diagnosis?.issueCategory ?? 'Pending'} · Hint L{s.currentHintLevel} ·{' '}
                              {new Date(s.startedAt).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span
                              className={`text-xs font-semibold ${
                                s.status === 'completed' ? 'text-emerald-700' : 'text-blue-700'
                              }`}
                            >
                              {s.status === 'completed' ? 'Completed' : 'In Progress'}
                            </span>
                            <button
                              type="button"
                              onClick={() => openSessionInWorkspace(s.sessionId)}
                              className="px-3 py-1.5 text-xs font-semibold text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                            >
                              {s.status === 'completed' ? 'View Summary' : 'Resume Session'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {section === 'profile' && (
                <div className="max-w-xl bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <h2 className="text-base font-bold text-slate-950">Learner Profile Settings</h2>
                  {profileSaved && (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                      {profileSaved}
                    </div>
                  )}
                  <form onSubmit={handleProfileSave} className="space-y-4">
                    <div>
                      <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1">
                        Full Name
                      </label>
                      <input
                        id="prof-name"
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-level" className="block text-xs font-semibold text-slate-700 mb-1">
                        Preferred Difficulty Level
                      </label>
                      <select
                        id="prof-level"
                        value={profileLevel}
                        onChange={(e) => setProfileLevel(e.target.value as SkillLevel)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {DIFFICULTY_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-500 mt-1">
                        All four tiers are unlocked: Beginner · Medium · Advanced · Extreme.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="prof-lang" className="block text-xs font-semibold text-slate-700 mb-1">
                        Preferred Language
                      </label>
                      <select
                        id="prof-lang"
                        value={profileLang}
                        onChange={(e) => setProfileLang(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Python">Python</option>
                        <option value="Java">Java</option>
                        <option value="C">C</option>
                        <option value="C++">C++</option>
                        <option value="JavaScript">JavaScript</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                    >
                      Save Preferences
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
