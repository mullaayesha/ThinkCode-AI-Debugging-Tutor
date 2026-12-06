export type UserRole = 'admin' | 'student' | 'instructor';
export type SkillLevel = 'Beginner' | 'Medium' | 'Advanced' | 'Extreme';
export type AccountStatus = 'active' | 'inactive';
export type HintLevel = 0 | 1 | 2 | 3 | 4;

export const DIFFICULTY_LEVELS: SkillLevel[] = ['Beginner', 'Medium', 'Advanced', 'Extreme'];

export interface InstructorPermissions {
  canViewAllStudents: boolean;
  canAssignMaterials: boolean;
}

export interface User {
  userId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  programmingLevel: SkillLevel;
  unlockedLevels: SkillLevel[];
  assignedQuestionIds?: string[];
  preferredLanguages: string[];
  accountStatus: AccountStatus;
  assignedInstructorId?: string;
  instructorPermissions?: InstructorPermissions;
  createdAt: string;
}

export type PublicUser = Omit<User, 'passwordHash'>;

export interface TestCase {
  id: string;
  description: string;
  assertionCode: string;
  expectedOutput?: string;
}

export interface Question {
  questionId: string;
  title: string;
  description: string;
  programmingLanguage: string;
  difficulty: SkillLevel;
  orderIndex?: number;
  topic: string;
  starterCode: string;
  buggyExampleCode?: string;
  defaultErrorText?: string;
  sampleInput?: string;
  expectedBehavior: string;
  expectedOutput: string;
  testCases: TestCase[];
  createdBy: string;
  createdAt: string;
}

export interface LevelProgressSummary {
  level: SkillLevel;
  unlocked: boolean;
  manuallyUnlocked: boolean;
  completed: boolean;
  totalQuestions: number;
  completedQuestions: number;
  progressPercent: number;
  accuracyPercent: number;
  totalAttempts: number;
  hintsUsed: number;
  avgCompletionTimeSec: number;
  lockedReason?: string;
}

export interface SessionSummary {
  originalProblem: string;
  identifiedError: string;
  errorCategory: string;
  conceptsLearned: string[];
  attemptsCount: number;
  hintsUsed: number;
  completionTimeSec: number;
  finalTestResult: string;
  progressDelta: number;
  evidenceNote: string;
  recommendedQuestionId?: string;
  recommendedQuestionTitle?: string;
  generatedAt: string;
}

export interface DebuggingSession {
  sessionId: string;
  learnerId: string;
  questionId?: string;
  title: string;
  language: string;
  skillLevel: SkillLevel;
  codeSnapshot: string;
  errorText: string;
  problemContext: string;
  status: 'active' | 'completed';
  currentHintLevel: HintLevel;
  strictMode: boolean;
  startedAt: string;
  completedAt?: string;
  completionTimeSec?: number;
  summary?: SessionSummary;
}

export interface Diagnosis {
  diagnosisId: string;
  sessionId: string;
  issueCategory: string;
  suspectedLocation: string;
  suspectedLine?: number;
  explanation: string;
  confidence: number;
  conceptTag: string;
  createdAt: string;
}

export interface DialogueTurn {
  turnId: string;
  sessionId: string;
  role: 'tutor' | 'student';
  questionOrResponse: string;
  hintLevel: HintLevel;
  hintLabel?: string;
  learnerAnswer?: string;
  evaluation?: string;
  createdAt: string;
}

export type ExecutionStatus = 'passed' | 'failed' | 'error' | 'blocked' | 'skipped';

export interface SandboxResult {
  executed: boolean;
  executionStatus: ExecutionStatus;
  stdout: string;
  stderr: string;
  testResults: {
    id: string;
    description: string;
    passed: boolean;
    detail: string;
  }[];
  durationMs: number;
  reason?: string;
}

export interface Attempt {
  attemptId: string;
  sessionId: string;
  codeSnapshot: string;
  testResult: string;
  executionStatus: ExecutionStatus;
  stdout: string;
  stderr: string;
  feedback: string;
  improvements: string[];
  remainingErrors: string[];
  issueResolved: boolean;
  timestamp: string;
}

export interface LearningRecord {
  recordId: string;
  learnerId: string;
  concept: string;
  mistakePattern: string;
  attemptsCount: number;
  hintsUsed: number;
  evidenceCount: number;
  progress: number;
  mastered: boolean;
  recommendedExerciseId?: string;
  updatedAt: string;
}

export type MaterialType = 'notes' | 'pdf' | 'tutorial' | 'example' | 'exercise';

export interface LearningMaterial {
  materialId: string;
  title: string;
  description: string;
  materialType: MaterialType;
  fileURL: string;
  contentBody?: string;
  programmingLanguage: string;
  topic: string;
  uploadedBy: string;
  createdAt: string;
}

export interface PlatformSettings {
  strictNoAnswerMode: boolean;
  sandboxExecutionEnabled: boolean;
  maxHintLevel: 1 | 2 | 3 | 4;
  supportedLanguages: string[];
}

export interface AgentWorkflowStep {
  step: number;
  label: string;
  status: 'completed' | 'skipped' | 'failed';
  detail: string;
}
