# ThinkCode – AI Socratic Debugging Tutor

> **"Don't Just Fix the Code. Understand the Mistake."**

ThinkCode is a full-stack AI-powered programming education and Socratic debugging platform. Instead of handing students corrected code, ThinkCode guides learners to discover and understand bugs independently through structured error diagnosis, one-question-at-a-time Socratic dialogue, four-level progressive hints, isolated Python 3 sandbox verification, and evidence-backed learning progress tracking.

---

## Architecture Overview

```
React 19 + Vite + Tailwind CSS + Monaco Editor (Frontend)
        │  Authorization: Bearer <HMAC-SHA256 Token> (in-memory)
        ▼
Express.js Backend (server.ts)
  ├── Auth & RBAC Middleware (server/security.ts — scrypt + timingSafeEqual)
  ├── Gemini Socratic Agent (server/geminiTutor.ts — @google/genai gemini-4-hydrogen)
  ├── Isolated Python 3 Sandbox (server/sandbox.ts — python3 -I -B + safety gate + rlimits)
  └── Collection Persistence Layer (server/db.ts — MongoDB via MONGODB_URI or ./data/thinkcode-db.json)
```

---

## Database Schema (MongoDB Collections)

1. **`users`**: `userId`, `name`, `email`, `passwordHash`, `role` (`admin` | `student` | `instructor`), `programmingLevel`, `preferredLanguages`, `accountStatus`, `assignedInstructorId`, `instructorPermissions`, `createdAt`
2. **`questions`**: `questionId`, `title`, `description`, `programmingLanguage`, `difficulty`, `topic`, `starterCode`, `expectedBehavior`, `expectedOutput`, `testCases`, `createdBy`, `createdAt`
3. **`sessions`**: `sessionId`, `learnerId`, `questionId`, `title`, `language`, `skillLevel`, `codeSnapshot`, `errorText`, `problemContext`, `status`, `currentHintLevel`, `strictMode`, `startedAt`, `completedAt`, `summary`
4. **`diagnosis`**: `diagnosisId`, `sessionId`, `issueCategory`, `suspectedLocation`, `suspectedLine`, `explanation`, `confidence`, `conceptTag`, `createdAt`
5. **`dialogueTurns`**: `turnId`, `sessionId`, `role` (`tutor` | `student`), `questionOrResponse`, `hintLevel`, `hintLabel`, `learnerAnswer`, `evaluation`, `createdAt`
6. **`attempts`**: `attemptId`, `sessionId`, `codeSnapshot`, `testResult`, `executionStatus`, `stdout`, `stderr`, `feedback`, `improvements`, `remainingErrors`, `issueResolved`, `timestamp`
7. **`learningRecords`**: `recordId`, `learnerId`, `concept`, `mistakePattern`, `attemptsCount`, `hintsUsed`, `evidenceCount`, `progress`, `mastered`, `recommendedExerciseId`, `updatedAt`
8. **`learningMaterials`**: `materialId`, `title`, `description`, `materialType`, `fileURL`, `contentBody`, `programmingLanguage`, `topic`, `uploadedBy`, `createdAt`

---

## Setup & Installation

### 1. Environment Variables (`.env`)
Copy `.env.example` to `.env` and configure:
- `GEMINI_API_KEY`: Server-side Google Gemini API key (`@google/genai`).
- `MONGODB_URI` *(optional)*: MongoDB Atlas or local MongoDB connection string. When unset, ThinkCode uses the built-in file-backed collection engine in `./data/thinkcode-db.json`.
- `ADMIN_ACCESS_PASSCODE` *(optional)*: Pre-configured administrator passcode. When unset, the first administrator claims access via the in-app **First-Run Admin Setup** form.

### 2. Install & Run
```bash
npm install
npm test          # Runs pure-logic unit tests (Strict Mode guard, sandbox safety, hint escalation)
npm run dev       # Starts Express + Vite full-stack server on http://localhost:3000
npm run build     # Builds production frontend bundle
```

---

## External Services, Security & Limitations

- **Google Gemini API (`gemini-4-hydrogen`)**: Used exclusively server-side (`server/geminiTutor.ts`) with structured JSON schemas and Strict No-Answer Mode post-processing (`src/shared/tutorRules.ts`).
- **Isolated Python 3 Sandbox**: Executes Python code in isolated mode (`python3 -I -B`) with static AST/token blocking (`os`, `subprocess`, `socket`, `sys`, `open`, `eval`, `exec`), restricted builtins, CPU/memory limits, and a 2.5s wall-clock kill timeout. Non-Python languages are evaluated statically without server execution.
- **Estimated Operating Costs (Small Cohort ~100 active students)**:
  - Compute (Node.js + Python container): ~$10–$25/mo
  - MongoDB Atlas (M0 Free Tier / M10): $0–$57/mo
  - Gemini API (`gemini-4-hydrogen`, ~4–8 short JSON turns per session): ~$2–$10/mo depending on session volume.
