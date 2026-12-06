import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createCompilerController,
  INITIAL_COMPILER_STATE,
  type CompilerController,
  type CompilerControllerOptions,
  type CompilerState,
} from './compilerController';

export interface UseLatexCompilerResult extends CompilerState {
  compileNow: () => void;
}

/**
 * Hook de compilación automática con debounce y cancelación sobre CompilerController.
 */
export function useLatexCompiler(
  source: string,
  options?: CompilerControllerOptions
): UseLatexCompilerResult {
  const [state, setState] = useState<CompilerState>(INITIAL_COMPILER_STATE);
  const controllerRef = useRef<CompilerController | null>(null);
  const latestSourceRef = useRef(source);
  latestSourceRef.current = source;
  const prevSourceRef = useRef(source);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const controller = createCompilerController(optionsRef.current);
    controllerRef.current = controller;
    setState(controller.getState());

    const unsubscribe = controller.subscribe(() => {
      setState(controller.getState());
    });

    void controller.compileNow(latestSourceRef.current);

    return () => {
      unsubscribe();
      controller.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (source === prevSourceRef.current) {
      return;
    }
    prevSourceRef.current = source;
    controllerRef.current?.scheduleCompile(source);
  }, [source]);

  const compileNow = useCallback(() => {
    prevSourceRef.current = latestSourceRef.current;
    void controllerRef.current?.compileNow(latestSourceRef.current);
  }, []);

  return {
    ...state,
    compileNow,
  };
}
