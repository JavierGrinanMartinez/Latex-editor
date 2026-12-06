import {
  CompletionContext,
  type Completion,
} from '@codemirror/autocomplete';
import { EditorState, type Transaction } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import type {
  ExtensionCommand,
  ExtensionEnvironment,
} from '../types/extensions';
import { computeAutoCloseEnv } from './autoCloseEnv';
import { createLatexCompletionSource } from './latexCompletion';

function applyCompletionOption(
  state: EditorState,
  option: Completion,
  from: number,
  to: number
): EditorState {
  let nextState = state;
  if (typeof option.apply === 'function') {
    const editorAdapter = {
      get state() {
        return nextState;
      },
      dispatch(tr: Transaction) {
        nextState = tr.state;
      },
    };
    (
      option.apply as unknown as (
        editor: typeof editorAdapter,
        completion: Completion,
        from: number,
        to: number
      ) => void
    )(editorAdapter, option, from, to);
    return nextState;
  }

  const insert = typeof option.apply === 'string' ? option.apply : option.label;
  return state.update({ changes: { from, to, insert } }).state;
}

describe('latexCompletion y autoCloseEnv', () => {
  const sampleCommands: ExtensionCommand[] = [
    {
      trigger: '\\frac',
      label: '\\frac{num}{den}',
      snippet: '\\frac{${1:num}}{${2:den}}${0}',
      detail: 'Fracción matemática',
      category: 'Matemáticas',
    },
    {
      trigger: '\\miprueba',
      label: '\\miprueba{arg}',
      snippet: '\\miprueba{${1:valor}}${0}',
      detail: 'Comando dinámico de prueba',
      category: 'Personalizado',
    },
  ];

  const sampleEnvironments: ExtensionEnvironment[] = [
    {
      name: 'itemize',
      bodyTemplate: '\\item ${1}',
      detail: 'Lista con viñetas',
    },
    {
      name: 'equation*',
      bodyTemplate: '${1}',
      detail: 'Ecuación sin numerar',
      requiresPackage: 'amsmath',
    },
  ];

  it('createLatexCompletionSource con \\fr devuelve \\frac y también comandos dinámicos como \\miprueba', () => {
    const source = createLatexCompletionSource(
      sampleCommands,
      sampleEnvironments
    );

    const fracDoc = '\\fr';
    const fracState = EditorState.create({ doc: fracDoc });
    const fracContext = new CompletionContext(fracState, fracDoc.length, false);
    const fracResult = source(fracContext);

    expect(fracResult).not.toBeNull();
    if (!fracResult || 'then' in fracResult) {
      throw new Error('Se esperaba un CompletionResult síncrono');
    }
    expect(fracResult.from).toBe(0);
    expect(fracResult.options.some((opt) => opt.label === '\\frac')).toBe(true);

    const customDoc = '\\mi';
    const customState = EditorState.create({ doc: customDoc });
    const customContext = new CompletionContext(
      customState,
      customDoc.length,
      false
    );
    const customResult = source(customContext);

    expect(customResult).not.toBeNull();
    if (!customResult || 'then' in customResult) {
      throw new Error('Se esperaba un CompletionResult síncrono');
    }
    const customOpt = customResult.options.find(
      (opt) => opt.label === '\\miprueba'
    );
    expect(customOpt).toBeDefined();
    const expandedCustom = applyCompletionOption(
      customState,
      customOpt!,
      customResult.from,
      customResult.to ?? customDoc.length
    );
    expect(expandedCustom.doc.toString()).toBe('\\miprueba{valor}');
  });

  it('createLatexCompletionSource con \\begin{it devuelve itemize con \\item y \\end{itemize} sin duplicar }', () => {
    const source = createLatexCompletionSource(
      sampleCommands,
      sampleEnvironments
    );

    const doc = '\\begin{it';
    const state = EditorState.create({ doc });
    const context = new CompletionContext(state, doc.length, false);
    const result = source(context);

    expect(result).not.toBeNull();
    if (!result || 'then' in result) {
      throw new Error('Se esperaba un CompletionResult síncrono');
    }
    expect(result.from).toBe('\\begin{'.length);
    expect(result.to).toBe(doc.length);

    const itemizeOption = result.options.find((opt) => opt.label === 'itemize');
    expect(itemizeOption).toBeDefined();

    const expanded = applyCompletionOption(
      state,
      itemizeOption!,
      result.from,
      result.to ?? doc.length
    );
    expect(expanded.doc.toString()).toContain('\\item ');
    expect(expanded.doc.toString()).toContain('\\end{itemize}');

    // Si ya existe un `}` inmediatamente después del cursor, `to` debe cubrirlo para no duplicar `}`
    const docWithBrace = '\\begin{it}';
    const stateWithBrace = EditorState.create({ doc: docWithBrace });
    const posBeforeBrace = '\\begin{it'.length;
    const contextWithBrace = new CompletionContext(
      stateWithBrace,
      posBeforeBrace,
      false
    );
    const resultWithBrace = source(contextWithBrace);

    expect(resultWithBrace).not.toBeNull();
    if (!resultWithBrace || 'then' in resultWithBrace) {
      throw new Error('Se esperaba un CompletionResult síncrono');
    }
    expect(resultWithBrace.to).toBe(posBeforeBrace + 1);
    const expandedWithBrace = applyCompletionOption(
      stateWithBrace,
      itemizeOption!,
      resultWithBrace.from,
      resultWithBrace.to ?? posBeforeBrace
    );
    expect(expandedWithBrace.doc.toString()).not.toContain('\\begin{itemize}}');
    expect(expandedWithBrace.doc.toString()).toContain('\\end{itemize}');
  });

  it('computeAutoCloseEnv genera plantilla con \\item y \\end{itemize}, soporta entornos arbitrarios y evita duplicar si ya hay \\end sin emparejar', () => {
    const itemizeDoc = '  \\begin{itemize';
    const itemizeRes = computeAutoCloseEnv(
      itemizeDoc,
      itemizeDoc.length,
      '}',
      sampleEnvironments
    );
    expect(itemizeRes).not.toBeNull();
    expect(itemizeRes?.envName).toBe('itemize');
    expect(itemizeRes?.indent).toBe('  ');
    expect(itemizeRes?.template).toBe(
      '}\n  \t\\item ${1}\n  \\end{itemize}${0}'
    );

    const customEnvDoc = '\\begin{customenv';
    const customRes = computeAutoCloseEnv(
      customEnvDoc,
      customEnvDoc.length,
      '}',
      sampleEnvironments
    );
    expect(customRes).not.toBeNull();
    expect(customRes?.envName).toBe('customenv');
    expect(customRes?.indent).toBe('');
    expect(customRes?.template).toBe('}\n\t${1}\n\\end{customenv}${0}');

    const starEnvDoc = '\\begin{equation*';
    const starRes = computeAutoCloseEnv(
      starEnvDoc,
      starEnvDoc.length,
      '}',
      sampleEnvironments
    );
    expect(starRes).not.toBeNull();
    expect(starRes?.envName).toBe('equation*');
    expect(starRes?.template).toBe('}\n\t${1}\n\\end{equation*}${0}');

    const alreadyClosedDoc = '\\begin{itemize\n\\end{itemize}';
    const duplicateRes = computeAutoCloseEnv(
      alreadyClosedDoc,
      '\\begin{itemize'.length,
      '}',
      sampleEnvironments
    );
    expect(duplicateRes).toBeNull();
  });
});
