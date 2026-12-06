import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTectonicLog, type LatexDiagnostic } from './logParser.js';

export type { LatexDiagnostic } from './logParser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PACKAGES_DIR = path.resolve(__dirname, '..', '..', 'packages');
const DEFAULT_TIMEOUT_MS = 45_000;
const KILL_GRACE_MS = 1_500;

export type CompileOptions = {
  timeoutMs?: number;
  packagesDir?: string;
  signal?: AbortSignal;
};

export type TectonicHealth = {
  available: boolean;
  version?: string;
  error?: string;
};

export type CompileSuccess = {
  ok: true;
  pdfBase64: string;
  durationMs: number;
};

export type CompileFailure = {
  ok: false;
  error: string;
  errors: LatexDiagnostic[];
  rawLog: string;
  durationMs: number;
  aborted?: boolean;
};

export type CompileResult = CompileSuccess | CompileFailure;

type ProcessOptions = {
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  signal?: AbortSignal;
};

type ProcessOutput = {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  spawnError?: string;
  aborted: boolean;
  timedOut: boolean;
};

/**
 * Resolves the local LaTeX packages directory, allowing override via argument or LATEX_PACKAGES_DIR.
 */
export function getPackagesDir(override?: string): string {
  if (override && override.trim().length > 0) {
    return path.resolve(override.trim());
  }
  const envDir = process.env.LATEX_PACKAGES_DIR;
  if (envDir && envDir.trim().length > 0) {
    return path.resolve(envDir.trim());
  }
  return DEFAULT_PACKAGES_DIR;
}

/**
 * Recursively collects non-hidden directories under rootDir for Tectonic search paths.
 */
export async function collectPackageDirs(rootDir: string): Promise<string[]> {
  let rootStat;
  try {
    rootStat = await fs.stat(rootDir);
  } catch {
    return [];
  }

  if (!rootStat.isDirectory()) {
    return [];
  }

  const dirs: string[] = [rootDir];

  async function walk(currentDir: string): Promise<void> {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      if (!entry.isDirectory()) continue;
      const fullPath = path.join(currentDir, entry.name);
      dirs.push(fullPath);
      await walk(fullPath);
    }
  }

  await walk(rootDir);
  return dirs;
}

/**
 * Lists relative paths of local .sty and .cls files inside rootDir.
 */
export async function listLocalPackages(rootDir: string): Promise<string[]> {
  let rootStat;
  try {
    rootStat = await fs.stat(rootDir);
  } catch {
    return [];
  }

  if (!rootStat.isDirectory()) {
    return [];
  }

  const files: string[] = [];

  async function walk(currentDir: string): Promise<void> {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile() && (entry.name.endsWith('.sty') || entry.name.endsWith('.cls'))) {
        const relativePath = path.relative(rootDir, fullPath).split(path.sep).join('/');
        files.push(relativePath);
      }
    }
  }

  await walk(rootDir);
  files.sort();
  return files;
}

/**
 * Executes a process without invoking a shell, supporting timeout and AbortSignal cancellation.
 */
function runProcess(
  command: string,
  args: string[],
  options: ProcessOptions = {}
): Promise<ProcessOutput> {
  if (options.signal?.aborted) {
    return Promise.resolve({
      exitCode: null,
      stdout: '',
      stderr: '',
      aborted: true,
      timedOut: false,
    });
  }

  return new Promise((resolve) => {
    const child = spawn(command, args, {
      shell: false,
      env: options.env ?? process.env,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;
    let aborted = false;
    let timedOut = false;
    let timeoutId: NodeJS.Timeout | undefined;
    let killTimer: NodeJS.Timeout | undefined;

    const terminateChild = () => {
      if (settled) return;
      try {
        child.kill('SIGTERM');
      } catch {
        // Ignore if child already exited
      }
      if (!killTimer) {
        killTimer = setTimeout(() => {
          if (!settled) {
            try {
              child.kill('SIGKILL');
            } catch {
              // Ignore if child already exited
            }
          }
        }, KILL_GRACE_MS);
        killTimer.unref?.();
      }
    };

    const onAbort = () => {
      aborted = true;
      terminateChild();
    };

    const cleanup = () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (killTimer) clearTimeout(killTimer);
      options.signal?.removeEventListener('abort', onAbort);
    };

    if (options.signal) {
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    if (options.timeoutMs !== undefined && options.timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        timedOut = true;
        terminateChild();
      }, options.timeoutMs);
      timeoutId.unref?.();
    }

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });

    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        exitCode: null,
        stdout,
        stderr,
        spawnError: err.message,
        aborted,
        timedOut,
      });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        exitCode: code,
        stdout,
        stderr,
        aborted,
        timedOut,
      });
    });
  });
}

