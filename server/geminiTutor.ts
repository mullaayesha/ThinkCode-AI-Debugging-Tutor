import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  computeNextHintLevel,
  enforceStrictNoAnswerGuard,
  HINT_LEVEL_LABELS,
  normalizeSkillLevel,
} from '../src/shared/tutorRules';
import type {
  Attempt,
  Diagnosis,
  DialogueTurn,
  HintLevel,
  SandboxResult,
  SkillLevel,
} from '../src/shared/types';

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const REQUEST_TIMEOUT_MS = 20000;

function getTutorPedagogyByLevel(level: SkillLevel): string {
  const norm = normalizeSkillLevel(level);
  switch (norm) {
    case 'Beginner':
      return `DIFFICULTY ADAPTATION (BEGINNER):
- Use very simple, friendly everyday language and basic explanations.
- Focus strictly on basic syntax, variables, operators, simple loops, and conditionals.
- NEVER overwhelm the student with advanced concepts (do not mention Big-O complexity, pointers, call stacks, memory addresses, or algorithmic proofs).`;
    case 'Medium':
      return `DIFFICULTY ADAPTATION (MEDIUM):
- Explain programming concepts with concrete, practical step-by-step examples.
- Connect bugs to functions, array/list traversal, dictionaries, string manipulation, and simple recursion traces.`;
    case 'Advanced':
      return `DIFFICULTY ADAPTATION (ADVANCED):
- Focus on algorithmic reasoning, data structure invariants (stacks, queues, linked lists, trees, graphs, DP tables), and systematic debugging techniques.
- Ask the student to analyze edge cases and state transitions.`;
    case 'Extreme':
      return `DIFFICULTY ADAPTATION (EXTREME):
- Encourage algorithm optimization, time/space complexity trade-offs, analytical thinking, and complex problem-solving (backtracking pruning, shortest-path invariants, bitmask/DP recurrences).`;
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: REQUEST_TIMEOUT_MS,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientDemandOrTimeoutError(err: unknown): boolean {
  const raw = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('timeout') ||
    lower.includes('aborterror') ||
    lower.includes('etimedout') ||
    lower.includes('econnreset')
  );
}

async function generateJsonContent(params: {
  contents: string;
  systemInstruction?: string;
  responseSchema: Record<string, unknown>;
}) {
  const ai = getAiClient();
  const baseConfig = {
    ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
    responseMimeType: 'application/json',
    responseSchema: params.responseSchema,
  };

  try {
    return await ai.models.generateContent({
      model: PRIMARY_MODEL,
      contents: params.contents,
      config: {
        ...baseConfig,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    });
  } catch (primaryErr) {
    if (!isTransientDemandOrTimeoutError(primaryErr)) {
      throw primaryErr;
    }
    return await ai.models.generateContent({
      model: FALLBACK_MODEL,
      contents: params.contents,
      config: {
        ...baseConfig,
        abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    });
  }
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('400')) {
    return {
      status: 400,
      message: 'Gemini API authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  if (isTransientDemandOrTimeoutError(err)) {
    return {
      status: 503,
      message: 'The AI Tutor model is temporarily experiencing high demand. Please wait a few seconds and try again.',
    };
  }
  return {
    status: 502,
    message: `AI Tutor service error: ${raw}`,
  };
}

export interface InitialDiagnosisAIResult {
  issueCategory: string;
  suspectedLocation: string;
  suspectedLine: number;
  explanation: string;
  confidence: number;
  conceptTag: string;
  firstQuestion: string;
  clarificationNeeded: boolean;
}

export async function analyzeBugAndStartSocratic(params: {
  code: string;
  language: string;
  skillLevel: SkillLevel;
  errorText: string;
  problemContext: string;
  sandboxResult: SandboxResult;
  strictMode: boolean;
}): Promise<InitialDiagnosisAIResult> {
  const pedagogy = getTutorPedagogyByLevel(params.skillLevel);

  const systemInstruction = `You are ThinkCode, a strict Socratic computer science debugging tutor.
Your mission: "Don't Just Fix the Code. Understand the Mistake."
STRICT RULES:
1. NEVER reveal the complete corrected code or tell the student the exact edited line to type.
2. Explain the suspected bug location and category simply so the student knows where to look, without giving away the fix.
3. Ask EXACTLY ONE focused Socratic question that makes the student trace values, indices, types, or conditions themselves.
4. Distinguish clearly between user-provided error text and actual sandbox execution output.

${pedagogy}`;

  const prompt = `Language: ${params.language}
Difficulty Level: ${params.skillLevel}
Strict No-Answer Mode: ${params.strictMode ? 'ENABLED' : 'STANDARD'}
Student Problem Context: ${params.problemContext || 'Not specified'}
Student Provided Error Text: ${params.errorText || 'None provided'}
Isolated Sandbox Execution Status: ${params.sandboxResult.executionStatus}
Sandbox Stdout: ${params.sandboxResult.stdout || '(empty)'}
Sandbox Stderr: ${params.sandboxResult.stderr || '(empty)'}

Submitted Code:
${params.code}

Produce a structured JSON diagnosis and ONE opening Socratic guiding question.`;

  const response = await generateJsonContent({
    contents: prompt,
    systemInstruction,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        issueCategory: {
          type: Type.STRING,
          description: 'One of: Indexing Error, Boundary Error, Syntax Error, Runtime Error, Logical Error',
        },
        suspectedLocation: {
          type: Type.STRING,
          description: 'Brief location reference such as Line 4: print(numbers[i+1])',
        },
        suspectedLine: {
          type: Type.INTEGER,
          description: '1-based line number of the suspected issue',
        },
        explanation: {
          type: Type.STRING,
          description: 'Simple explanation of what is failing WITHOUT revealing the corrected code.',
        },
        confidence: {
          type: Type.INTEGER,
          description: 'Confidence score between 50 and 99',
        },
        conceptTag: {
          type: Type.STRING,
          description: 'Concise CS concept name (e.g., Basic List Operations, Simple Loops, Dictionaries, Dynamic Programming)',
        },
        firstQuestion: {
          type: Type.STRING,
          description: 'One focused Socratic question for the student to answer.',
        },
        clarificationNeeded: {
          type: Type.BOOLEAN,
          description: 'True only if problem context or error details are too ambiguous to diagnose confidently.',
        },
      },
      required: [
        'issueCategory',
        'suspectedLocation',
        'suspectedLine',
        'explanation',
        'confidence',
        'conceptTag',
        'firstQuestion',
        'clarificationNeeded',
      ],
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as InitialDiagnosisAIResult;
  const guardedExplanation = enforceStrictNoAnswerGuard(
    parsed.explanation || 'Check how the program behaves near its boundaries.',
    params.code,
    params.strictMode,
    0
  );
  const guardedQuestion = enforceStrictNoAnswerGuard(
    parsed.firstQuestion || 'What values do your variables hold on the final iteration?',
    params.code,
    params.strictMode,
    0
  );

  return {
    issueCategory: parsed.issueCategory || 'Runtime Error',
    suspectedLocation: parsed.suspectedLocation || 'Line 1',
    suspectedLine: typeof parsed.suspectedLine === 'number' && parsed.suspectedLine > 0 ? parsed.suspectedLine : 1,
    explanation: guardedExplanation.text,
    confidence: Math.min(99, Math.max(50, Number(parsed.confidence) || 85)),
    conceptTag: parsed.conceptTag || 'Debugging Fundamentals',
    firstQuestion: guardedQuestion.text,
    clarificationNeeded: Boolean(parsed.clarificationNeeded),
  };
}

export interface SocraticTurnAIResult {
  evaluation: string;
  studentUnderstood: boolean;
  nextHintLevel: HintLevel;
  tutorMessage: string;
}

export async function evaluateStudentTurn(params: {
  code: string;
  language: string;
  skillLevel: SkillLevel;
  diagnosis: Diagnosis;
  history: DialogueTurn[];
  currentHintLevel: HintLevel;
  maxHintLevel: 1 | 2 | 3 | 4;
  action: 'answer' | 'request_hint';
  studentAnswer: string;
  strictMode: boolean;
}): Promise<SocraticTurnAIResult> {
  const pedagogy = getTutorPedagogyByLevel(params.skillLevel);

  const historyText = params.history
    .slice(-8)
    .map(
      (h) =>
        `${h.role.toUpperCase()} [Hint ${h.hintLevel}]: ${h.questionOrResponse}${
          h.learnerAnswer ? ` | Student answered: ${h.learnerAnswer}` : ''
        }`
    )
    .join('\n');

  const hintLevelGuides: Record<HintLevel, string> = {
    0: 'Ask one focused guiding question without giving away the answer.',
    1: 'Hint Level 1 (Observation): Point out the suspicious runtime behaviour or value transition without revealing the fix.',
    2: 'Hint Level 2 (Concept): Briefly explain the underlying programming concept and ask a follow-up question.',
    3: 'Hint Level 3 (Targeted Direction): Guide the student toward the exact expression or loop condition they should inspect, WITHOUT writing the fixed line.',
    4: 'Hint Level 4 (Worked Micro-example): Show a tiny 2-3 line unrelated example (using completely different variable names, NEVER the student variables) demonstrating the concept, then ask how it applies to their code.',
  };

  const preCalculatedHintOnRequest =
    params.action === 'request_hint'
      ? computeNextHintLevel(params.currentHintLevel, 'request_hint', false, params.maxHintLevel)
      : params.currentHintLevel;

  const systemInstruction = `You are ThinkCode, a strict Socratic debugging tutor.
STRICT NO-ANSWER MODE: ${params.strictMode ? 'ON' : 'OFF'}.
1. NEVER write the corrected code for the student's submitted problem.
2. Evaluate the student's reasoning fairly.
3. Ask ONLY ONE focused question per turn.
4. Follow the progressive hint rubric:
${hintLevelGuides[preCalculatedHintOnRequest]}

${pedagogy}`;

  const prompt = `Language: ${params.language} | Level: ${params.skillLevel}
Issue Category: ${params.diagnosis.issueCategory} (${params.diagnosis.conceptTag})
Suspected Location: ${params.diagnosis.suspectedLocation}
Current Hint Level: ${params.currentHintLevel}
User Action: ${params.action === 'request_hint' ? 'Student requested the next progressive hint' : 'Student submitted an answer'}
Student Message: ${params.studentAnswer || '(Requested hint)'}

Student Code:
${params.code}

Recent Dialogue History:
${historyText || '(Start of dialogue)'}

Evaluate the student's reasoning and craft the next Socratic tutor response.`;

  const response = await generateJsonContent({
    contents: prompt,
    systemInstruction,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        evaluation: {
          type: Type.STRING,
          description: 'Short, encouraging evaluation of the student reasoning.',
        },
        studentUnderstood: {
          type: Type.BOOLEAN,
          description: 'True if student showed accurate understanding in this turn; false if stuck or requesting a hint.',
        },
        tutorMessage: {
          type: Type.STRING,
          description: 'The next focused Socratic question or scoped progressive hint without spoiling the solution.',
        },
      },
      required: ['evaluation', 'studentUnderstood', 'tutorMessage'],
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    evaluation: string;
    studentUnderstood: boolean;
    tutorMessage: string;
  };

  const nextHintLevel = computeNextHintLevel(
    params.currentHintLevel,
    params.action,
    Boolean(parsed.studentUnderstood),
    params.maxHintLevel
  );

  const guarded = enforceStrictNoAnswerGuard(
    parsed.tutorMessage || `Let us inspect ${params.diagnosis.suspectedLocation}. What happens on the boundary case?`,
    params.code,
    params.strictMode,
    nextHintLevel
  );

  return {
    evaluation:
      parsed.evaluation ||
      (params.action === 'request_hint' ? `Provided ${HINT_LEVEL_LABELS[nextHintLevel]}.` : 'Reasoning recorded.'),
    studentUnderstood: params.action === 'request_hint' ? false : Boolean(parsed.studentUnderstood),
    nextHintLevel,
    tutorMessage: guarded.text,
  };
}

export interface RevisionEvaluationAIResult {
  issueResolved: boolean;
  feedback: string;
  improvements: string[];
  remainingErrors: string[];
  nextQuestion: string;
}

export async function evaluateRevisedAttempt(params: {
  originalCode: string;
  revisedCode: string;
  language: string;
  skillLevel: SkillLevel;
  diagnosis: Diagnosis;
  problemContext: string;
  sandboxResult: SandboxResult;
  strictMode: boolean;
}): Promise<RevisionEvaluationAIResult> {
  const pedagogy = getTutorPedagogyByLevel(params.skillLevel);

  const systemInstruction = `You are ThinkCode evaluating a student's revised code submission.
RULES:
1. Base your verification strictly on the actual sandbox execution output and the revised code logic. NEVER claim tests passed if sandbox stderr shows an error or if a test failed.
2. If the issue is NOT yet resolved, DO NOT give away the full fix—describe what improved, what error remains, and ask ONE Socratic question to guide the next revision.
3. If the issue IS resolved and sandbox execution succeeded cleanly, congratulate the student specifically on why their fix works conceptually.

${pedagogy}`;

  const testSummary = params.sandboxResult.testResults.length
    ? params.sandboxResult.testResults.map((t) => `- ${t.description}: ${t.passed ? 'PASS' : 'FAIL'} (${t.detail})`).join('\n')
    : 'No automated test assertions attached.';

  const prompt = `Difficulty Level: ${params.skillLevel}
Problem Context: ${params.problemContext}
Original Issue (${params.diagnosis.issueCategory} at ${params.diagnosis.suspectedLocation}): ${params.diagnosis.explanation}

Original Code:
${params.originalCode}

Revised Code:
${params.revisedCode}

Actual Sandbox Result:
- Executed: ${params.sandboxResult.executed}
- Status: ${params.sandboxResult.executionStatus}
- Stdout: ${params.sandboxResult.stdout || '(empty)'}
- Stderr: ${params.sandboxResult.stderr || '(empty)'}
- Test Cases:
${testSummary}`;

  const response = await generateJsonContent({
    contents: prompt,
    systemInstruction,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        issueResolved: {
          type: Type.BOOLEAN,
          description: 'True ONLY if the original issue is genuinely fixed and sandbox status is not error/failed/blocked.',
        },
        feedback: {
          type: Type.STRING,
          description: 'Clear constructive feedback comparing the new attempt against the original issue.',
        },
        improvements: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Specific improvements observed in the revised code.',
        },
        remainingErrors: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Remaining errors or edge cases if not yet resolved.',
        },
        nextQuestion: {
          type: Type.STRING,
          description: 'Follow-up Socratic question if unresolved, or a reflective check-in if resolved.',
        },
      },
      required: ['issueResolved', 'feedback', 'improvements', 'remainingErrors', 'nextQuestion'],
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as RevisionEvaluationAIResult;

  let resolved = Boolean(parsed.issueResolved);
  if (
    params.sandboxResult.executionStatus === 'error' ||
    params.sandboxResult.executionStatus === 'failed' ||
    params.sandboxResult.executionStatus === 'blocked'
  ) {
    resolved = false;
  }

  const guardedFeedback = enforceStrictNoAnswerGuard(
    parsed.feedback || 'Evaluated your revised attempt.',
    params.revisedCode,
    params.strictMode && !resolved,
    2
  );
  const guardedQuestion = enforceStrictNoAnswerGuard(
    parsed.nextQuestion || 'What happens when your revised code runs on boundary inputs?',
    params.revisedCode,
    params.strictMode && !resolved,
    2
  );

  return {
    issueResolved: resolved,
    feedback: guardedFeedback.text,
    improvements: Array.isArray(parsed.improvements) ? parsed.improvements : [],
    remainingErrors: Array.isArray(parsed.remainingErrors) ? parsed.remainingErrors : [],
    nextQuestion: guardedQuestion.text,
  };
}

export async function generateSummaryNotes(params: {
  problemContext: string;
  skillLevel: SkillLevel;
  diagnosis: Diagnosis;
  attempts: Attempt[];
  hintsUsed: number;
}): Promise<{ conceptsLearned: string[]; evidenceNote: string }> {
  const resolvedCount = params.attempts.filter((a) => a.issueResolved).length;

  const prompt = `Summarize this completed debugging session strictly from evidence for a ${params.skillLevel} level student:
Problem: ${params.problemContext}
Diagnosis: ${params.diagnosis.issueCategory} (${params.diagnosis.conceptTag}) - ${params.diagnosis.explanation}
Attempts submitted: ${params.attempts.length} (Resolved attempts: ${resolvedCount})
Max Hint Level used: ${params.hintsUsed}
Latest attempt feedback: ${params.attempts[params.attempts.length - 1]?.feedback ?? 'N/A'}

${getTutorPedagogyByLevel(params.skillLevel)}
Never claim full concept mastery unless there are multiple verified resolutions. Be accurate and encouraging.`;

  const response = await generateJsonContent({
    contents: prompt,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        conceptsLearned: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        evidenceNote: {
          type: Type.STRING,
        },
      },
      required: ['conceptsLearned', 'evidenceNote'],
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    conceptsLearned: string[];
    evidenceNote: string;
  };

  return {
    conceptsLearned: parsed.conceptsLearned?.length ? parsed.conceptsLearned : [params.diagnosis.conceptTag],
    evidenceNote:
      parsed.evidenceNote ||
      `Completed ${params.attempts.length} attempt(s) with hint level ${params.hintsUsed}.`,
  };
}
