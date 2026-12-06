import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Eraser,
  HelpCircle,
  History,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { HINT_LEVEL_LABELS } from '../shared/tutorRules';
import {
  DIFFICULTY_LEVELS,
  type AgentWorkflowStep,
  type Attempt,
  type DebuggingSession,
  type Diagnosis,
  type DialogueTurn,
  type HintLevel,
  type PublicUser,
  type Question,
  type SandboxResult,
  type SessionSummary,
  type SkillLevel,
} from '../shared/types';
import MonacoCodeEditor from './MonacoCodeEditor';

export type WorkspaceQuestion = Question & {
  locked?: boolean;
  lockedReason?: string;
  completed?: boolean;
  assigned?: boolean;
};

interface DebuggingWorkspaceProps {
  user: PublicUser;
  questions: WorkspaceQuestion[];
  unlockedLevels?: SkillLevel[];
  initialQuestion?: WorkspaceQuestion | null;
  resumeSessionId?: string | null;
  onSessionUpdated?: () => void;
  onStartRecommendedQuestion?: (question: WorkspaceQuestion) => void;
}

const SUPPORTED_LANGUAGES = ['Python', 'Java', 'C', 'C++', 'JavaScript'] as const;

const DEMO_SCENARIO_CODE = `a = 5
b = 3
total = a - b
print(total)`;

function detectLanguageFromFilename(filename: string): string | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.py')) return 'Python';
  if (lower.endsWith('.java')) return 'Java';
  if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.cxx') || lower.endsWith('.hpp')) return 'C++';
  if (lower.endsWith('.c') || lower.endsWith('.h')) return 'C';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'JavaScript';
  return null;
}

