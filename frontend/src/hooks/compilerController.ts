import { base64ToUint8Array, compileLatex } from '../services/api';
import type { CompileResponse, LatexDiagnostic } from '../types/compiler';

export const DEFAULT_DEBOUNCE_MS = 1000;
export const DEFAULT_SLOW_THRESHOLD_MS = 2000;

export type CompilerState = {
  pdfBytes: Uint8Array | null;
  isPendingDebounce: boolean;
  isCompiling: boolean;
  isSlowCompiling: boolean;
  errors: LatexDiagnostic[];
  errorSummary: string | null;
  rawLog: string;
  durationMs: number | null;
};

export const INITIAL_COMPILER_STATE: CompilerState = {
  pdfBytes: null,
  isPendingDebounce: false,
  isCompiling: false,
  isSlowCompiling: false,
  errors: [],
  errorSummary: null,
  rawLog: '',
  durationMs: null,
};

export type CompilerControllerOptions = {
  debounceMs?: number;
  slowThresholdMs?: number;
  compileFn?: (source: string, signal?: AbortSignal) => Promise<CompileResponse>;
  decodePdf?: (base64: string) => Uint8Array;
};

export type CompilerController = {
  getState: () => CompilerState;
  subscribe: (listener: () => void) => () => void;
  scheduleCompile: (source: string) => void;
  compileNow: (source: string) => Promise<void>;
  dispose: () => void;
};

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (typeof err === 'object' &&
      err !== null &&
      'name' in err &&
      (err as { name: unknown }).name === 'AbortError')
  );
}

/**
 * Controlador de compilación LaTeX desacoplado de React para facilitar pruebas deterministas.
 */
export function createCompilerController(
  options: CompilerControllerOptions = {}
): CompilerController {
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const slowThresholdMs = options.slowThresholdMs ?? DEFAULT_SLOW_THRESHOLD_MS;
  const compileFn = options.compileFn ?? compileLatex;
  const decodePdf = options.decodePdf ?? base64ToUint8Array;

  let state: CompilerState = { ...INITIAL_COMPILER_STATE };
  const listeners = new Set<() => void>();

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let slowTimer: ReturnType<typeof setTimeout> | null = null;
  let activeAbortController: AbortController | null = null;
  let requestId = 0;
  let disposed = false;

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const setState = (patch: Partial<CompilerState>) => {
    state = { ...state, ...patch };
    notify();
  };

  const clearDebounceTimer = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };

  const clearSlowTimer = () => {
    if (slowTimer !== null) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
  };

  const compileNow = async (source: string): Promise<void> => {
    if (disposed) {
      return;
    }

    clearDebounceTimer();
    clearSlowTimer();

    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }

    requestId += 1;
    const currentRequestId = requestId;
    const abortController = new AbortController();
    activeAbortController = abortController;

    setState({
      isPendingDebounce: false,
      isCompiling: true,
      isSlowCompiling: false,
    });

    slowTimer = setTimeout(() => {
      slowTimer = null;
      if (
        !disposed &&
        currentRequestId === requestId &&
        !abortController.signal.aborted
      ) {
        setState({ isSlowCompiling: true });
      }
    }, slowThresholdMs);

    try {
      const result = await compileFn(source, abortController.signal);
      if (disposed || currentRequestId !== requestId) {
        return;
      }

      clearSlowTimer();
      if (activeAbortController === abortController) {
        activeAbortController = null;
      }

      if (abortController.signal.aborted || (!result.ok && result.aborted)) {
        setState({
          isCompiling: false,
          isSlowCompiling: false,
        });
        return;
      }

      if (result.ok) {
        setState({
          pdfBytes: decodePdf(result.pdfBase64),
          durationMs: result.durationMs,
          errors: [],
          errorSummary: null,
          rawLog: '',
          isCompiling: false,
          isSlowCompiling: false,
        });
      } else {
        const errors: LatexDiagnostic[] = result.errors?.length
          ? result.errors
          : [
              {
                file: 'main.tex',
                line: null,
                message: result.error,
                severity: 'error',
              },
            ];
        setState({
          errors,
          errorSummary: result.error,
          rawLog: result.rawLog,
          durationMs: result.durationMs,
          isCompiling: false,
          isSlowCompiling: false,
        });
      }
    } catch (err: unknown) {
      if (disposed || currentRequestId !== requestId) {
        return;
      }

      clearSlowTimer();
      if (activeAbortController === abortController) {
        activeAbortController = null;
      }

      if (isAbortError(err) || abortController.signal.aborted) {
        setState({
          isCompiling: false,
          isSlowCompiling: false,
        });
        return;
      }

      const message =
        err instanceof Error
          ? err.message
          : 'Error de red al compilar el documento.';
      setState({
        errors: [
          {
            file: 'main.tex',
            line: null,
            message,
            severity: 'error',
          },
        ],
        errorSummary: message,
        isCompiling: false,
        isSlowCompiling: false,
      });
    }
  };

  const scheduleCompile = (source: string) => {
    if (disposed) {
      return;
    }

    clearDebounceTimer();
    if (!state.isPendingDebounce) {
      setState({ isPendingDebounce: true });
    }

    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void compileNow(source);
    }, debounceMs);
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const dispose = () => {
    disposed = true;
    clearDebounceTimer();
    clearSlowTimer();
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    listeners.clear();
  };

  return {
    getState: () => state,
    subscribe,
    scheduleCompile,
    compileNow,
    dispose,
  };
}
