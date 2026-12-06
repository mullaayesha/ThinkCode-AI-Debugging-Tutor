import { useEffect, useState } from 'react';
import { BookOpen, LogOut, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { DebuggingSession, LearningMaterial, PublicUser } from '../shared/types';

interface InstructorDashboardProps {
  user: PublicUser;
  onLogout: () => void;
}

interface InstructorOverview {
  students: (PublicUser & { sessionCount: number; completedCount: number; avgProgress: number })[];
  commonMistakes: { category: string; count: number }[];
  materials: LearningMaterial[];
  recentSessions: DebuggingSession[];
}

export default function InstructorDashboard({ user, onLogout }: InstructorDashboardProps) {
  const [data, setData] = useState<InstructorOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<InstructorOverview>('/api/instructor/overview')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load instructor overview.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-slate-950 text-white px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <span className="text-lg font-bold tracking-tight">ThinkCode</span>
          <p className="text-xs text-slate-400">Instructor Portal · {user.name}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 border border-slate-700 rounded-lg hover:bg-slate-900 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          Sign Out
        </button>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-6">
        {error && (
          <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <h1 className="text-base font-bold text-slate-950">Assigned Students &amp; Progress</h1>
              </div>

              {data.students.length === 0 ? (
                <p className="text-sm text-slate-500">No students assigned yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500">
                        <th className="py-2 pr-4">Student</th>
                        <th className="py-2 pr-4">Level</th>
                        <th className="py-2 pr-4 text-right">Sessions</th>
                        <th className="py-2 pr-4 text-right">Completed</th>
                        <th className="py-2 text-right">Progress</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.students.map((s) => (
                        <tr key={s.userId}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-slate-900">{s.name}</p>
                            <p className="text-xs text-slate-500">{s.email}</p>
                          </td>
                          <td className="py-3 pr-4 text-slate-600">{s.programmingLevel}</td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">{s.sessionCount}</td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">{s.completedCount}</td>
                          <td className="py-3 text-right font-mono tabular-nums font-semibold text-blue-700">
                            {s.avgProgress}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-950">Common Cohort Mistakes</h2>
                {data.commonMistakes.length === 0 ? (
                  <p className="text-xs text-slate-500">No recurring errors recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.commonMistakes.map((m) => (
                      <div key={m.category} className="flex justify-between text-sm">
                        <span className="text-slate-700">{m.category}</span>
                        <span className="font-mono font-semibold tabular-nums">{m.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-700" aria-hidden="true" />
                  <h2 className="text-base font-bold text-slate-950">Assigned Materials</h2>
                </div>
                <div className="space-y-2.5">
                  {data.materials.map((m) => (
                    <div key={m.materialId} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <p className="font-semibold text-slate-900">{m.title}</p>
                      <p className="text-slate-500 mt-0.5">
                        {m.programmingLanguage} · {m.topic}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
