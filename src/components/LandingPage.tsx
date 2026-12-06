import { ArrowRight, CheckCircle2, Code2, Compass, Layers, ShieldCheck, Terminal } from 'lucide-react';

interface LandingPageProps {
  onOpenAuth: (tab?: 'student' | 'register' | 'admin' | 'instructor') => void;
  onTryDemoStudent: () => void;
  demoLoading: boolean;
}

export default function LandingPage({ onOpenAuth, onTryDemoStudent, demoLoading }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a href="#home" className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ThinkCode
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#about" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              About
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#features" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#benefits" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Benefits
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('student')}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section id="home" className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between gap-8 py-2">
              <div className="space-y-5">
                <p className="text-sm font-semibold text-blue-700 tracking-wide">
                  AI Socratic Debugging Tutor
                </p>
                <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-950 leading-tight text-balance">
                  Don&apos;t Just Fix the Code. Understand the Mistake.
                </h1>
                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                  ThinkCode replaces copy-paste answer bots with guided Socratic questioning, progressive four-level hints, and isolated Python sandbox verification so learners discover bugs independently.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-slate-950 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Start Debugging Free
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onTryDemoStudent}
                    disabled={demoLoading}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-blue-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {demoLoading ? 'Preparing Demo...' : 'Launch Demo Student'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>Python 3 Isolated Sandbox</span>
                  <span aria-hidden="true">·</span>
                  <span>Strict No-Answer Mode</span>
                  <span aria-hidden="true">·</span>
                  <span>Student, Instructor &amp; Admin Portals</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                <img
                  src="/src/assets/images/hero_socratic_debugging_1796535870396.jpg"
                  alt="Computer science notebook with array index diagram next to a laptop running code"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-Column Pillar Strip */}
          <div className="mt-14 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-xs font-semibold text-blue-700 mb-1">01. Bug Diagnosis</p>
              <h2 className="text-base font-semibold text-slate-900">Locate Without Spoiling</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Categorizes syntax, boundary, indexing, and logic faults with suspected line context.
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-blue-700 mb-1">02. Socratic Dialogue</p>
              <h2 className="text-base font-semibold text-slate-900">One Question at a Time</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Guides students to trace variable values and boundaries rather than handing out code.
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-blue-700 mb-1">03. Progressive Hints</p>
              <h2 className="text-base font-semibold text-slate-900">Four Calibrated Levels</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Escalates from observation to concept, direction, and unrelated micro-examples only when stuck.
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-blue-700 mb-1">04. Verified Mastery</p>
              <h2 className="text-base font-semibold text-slate-900">Evidence-Based Progress</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Runs revised attempts in an isolated Python sandbox and tracks proven concept resolution.
              </p>
            </div>
          </div>
        </section>

        {/* About & Interactive Demonstration Walkthrough */}
        <section id="about" className="bg-white border-y border-slate-200 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src="/src/assets/images/concept_debugging_diagram_1796535870257.jpg"
                  alt="Sequential memory index diagram highlighting boundary pointer inspection"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-3">
                <p className="text-sm font-semibold text-blue-700">Why ThinkCode</p>
                <h2 className="text-3xl font-bold tracking-tight text-slate-950 text-balance">
                  Built to Develop Real Debugging Instincts
                </h2>
                <p className="text-base text-slate-600 leading-relaxed">
                  Students who rely on instant code-fixing chatbots get passing outputs without grasping why their loop crashed or how zero-based indexing works. ThinkCode enforces Strict No-Answer Mode so every resolved bug builds durable mental models.
                </p>
              </div>

              {/* Concrete Scenario Preview */}
              <div className="border border-slate-200 rounded-xl bg-slate-50 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <span className="text-sm font-semibold text-slate-900">Sample Strict-Mode Session</span>
                  <span className="text-xs text-slate-500 font-mono">Python · List Indexing · Hint Level 0</span>
                </div>
                <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-xs sm:text-sm font-mono overflow-x-auto leading-relaxed">
{`numbers = [10, 20, 30, 40]

for i in range(len(numbers)):
    print(numbers[i+1])`}
                </pre>
                <div className="space-y-2.5 text-sm">
                  <p className="text-slate-700">
                    <span className="font-semibold text-blue-800">ThinkCode Tutor:</span> What is the last valid index in a list containing four elements?
                  </p>
                  <p className="text-slate-700">
                    <span className="font-semibold text-slate-900">Student:</span> 3
                  </p>
                  <p className="text-slate-700">
                    <span className="font-semibold text-violet-700">Tutor Follow-Up:</span> When <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">i</code> becomes 3, what value does <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">i + 1</code> become, and what happens when Python looks up that index?
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="max-w-2xl mb-12 space-y-2">
            <p className="text-sm font-semibold text-blue-700">Guided Workflow</p>
            <h2 className="text-3xl font-bold tracking-tight text-slate-950 text-balance">
              Seven Observable Steps from Error to Understanding
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                num: '01',
                title: 'Submit Code & Error Context',
                desc: 'Write or paste code in the Monaco editor, include observed errors, and explain expected behaviour.',
                icon: Code2,
              },
              {
                num: '02',
                title: 'Isolated Sandbox & Diagnosis',
                desc: 'ThinkCode validates safety, executes Python in an isolated sandbox, and identifies the error category and line.',
                icon: Terminal,
              },
              {
                num: '03',
                title: 'Socratic Reasoning Dialogue',
                desc: 'Answer targeted diagnostic questions one at a time while Strict Mode guards against premature solution leaks.',
                icon: Compass,
              },
              {
                num: '04',
                title: 'Four-Tier Progressive Hints',
                desc: 'Request deeper help only when stuck: Observation, Concept, Targeted Direction, and Worked Micro-example.',
                icon: Layers,
              },
              {
                num: '05',
                title: 'Revise & Verify Against Tests',
                desc: 'Edit your code directly, submit revisions, and compare actual sandbox test results against the original bug.',
                icon: CheckCircle2,
              },
              {
                num: '06',
                title: 'Evidence Summary & Next Step',
                desc: 'Receive an accurate session summary, updated concept progress, and a personalized follow-up problem.',
                icon: ShieldCheck,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.num} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-3">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">{item.num}</span>
                    <Icon className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Features & Benefits */}
        <section id="features" className="bg-slate-950 text-slate-100 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6 space-y-12">
            <div id="benefits" className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-3">
                <p className="text-sm font-semibold text-blue-400">Platform Architecture</p>
                <h2 className="text-3xl font-bold tracking-tight text-white text-balance">
                  Designed for Students, Instructors, and Administrators
                </h2>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Human educators remain in full control of curriculum questions, learning materials, student accounts, and Strict No-Answer policies.
                </p>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="border border-slate-800 rounded-xl p-5 bg-slate-900/60 space-y-2">
                  <h3 className="text-base font-semibold text-white">Student Workspace</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Personalized skill tracking, hint dependency insights, session history, and concept-matched practice recommendations.
                  </p>
                </div>
                <div className="border border-slate-800 rounded-xl p-5 bg-slate-900/60 space-y-2">
                  <h3 className="text-base font-semibold text-white">Admin Control Plane</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Manage student accounts, curate coding problems with test cases, upload learning notes, and audit recurring mistake patterns.
                  </p>
                </div>
                <div className="border border-slate-800 rounded-xl p-5 bg-slate-900/60 space-y-2">
                  <h3 className="text-base font-semibold text-white">Instructor Oversight</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Monitor assigned cohorts, spot concepts causing high hint usage, and review student debugging sessions.
                  </p>
                </div>
                <div className="border border-slate-800 rounded-xl p-5 bg-slate-900/60 space-y-2">
                  <h3 className="text-base font-semibold text-white">Isolated Execution Sandbox</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Blocks unsafe filesystem, OS, and network calls while enforcing strict CPU and memory caps on Python submissions.
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
              <div>
                <h3 className="text-xl font-semibold text-white">Ready to practice real debugging?</h3>
                <p className="text-sm text-slate-400 mt-1">
                  Open the workspace as a demo student, register your own profile, or sign in as an administrator.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="px-5 py-2.5 text-sm font-semibold text-slate-950 bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Create Student Account
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('admin')}
                  className="px-5 py-2.5 text-sm font-semibold text-white border border-slate-700 rounded-lg hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Admin Portal
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-900 text-sm">ThinkCode</span>
            <span>·</span>
            <span>ThinkCode doesn&apos;t give students the answer. It teaches them how to find the answer themselves.</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onOpenAuth('student')} className="hover:text-slate-900 cursor-pointer">
              Student Login
            </button>
            <button type="button" onClick={() => onOpenAuth('instructor')} className="hover:text-slate-900 cursor-pointer">
              Instructor Login
            </button>
            <button type="button" onClick={() => onOpenAuth('admin')} className="hover:text-slate-900 cursor-pointer">
              Admin Console
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
