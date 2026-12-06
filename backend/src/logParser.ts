import path from 'node:path';

export type LatexDiagnostic = {
  file: string;
  line: number | null;
  message: string;
  context?: string;
  severity: 'error' | 'warning';
};

const PRIMARY_ERROR_RE = /^error:\s+([^:\n]+):(\d+):\s*(.+)$/gm;
const CLASSIC_BANG_RE = /^!\s+(.+)$/;
const CLASSIC_LINE_RE = /^l\.(\d+)(?:[ \t]+(.*))?$/;
const GENERIC_ERROR_RE = /^error:\s+(.+)$/gm;

const WRAPPER_ERROR_PATTERNS = [
  /something bad happened inside XeTeX/i,
  /the XeTeX engine had an unrecoverable error/i,
  /^caused by:/i,
];

function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

function cleanMessage(rawMessage: string): string {
  return rawMessage.replace(/^!\s*/, '').trim();
}

function normalizeFilePath(rawFile: string): string {
  const trimmed = rawFile.trim();
  if (trimmed === 'main.tex' || trimmed.endsWith('/main.tex') || trimmed.endsWith('\\main.tex')) {
    return 'main.tex';
  }
  const normalized = trimmed.replace(/\\/g, '/');
  return path.posix.basename(normalized);
}

function findLineContext(combined: string, line: number): string | undefined {
  const lineContextRe = new RegExp(`^l\\.${line}[ \\t]+(.*)$`, 'gm');
  let match: RegExpExecArray | null;
  while ((match = lineContextRe.exec(combined)) !== null) {
    const trimmed = match[1].trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  return undefined;
}

function isWrapperMessage(message: string): boolean {
  return WRAPPER_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

function deduplicateDiagnostics(diagnostics: LatexDiagnostic[]): LatexDiagnostic[] {
  const seen = new Set<string>();
  const result: LatexDiagnostic[] = [];

  for (const diag of diagnostics) {
    const key = `${diag.file}:${diag.line ?? 'null'}:${diag.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(diag);
  }

  return result;
}

/**
 * Parses Tectonic stdout, stderr, and optional main.log content into structured diagnostics.
 */
export function parseTectonicLog(
  stdout: string,
  stderr: string,
  logFileContent?: string
): LatexDiagnostic[] {
  const normStdout = normalizeLineEndings(stdout ?? '');
  const normStderr = normalizeLineEndings(stderr ?? '');
  const normLog = normalizeLineEndings(logFileContent ?? '');

  const primaryStream = [normStderr, normStdout].filter(Boolean).join('\n');
  const combined = [normStderr, normStdout, normLog].filter(Boolean).join('\n');

  if (!combined.trim()) {
    return [];
  }

  const diagnostics: LatexDiagnostic[] = [];

  // 1. Primary Tectonic format: "error: <file>:<line>: <message>"
  PRIMARY_ERROR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PRIMARY_ERROR_RE.exec(primaryStream)) !== null) {
    const file = normalizeFilePath(match[1]);
    const line = Number.parseInt(match[2], 10);
    const message = cleanMessage(match[3]);
    if (!message) continue;

    const context = findLineContext(combined, line);
    diagnostics.push({
      file,
      line,
      message,
      ...(context ? { context } : {}),
      severity: 'error',
    });
  }

  // 2. Fallback: classic TeX "! <message>" blocks followed within 6 lines by "l.<line> <context>"
  if (diagnostics.length === 0) {
    const lines = combined.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const bangMatch = CLASSIC_BANG_RE.exec(lines[i]);
      if (!bangMatch) continue;

      const message = cleanMessage(bangMatch[1]);
      if (!message) continue;

      const limit = Math.min(lines.length - 1, i + 6);
      for (let j = i + 1; j <= limit; j++) {
        const lineMatch = CLASSIC_LINE_RE.exec(lines[j]);
        if (!lineMatch) continue;

        const line = Number.parseInt(lineMatch[1], 10);
        const context = (lineMatch[2] ?? '').trim();
        diagnostics.push({
          file: 'main.tex',
          line,
          message,
          ...(context ? { context } : {}),
          severity: 'error',
        });
        i = j;
        break;
      }
    }
  }

  // 3. Generic fallback: "error: <message>" lines (excluding wrappers unless nothing else exists)
  if (diagnostics.length === 0) {
    const genericMessages: string[] = [];
    GENERIC_ERROR_RE.lastIndex = 0;
    while ((match = GENERIC_ERROR_RE.exec(combined)) !== null) {
      const message = cleanMessage(match[1]);
      if (message) {
        genericMessages.push(message);
      }
    }

    const specificMessages = genericMessages.filter((msg) => !isWrapperMessage(msg));
    const chosen = specificMessages.length > 0 ? specificMessages : genericMessages;

    for (const message of chosen) {
      diagnostics.push({
        file: 'main.tex',
        line: null,
        message,
        severity: 'error',
      });
    }
  }

  // 4. Final fallback: first meaningful line if there was any output
  if (diagnostics.length === 0) {
    const firstMeaningfulLine = combined
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.length > 0 && !/^=+$/.test(line));

    if (firstMeaningfulLine) {
      diagnostics.push({
        file: 'main.tex',
        line: null,
        message: cleanMessage(firstMeaningfulLine),
        severity: 'error',
      });
    }
  }

  return deduplicateDiagnostics(diagnostics);
}
