import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { db } from './server/db';
import {
  analyzeBugAndStartSocratic,
  evaluateRevisedAttempt,
  evaluateStudentTurn,
  formatGeminiError,
  generateSummaryNotes,
} from './server/geminiTutor';
import { executeInPythonSandbox } from './server/sandbox';
import {
  createAuthMiddleware,
  hashPassword,
  isSafeResourceUrl,
  requireRoles,
  signAuthToken,
  toPublicUser,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/security';
import {
  computeEvidenceBasedProgress,
  computeLevelProgression,
  HINT_LEVEL_LABELS,
  isQuestionAccessible,
  normalizeSkillLevel,
  recommendFollowUpExercise,
} from './src/shared/tutorRules';
import {
  DIFFICULTY_LEVELS,
  type AgentWorkflowStep,
  type Attempt,
  type DebuggingSession,
  type Diagnosis,
  type DialogueTurn,
  type LearningMaterial,
  type Question,
  type SkillLevel,
  type TestCase,
  type User,
} from './src/shared/types';

const PORT = Number(process.env.PORT || 3000);

function isNonEmptyString(val: unknown, maxLen = 20000): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.length <= maxLen;
}

async function startServer() {
  await db.init();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const requireAuth = createAuthMiddleware((id) => db.findUserById(id));

  // ---- Health ----
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storage: db.getStorageEngineName(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // ---- Public Landing / Platform Info ----
  app.get('/api/public/overview', async (_req, res) => {
    const [questions, materials, settings] = await Promise.all([
      db.listQuestions(),
      db.listMaterials(),
      db.getSettings(),
    ]);
    res.json({
      questionCount: questions.length,
      materialCount: materials.length,
      supportedLanguages: settings.supportedLanguages,
      strictNoAnswerMode: settings.strictNoAnswerMode,
      sandboxExecutionEnabled: settings.sandboxExecutionEnabled,
    });
  });

  // ---- Auth Routes ----
  app.get('/api/auth/admin-status', async (_req, res) => {
    const adminClaimed = await db.hasAdminUser();
    const envPasscodeConfigured = Boolean(process.env.ADMIN_ACCESS_PASSCODE?.trim());
    res.json({ adminClaimed, envPasscodeConfigured });
  });

  app.post('/api/auth/admin-claim', async (req: Request, res: Response) => {
    const envPasscode = process.env.ADMIN_ACCESS_PASSCODE?.trim();
    const alreadyClaimed = await db.hasAdminUser();
    if (envPasscode || alreadyClaimed) {
      res.status(409).json({
        error: 'Administrator access is already claimed or managed by environment configuration.',
      });
      return;
    }

    const { name, email, password } = req.body ?? {};
    if (!isNonEmptyString(name, 100) || !isNonEmptyString(email, 160) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Name, email, and a password (min 8 chars) are required.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Administrator password must be at least 8 characters.' });
      return;
    }

    const existing = await db.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const adminUser: User = {
      userId: `adm-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: hashPassword(password),
      role: 'admin',
      programmingLevel: 'Extreme',
      unlockedLevels: [...DIFFICULTY_LEVELS],
      assignedQuestionIds: [],
      preferredLanguages: ['Python', 'JavaScript'],
      accountStatus: 'active',
      createdAt: new Date().toISOString(),
    };
    await db.createUser(adminUser);

    const token = signAuthToken(adminUser.userId, adminUser.role);
    res.status(201).json({ token, user: toPublicUser(adminUser) });
  });

  app.post('/api/auth/admin-login', async (req: Request, res: Response) => {
    const { email, password, passcode } = req.body ?? {};
    const envPasscode = process.env.ADMIN_ACCESS_PASSCODE?.trim();

    if (envPasscode && typeof passcode === 'string' && passcode.length > 0) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Invalid administrator passcode.' });
        return;
      }
      const targetEmail = isNonEmptyString(email, 160) ? email.trim().toLowerCase() : 'admin@thinkcode.local';
      let admin = await db.findUserByEmail(targetEmail);
      if (!admin) {
        admin = await db.createUser({
          userId: `adm-${crypto.randomUUID().slice(0, 8)}`,
          name: 'Platform Administrator',
          email: targetEmail,
          passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
          role: 'admin',
          programmingLevel: 'Extreme',
          unlockedLevels: [...DIFFICULTY_LEVELS],
          assignedQuestionIds: [],
          preferredLanguages: ['Python', 'JavaScript'],
          accountStatus: 'active',
          createdAt: new Date().toISOString(),
        });
      }
      if (admin.role !== 'admin') {
        res.status(403).json({ error: 'Account does not have administrator privileges.' });
        return;
      }
      const token = signAuthToken(admin.userId, admin.role);
      res.json({ token, user: toPublicUser(admin) });
      return;
    }

    if (!isNonEmptyString(email, 160) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = await db.findUserByEmail(email);
    if (!user || user.role !== 'admin' || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }
    const token = signAuthToken(user.userId, user.role);
    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const { name, email, password, preferredLanguages } = req.body ?? {};
    if (!isNonEmptyString(name, 100) || !isNonEmptyString(email, 160) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Full name, email, and password are required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = await db.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email is already registered.' });
      return;
    }

    const langs = Array.isArray(preferredLanguages)
      ? preferredLanguages.filter((l): l is string => typeof l === 'string' && l.trim().length > 0).slice(0, 4)
      : ['Python'];

    // All four difficulty levels remain unlocked so learners can explore any tier freely.
    const user: User = {
      userId: `stu-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: hashPassword(password),
      role: 'student',
      programmingLevel: 'Beginner',
      unlockedLevels: [...DIFFICULTY_LEVELS],
      assignedQuestionIds: [],
      preferredLanguages: langs.length ? langs : ['Python'],
      accountStatus: 'active',
      createdAt: new Date().toISOString(),
    };

    await db.createUser(user);
    const token = signAuthToken(user.userId, user.role);
    res.status(201).json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};
    if (!isNonEmptyString(email, 160) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = await db.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.accountStatus !== 'active') {
      res.status(403).json({ error: 'This account is currently deactivated. Contact an administrator.' });
      return;
    }
    if (user.role === 'admin') {
      res.status(403).json({ error: 'Please sign in via the Administrator Portal tab.' });
      return;
    }

    const token = signAuthToken(user.userId, user.role);
    res.json({ token, user: toPublicUser(user) });
  });

  // One-click demo student session for immediate interactive walkthrough (no hardcoded client credentials)
  app.post('/api/auth/demo-student', async (_req: Request, res: Response) => {
    const demoEmail = 'alex.student@thinkcode.demo';
    let demoUser = await db.findUserByEmail(demoEmail);
    if (!demoUser) {
      demoUser = await db.createUser({
        userId: 'stu-demo-alex',
        name: 'Alex Rivera',
        email: demoEmail,
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        role: 'student',
        programmingLevel: 'Beginner',
        unlockedLevels: [...DIFFICULTY_LEVELS],
        assignedQuestionIds: [],
        preferredLanguages: ['Python'],
        accountStatus: 'active',
        createdAt: new Date().toISOString(),
      });

      // Seed 1 realistic completed Beginner session so analytics & progression % start grounded in real records
      const histSessionId = 'ses-demo-hist-1';
      await db.createSession({
        sessionId: histSessionId,
        learnerId: demoUser.userId,
        questionId: 'q-beg-5-print-1-10',
        title: 'Print Numbers from 1 to 10',
        language: 'Python',
        skillLevel: 'Beginner',
        codeSnapshot: `for num in range(1, 11):\n    print(num)`,
        errorText: 'Output stops at 9 instead of 10.',
        problemContext: 'Print numbers 1, 2, 3, 4, 5, 6, 7, 8, 9, and 10.',
        status: 'completed',
        currentHintLevel: 1,
        strictMode: true,
        startedAt: new Date(Date.now() - 86400000).toISOString(),
        completedAt: new Date(Date.now() - 85820000).toISOString(),
        completionTimeSec: 180,
        summary: {
          originalProblem: 'Print numbers 1, 2, 3, 4, 5, 6, 7, 8, 9, and 10.',
          identifiedError: 'range(1, 10) stops before 10.',
          errorCategory: 'Boundary Error',
          conceptsLearned: ['Simple Loops', 'Half-open range()'],
          attemptsCount: 2,
          hintsUsed: 1,
          completionTimeSec: 180,
          finalTestResult: '1/1 test case passed',
          progressDelta: 40,
          evidenceNote: 'Verified range(1, 11) prints numbers 1 through 10 inclusively.',
          recommendedQuestionId: 'q-beg-2-add-two',
          recommendedQuestionTitle: 'Add Two Numbers',
          generatedAt: new Date(Date.now() - 85820000).toISOString(),
        },
      });
      await db.saveDiagnosis({
        diagnosisId: 'diag-demo-1',
        sessionId: histSessionId,
        issueCategory: 'Boundary Error',
        suspectedLocation: 'Line 1: for num in range(1, 10):',
        suspectedLine: 1,
        explanation: 'Python range(start, stop) stops right before the stop value.',
        confidence: 95,
        conceptTag: 'Simple Loops',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      });
      await db.addAttempt({
        attemptId: 'att-demo-1',
        sessionId: histSessionId,
        codeSnapshot: `for num in range(1, 11):\n    print(num)`,
        testResult: '1/1 passed',
        executionStatus: 'passed',
        stdout: '1\n2\n3\n4\n5\n6\n7\n8\n9\n10',
        stderr: '',
        feedback: 'Using range(1, 11) includes 10 cleanly.',
        improvements: ['Adjusted loop stop value to 11'],
        remainingErrors: [],
        issueResolved: true,
        timestamp: new Date(Date.now() - 85820000).toISOString(),
      });
      await db.upsertLearningRecord(demoUser.userId, 'Simple Loops', 'range(1, n) upper bound exclusion', {
        attemptsInc: 2,
        hintsInc: 1,
        resolved: true,
        recommendedExerciseId: 'q-beg-2-add-two',
      });
    }

    if (demoUser.accountStatus !== 'active') {
      res.status(403).json({ error: 'Demo student account was deactivated by administrator.' });
      return;
    }

    const token = signAuthToken(demoUser.userId, demoUser.role);
    res.json({ token, user: toPublicUser(demoUser) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  app.put('/api/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const { name, programmingLevel, preferredLanguages } = req.body ?? {};
    const patch: Partial<User> = {};

    if (isNonEmptyString(name, 100)) {
      patch.name = name.trim();
    }
    if (programmingLevel) {
      patch.programmingLevel = normalizeSkillLevel(programmingLevel);
    }
    if (Array.isArray(preferredLanguages)) {
      const cleaned = preferredLanguages.filter((l): l is string => typeof l === 'string' && l.trim().length > 0);
      if (cleaned.length > 0) patch.preferredLanguages = cleaned;
    }

    const updated = await db.updateUser(user.userId, patch);
    res.json({ user: updated ? toPublicUser(updated) : user });
  });

  // ---- Questions & Materials (Authenticated Users) ----
  app.get('/api/questions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { language, difficulty, topic } = req.query;
    const allQuestions = await db.listQuestions();

    let unlockedLevels: SkillLevel[] = [...DIFFICULTY_LEVELS];
    let completedSet = new Set<string>();
    const assignedSet = new Set<string>(req.authUser!.assignedQuestionIds ?? []);
    let levelProgression = null;

    if (req.authUser!.role === 'student') {
      const [sessions, allAttempts] = await Promise.all([
        db.listSessions(req.authUser!.userId),
        db.listAttempts(),
      ]);
      const sessionIds = new Set(sessions.map((s) => s.sessionId));
      const learnerAttempts = allAttempts.filter((a) => sessionIds.has(a.sessionId));
      levelProgression = computeLevelProgression({
        allQuestions,
        sessions,
        attempts: learnerAttempts,
        manuallyUnlockedLevels: req.authUser!.unlockedLevels,
      });
      unlockedLevels = levelProgression.unlockedLevels;
      completedSet = new Set(levelProgression.completedQuestionIds);
    }

    let annotated = allQuestions.map((q) => {
      const assigned = assignedSet.has(q.questionId);
      const access =
        req.authUser!.role === 'student'
          ? isQuestionAccessible(q, unlockedLevels, req.authUser!.assignedQuestionIds)
          : { allowed: true };
      return {
        ...q,
        locked: !access.allowed,
        lockedReason: access.reason,
        completed: completedSet.has(q.questionId),
        assigned,
      };
    });

    if (typeof language === 'string' && language && language !== 'All') {
      annotated = annotated.filter((q) => q.programmingLanguage.toLowerCase() === language.toLowerCase());
    }
    if (typeof difficulty === 'string' && difficulty && difficulty !== 'All') {
      const normDiff = normalizeSkillLevel(difficulty);
      annotated = annotated.filter((q) => q.difficulty === normDiff);
    }
    if (typeof topic === 'string' && topic && topic !== 'All') {
      annotated = annotated.filter((q) => q.topic.toLowerCase().includes(topic.toLowerCase()));
    }
    res.json({ questions: annotated, levelProgression });
  });

  app.get('/api/materials', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { language, topic } = req.query;
    let materials = await db.listMaterials();
    if (typeof language === 'string' && language && language !== 'All') {
      materials = materials.filter((m) => m.programmingLanguage.toLowerCase() === language.toLowerCase());
    }
    if (typeof topic === 'string' && topic && topic !== 'All') {
      materials = materials.filter((m) => m.topic.toLowerCase().includes(topic.toLowerCase()));
    }
    res.json({ materials });
  });

  // ---- Student Dashboard ----
  app.get('/api/student/dashboard', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const learnerId = user.userId;
    const [sessions, records, allQuestions, allAttempts, allDiagnoses] = await Promise.all([
      db.listSessions(learnerId),
      db.listLearningRecords(learnerId),
      db.listQuestions(),
      db.listAttempts(),
      db.listAllDiagnoses(),
    ]);

    const sessionIds = new Set(sessions.map((s) => s.sessionId));
    const learnerAttempts = allAttempts.filter((a) => sessionIds.has(a.sessionId));
    const learnerDiagnoses = allDiagnoses.filter((d) => sessionIds.has(d.sessionId));

    const progressStats = computeEvidenceBasedProgress(records, sessions, learnerAttempts);
    const levelProgression = computeLevelProgression({
      allQuestions,
      sessions,
      attempts: learnerAttempts,
      manuallyUnlockedLevels: user.unlockedLevels,
    });

    const primaryWeakness =
      records.slice().sort((a, b) => a.progress - b.progress)[0]?.concept ?? 'Simple Loops';

    const recommendedExercise = recommendFollowUpExercise(
      primaryWeakness,
      levelProgression.unlockedLevels,
      levelProgression.recommendedLevel,
      levelProgression.completedQuestionIds,
      allQuestions,
      undefined,
      levelProgression.struggling
    );

    const assignedSet = new Set(user.assignedQuestionIds ?? []);
    const assignedQuestions = allQuestions.filter((q) => assignedSet.has(q.questionId));

    // Only show unlocked or explicitly assigned problems in recommendedList, starting from recommendedLevel
    const accessibleUncompleted = allQuestions.filter(
      (q) =>
        !levelProgression.completedQuestionIds.includes(q.questionId) &&
        isQuestionAccessible(q, levelProgression.unlockedLevels, user.assignedQuestionIds).allowed
    );
    const recommendedList = [
      ...accessibleUncompleted.filter((q) => q.difficulty === levelProgression.recommendedLevel),
      ...accessibleUncompleted.filter((q) => q.difficulty !== levelProgression.recommendedLevel),
    ].slice(0, 4);

    // Frequent mistakes aggregated from real diagnosis records
    const mistakeCounts = new Map<string, number>();
    for (const d of learnerDiagnoses) {
      mistakeCounts.set(d.issueCategory, (mistakeCounts.get(d.issueCategory) ?? 0) + 1);
    }
    const frequentMistakes = Array.from(mistakeCounts.entries()).map(([category, count]) => ({
      category,
      count,
    }));

    const totalAttempts = learnerAttempts.length;
    const accuracyPercent = totalAttempts > 0 ? Math.round((progressStats.resolvedAttempts / totalAttempts) * 100) : 0;
    const totalHintsUsed = sessions.reduce((sum, s) => sum + s.currentHintLevel, 0);

    res.json({
      stats: {
        totalSessions: sessions.length,
        completedExercises: progressStats.completedSessions,
        resolvedAttempts: progressStats.resolvedAttempts,
        accuracyPercent,
        totalHintsUsed,
        currentLevel: levelProgression.recommendedLevel,
        highestUnlockedLevel: levelProgression.highestUnlockedLevel,
        overallProgress: progressStats.overallProgress,
        masteredConcepts: progressStats.masteredConcepts,
        inProgressConcepts: progressStats.inProgressConcepts,
      },
      levelProgression,
      assignedQuestions,
      recentSessions: sessions.slice(0, 5),
      learningRecords: records,
      frequentMistakes,
      recommendedExercise,
      recommendedList,
    });
  });

  // ---- Sandbox Direct Run ----
  app.post('/api/sandbox/run', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { code, language, questionId } = req.body ?? {};
    if (!isNonEmptyString(code)) {
      res.status(400).json({ error: 'Code is required.' });
      return;
    }

    const settings = await db.getSettings();
    let testCases: TestCase[] = [];
    if (typeof questionId === 'string' && questionId) {
      const q = await db.getQuestionById(questionId);
      if (q) testCases = q.testCases;
    }

    const result = await executeInPythonSandbox(
      code,
      typeof language === 'string' ? language : 'Python',
      settings.sandboxExecutionEnabled,
      testCases
    );
    res.json({ sandboxResult: result });
  });

  // ---- Debugging Sessions (Core AI Socratic Workflow) ----
  app.get('/api/sessions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const sessions = await db.listSessions(req.authUser!.userId);
    const diagnoses = await db.listAllDiagnoses();
    const diagMap = new Map(diagnoses.map((d) => [d.sessionId, d]));
    res.json({
      sessions: sessions.map((s) => ({
        ...s,
        diagnosis: diagMap.get(s.sessionId) ?? null,
      })),
    });
  });

  app.get('/api/sessions/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = await db.getSessionById(String(req.params.id));
    if (!session) {
      res.status(404).json({ error: 'Debugging session not found.' });
      return;
    }
    if (
      session.learnerId !== req.authUser!.userId &&
      req.authUser!.role !== 'admin' &&
      req.authUser!.role !== 'instructor'
    ) {
      res.status(403).json({ error: 'Access denied to this debugging session.' });
      return;
    }

    const [diagnosis, turns, attempts, settings, question] = await Promise.all([
      db.getDiagnosisBySession(session.sessionId),
      db.listDialogueTurns(session.sessionId),
      db.listAttempts(session.sessionId),
      db.getSettings(),
      session.questionId ? db.getQuestionById(session.questionId) : Promise.resolve(null),
    ]);

    res.json({ session, diagnosis, turns, attempts, settings, question });
  });

  app.post('/api/sessions/start', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { code, language, skillLevel, errorText, problemContext, questionId, title } = req.body ?? {};
    const workflow: AgentWorkflowStep[] = [];

    if (!isNonEmptyString(code)) {
      res.status(400).json({ error: 'Please paste or write your code before submitting.' });
      return;
    }

    const lang = isNonEmptyString(language, 40) ? language.trim() : 'Python';
    const errText = typeof errorText === 'string' ? errorText.trim() : '';
    const ctxText = typeof problemContext === 'string' ? problemContext.trim() : '';

    const settings = await db.getSettings();
    let linkedQuestion: Question | null = null;
    if (typeof questionId === 'string' && questionId) {
      linkedQuestion = await db.getQuestionById(questionId);
    }

    let level = linkedQuestion
      ? normalizeSkillLevel(linkedQuestion.difficulty)
      : normalizeSkillLevel(skillLevel ?? req.authUser!.programmingLevel);

    if (req.authUser!.role === 'student') {
      const [allQuestions, sessions, allAttempts] = await Promise.all([
        db.listQuestions(),
        db.listSessions(req.authUser!.userId),
        db.listAttempts(),
      ]);
      const sessionIds = new Set(sessions.map((s) => s.sessionId));
      const prog = computeLevelProgression({
        allQuestions,
        sessions,
        attempts: allAttempts.filter((a) => sessionIds.has(a.sessionId)),
        manuallyUnlockedLevels: req.authUser!.unlockedLevels,
      });

      if (linkedQuestion) {
        const access = isQuestionAccessible(linkedQuestion, prog.unlockedLevels, req.authUser!.assignedQuestionIds);
        if (!access.allowed) {
          res.status(403).json({ error: access.reason });
          return;
        }
      } else if (!prog.unlockedLevels.includes(level)) {
        res.status(403).json({
          error: `${level} difficulty is locked. Complete previous levels first or ask an admin to unlock it.`,
        });
        return;
      }
    }

    workflow.push({
      step: 1,
      label: 'Validate Submission & Level',
      status: 'completed',
      detail: `Validated ${lang} code (${code.split('\n').length} lines) at ${level} difficulty.`,
    });

    // Step 2: Run in isolated Python sandbox if enabled
    const sandboxResult = await executeInPythonSandbox(
      code,
      lang,
      settings.sandboxExecutionEnabled,
      linkedQuestion?.testCases ?? []
    );

    workflow.push({
      step: 2,
      label: 'Isolated Sandbox Check',
      status: sandboxResult.executed ? 'completed' : 'skipped',
      detail: sandboxResult.executed
        ? `Executed in ${sandboxResult.durationMs}ms · status: ${sandboxResult.executionStatus}`
        : sandboxResult.reason || 'Sandbox skipped',
    });

    // Step 3: Gemini AI Bug Diagnosis + Opening Socratic Question
    let aiResult;
    try {
      aiResult = await analyzeBugAndStartSocratic({
        code,
        language: lang,
        skillLevel: level,
        errorText: errText,
        problemContext: ctxText || linkedQuestion?.expectedBehavior || '',
        sandboxResult,
        strictMode: settings.strictNoAnswerMode,
      });
      workflow.push({
        step: 3,
        label: 'Bug Analysis & Socratic Formulation',
        status: 'completed',
        detail: `Identified ${aiResult.issueCategory} (${aiResult.confidence}% confidence) at ${aiResult.suspectedLocation}.`,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, workflow });
      return;
    }

    const sessionId = `ses-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    const session: DebuggingSession = {
      sessionId,
      learnerId: req.authUser!.userId,
      questionId: linkedQuestion?.questionId,
      title:
        (isNonEmptyString(title, 120) ? title.trim() : '') ||
        linkedQuestion?.title ||
        `${lang} ${aiResult.issueCategory} Session`,
      language: lang,
      skillLevel: level,
      codeSnapshot: code,
      errorText: errText,
      problemContext: ctxText || linkedQuestion?.expectedBehavior || 'Understand and fix the error.',
      status: 'active',
      currentHintLevel: 0,
      strictMode: settings.strictNoAnswerMode,
      startedAt: now,
    };

    const diagnosis: Diagnosis = {
      diagnosisId: `diag-${crypto.randomUUID().slice(0, 8)}`,
      sessionId,
      issueCategory: aiResult.issueCategory,
      suspectedLocation: aiResult.suspectedLocation,
      suspectedLine: aiResult.suspectedLine,
      explanation: aiResult.explanation,
      confidence: aiResult.confidence,
      conceptTag: aiResult.conceptTag,
      createdAt: now,
    };

    const openingTurn: DialogueTurn = {
      turnId: `turn-${crypto.randomUUID().slice(0, 8)}`,
      sessionId,
      role: 'tutor',
      questionOrResponse: aiResult.firstQuestion,
      hintLevel: 0,
      hintLabel: HINT_LEVEL_LABELS[0],
      createdAt: now,
    };

    const initialAttempt: Attempt = {
      attemptId: `att-${crypto.randomUUID().slice(0, 8)}`,
      sessionId,
      codeSnapshot: code,
      testResult: sandboxResult.executed
        ? sandboxResult.executionStatus === 'passed'
          ? 'Initial code ran without runtime exceptions'
          : sandboxResult.stderr || 'Test check did not pass'
        : sandboxResult.reason || 'Not executed',
      executionStatus: sandboxResult.executionStatus,
      stdout: sandboxResult.stdout,
      stderr: sandboxResult.stderr,
      feedback: 'Initial buggy submission logged for baseline comparison.',
      improvements: [],
      remainingErrors: [aiResult.issueCategory],
      issueResolved: false,
      timestamp: now,
    };

    await db.createSession(session);
    await db.saveDiagnosis(diagnosis);
    await db.addDialogueTurn(openingTurn);
    await db.addAttempt(initialAttempt);
    await db.upsertLearningRecord(req.authUser!.userId, aiResult.conceptTag, aiResult.issueCategory, {
      attemptsInc: 1,
      hintsInc: 0,
      resolved: false,
    });

    workflow.push({
      step: 4,
      label: 'Persist Session & Learning Profile',
      status: 'completed',
      detail: `Saved session ${sessionId} and updated learning record for ${aiResult.conceptTag}.`,
    });

    res.status(201).json({
      session,
      diagnosis,
      turns: [openingTurn],
      attempts: [initialAttempt],
      sandboxResult,
      workflow,
      clarificationNeeded: aiResult.clarificationNeeded,
    });
  });

  app.post('/api/sessions/:id/turn', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = await db.getSessionById(String(req.params.id));
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (session.learnerId !== req.authUser!.userId && req.authUser!.role !== 'admin') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const { action, message, latestCode } = req.body ?? {};
    const turnAction: 'answer' | 'request_hint' = action === 'request_hint' ? 'request_hint' : 'answer';

    if (turnAction === 'answer' && !isNonEmptyString(message, 4000)) {
      res.status(400).json({ error: 'Please write your answer or reasoning before sending.' });
      return;
    }

    const [diagnosis, history, settings] = await Promise.all([
      db.getDiagnosisBySession(session.sessionId),
      db.listDialogueTurns(session.sessionId),
      db.getSettings(),
    ]);

    if (!diagnosis) {
      res.status(400).json({ error: 'Session diagnosis missing.' });
      return;
    }

    const activeCode = isNonEmptyString(latestCode) ? latestCode : session.codeSnapshot;

    let aiTurn;
    try {
      aiTurn = await evaluateStudentTurn({
        code: activeCode,
        language: session.language,
        skillLevel: session.skillLevel,
        diagnosis,
        history,
        currentHintLevel: session.currentHintLevel,
        maxHintLevel: settings.maxHintLevel,
        action: turnAction,
        studentAnswer: typeof message === 'string' ? message.trim() : '',
        strictMode: session.strictMode && settings.strictNoAnswerMode,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    const now = new Date().toISOString();
    const newTurns: DialogueTurn[] = [];

    if (turnAction === 'answer') {
      const studentTurn: DialogueTurn = {
        turnId: `turn-${crypto.randomUUID().slice(0, 8)}`,
        sessionId: session.sessionId,
        role: 'student',
        questionOrResponse: String(message).trim(),
        hintLevel: session.currentHintLevel,
        learnerAnswer: String(message).trim(),
        evaluation: aiTurn.evaluation,
        createdAt: now,
      };
      await db.addDialogueTurn(studentTurn);
      newTurns.push(studentTurn);
    }

    const tutorTurn: DialogueTurn = {
      turnId: `turn-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: session.sessionId,
      role: 'tutor',
      questionOrResponse: aiTurn.tutorMessage,
      hintLevel: aiTurn.nextHintLevel,
      hintLabel: HINT_LEVEL_LABELS[aiTurn.nextHintLevel],
      evaluation: aiTurn.evaluation,
      createdAt: new Date(Date.now() + 10).toISOString(),
    };
    await db.addDialogueTurn(tutorTurn);
    newTurns.push(tutorTurn);

    const hintIncreased = aiTurn.nextHintLevel > session.currentHintLevel;
    const updatedSession = await db.updateSession(session.sessionId, {
      currentHintLevel: aiTurn.nextHintLevel,
    });

    if (hintIncreased) {
      await db.upsertLearningRecord(session.learnerId, diagnosis.conceptTag, diagnosis.issueCategory, {
        hintsInc: 1,
      });
    }

    const workflow: AgentWorkflowStep[] = [
      {
        step: 1,
        label: turnAction === 'request_hint' ? 'Escalate Progressive Hint' : 'Evaluate Student Reasoning',
        status: 'completed',
        detail: aiTurn.evaluation,
      },
      {
        step: 2,
        label: 'Apply Strict No-Answer Guard',
        status: 'completed',
        detail: `Level ${aiTurn.nextHintLevel} (${HINT_LEVEL_LABELS[aiTurn.nextHintLevel]})`,
      },
    ];

    res.json({
      session: updatedSession,
      newTurns,
      evaluation: aiTurn.evaluation,
      studentUnderstood: aiTurn.studentUnderstood,
      workflow,
    });
  });

  app.post('/api/sessions/:id/revise', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = await db.getSessionById(String(req.params.id));
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (session.learnerId !== req.authUser!.userId && req.authUser!.role !== 'admin') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const { revisedCode } = req.body ?? {};
    if (!isNonEmptyString(revisedCode)) {
      res.status(400).json({ error: 'Revised code cannot be empty.' });
      return;
    }

    const [diagnosis, settings, question] = await Promise.all([
      db.getDiagnosisBySession(session.sessionId),
      db.getSettings(),
      session.questionId ? db.getQuestionById(session.questionId) : Promise.resolve(null),
    ]);
    if (!diagnosis) {
      res.status(400).json({ error: 'Diagnosis missing for this session.' });
      return;
    }

    const workflow: AgentWorkflowStep[] = [];
    const sandboxResult = await executeInPythonSandbox(
      revisedCode,
      session.language,
      settings.sandboxExecutionEnabled,
      question?.testCases ?? []
    );
    workflow.push({
      step: 1,
      label: 'Run Revised Code in Sandbox',
      status: sandboxResult.executed ? 'completed' : 'skipped',
      detail: sandboxResult.executed
        ? `Status: ${sandboxResult.executionStatus} (${sandboxResult.durationMs}ms)`
        : sandboxResult.reason || 'Skipped',
    });

    let evalResult;
    try {
      evalResult = await evaluateRevisedAttempt({
        originalCode: session.codeSnapshot,
        revisedCode,
        language: session.language,
        skillLevel: session.skillLevel,
        diagnosis,
        problemContext: session.problemContext,
        sandboxResult,
        strictMode: session.strictMode && settings.strictNoAnswerMode,
      });
      workflow.push({
        step: 2,
        label: 'Verify Against Original Issue',
        status: 'completed',
        detail: evalResult.issueResolved ? 'Original issue resolved!' : 'Remaining issue detected.',
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, sandboxResult, workflow });
      return;
    }

    const now = new Date().toISOString();
    const passedCount = sandboxResult.testResults.filter((t) => t.passed).length;
    const testResultLabel = sandboxResult.testResults.length
      ? `${passedCount}/${sandboxResult.testResults.length} test cases passed`
      : sandboxResult.executed
        ? sandboxResult.executionStatus === 'passed'
          ? 'Clean execution (no runtime errors)'
          : sandboxResult.stderr || 'Runtime error'
        : sandboxResult.reason || 'Static evaluation';

    const attempt: Attempt = {
      attemptId: `att-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: session.sessionId,
      codeSnapshot: revisedCode,
      testResult: testResultLabel,
      executionStatus: sandboxResult.executionStatus,
      stdout: sandboxResult.stdout,
      stderr: sandboxResult.stderr,
      feedback: evalResult.feedback,
      improvements: evalResult.improvements,
      remainingErrors: evalResult.remainingErrors,
      issueResolved: evalResult.issueResolved,
      timestamp: now,
    };

    await db.addAttempt(attempt);
    await db.updateSession(session.sessionId, { codeSnapshot: revisedCode });

    const feedbackTurn: DialogueTurn = {
      turnId: `turn-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: session.sessionId,
      role: 'tutor',
      questionOrResponse: evalResult.issueResolved
        ? `${evalResult.feedback} ${evalResult.nextQuestion}`
        : `${evalResult.feedback} Next question: ${evalResult.nextQuestion}`,
      hintLevel: session.currentHintLevel,
      hintLabel: evalResult.issueResolved ? 'Verification Passed' : 'Revision Feedback',
      createdAt: now,
    };
    await db.addDialogueTurn(feedbackTurn);

    await db.upsertLearningRecord(session.learnerId, diagnosis.conceptTag, diagnosis.issueCategory, {
      attemptsInc: 1,
      resolved: evalResult.issueResolved,
    });

    workflow.push({
      step: 3,
      label: 'Log Attempt & Update Evidence',
      status: 'completed',
      detail: evalResult.issueResolved
        ? `Recorded verified resolution for ${diagnosis.conceptTag}.`
        : 'Recorded attempt and updated Socratic guidance.',
    });

    res.json({
      attempt,
      sandboxResult,
      feedbackTurn,
      issueResolved: evalResult.issueResolved,
      workflow,
    });
  });

  app.post('/api/sessions/:id/complete', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = await db.getSessionById(String(req.params.id));
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (session.learnerId !== req.authUser!.userId && req.authUser!.role !== 'admin') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const [diagnosis, attempts, allQuestions, allSessions, allAttempts] = await Promise.all([
      db.getDiagnosisBySession(session.sessionId),
      db.listAttempts(session.sessionId),
      db.listQuestions(),
      db.listSessions(session.learnerId),
      db.listAttempts(),
    ]);

    if (!diagnosis) {
      res.status(400).json({ error: 'Diagnosis missing.' });
      return;
    }

    let notes;
    try {
      notes = await generateSummaryNotes({
        problemContext: session.problemContext,
        skillLevel: session.skillLevel,
        diagnosis,
        attempts,
        hintsUsed: session.currentHintLevel,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    const latestAttempt = attempts[attempts.length - 1];
    const hasResolution = attempts.some((a) => a.issueResolved);
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const startedMs = new Date(session.startedAt).getTime();
    const completionTimeSec = Number.isFinite(startedMs) ? Math.max(1, Math.round((nowMs - startedMs) / 1000)) : 1;

    // Recompute progression including this completed session
    const learnerOwner = await db.findUserById(session.learnerId);
    const updatedSessionsSnapshot = allSessions.map((s) =>
      s.sessionId === session.sessionId
        ? { ...s, status: 'completed' as const, completedAt: now, completionTimeSec }
        : s
    );
    const learnerSessionIds = new Set(updatedSessionsSnapshot.map((s) => s.sessionId));
    const prog = computeLevelProgression({
      allQuestions,
      sessions: updatedSessionsSnapshot,
      attempts: allAttempts.filter((a) => learnerSessionIds.has(a.sessionId)),
      manuallyUnlockedLevels: learnerOwner?.unlockedLevels ?? req.authUser!.unlockedLevels,
    });

    if (learnerOwner && learnerOwner.role === 'student') {
      await db.updateUser(learnerOwner.userId, {
        unlockedLevels: prog.unlockedLevels,
        programmingLevel: prog.recommendedLevel,
      });
    }

    const recommended = recommendFollowUpExercise(
      diagnosis.conceptTag,
      prog.unlockedLevels,
      prog.recommendedLevel,
      prog.completedQuestionIds,
      allQuestions,
      session.questionId,
      prog.struggling
    );

    const summary = {
      originalProblem: session.problemContext,
      identifiedError: diagnosis.explanation,
      errorCategory: diagnosis.issueCategory,
      conceptsLearned: notes.conceptsLearned,
      attemptsCount: attempts.length,
      hintsUsed: session.currentHintLevel,
      completionTimeSec,
      finalTestResult: latestAttempt?.testResult ?? 'No revision submitted',
      progressDelta: hasResolution ? 40 : 15,
      evidenceNote: notes.evidenceNote,
      recommendedQuestionId: recommended?.questionId,
      recommendedQuestionTitle: recommended?.title,
      generatedAt: now,
    };

    const updatedSession = await db.updateSession(session.sessionId, {
      status: 'completed',
      completedAt: now,
      completionTimeSec,
      summary,
    });

    if (recommended) {
      await db.upsertLearningRecord(session.learnerId, diagnosis.conceptTag, diagnosis.issueCategory, {
        recommendedExerciseId: recommended.questionId,
      });
    }

    res.json({ session: updatedSession, summary, recommendedExercise: recommended, levelProgression: prog });
  });

  // ---- Admin Routes ----
  app.get('/api/admin/overview', requireAuth, requireRoles(['admin']), async (_req, res) => {
    const [users, questions, sessions, diagnoses, attempts, materials, records] = await Promise.all([
      db.listUsers(),
      db.listQuestions(),
      db.listSessions(),
      db.listAllDiagnoses(),
      db.listAttempts(),
      db.listMaterials(),
      db.listLearningRecords(),
    ]);

    const students = users.filter((u) => u.role === 'student');
    const activeStudents = students.filter((u) => u.accountStatus === 'active');
    const completedSessions = sessions.filter((s) => s.status === 'completed');
    const pendingSessions = sessions.filter((s) => s.status === 'active');

    // Error categories count
    const errorCategoryMap = new Map<string, number>();
    for (const d of diagnoses) {
      errorCategoryMap.set(d.issueCategory, (errorCategoryMap.get(d.issueCategory) ?? 0) + 1);
    }
    const errorBreakdown = Array.from(errorCategoryMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    // Language usage
    const langMap = new Map<string, number>();
    for (const s of sessions) {
      langMap.set(s.language, (langMap.get(s.language) ?? 0) + 1);
    }
    const languageUsage = Array.from(langMap.entries()).map(([language, count]) => ({ language, count }));

    // Weekly activity (last 7 days from actual session timestamps)
    const dayCounts = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      dayCounts.set(d, 0);
    }
    for (const s of sessions) {
      const day = s.startedAt.slice(0, 10);
      if (dayCounts.has(day)) {
        dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);
      }
    }
    const weeklyActivity = Array.from(dayCounts.entries()).map(([date, count]) => ({
      date: date.slice(5),
      count,
    }));

    res.json({
      kpis: {
        totalStudents: students.length,
        activeStudents: activeStudents.length,
        totalQuestions: questions.length,
        totalMaterials: materials.length,
        totalSessions: sessions.length,
        completedSessions: completedSessions.length,
        pendingSessions: pendingSessions.length,
        totalAttempts: attempts.length,
        resolvedAttempts: attempts.filter((a) => a.issueResolved).length,
      },
      errorBreakdown,
      languageUsage,
      weeklyActivity,
      struggleTopics: records
        .slice()
        .sort((a, b) => b.hintsUsed - a.hintsUsed)
        .slice(0, 5),
    });
  });

  app.get('/api/admin/students', requireAuth, requireRoles(['admin']), async (_req, res) => {
    const [users, sessions, records, allAttempts, allQuestions] = await Promise.all([
      db.listUsers(),
      db.listSessions(),
      db.listLearningRecords(),
      db.listAttempts(),
      db.listQuestions(),
    ]);
    const nonAdminUsers = users
      .filter((u) => u.role !== 'admin')
      .map((u) => {
        const userSessions = sessions.filter((s) => s.learnerId === u.userId);
        const userRecords = records.filter((r) => r.learnerId === u.userId);
        const sessionIds = new Set(userSessions.map((s) => s.sessionId));
        const userAttempts = allAttempts.filter((a) => sessionIds.has(a.sessionId));
        const prog = computeLevelProgression({
          allQuestions,
          sessions: userSessions,
          attempts: userAttempts,
          manuallyUnlockedLevels: u.unlockedLevels,
        });
        const resolvedCount = userAttempts.filter((a) => a.issueResolved).length;
        const accuracyPercent = userAttempts.length ? Math.round((resolvedCount / userAttempts.length) * 100) : 0;
        const totalHintsUsed = userSessions.reduce((sum, s) => sum + s.currentHintLevel, 0);
        const completedWithTime = userSessions.filter((s) => typeof s.completionTimeSec === 'number');
        const avgCompletionTimeSec = completedWithTime.length
          ? Math.round(
              completedWithTime.reduce((sum, s) => sum + (s.completionTimeSec ?? 0), 0) / completedWithTime.length
            )
          : 0;

        return {
          ...toPublicUser(u),
          unlockedLevels: prog.unlockedLevels,
          assignedQuestionIds: u.assignedQuestionIds ?? [],
          sessionCount: userSessions.length,
          completedCount: userSessions.filter((s) => s.status === 'completed').length,
          avgProgress: userRecords.length
            ? Math.round(userRecords.reduce((sum, r) => sum + r.progress, 0) / userRecords.length)
            : 0,
          accuracyPercent,
          totalHintsUsed,
          avgCompletionTimeSec,
          struggling: prog.struggling,
          levelProgression: prog,
        };
      });

    res.json({ users: nonAdminUsers });
  });

  app.patch('/api/admin/students/:id', requireAuth, requireRoles(['admin']), async (req, res) => {
    const targetId = String(req.params.id);
    const target = await db.findUserById(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.role === 'admin') {
      res.status(400).json({ error: 'Cannot modify administrator account here.' });
      return;
    }

    const {
      name,
      programmingLevel,
      unlockedLevels,
      assignedQuestionIds,
      accountStatus,
      role,
      assignedInstructorId,
      instructorPermissions,
    } = req.body ?? {};
    const patch: Partial<User> = {};
    if (isNonEmptyString(name, 100)) patch.name = name.trim();
    if (Array.isArray(unlockedLevels)) {
      const cleaned = Array.from(new Set(unlockedLevels.map((l) => normalizeSkillLevel(l))));
      if (!cleaned.includes('Beginner')) cleaned.unshift('Beginner');
      patch.unlockedLevels = cleaned;
      if (!programmingLevel) {
        const ordered = DIFFICULTY_LEVELS.filter((lvl) => cleaned.includes(lvl));
        patch.programmingLevel = ordered[ordered.length - 1] ?? 'Beginner';
      }
    }
    if (programmingLevel) {
      const lvl = normalizeSkillLevel(programmingLevel);
      patch.programmingLevel = lvl;
      // Ensure explicitly assigned level is also unlocked
      const baseUnlocked = patch.unlockedLevels ?? target.unlockedLevels ?? ['Beginner'];
      if (!baseUnlocked.includes(lvl)) {
        patch.unlockedLevels = [...baseUnlocked, lvl];
      }
    }
    if (Array.isArray(assignedQuestionIds)) {
      const allQs = await db.listQuestions();
      const validIds = new Set(allQs.map((q) => q.questionId));
      patch.assignedQuestionIds = assignedQuestionIds.filter(
        (id): id is string => typeof id === 'string' && validIds.has(id)
      );
    }
    if (accountStatus === 'active' || accountStatus === 'inactive') patch.accountStatus = accountStatus;
    if (role === 'student' || role === 'instructor') patch.role = role;
    if (typeof assignedInstructorId === 'string') patch.assignedInstructorId = assignedInstructorId;
    if (instructorPermissions && typeof instructorPermissions === 'object') {
      patch.instructorPermissions = {
        canViewAllStudents: Boolean(instructorPermissions.canViewAllStudents),
        canAssignMaterials: Boolean(instructorPermissions.canAssignMaterials),
      };
    }

    const updated = await db.updateUser(targetId, patch);
    res.json({ user: updated ? toPublicUser(updated) : null });
  });

  app.post('/api/admin/questions', requireAuth, requireRoles(['admin']), async (req: AuthenticatedRequest, res) => {
    const {
      title,
      description,
      programmingLanguage,
      difficulty,
      orderIndex,
      topic,
      sampleInput,
      starterCode,
      defaultErrorText,
      expectedBehavior,
      expectedOutput,
      testCases,
    } = req.body ?? {};

    if (!isNonEmptyString(title, 160) || !isNonEmptyString(description, 2000) || !isNonEmptyString(topic, 100)) {
      res.status(400).json({ error: 'Title, description, and topic are required.' });
      return;
    }

    const normDiff = normalizeSkillLevel(difficulty);
    const existingQs = await db.listQuestions();
    const sameLevelCount = existingQs.filter((q) => q.difficulty === normDiff).length;
    const parsedOrder = Number(orderIndex);

    const question: Question = {
      questionId: `q-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      description: description.trim(),
      programmingLanguage: isNonEmptyString(programmingLanguage, 40) ? programmingLanguage.trim() : 'Python',
      difficulty: normDiff,
      orderIndex: Number.isFinite(parsedOrder) && parsedOrder >= 1 ? Math.round(parsedOrder) : sameLevelCount + 1,
      topic: topic.trim(),
      sampleInput: typeof sampleInput === 'string' ? sampleInput.trim() : '',
      starterCode: typeof starterCode === 'string' ? starterCode : '',
      buggyExampleCode: typeof starterCode === 'string' ? starterCode : '',
      defaultErrorText: typeof defaultErrorText === 'string' ? defaultErrorText.trim() : '',
      expectedBehavior: isNonEmptyString(expectedBehavior, 1000) ? expectedBehavior.trim() : description.trim(),
      expectedOutput: typeof expectedOutput === 'string' ? expectedOutput : '',
      testCases: Array.isArray(testCases)
        ? testCases.map((tc, i) => ({
            id: typeof tc?.id === 'string' ? tc.id : `tc-${i + 1}`,
            description: String(tc?.description ?? 'Output check'),
            assertionCode: String(tc?.assertionCode ?? ''),
            expectedOutput: typeof tc?.expectedOutput === 'string' ? tc.expectedOutput : undefined,
          }))
        : [],
      createdBy: req.authUser!.userId,
      createdAt: new Date().toISOString(),
    };

    await db.createQuestion(question);
    res.status(201).json({ question });
  });

  app.put('/api/admin/questions/:id', requireAuth, requireRoles(['admin']), async (req, res) => {
    const qId = String(req.params.id);
    const patch: Partial<Question> = {};
    const {
      title,
      description,
      programmingLanguage,
      difficulty,
      orderIndex,
      topic,
      sampleInput,
      starterCode,
      expectedBehavior,
      expectedOutput,
      testCases,
    } = req.body ?? {};

    if (isNonEmptyString(title, 160)) patch.title = title.trim();
    if (isNonEmptyString(description, 2000)) patch.description = description.trim();
    if (isNonEmptyString(programmingLanguage, 40)) patch.programmingLanguage = programmingLanguage.trim();
    if (difficulty) patch.difficulty = normalizeSkillLevel(difficulty);
    if (typeof orderIndex === 'number' && Number.isFinite(orderIndex) && orderIndex >= 1) {
      patch.orderIndex = Math.round(orderIndex);
    }
    if (isNonEmptyString(topic, 100)) patch.topic = topic.trim();
    if (typeof sampleInput === 'string') patch.sampleInput = sampleInput.trim();
    if (typeof starterCode === 'string') patch.starterCode = starterCode;
    if (typeof expectedBehavior === 'string') patch.expectedBehavior = expectedBehavior;
    if (typeof expectedOutput === 'string') patch.expectedOutput = expectedOutput;
    if (Array.isArray(testCases)) {
      patch.testCases = testCases.map((tc, i) => ({
        id: typeof tc?.id === 'string' ? tc.id : `tc-${i + 1}`,
        description: String(tc?.description ?? 'Output check'),
        assertionCode: String(tc?.assertionCode ?? ''),
        expectedOutput: typeof tc?.expectedOutput === 'string' ? tc.expectedOutput : undefined,
      }));
    }

    const updated = await db.updateQuestion(qId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ question: updated });
  });

  app.delete('/api/admin/questions/:id', requireAuth, requireRoles(['admin']), async (req, res) => {
    const ok = await db.deleteQuestion(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/admin/materials', requireAuth, requireRoles(['admin']), async (req: AuthenticatedRequest, res) => {
    const { title, description, materialType, fileURL, contentBody, programmingLanguage, topic } = req.body ?? {};
    if (!isNonEmptyString(title, 160) || !isNonEmptyString(description, 2000) || !isNonEmptyString(topic, 100)) {
      res.status(400).json({ error: 'Title, description, and topic are required.' });
      return;
    }

    const cleanUrl = typeof fileURL === 'string' ? fileURL.trim() : '';
    if (cleanUrl && !isSafeResourceUrl(cleanUrl)) {
      res.status(400).json({ error: 'Resource URL must start with https://, http://, or /' });
      return;
    }

    const material: LearningMaterial = {
      materialId: `mat-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      description: description.trim(),
      materialType:
        materialType === 'pdf' ||
        materialType === 'tutorial' ||
        materialType === 'example' ||
        materialType === 'exercise'
          ? materialType
          : 'notes',
      fileURL: cleanUrl,
      contentBody: typeof contentBody === 'string' ? contentBody.trim() : '',
      programmingLanguage: isNonEmptyString(programmingLanguage, 40) ? programmingLanguage.trim() : 'Python',
      topic: topic.trim(),
      uploadedBy: req.authUser!.userId,
      createdAt: new Date().toISOString(),
    };

    await db.createMaterial(material);
    res.status(201).json({ material });
  });

  app.delete('/api/admin/materials/:id', requireAuth, requireRoles(['admin']), async (req, res) => {
    const ok = await db.deleteMaterial(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Material not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/admin/sessions', requireAuth, requireRoles(['admin']), async (_req, res) => {
    const [sessions, users, diagnoses, attempts] = await Promise.all([
      db.listSessions(),
      db.listUsers(),
      db.listAllDiagnoses(),
      db.listAttempts(),
    ]);
    const userMap = new Map(users.map((u) => [u.userId, u.name]));
    const diagMap = new Map(diagnoses.map((d) => [d.sessionId, d]));

    const enriched = sessions.map((s) => ({
      ...s,
      learnerName: userMap.get(s.learnerId) ?? 'Student',
      diagnosis: diagMap.get(s.sessionId) ?? null,
      attemptCount: attempts.filter((a) => a.sessionId === s.sessionId).length,
    }));

    res.json({ sessions: enriched });
  });

  app.get('/api/admin/settings', requireAuth, requireRoles(['admin']), async (_req, res) => {
    const settings = await db.getSettings();
    res.json({ settings });
  });

  app.put('/api/admin/settings', requireAuth, requireRoles(['admin']), async (req, res) => {
    const { strictNoAnswerMode, sandboxExecutionEnabled, maxHintLevel, supportedLanguages } = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof strictNoAnswerMode === 'boolean') patch.strictNoAnswerMode = strictNoAnswerMode;
    if (typeof sandboxExecutionEnabled === 'boolean') patch.sandboxExecutionEnabled = sandboxExecutionEnabled;
    if (maxHintLevel === 1 || maxHintLevel === 2 || maxHintLevel === 3 || maxHintLevel === 4) {
      patch.maxHintLevel = maxHintLevel;
    }
    if (Array.isArray(supportedLanguages)) {
      const cleaned = supportedLanguages.filter((l): l is string => typeof l === 'string' && l.trim().length > 0);
      if (cleaned.length > 0) patch.supportedLanguages = cleaned;
    }
    const updated = await db.updateSettings(patch);
    res.json({ settings: updated });
  });

  // ---- Instructor Route ----
  app.get('/api/instructor/overview', requireAuth, requireRoles(['instructor', 'admin']), async (req: AuthenticatedRequest, res) => {
    const caller = req.authUser!;
    const [users, sessions, diagnoses, records, materials] = await Promise.all([
      db.listUsers(),
      db.listSessions(),
      db.listAllDiagnoses(),
      db.listLearningRecords(),
      db.listMaterials(),
    ]);

    const students = users.filter((u) => {
      if (u.role !== 'student') return false;
      if (caller.role === 'admin' || caller.instructorPermissions?.canViewAllStudents) return true;
      return u.assignedInstructorId === caller.userId;
    });

    const studentIds = new Set(students.map((s) => s.userId));
    const relevantSessions = sessions.filter((s) => studentIds.has(s.learnerId));
    const relevantSessionIds = new Set(relevantSessions.map((s) => s.sessionId));
    const relevantDiagnoses = diagnoses.filter((d) => relevantSessionIds.has(d.sessionId));

    const mistakeCounts = new Map<string, number>();
    for (const d of relevantDiagnoses) {
      mistakeCounts.set(d.issueCategory, (mistakeCounts.get(d.issueCategory) ?? 0) + 1);
    }

    res.json({
      students: students.map((s) => {
        const stuSessions = relevantSessions.filter((se) => se.learnerId === s.userId);
        const stuRecords = records.filter((r) => r.learnerId === s.userId);
        return {
          ...toPublicUser(s),
          sessionCount: stuSessions.length,
          completedCount: stuSessions.filter((se) => se.status === 'completed').length,
          avgProgress: stuRecords.length
            ? Math.round(stuRecords.reduce((sum, r) => sum + r.progress, 0) / stuRecords.length)
            : 0,
        };
      }),
      commonMistakes: Array.from(mistakeCounts.entries()).map(([category, count]) => ({ category, count })),
      materials,
      recentSessions: relevantSessions.slice(0, 10),
    });
  });

  // ---- Vite Dev Middleware or Static Production Build ----
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ThinkCode server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ThinkCode server:', err);
  process.exit(1);
});
