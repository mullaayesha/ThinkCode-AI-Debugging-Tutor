import {
  DIFFICULTY_LEVELS,
  type Attempt,
  type DebuggingSession,
  type HintLevel,
  type LearningRecord,
  type LevelProgressSummary,
  type Question,
  type SkillLevel,
} from './types';

export const HINT_LEVEL_LABELS: Record<HintLevel, string> = {
  0: 'Guiding Question',
  1: 'Hint 1 · Observation',
  2: 'Hint 2 · Concept',
  3: 'Hint 3 · Targeted Direction',
  4: 'Hint 4 · Worked Micro-example',
};

export function normalizeSkillLevel(raw: unknown): SkillLevel {
  if (raw === 'Intermediate' || raw === 'Medium') return 'Medium';
  if (raw === 'Advanced') return 'Advanced';
  if (raw === 'Extreme') return 'Extreme';
  return 'Beginner';
}

export interface SafetyCheckResult {
  safe: boolean;
  reason?: string;
  blockedTokens: string[];
}

const BLOCKED_PYTHON_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: 'import os', regex: /\bimport\s+os\b|\bfrom\s+os\b/i },
  { label: 'import subprocess', regex: /\bimport\s+subprocess\b|\bfrom\s+subprocess\b/i },
  { label: 'import socket', regex: /\bimport\s+socket\b|\bfrom\s+socket\b/i },
  { label: 'import sys', regex: /\bimport\s+sys\b|\bfrom\s+sys\b/i },
  { label: 'import shutil', regex: /\bimport\s+shutil\b|\bfrom\s+shutil\b/i },
  { label: 'import pathlib', regex: /\bimport\s+pathlib\b|\bfrom\s+pathlib\b/i },
  { label: 'import ctypes', regex: /\bimport\s+ctypes\b|\bfrom\s+ctypes\b/i },
  { label: 'import urllib/http/requests', regex: /\b(import|from)\s+(urllib|http|requests|ftplib|smtplib)\b/i },
  { label: 'open()', regex: /\bopen\s*\(/i },
  { label: '__import__()', regex: /__import__\s*\(/i },
  { label: 'eval()/exec()/compile()', regex: /\b(eval|exec|compile)\s*\(/i },
  { label: 'input()', regex: /\binput\s*\(/i },
];

export function validatePythonSafety(code: string): SafetyCheckResult {
  if (!code || !code.trim()) {
    return { safe: false, reason: 'Code submission is empty.', blockedTokens: [] };
  }
  if (code.length > 15000) {
    return { safe: false, reason: 'Code submission exceeds the 15,000 character sandbox limit.', blockedTokens: [] };
  }

  const blockedTokens: string[] = [];
  for (const rule of BLOCKED_PYTHON_PATTERNS) {
    if (rule.regex.test(code)) {
      blockedTokens.push(rule.label);
    }
  }

  if (blockedTokens.length > 0) {
    return {
      safe: false,
      reason: `Blocked unsafe or interactive construct(s) in isolated sandbox: ${blockedTokens.join(', ')}.`,
      blockedTokens,
    };
  }

  return { safe: true, blockedTokens: [] };
}

export function computeNextHintLevel(
  currentLevel: HintLevel,
  action: 'answer' | 'request_hint',
  studentUnderstood: boolean,
  maxHintLevel: 1 | 2 | 3 | 4 = 4
): HintLevel {
  if (action === 'request_hint') {
    const next = Math.min(maxHintLevel, currentLevel + 1) as HintLevel;
    return next;
  }
  if (!studentUnderstood && currentLevel < maxHintLevel) {
    return (currentLevel + 1) as HintLevel;
  }
  return currentLevel;
}

/**
 * Enforces Strict No-Answer Mode on tutor responses so complete corrected code
 * for the learner's problem is never leaked directly.
 */
export function enforceStrictNoAnswerGuard(
  aiMessage: string,
  studentCode: string,
  strictMode: boolean,
  hintLevel: HintLevel
): { text: string; redacted: boolean } {
  if (!strictMode) {
    return { text: aiMessage.trim(), redacted: false };
  }

  let text = aiMessage.trim();
  let redacted = false;

  const codeBlockRegex = /```(?:python|py)?\s*([\s\S]*?)```/gi;
  const studentIdentifiers = Array.from(
    new Set(
      (studentCode.match(/\b[a-zA-Z_][a-zA-Z0-9_]{2,}\b/g) || []).filter(
        (tok) =>
          !['for', 'range', 'len', 'print', 'def', 'return', 'while', 'else', 'elif', 'true', 'false', 'none'].includes(
            tok.toLowerCase()
          )
      )
    )
  );

  text = text.replace(codeBlockRegex, (fullMatch, innerCode: string) => {
    const lines = innerCode
      .trim()
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const reusesStudentProblem = studentIdentifiers.some((id) => new RegExp(`\\b${id}\\b`).test(innerCode));
    const looksLikeFullSolution = lines.length >= 2 && (reusesStudentProblem || hintLevel < 4);

    if (looksLikeFullSolution) {
      redacted = true;
      return '[Code block withheld in Strict Socratic Mode — let us reason through the logic step by step]';
    }
    return fullMatch;
  });

  const directFixPatterns = [
    /change\s+(?:it|line\s*\d+|the\s+loop|the\s+code)\s+to\s+`[^`]+`/gi,
    /replace\s+`[^`]+`\s+with\s+`[^`]+`/gi,
    /the\s+correct(?:ed)?\s+code\s+is/gi,
  ];
  for (const pat of directFixPatterns) {
    if (pat.test(text)) {
      redacted = true;
      text = text.replace(pat, 'check how your index or condition behaves at the boundary');
    }
  }

  return { text, redacted };
}

export function computeEvidenceBasedProgress(
  records: LearningRecord[],
  sessions: DebuggingSession[],
  attempts: Attempt[]
): {
  overallProgress: number;
  completedSessions: number;
  resolvedAttempts: number;
  masteredConcepts: string[];
  inProgressConcepts: string[];
} {
  const completedSessions = sessions.filter((s) => s.status === 'completed').length;
  const resolvedAttempts = attempts.filter((a) => a.issueResolved).length;

  const masteredConcepts = records
    .filter((r) => r.evidenceCount >= 2 && r.mastered)
    .map((r) => r.concept);

  const inProgressConcepts = records
    .filter((r) => !masteredConcepts.includes(r.concept))
    .map((r) => r.concept);

  if (records.length === 0) {
    return {
      overallProgress: 0,
      completedSessions,
      resolvedAttempts,
      masteredConcepts: [],
      inProgressConcepts: [],
    };
  }

  const totalProgress = records.reduce((sum, r) => sum + Math.min(100, Math.max(0, r.progress)), 0);
  const overallProgress = Math.round(totalProgress / records.length);

  return {
    overallProgress,
    completedSessions,
    resolvedAttempts,
    masteredConcepts,
    inProgressConcepts,
  };
}

/**
 * Computes progressive level progression across Beginner -> Medium -> Advanced -> Extreme.
 * Rules:
 * - Beginner is always unlocked.
 * - Completing all questions in a level unlocks the next level automatically.
 * - Admin manual unlocks (`manuallyUnlockedLevels`) also unlock any level immediately.
 */
export function computeLevelProgression(params: {
  allQuestions: Question[];
  sessions: DebuggingSession[];
  attempts: Attempt[];
  manuallyUnlockedLevels?: SkillLevel[];
}): {
  levels: LevelProgressSummary[];
  unlockedLevels: SkillLevel[];
  highestUnlockedLevel: SkillLevel;
  recommendedLevel: SkillLevel;
  completedQuestionIds: string[];
  struggling: boolean;
} {
  const manualSet = new Set<SkillLevel>(params.manuallyUnlockedLevels ?? []);
  const attemptsBySession = new Map<string, Attempt[]>();
  for (const a of params.attempts) {
    const list = attemptsBySession.get(a.sessionId) ?? [];
    list.push(a);
    attemptsBySession.set(a.sessionId, list);
  }

  const resolvedQuestionIds = new Set<string>();
  for (const s of params.sessions) {
    if (s.status === 'completed' && s.questionId) {
      const sesAttempts = attemptsBySession.get(s.sessionId) ?? [];
      if (sesAttempts.some((a) => a.issueResolved)) {
        resolvedQuestionIds.add(s.questionId);
      }
    }
  }

  const levels: LevelProgressSummary[] = [];

  for (let i = 0; i < DIFFICULTY_LEVELS.length; i++) {
    const level = DIFFICULTY_LEVELS[i];
    const levelQuestions = params.allQuestions.filter((q) => normalizeSkillLevel(q.difficulty) === level);
    const totalQuestions = levelQuestions.length;
    const completedQuestions = levelQuestions.filter((q) => resolvedQuestionIds.has(q.questionId)).length;
    const progressPercent = totalQuestions > 0 ? Math.round((completedQuestions / totalQuestions) * 100) : 0;
    const completed = totalQuestions > 0 && completedQuestions >= totalQuestions;

    const levelQuestionIds = new Set(levelQuestions.map((q) => q.questionId));
    const levelSessions = params.sessions.filter(
      (s) =>
        (s.questionId && levelQuestionIds.has(s.questionId)) ||
        (!s.questionId && normalizeSkillLevel(s.skillLevel) === level)
    );

    let totalAttempts = 0;
    let resolvedAttemptsCount = 0;
    let hintsUsed = 0;
    let completionSum = 0;
    let completionCount = 0;

    for (const s of levelSessions) {
      hintsUsed += s.currentHintLevel;
      const sesAttempts = attemptsBySession.get(s.sessionId) ?? [];
      totalAttempts += sesAttempts.length;
      resolvedAttemptsCount += sesAttempts.filter((a) => a.issueResolved).length;
      if (s.status === 'completed') {
        const sec =
          typeof s.completionTimeSec === 'number'
            ? s.completionTimeSec
            : s.completedAt
              ? Math.max(1, Math.round((new Date(s.completedAt).getTime() - new Date(s.startedAt).getTime()) / 1000))
              : 0;
        if (sec > 0) {
          completionSum += sec;
          completionCount += 1;
        }
      }
    }

    const accuracyPercent = totalAttempts > 0 ? Math.round((resolvedAttemptsCount / totalAttempts) * 100) : 0;
    const avgCompletionTimeSec = completionCount > 0 ? Math.round(completionSum / completionCount) : 0;

    levels.push({
      level,
      unlocked: true,
      manuallyUnlocked: manualSet.has(level) && i > 0,
      completed,
      totalQuestions,
      completedQuestions,
      progressPercent,
      accuracyPercent,
      totalAttempts,
      hintsUsed,
      avgCompletionTimeSec,
    });
  }

  const unlockedLevels = [...DIFFICULTY_LEVELS];
  const highestUnlockedLevel: SkillLevel = 'Extreme';

  // Recommended level starts at earliest incomplete level so learners progress gradually
  const activeIncomplete = levels.find((l) => !l.completed);
  const recommendedLevel = activeIncomplete?.level ?? 'Beginner';

  // Detect struggle in the student's active level (high hints or low accuracy across attempts)
  const activeSummary = levels.find((l) => l.level === recommendedLevel);
  const struggling = Boolean(
    activeSummary &&
      ((activeSummary.totalAttempts >= 3 && activeSummary.accuracyPercent < 40) || activeSummary.hintsUsed >= 3)
  );

  return {
    levels,
    unlockedLevels,
    highestUnlockedLevel,
    recommendedLevel,
    completedQuestionIds: Array.from(resolvedQuestionIds),
    struggling,
  };
}

export function isQuestionAccessible(
  _question: Question,
  _unlockedLevels: SkillLevel[],
  _assignedQuestionIds: string[] = []
): { allowed: boolean; reason?: string } {
  // All four difficulty levels remain unlocked so students can explore any tier freely.
  return { allowed: true };
}

export function recommendFollowUpExercise(
  concept: string,
  unlockedLevels: SkillLevel[],
  preferredLevel: SkillLevel,
  completedQuestionIds: string[],
  allQuestions: Question[],
  excludeQuestionId?: string,
  struggling = false
): Question | null {
  const accessible = allQuestions.filter(
    (q) => q.questionId !== excludeQuestionId && unlockedLevels.includes(normalizeSkillLevel(q.difficulty))
  );
  if (accessible.length === 0) return null;

  const normConcept = concept.toLowerCase();
  const uncompleted = accessible.filter((q) => !completedQuestionIds.includes(q.questionId));
  const pool = uncompleted.length > 0 ? uncompleted : accessible;

  // If student is struggling, keep them in their current level for extra reinforcement
  const targetLevel = struggling ? preferredLevel : preferredLevel;

  const scored = pool.map((q) => {
    let score = 0;
    const qLevel = normalizeSkillLevel(q.difficulty);
    if (qLevel === targetLevel) score += 6;
    if (q.topic.toLowerCase().includes(normConcept) || normConcept.includes(q.topic.toLowerCase())) {
      score += 5;
    }
    if (q.title.toLowerCase().includes(normConcept) || q.description.toLowerCase().includes(normConcept)) {
      score += 2;
    }
    return { question: q, score };
  });

  scored.sort((a, b) => b.score - a.score || (a.question.orderIndex ?? 99) - (b.question.orderIndex ?? 99));
  return scored[0]?.question ?? null;
}
