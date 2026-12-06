import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEvidenceBasedProgress,
  computeLevelProgression,
  computeNextHintLevel,
  enforceStrictNoAnswerGuard,
  isQuestionAccessible,
  recommendFollowUpExercise,
  validatePythonSafety,
} from './tutorRules';
import type { Attempt, DebuggingSession, LearningRecord, Question } from './types';

function makeQuestion(id: string, difficulty: Question['difficulty'], topic = 'Basics', orderIndex = 1): Question {
  return {
    questionId: id,
    title: `Q ${id}`,
    description: 'Practice question',
    programmingLanguage: 'Python',
    difficulty,
    orderIndex,
    topic,
    starterCode: 'print("hi")',
    expectedBehavior: 'Prints hi',
    expectedOutput: 'hi',
    testCases: [],
    createdBy: 'system',
    createdAt: '2026-12-01T00:00:00Z',
  };
}

test('validatePythonSafety allows safe demonstration code', () => {
  const code = `numbers = [10, 20, 30, 40]\nfor i in range(len(numbers)):\n    print(numbers[i+1])`;
  const res = validatePythonSafety(code);
  assert.equal(res.safe, true);
  assert.equal(res.blockedTokens.length, 0);
});

test('validatePythonSafety blocks unsafe imports and file access', () => {
  const code = `import os\nimport subprocess\nopen('/etc/passwd')`;
  const res = validatePythonSafety(code);
  assert.equal(res.safe, false);
  assert.ok(res.blockedTokens.includes('import os'));
  assert.ok(res.blockedTokens.includes('import subprocess'));
  assert.ok(res.blockedTokens.includes('open()'));
});

test('computeNextHintLevel escalates only when stuck or explicitly requested', () => {
  assert.equal(computeNextHintLevel(0, 'answer', true, 4), 0);
  assert.equal(computeNextHintLevel(0, 'answer', false, 4), 1);
  assert.equal(computeNextHintLevel(1, 'request_hint', true, 4), 2);
  assert.equal(computeNextHintLevel(4, 'request_hint', false, 4), 4);
  assert.equal(computeNextHintLevel(2, 'request_hint', false, 3), 3);
});

test('enforceStrictNoAnswerGuard redacts full solution rewrites in strict mode', () => {
  const studentCode = `numbers = [10, 20, 30, 40]\nfor i in range(len(numbers)):\n    print(numbers[i+1])`;
  const leakyAi = `Here is the fix:\n\`\`\`python\nfor i in range(len(numbers) - 1):\n    print(numbers[i + 1])\n\`\`\``;
  const guarded = enforceStrictNoAnswerGuard(leakyAi, studentCode, true, 1);
  assert.equal(guarded.redacted, true);
  assert.ok(!guarded.text.includes('range(len(numbers) - 1)'));
});

test('computeEvidenceBasedProgress refuses mastery without supporting evidence', () => {
  const records: LearningRecord[] = [
    {
      recordId: 'r1',
      learnerId: 'u1',
      concept: 'List Indexing & Bounds',
      mistakePattern: 'IndexError off-by-one',
      attemptsCount: 1,
      hintsUsed: 1,
      evidenceCount: 1,
      progress: 50,
      mastered: true,
      updatedAt: '2026-12-05T00:00:00Z',
    },
    {
      recordId: 'r2',
      learnerId: 'u1',
      concept: 'Loop Conditions',
      mistakePattern: 'Infinite while loop',
      attemptsCount: 3,
      hintsUsed: 1,
      evidenceCount: 2,
      progress: 100,
      mastered: true,
      updatedAt: '2026-12-05T00:00:00Z',
    },
  ];
  const res = computeEvidenceBasedProgress(records, [], []);
  assert.deepEqual(res.masteredConcepts, ['Loop Conditions']);
  assert.deepEqual(res.inProgressConcepts, ['List Indexing & Bounds']);
  assert.equal(res.overallProgress, 75);
});

test('computeLevelProgression keeps all four difficulty levels unlocked from the start', () => {
  const allQuestions = [
    makeQuestion('b1', 'Beginner'),
    makeQuestion('m1', 'Medium'),
    makeQuestion('a1', 'Advanced'),
    makeQuestion('e1', 'Extreme'),
  ];
  const prog = computeLevelProgression({
    allQuestions,
    sessions: [],
    attempts: [],
  });
  assert.deepEqual(prog.unlockedLevels, ['Beginner', 'Medium', 'Advanced', 'Extreme']);
  assert.equal(prog.recommendedLevel, 'Beginner');
  assert.equal(prog.levels[0].unlocked, true);
  assert.equal(prog.levels[1].unlocked, true);
  assert.equal(prog.levels[2].unlocked, true);
  assert.equal(prog.levels[3].unlocked, true);
});

test('computeLevelProgression advances recommendedLevel once Beginner exercises are completed', () => {
  const allQuestions = [
    makeQuestion('b1', 'Beginner'),
    makeQuestion('m1', 'Medium'),
    makeQuestion('a1', 'Advanced'),
    makeQuestion('e1', 'Extreme'),
  ];
  const sessions: DebuggingSession[] = [
    {
      sessionId: 's1',
      learnerId: 'u1',
      questionId: 'b1',
      title: 'Q b1',
      language: 'Python',
      skillLevel: 'Beginner',
      codeSnapshot: '',
      errorText: '',
      problemContext: '',
      status: 'completed',
      currentHintLevel: 1,
      strictMode: true,
      startedAt: '2026-12-05T10:00:00Z',
      completedAt: '2026-12-05T10:02:00Z',
      completionTimeSec: 120,
    },
  ];
  const attempts: Attempt[] = [
    {
      attemptId: 'a1',
      sessionId: 's1',
      codeSnapshot: '',
      testResult: 'passed',
      executionStatus: 'passed',
      stdout: '',
      stderr: '',
      feedback: 'good',
      improvements: [],
      remainingErrors: [],
      issueResolved: true,
      timestamp: '2026-12-05T10:02:00Z',
    },
  ];
  const prog = computeLevelProgression({ allQuestions, sessions, attempts });
  assert.equal(prog.recommendedLevel, 'Medium');
  assert.equal(prog.levels[0].progressPercent, 100);
  assert.equal(prog.levels[0].completed, true);
  assert.equal(prog.levels[0].avgCompletionTimeSec, 120);
});

test('isQuestionAccessible allows access across all unlocked difficulty levels', () => {
  const advancedQ = makeQuestion('a1', 'Advanced');
  const extremeQ = makeQuestion('e1', 'Extreme');
  assert.equal(isQuestionAccessible(advancedQ, ['Beginner', 'Medium', 'Advanced', 'Extreme']).allowed, true);
  assert.equal(isQuestionAccessible(extremeQ, ['Beginner', 'Medium', 'Advanced', 'Extreme']).allowed, true);
});

test('recommendFollowUpExercise prioritizes preferred difficulty level matching concept', () => {
  const questions = [
    makeQuestion('b1', 'Beginner', 'List Operations', 1),
    makeQuestion('m1', 'Medium', 'List Operations', 1),
  ];
  const rec = recommendFollowUpExercise(
    'List Operations',
    ['Beginner', 'Medium', 'Advanced', 'Extreme'],
    'Beginner',
    [],
    questions
  );
  assert.equal(rec?.questionId, 'b1');
});
