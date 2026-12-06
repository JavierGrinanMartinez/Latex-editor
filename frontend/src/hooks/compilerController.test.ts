import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompileResponse } from '../types/compiler';
import { createCompilerController } from './compilerController';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createCompilerController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('aplica debounce de 1000 ms y dispara una única compilación tras múltiples cambios rápidos', async () => {
    const compileFn = vi.fn(
      async (): Promise<CompileResponse> => ({
        ok: true,
        pdfBase64: btoa('PDF-1'),
        durationMs: 42,
      })
    );
    const controller = createCompilerController({ compileFn });

    controller.scheduleCompile('cambio 1');
    expect(controller.getState().isPendingDebounce).toBe(true);
    await vi.advanceTimersByTimeAsync(400);

    controller.scheduleCompile('cambio 2');
    await vi.advanceTimersByTimeAsync(500);

    controller.scheduleCompile('cambio final');
    await vi.advanceTimersByTimeAsync(999);
    expect(compileFn).not.toHaveBeenCalled();
    expect(controller.getState().isPendingDebounce).toBe(true);

    await vi.advanceTimersByTimeAsync(1);
    expect(compileFn).toHaveBeenCalledTimes(1);
    expect(compileFn).toHaveBeenCalledWith(
      'cambio final',
      expect.any(AbortSignal)
    );
    expect(controller.getState().isPendingDebounce).toBe(false);
    expect(controller.getState().isCompiling).toBe(false);
    expect(controller.getState().durationMs).toBe(42);

    controller.dispose();
  });

  it('activa isSlowCompiling únicamente al superar 2000 ms y lo apaga al resolver', async () => {
    const deferred = createDeferred<CompileResponse>();
    const compileFn = vi.fn(() => deferred.promise);
    const controller = createCompilerController({ compileFn });

    const compilePromise = controller.compileNow('\\documentclass{article}');

    expect(controller.getState().isCompiling).toBe(true);
    expect(controller.getState().isSlowCompiling).toBe(false);

    await vi.advanceTimersByTimeAsync(1500);
    expect(controller.getState().isCompiling).toBe(true);
    expect(controller.getState().isSlowCompiling).toBe(false);

    await vi.advanceTimersByTimeAsync(500);
    expect(controller.getState().isCompiling).toBe(true);
    expect(controller.getState().isSlowCompiling).toBe(true);

    deferred.resolve({
      ok: true,
      pdfBase64: btoa('PDF-OK'),
      durationMs: 2150,
    });
    await compilePromise;

    expect(controller.getState().isCompiling).toBe(false);
    expect(controller.getState().isSlowCompiling).toBe(false);
    expect(controller.getState().durationMs).toBe(2150);

    controller.dispose();
  });

  it('conserva exactamente el último Uint8Array válido cuando falla una compilación posterior', async () => {
    let callIndex = 0;
    const compileFn = vi.fn(async (): Promise<CompileResponse> => {
      callIndex += 1;
      if (callIndex === 1) {
        return {
          ok: true,
          pdfBase64: btoa('%PDF-valid'),
          durationMs: 110,
        };
      }
      return {
        ok: false,
        error: 'Undefined control sequence',
        errors: [
          {
            file: 'main.tex',
            line: 12,
            message: 'Undefined control sequence \\foo',
            context: '\\foo',
            severity: 'error',
          },
        ],
        rawLog: '! Undefined control sequence.\nl.12 \\foo',
        durationMs: 65,
      };
    });

    const controller = createCompilerController({ compileFn });

    await controller.compileNow('documento valido');
    const validPdfBytes = controller.getState().pdfBytes;
    expect(validPdfBytes).toBeInstanceOf(Uint8Array);
    expect(validPdfBytes?.length).toBeGreaterThan(0);

    await controller.compileNow('documento con error');
    const afterErrorState = controller.getState();

    expect(afterErrorState.pdfBytes).toBe(validPdfBytes);
    expect(afterErrorState.errors).toHaveLength(1);
    expect(afterErrorState.errors[0]?.line).toBe(12);
    expect(afterErrorState.errorSummary).toBe('Undefined control sequence');
    expect(afterErrorState.rawLog).toContain('Undefined control sequence');

    controller.dispose();
  });

  it('aborta compilaciones obsoletas e ignora respuestas viejas sin pisar el estado más reciente', async () => {
    const firstDeferred = createDeferred<CompileResponse>();
    const secondDeferred = createDeferred<CompileResponse>();
    const signals: AbortSignal[] = [];

    const compileFn = vi.fn(
      (_source: string, signal?: AbortSignal): Promise<CompileResponse> => {
        if (signal) {
          signals.push(signal);
        }
        return signals.length === 1
          ? firstDeferred.promise
          : secondDeferred.promise;
      }
    );

    const controller = createCompilerController({ compileFn });

    const firstPromise = controller.compileNow('primera version');
    expect(signals[0]?.aborted).toBe(false);

    const secondPromise = controller.compileNow('segunda version');
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    // Aunque la petición obsoleta resuelva tarde con un error o PDF viejo, debe ignorarse.
    firstDeferred.resolve({
      ok: false,
      error: 'Error obsoleto',
      errors: [
        {
          file: 'main.tex',
          line: 99,
          message: 'Error obsoleto',
          severity: 'error',
        },
      ],
      rawLog: 'obsolete log',
      durationMs: 999,
    });
    await firstPromise;

    expect(controller.getState().isCompiling).toBe(true);
    expect(controller.getState().errors).toEqual([]);

    secondDeferred.resolve({
      ok: true,
      pdfBase64: btoa('PDF-NUEVO'),
      durationMs: 85,
    });
    await secondPromise;

    expect(controller.getState().isCompiling).toBe(false);
    expect(controller.getState().isSlowCompiling).toBe(false);
    expect(controller.getState().errors).toEqual([]);
    expect(controller.getState().durationMs).toBe(85);
    expect(new TextDecoder().decode(controller.getState().pdfBytes!)).toBe(
      'PDF-NUEVO'
    );

    controller.dispose();
  });
});