/**
 * Checks whether Tectonic is installed and available in PATH.
 */
export async function checkTectonic(): Promise<TectonicHealth> {
  const result = await runProcess('tectonic', ['--version']);

  if (result.spawnError) {
    return {
      available: false,
      error: result.spawnError,
    };
  }

  if (result.exitCode === 0) {
    return {
      available: true,
      version: result.stdout.trim(),
    };
  }

  const errorMessage = (
    result.stderr ||
    result.stdout ||
    `Tectonic terminó con código ${result.exitCode ?? 'desconocido'}`
  ).trim();

  return {
    available: false,
    error: errorMessage,
  };
}

/**
 * Compiles LaTeX source code into a base64-encoded PDF using Tectonic inside an isolated temp directory.
 */
export async function compileLatex(
  source: string,
  options?: CompileOptions
): Promise<CompileResult> {
  const start = Date.now();
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (options?.signal?.aborted) {
    return {
      ok: false,
      error: 'Compilación cancelada',
      errors: [],
      rawLog: '',
      durationMs: Date.now() - start,
      aborted: true,
    };
  }

  const packagesDir = getPackagesDir(options?.packagesDir);
  const packageDirs = await collectPackageDirs(packagesDir);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'latex-app-'));

  try {
    const texPath = path.join(tmpDir, 'main.tex');
    await fs.writeFile(texPath, source, 'utf8');

    if (options?.signal?.aborted) {
      return {
        ok: false,
        error: 'Compilación cancelada',
        errors: [],
        rawLog: '',
        durationMs: Date.now() - start,
        aborted: true,
      };
    }

    const args = [
      '--color',
      'never',
      '--keep-logs',
      '-o',
      tmpDir,
      ...packageDirs.flatMap((dir) => ['-Z', `search-path=${dir}`]),
      texPath,
    ];

    const env: NodeJS.ProcessEnv = { ...process.env };
    if (packageDirs.length > 0) {
      env.TEXINPUTS = `${packagesDir}//:${process.env.TEXINPUTS ?? ''}`;
    }

    const { exitCode, stdout, stderr, spawnError, aborted, timedOut } = await runProcess(
      'tectonic',
      args,
      {
        env,
        timeoutMs,
        signal: options?.signal,
      }
    );

    const durationMs = Date.now() - start;

    if (aborted || options?.signal?.aborted) {
      return {
        ok: false,
        error: 'Compilación cancelada',
        errors: [],
        rawLog: '',
        durationMs,
        aborted: true,
      };
    }

    if (timedOut) {
      const timeoutMsg = 'La compilación excedió el tiempo límite';
      return {
        ok: false,
        error: timeoutMsg,
        errors: [
          {
            file: 'main.tex',
            line: null,
            message: timeoutMsg,
            severity: 'error',
          },
        ],
        rawLog: [stdout, stderr].filter(Boolean).join('\n').trim(),
        durationMs,
      };
    }

    if (spawnError) {
      return {
        ok: false,
        error: spawnError,
        errors: [
          {
            file: 'main.tex',
            line: null,
            message: spawnError,
            severity: 'error',
          },
        ],
        rawLog: [stdout, stderr, spawnError].filter(Boolean).join('\n').trim(),
        durationMs,
      };
    }

    if (exitCode === 0) {
      const pdfBuffer = await fs.readFile(path.join(tmpDir, 'main.pdf'));
      const pdfBase64 = pdfBuffer.toString('base64');
      return {
        ok: true,
        pdfBase64,
        durationMs,
      };
    }

    let logContent = '';
    try {
      logContent = await fs.readFile(path.join(tmpDir, 'main.log'), 'utf8');
    } catch {
      // main.log may not exist if Tectonic failed before creating it
    }

    const errors = parseTectonicLog(stdout, stderr, logContent);
    const rawLog = [stdout, stderr].filter(Boolean).join('\n').trim();

    return {
      ok: false,
      error: errors[0]?.message ?? 'Error al compilar con Tectonic',
      errors,
      rawLog,
      durationMs,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}
