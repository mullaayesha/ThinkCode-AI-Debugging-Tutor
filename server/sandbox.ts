import { spawn } from 'node:child_process';
import { validatePythonSafety } from '../src/shared/tutorRules';
import type { SandboxResult, TestCase } from '../src/shared/types';

const MAX_OUTPUT_CHARS = 4096;
const EXECUTION_TIMEOUT_MS = 2500;

function truncateOutput(str: string): string {
  if (str.length <= MAX_OUTPUT_CHARS) return str;
  return `${str.slice(0, MAX_OUTPUT_CHARS)}\n... [output truncated]`;
}

function runPythonSubprocess(script: string): Promise<{ stdout: string; stderr: string; exitCode: number | null; timedOut: boolean; durationMs: number }> {
  return new Promise((resolve) => {
    const start = Date.now();
    // Run python3 in isolated mode (-I), no bytecode (-B), without reading user site/env vars
    const child = spawn('python3', ['-I', '-B', '-c', script], {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        PATH: process.env.PATH || '/usr/bin:/bin',
        PYTHONIOENCODING: 'utf-8',
      },
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT_CHARS * 2) {
        stdout += chunk.toString('utf8');
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT_CHARS * 2) {
        stderr += chunk.toString('utf8');
      }
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, EXECUTION_TIMEOUT_MS);

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        stdout: '',
        stderr: `Sandbox runtime unavailable: ${err.message}`,
        exitCode: 1,
        timedOut: false,
        durationMs: Date.now() - start,
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        stdout: truncateOutput(stdout.trim()),
        stderr: truncateOutput(stderr.trim()),
        exitCode: code,
        timedOut,
        durationMs: Date.now() - start,
      });
    });
  });
}

function buildIsolatedWrapper(userCode: string, testAssertions: TestCase[]): string {
  const encodedUserCode = Buffer.from(userCode, 'utf8').toString('base64');
  const encodedTests = Buffer.from(JSON.stringify(testAssertions), 'utf8').toString('base64');

  return `
import base64, io, json, traceback, contextlib
try:
    import resource
    resource.setrlimit(resource.RLIMIT_CPU, (2, 2))
    resource.setrlimit(resource.RLIMIT_AS, (192 * 1024 * 1024, 192 * 1024 * 1024))
except Exception:
    pass

_user_code = base64.b64decode("${encodedUserCode}").decode("utf-8")
_tests = json.loads(base64.b64decode("${encodedTests}").decode("utf-8"))

_safe_builtins = {
    "abs": abs, "all": all, "any": any, "bin": bin, "bool": bool,
    "chr": chr, "dict": dict, "divmod": divmod, "enumerate": enumerate,
    "filter": filter, "float": float, "format": format, "frozenset": frozenset,
    "hex": hex, "int": int, "isinstance": isinstance, "len": len,
    "list": list, "map": map, "max": max, "min": min, "next": next,
    "oct": oct, "ord": ord, "pow": pow, "print": print, "range": range,
    "repr": repr, "reversed": reversed, "round": round, "set": set,
    "slice": slice, "sorted": sorted, "str": str, "sum": sum,
    "tuple": tuple, "type": type, "zip": zip,
    "Exception": Exception, "ValueError": ValueError, "TypeError": TypeError,
    "IndexError": IndexError, "KeyError": KeyError, "ZeroDivisionError": ZeroDivisionError,
    "AssertionError": AssertionError,
}

_ns = {"__builtins__": _safe_builtins}
_stdout_buf = io.StringIO()
_err_msg = ""
_ok = True

try:
    with contextlib.redirect_stdout(_stdout_buf):
        exec(compile(_user_code, "<student_code>", "exec"), _ns, _ns)
except Exception:
    _ok = False
    _err_msg = traceback.format_exc()

_test_results = []
_actual_out = _stdout_buf.getvalue().strip()

for _t in _tests:
    _tid = _t.get("id", "t")
    _desc = _t.get("description", "Check")
    _assertion = _t.get("assertionCode", "")
    _exp_out = _t.get("expectedOutput", "")
    if not _ok:
        _test_results.append({"id": _tid, "description": _desc, "passed": False, "detail": "Program raised an exception before checks completed."})
        continue
    if _exp_out and not _assertion:
        _passed = _actual_out == _exp_out.strip()
        _detail = "Output matched expected output." if _passed else f"Expected '{_exp_out.strip()}', got '{_actual_out}'."
        _test_results.append({"id": _tid, "description": _desc, "passed": _passed, "detail": _detail})
        continue
    if _assertion:
        try:
            exec(compile(_assertion, "<test_case>", "exec"), _ns, _ns)
            _test_results.append({"id": _tid, "description": _desc, "passed": True, "detail": "Test case passed."})
        except Exception as _te:
            _test_results.append({"id": _tid, "description": _desc, "passed": False, "detail": f"{type(_te).__name__}: {_te}"})

print("__THINKCODE_RESULT__" + json.dumps({
    "ok": _ok,
    "stdout": _actual_out,
    "stderr": _err_msg,
    "testResults": _test_results
}))
`;
}