export default function DebuggingWorkspace({
  user,
  questions,
  initialQuestion,
  resumeSessionId,
  onSessionUpdated,
  onStartRecommendedQuestion,
}: DebuggingWorkspaceProps) {
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(initialQuestion?.questionId ?? '');
  const [language, setLanguage] = useState<string>(initialQuestion?.programmingLanguage ?? 'Python');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>(initialQuestion?.difficulty ?? user.programmingLevel ?? 'Beginner');
  const [code, setCode] = useState<string>(initialQuestion?.starterCode ?? DEMO_SCENARIO_CODE);
  const [lastSubmittedCode, setLastSubmittedCode] = useState<string>(initialQuestion?.starterCode ?? DEMO_SCENARIO_CODE);
  const [errorText, setErrorText] = useState<string>(
    initialQuestion?.defaultErrorText ?? 'Output is 2 instead of 8.'
  );
  const [problemContext, setProblemContext] = useState<string>(
    initialQuestion?.expectedBehavior ?? 'Add a and b and print 8.'
  );

  // Active session state
  const [session, setSession] = useState<DebuggingSession | null>(null);
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null);
  const [turns, setTurns] = useState<DialogueTurn[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [sandboxResult, setSandboxResult] = useState<SandboxResult | null>(null);
  const [workflow, setWorkflow] = useState<AgentWorkflowStep[]>([]);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [recommendedFollowUp, setRecommendedFollowUp] = useState<Question | null>(null);

  // Interactive states
  const [studentInput, setStudentInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sandboxLoading, setSandboxLoading] = useState(false);
  const [turnLoading, setTurnLoading] = useState(false);
  const [reviseLoading, setReviseLoading] = useState(false);
  const [completeLoading, setCompleteLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load initialQuestion when prop changes
  useEffect(() => {
    if (initialQuestion) {
      resetWorkspaceForQuestion(initialQuestion);
    }
  }, [initialQuestion?.questionId]);

  // Resume session when resumeSessionId changes
  useEffect(() => {
    if (!resumeSessionId) return;
    setWorkspaceError(null);
    apiFetch<{
      session: DebuggingSession;
      diagnosis: Diagnosis | null;
      turns: DialogueTurn[];
      attempts: Attempt[];
      question: Question | null;
    }>(`/api/sessions/${resumeSessionId}`)
      .then((res) => {
        setSession(res.session);
        setDiagnosis(res.diagnosis);
        setTurns(res.turns);
        setAttempts(res.attempts);
        setCode(res.session.codeSnapshot);
        setLastSubmittedCode(res.session.codeSnapshot);
        setLanguage(res.session.language);
        setSkillLevel(res.session.skillLevel);
        setErrorText(res.session.errorText);
        setProblemContext(res.session.problemContext);
        setSelectedQuestionId(res.session.questionId ?? '');
        setSummary(res.session.summary ?? null);
        setSandboxResult(null);
        setWorkflow([]);
        if (res.session.summary?.recommendedQuestionId) {
          const found = questions.find((q) => q.questionId === res.session.summary?.recommendedQuestionId) ?? null;
          setRecommendedFollowUp(found);
        } else {
          setRecommendedFollowUp(null);
        }
      })
      .catch((err) => {
        setWorkspaceError(err instanceof Error ? err.message : 'Failed to load debugging session.');
      });
  }, [resumeSessionId]);

  function resetWorkspaceForQuestion(q: WorkspaceQuestion | null) {
    setSession(null);
    setDiagnosis(null);
    setTurns([]);
    setAttempts([]);
    setSandboxResult(null);
    setWorkflow([]);
    setSummary(null);
    setRecommendedFollowUp(null);
    setWorkspaceError(null);
    setStatusMessage(null);

    if (q) {
      setSelectedQuestionId(q.questionId);
      setLanguage(q.programmingLanguage);
      setSkillLevel(q.difficulty);
      setCode(q.starterCode);
      setLastSubmittedCode(q.starterCode);
      setErrorText(q.defaultErrorText ?? '');
      setProblemContext(q.expectedBehavior);
    } else {
      setSelectedQuestionId('');
      setLanguage('Python');
      setSkillLevel(user.programmingLevel || 'Beginner');
      setCode(DEMO_SCENARIO_CODE);
      setLastSubmittedCode(DEMO_SCENARIO_CODE);
      setErrorText('Output is 2 instead of 8.');
      setProblemContext('Add a and b and print 8.');
    }
  }

  const handleSelectQuestion = (qId: string) => {
    const found = questions.find((q) => q.questionId === qId) ?? null;
    resetWorkspaceForQuestion(found);
  };

  const handleUploadFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setWorkspaceError(null);
    setStatusMessage(null);

    if (file.size > 100 * 1024) {
      setWorkspaceError('Uploaded file is too large (maximum 100 KB).');
      return;
    }

    const allowedExt = /\.(py|java|c|cpp|cc|cxx|h|hpp|js|mjs|cjs|txt)$/i;
    if (!allowedExt.test(file.name)) {
      setWorkspaceError('Unsupported file type. Upload .py, .java, .c, .cpp, .js, or .txt source files.');
      return;
    }

    try {
      const content = await file.text();
      setCode(content);
      setLastSubmittedCode(content);
      const detectedLang = detectLanguageFromFilename(file.name);
      if (detectedLang && !session) {
        setLanguage(detectedLang);
      }
      setStatusMessage(`Loaded ${file.name} into the code editor.`);
    } catch {
      setWorkspaceError('Could not read the uploaded file.');
    }
  };

  const handleClearCode = () => {
    setCode('');
    setWorkspaceError(null);
    setStatusMessage('Editor cleared. Click Reset to restore your previous code.');
  };

  const handleResetCode = () => {
    setCode(lastSubmittedCode);
    setWorkspaceError(null);
    setStatusMessage('Restored previous submitted/starter code.');
  };

  const handleRunSandbox = async () => {
    setWorkspaceError(null);
    setSandboxLoading(true);
    try {
      const res = await apiFetch<{ sandboxResult: SandboxResult }>('/api/sandbox/run', {
        method: 'POST',
        body: JSON.stringify({
          code,
          language,
          questionId: selectedQuestionId || undefined,
        }),
      });
      setSandboxResult(res.sandboxResult);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Sandbox run failed.');
    } finally {
      setSandboxLoading(false);
    }
  };

  const handleStartSession = async () => {
    setWorkspaceError(null);
    setStatusMessage(null);
    setLastSubmittedCode(code);
    setSubmitting(true);
    try {
      const selectedQ = questions.find((q) => q.questionId === selectedQuestionId);
      const res = await apiFetch<{
        session: DebuggingSession;
        diagnosis: Diagnosis;
        turns: DialogueTurn[];
        attempts: Attempt[];
        sandboxResult: SandboxResult;
        workflow: AgentWorkflowStep[];
      }>('/api/sessions/start', {
        method: 'POST',
        body: JSON.stringify({
          code,
          language,
          skillLevel,
          errorText,
          problemContext,
          questionId: selectedQuestionId || undefined,
          title: selectedQ?.title,
        }),
      });
      // Never overwrite student's code state on AI response
      setSession(res.session);
      setDiagnosis(res.diagnosis);
      setTurns(res.turns);
      setAttempts(res.attempts);
      setSandboxResult(res.sandboxResult);
      setWorkflow(res.workflow);
      setSummary(null);
      setStatusMessage('Debugging session started. Review the AI diagnosis and guiding question on the right.');
      onSessionUpdated?.();
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Failed to analyze code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendDialogueTurn = async (e: FormEvent) => {
    e.preventDefault();
    if (!session || !studentInput.trim()) return;
    setWorkspaceError(null);
    setTurnLoading(true);
    try {
      const res = await apiFetch<{
        session: DebuggingSession;
        newTurns: DialogueTurn[];
        workflow: AgentWorkflowStep[];
      }>(`/api/sessions/${session.sessionId}/turn`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'answer',
          message: studentInput,
          latestCode: code,
        }),
      });
      setSession(res.session);
      setTurns((prev) => [...prev, ...res.newTurns]);
      setWorkflow(res.workflow);
      setStudentInput('');
      onSessionUpdated?.();
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Could not evaluate your answer.');
    } finally {
      setTurnLoading(false);
    }
  };

  const handleRequestHint = async () => {
    if (!session) return;
    setWorkspaceError(null);
    setTurnLoading(true);
    try {
      const res = await apiFetch<{
        session: DebuggingSession;
        newTurns: DialogueTurn[];
        workflow: AgentWorkflowStep[];
      }>(`/api/sessions/${session.sessionId}/turn`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'request_hint',
          latestCode: code,
        }),
      });
      setSession(res.session);
      setTurns((prev) => [...prev, ...res.newTurns]);
      setWorkflow(res.workflow);
      onSessionUpdated?.();
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Could not retrieve next hint.');
    } finally {
      setTurnLoading(false);
    }
  };

  const handleSubmitRevision = async () => {
    if (!session) return;
    setWorkspaceError(null);
    setStatusMessage(null);
    setLastSubmittedCode(code);
    setReviseLoading(true);
    try {
      const res = await apiFetch<{
        attempt: Attempt;
        sandboxResult: SandboxResult;
        feedbackTurn: DialogueTurn;
        issueResolved: boolean;
        workflow: AgentWorkflowStep[];
      }>(`/api/sessions/${session.sessionId}/revise`, {
        method: 'POST',
        body: JSON.stringify({ revisedCode: code }),
      });
      setAttempts((prev) => [...prev, res.attempt]);
      setSandboxResult(res.sandboxResult);
      setTurns((prev) => [...prev, res.feedbackTurn]);
      setWorkflow(res.workflow);
      setStatusMessage(
        res.issueResolved
          ? 'Revision verified! Click "Complete & Summary" to save your progress and view your summary.'
          : 'Revision logged. Check Execution Output and Test Results below, or continue with the AI Tutor.'
      );
      onSessionUpdated?.();
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Revision evaluation failed.');
    } finally {
      setReviseLoading(false);
    }
  };

  const handleCompleteSession = async () => {
    if (!session) return;
    setWorkspaceError(null);
    setCompleteLoading(true);
    try {
      const res = await apiFetch<{
        session: DebuggingSession;
        summary: SessionSummary;
        recommendedExercise: Question | null;
      }>(`/api/sessions/${session.sessionId}/complete`, {
        method: 'POST',
      });
      setSession(res.session);
      setSummary(res.summary);
      setRecommendedFollowUp(res.recommendedExercise);
      onSessionUpdated?.();
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Could not complete session.');
    } finally {
      setCompleteLoading(false);
    }
  };

  const currentHint = session?.currentHintLevel ?? 0;
  const activeQuestion = questions.find((q) => q.questionId === selectedQuestionId) ?? null;

  return (
    <div className="space-y-6">
      {workspaceError && (
        <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{workspaceError}</span>
        </div>
      )}

      {statusMessage && (
        <div role="status" className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* TOP SECTION: LEFT (Code Editor & Inputs) + RIGHT (AI Tutor, Diagnosis, Hints & Summary) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT SIDE */}
        <div className="xl:col-span-7 space-y-4">
          {/* Language / Difficulty / Problem Bank + Upload / Clear / Reset */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div>
                  <label htmlFor="ws-language" className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Language
                  </label>
                  <select
                    id="ws-language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    disabled={Boolean(session)}
                    className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 disabled:bg-slate-100"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ws-level" className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Difficulty Level
                  </label>
                  <select
                    id="ws-level"
                    value={skillLevel}
                    onChange={(e) => setSkillLevel(e.target.value as SkillLevel)}
                    disabled={Boolean(session) || Boolean(selectedQuestionId)}
                    className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 disabled:bg-slate-100"
                  >
                    {DIFFICULTY_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ws-question-select" className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Practice Problem (Optional)
                  </label>
                  <select
                    id="ws-question-select"
                    value={selectedQuestionId}
                    onChange={(e) => handleSelectQuestion(e.target.value)}
                    disabled={Boolean(session)}
                    className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 disabled:bg-slate-100 max-w-[260px]"
                  >
                    <option value="">Custom Code Editor</option>
                    {questions.map((q) => (
                      <option key={q.questionId} value={q.questionId}>
                        {q.difficulty} · {q.title}
                        {q.completed ? ' (Completed)' : q.assigned ? ' (Assigned)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Editor Utility Controls: Upload Code, Clear Code, Reset */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".py,.java,.c,.cpp,.cc,.cxx,.h,.hpp,.js,.mjs,.cjs,.txt"
                  onChange={handleUploadFile}
                  className="hidden"
                  aria-label="Upload source code file"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={session?.status === 'completed'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={handleClearCode}
                  disabled={session?.status === 'completed'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  Clear Code
                </button>
                <button
                  type="button"
                  onClick={handleResetCode}
                  disabled={session?.status === 'completed'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>

            {activeQuestion && (activeQuestion.sampleInput || activeQuestion.expectedOutput) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <span className="font-semibold text-slate-600">Sample Input: </span>
                  <span className="font-mono text-slate-900">{activeQuestion.sampleInput || 'None'}</span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <span className="font-semibold text-slate-600">Expected Output: </span>
                  <span className="font-mono text-slate-900 whitespace-pre-wrap">{activeQuestion.expectedOutput}</span>
                </div>
              </div>
            )}
          </div>

          {/* Large Code Editor */}
          <MonacoCodeEditor
            value={code}
            onChange={setCode}
            language={language}
            suspectedLine={diagnosis?.suspectedLine}
            height="400px"
            readOnly={session?.status === 'completed'}
          />

          {/* Paste Error Message & Optional Problem Description */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white border border-slate-200 rounded-xl p-4">
            <div>
              <label htmlFor="ws-error-text" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Paste Compiler / Runtime Error Message
              </label>
              <textarea
                id="ws-error-text"
                rows={3}
                value={errorText}
                onChange={(e) => setErrorText(e.target.value)}
                disabled={Boolean(session)}
                placeholder="Paste any error or wrong output message here (optional)"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50 resize-y"
              />
            </div>

            <div>
              <label htmlFor="ws-context" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Problem Description (Optional)
              </label>
              <textarea
                id="ws-context"
                rows={3}
                value={problemContext}
                onChange={(e) => setProblemContext(e.target.value)}
                disabled={Boolean(session)}
                placeholder="Briefly describe what your program is supposed to do"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50 resize-y"
              />
            </div>
          </div>

          {/* Primary Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              {!session ? (
                <button
                  type="button"
                  onClick={handleStartSession}
                  disabled={submitting || !code.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  {submitting ? 'Analyzing Code...' : 'Debug My Code'}
                </button>
              ) : (
                <>
                  {session.status !== 'completed' && (
                    <>
                      <button
                        type="button"
                        onClick={handleSubmitRevision}
                        disabled={reviseLoading || !code.trim()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        {reviseLoading ? 'Checking Fix...' : 'Submit Revised Attempt'}
                      </button>
                      <button
                        type="button"
                        onClick={handleCompleteSession}
                        disabled={completeLoading}
                        className="inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {completeLoading ? 'Summarizing...' : 'Complete & Summary'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => resetWorkspaceForQuestion(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    New Session
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleRunSandbox}
                disabled={sandboxLoading || !code.trim()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                {sandboxLoading ? 'Running...' : 'Run Code'}
              </button>
              <span className="text-xs font-medium text-slate-500">
                Strict No-Answer: <strong className="text-blue-700">On</strong>
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: AI Tutor Conversation, Error Analysis, Progressive Hints, Feedback & Summary */}
        <div className="xl:col-span-5 space-y-4">
          {!session ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <p className="text-xs font-semibold text-blue-700">AI Socratic Debugging Tutor</p>
                <h2 className="text-lg font-bold text-slate-950 mt-0.5">Ready to Guide You</h2>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Write, paste, or upload your code on the left and click <strong>Debug My Code</strong>. ThinkCode analyzes the error, points you to the suspicious area, and guides you with progressive hints while keeping your code intact.
              </p>
              <div className="border-t border-slate-200 pt-4 space-y-2 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">Progressive Hint Levels</p>
                <p>1. Observation — highlight unexpected runtime output or behavior</p>
                <p>2. Concept — explain the core programming rule</p>
                <p>3. Targeted Direction — focus on the exact condition or variable</p>
                <p>4. Worked Micro-example — show a small unrelated example</p>
              </div>
            </div>
          ) : (
            <>
              {/* Error Analysis (Bug Diagnosis) */}
              {diagnosis && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-blue-700">Error Analysis</p>
                      <h2 className="text-base font-bold text-slate-950">{diagnosis.issueCategory}</h2>
                    </div>
                    <span className="text-xs font-mono text-slate-600 tabular-nums">
                      {diagnosis.confidence}% confidence
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
                    <span>{diagnosis.suspectedLocation}</span>
                    <span aria-hidden="true">·</span>
                    <span>{diagnosis.conceptTag}</span>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">{diagnosis.explanation}</p>
                </div>
              )}

              {/* Progressive Hints Depth */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Progressive Hints</span>
                  <span className="font-mono text-violet-700 tabular-nums">
                    Level {currentHint} / 4 · {HINT_LEVEL_LABELS[currentHint]}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {([1, 2, 3, 4] as HintLevel[]).map((lvl) => (
                    <div
                      key={lvl}
                      className={`h-2 rounded-sm transition-colors ${
                        currentHint >= lvl ? 'bg-violet-600' : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* AI Tutor Conversation */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                  <h3 className="text-sm font-bold text-slate-950">AI Tutor Conversation</h3>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">{turns.length} turns</span>
                </div>

                <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                  {turns.map((t) => (
                    <div
                      key={t.turnId}
                      className={`p-3.5 rounded-lg text-sm space-y-1.5 ${
                        t.role === 'tutor'
                          ? 'bg-slate-50 border border-slate-200 text-slate-800'
                          : 'bg-blue-50 border border-blue-200 text-slate-900 ml-6'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-semibold text-slate-800">
                          {t.role === 'tutor' ? 'ThinkCode Tutor' : 'You'}
                        </span>
                        {t.hintLabel && <span className="font-mono text-violet-700">{t.hintLabel}</span>}
                      </div>
                      {t.evaluation && t.role === 'tutor' && (
                        <p className="text-xs text-slate-500 italic">{t.evaluation}</p>
                      )}
                      <p className="leading-relaxed whitespace-pre-wrap">{t.questionOrResponse}</p>
                    </div>
                  ))}
                </div>

                {session.status !== 'completed' && (
                  <form onSubmit={handleSendDialogueTurn} className="space-y-3 pt-3 border-t border-slate-200">
                    <div>
                      <label htmlFor="ws-student-answer" className="block text-xs font-semibold text-slate-700 mb-1">
                        Your Answer / Reasoning
                      </label>
                      <textarea
                        id="ws-student-answer"
                        rows={2}
                        value={studentInput}
                        onChange={(e) => setStudentInput(e.target.value)}
                        placeholder="Explain what you notice or answer the tutor's question..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleRequestHint}
                        disabled={turnLoading || currentHint >= 4}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-700 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        {currentHint >= 4 ? 'Max Hint Reached' : `Request Hint (${currentHint + 1}/4)`}
                      </button>

                      <button
                        type="submit"
                        disabled={turnLoading || !studentInput.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        {turnLoading ? 'Evaluating...' : 'Send Answer'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Session Summary Card */}
              {summary && (
                <div className="bg-white border border-emerald-300 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-950">Student Feedback &amp; Summary</h3>
                    <span className="text-xs font-semibold text-emerald-700">Completed</span>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 text-xs border-y border-slate-200 py-3">
                    <div>
                      <dt className="text-slate-500">Error Category</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">{summary.errorCategory}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Attempts · Hints · Time</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                        {summary.attemptsCount} attempts · Hint L{summary.hintsUsed} · {summary.completionTimeSec ?? 1}s
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-500">Final Verification</dt>
                      <dd className="font-mono text-slate-800 mt-0.5">{summary.finalTestResult}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-500">Concepts Learned</dt>
                      <dd className="text-slate-900 font-medium mt-0.5">{summary.conceptsLearned.join(', ')}</dd>
                    </div>
                  </dl>

                  <p className="text-xs text-slate-600 leading-relaxed">{summary.evidenceNote}</p>

                  {recommendedFollowUp && (
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-blue-700">Recommended Practice Next</p>
                        <p className="text-sm font-semibold text-slate-900">{recommendedFollowUp.title}</p>
                        <p className="text-xs text-slate-500">
                          {recommendedFollowUp.topic} · {recommendedFollowUp.difficulty}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (onStartRecommendedQuestion) {
                            onStartRecommendedQuestion(recommendedFollowUp);
                          } else {
                            resetWorkspaceForQuestion(recommendedFollowUp);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Practice Next
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* BOTTOM SECTION: Execution Output, Test Results & Previous Attempts */}
      <section aria-label="Execution output, test results, and previous attempts" className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 1. Execution Output */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950">Execution Output</h3>
            {sandboxResult && (
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  sandboxResult.executionStatus === 'passed'
                    ? 'text-emerald-700'
                    : sandboxResult.executionStatus === 'blocked' ||
                        sandboxResult.executionStatus === 'error' ||
                        sandboxResult.executionStatus === 'failed'
                      ? 'text-red-700'
                      : 'text-slate-600'
                }`}
              >
                {sandboxResult.executionStatus.toUpperCase()}
                {sandboxResult.executed ? ` · ${sandboxResult.durationMs}ms` : ''}
              </span>
            )}
          </div>

          {!sandboxResult ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              Click <strong>Run Code</strong> or <strong>Debug My Code</strong> to inspect program output and runtime errors here.
            </p>
          ) : (
            <div className="space-y-3">
              {sandboxResult.reason && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{sandboxResult.reason}</span>
                </div>
              )}

              {sandboxResult.stdout ? (
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 mb-1">Standard Output (stdout)</p>
                  <pre className="bg-slate-950 text-emerald-300 text-xs font-mono p-3 rounded-lg overflow-x-auto max-h-48">
                    {sandboxResult.stdout}
                  </pre>
                </div>
              ) : (
                sandboxResult.executed &&
                !sandboxResult.stderr && (
                  <p className="text-xs font-mono text-slate-500">(No stdout produced)</p>
                )
              )}

              {sandboxResult.stderr && (
                <div>
                  <p className="text-[11px] font-semibold text-red-700 mb-1">Standard Error (stderr)</p>
                  <pre className="bg-red-950 text-red-200 text-xs font-mono p-3 rounded-lg overflow-x-auto max-h-48">
                    {sandboxResult.stderr}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Test Results */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950">Test Results</h3>
            {sandboxResult && sandboxResult.testResults.length > 0 && (
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {sandboxResult.testResults.filter((t) => t.passed).length}/{sandboxResult.testResults.length} passed
              </span>
            )}
          </div>

          {!sandboxResult || sandboxResult.testResults.length === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              {activeQuestion
                ? 'Run or submit your Python code to check against automated problem test cases.'
                : 'Select a problem from Practice Problems or the dropdown above to run automated test cases.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {sandboxResult.testResults.map((tc) => (
                <div key={tc.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800">{tc.description}</span>
                    <span className={tc.passed ? 'text-emerald-700 font-semibold shrink-0' : 'text-red-700 font-semibold shrink-0'}>
                      {tc.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  {!tc.passed && tc.detail && <p className="text-[11px] text-red-700 font-mono">{tc.detail}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Previous Attempts */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950 inline-flex items-center gap-1.5">
              <History className="w-4 h-4 text-slate-500" aria-hidden="true" />
              Previous Attempts
            </h3>
            <span className="text-xs font-mono text-slate-600 tabular-nums">{attempts.length}</span>
          </div>

          {attempts.length === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              Every initial debug run and revised submission is logged here so you can compare progress.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {attempts.map((a, idx) => (
                <div key={a.attemptId} className="border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 tabular-nums">Attempt #{idx + 1}</span>
                    <span className={a.issueResolved ? 'text-emerald-700 font-semibold' : 'text-slate-600 font-medium'}>
                      {a.issueResolved ? 'Resolved' : a.executionStatus}
                    </span>
                  </div>
                  <p className="text-slate-600">{a.feedback}</p>
                  <p className="font-mono text-[11px] text-slate-500">{a.testResult}</p>
                  {a.improvements.length > 0 && (
                    <p className="text-[11px] text-emerald-700">Improved: {a.improvements.join('; ')}</p>
                  )}
                  {a.remainingErrors.length > 0 && !a.issueResolved && (
                    <p className="text-[11px] text-red-700">Remaining: {a.remainingErrors.join('; ')}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {workflow.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <p className="text-xs font-semibold text-slate-700">Tutor Pipeline Trace</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {workflow.map((w) => (
              <div key={w.step} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                <div className="flex items-center justify-between font-medium text-slate-900">
                  <span>
                    <span className="font-mono text-blue-700 tabular-nums">{w.step}.</span> {w.label}
                  </span>
                  <span className={w.status === 'completed' ? 'text-emerald-700' : 'text-slate-500'}>
                    {w.status}
                  </span>
                </div>
                <p className="text-slate-600">{w.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