export async function executeInPythonSandbox(
  code: string,
  language: string,
  sandboxEnabled: boolean,
  testCases: TestCase[] = []
): Promise<SandboxResult> {
  if (!sandboxEnabled) {
    return {
      executed: false,
      executionStatus: 'skipped',
      stdout: '',
      stderr: '',
      testResults: [],
      durationMs: 0,
      reason: 'Isolated code execution is currently disabled by administrator platform settings.',
    };
  }

  if (language.toLowerCase() !== 'python') {
    return {
      executed: false,
      executionStatus: 'skipped',
      stdout: '',
      stderr: '',
      testResults: [],
      durationMs: 0,
      reason: `Isolated sandbox execution is supported for Python only. ${language} submissions are evaluated by static AI analysis.`,
    };
  }

  const safety = validatePythonSafety(code);
  if (!safety.safe) {
    return {
      executed: false,
      executionStatus: 'blocked',
      stdout: '',
      stderr: safety.reason || 'Blocked unsafe code submission.',
      testResults: [],
      durationMs: 0,
      reason: safety.reason,
    };
  }

  const wrapper = buildIsolatedWrapper(code, testCases);
  const raw = await runPythonSubprocess(wrapper);

  if (raw.timedOut) {
    return {
      executed: true,
      executionStatus: 'error',
      stdout: raw.stdout,
      stderr: 'ExecutionTimeLimitError: Your program exceeded the 2.5-second CPU/wall-clock limit (check for an infinite loop).',
      testResults: testCases.map((t) => ({
        id: t.id,
        description: t.description,
        passed: false,
        detail: 'Execution timed out.',
      })),
      durationMs: raw.durationMs,
      reason: 'Timeout limit exceeded',
    };
  }

  const marker = '__THINKCODE_RESULT__';
  const idx = raw.stdout.lastIndexOf(marker);
  if (idx !== -1) {
    try {
      const jsonStr = raw.stdout.slice(idx + marker.length);
      const parsed = JSON.parse(jsonStr) as {
        ok: boolean;
        stdout: string;
        stderr: string;
        testResults: { id: string; description: string; passed: boolean; detail: string }[];
      };

      const allTestsPass =
        parsed.testResults.length === 0 ? parsed.ok : parsed.ok && parsed.testResults.every((t) => t.passed);

      return {
        executed: true,
        executionStatus: !parsed.ok ? 'error' : allTestsPass ? 'passed' : 'failed',
        stdout: truncateOutput(parsed.stdout),
        stderr: truncateOutput(parsed.stderr),
        testResults: parsed.testResults,
        durationMs: raw.durationMs,
      };
    } catch {
      // Fall through to raw output if JSON parsing fails
    }
  }

  if (raw.stderr.includes('Sandbox runtime unavailable')) {
    return {
      executed: false,
      executionStatus: 'skipped',
      stdout: '',
      stderr: raw.stderr,
      testResults: [],
      durationMs: raw.durationMs,
      reason: 'Python 3 sandbox runtime is unavailable in this environment.',
    };
  }

  const hasError = Boolean(raw.stderr) || raw.exitCode !== 0;
  return {
    executed: true,
    executionStatus: hasError ? 'error' : 'passed',
    stdout: raw.stdout,
    stderr: raw.stderr,
    testResults: [],
    durationMs: raw.durationMs,
  };
}
