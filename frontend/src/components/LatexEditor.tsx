import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { completionKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { autoCloseEnvExtension } from '../editor/autoCloseEnv';
import {
  jumpToLine,
  latexDiagnosticsExtension,
  updateEditorDiagnostics,
} from '../editor/diagnostics';
import { latexAutocompletionExtension } from '../editor/latexCompletion';
import { latexLanguageExtension } from '../editor/latexLanguage';
import { insertSnippetInView } from '../editor/snippetInsert';
import type { LatexDiagnostic } from '../types/compiler';
import type {
  ExtensionCommand,
  ExtensionEnvironment,
} from '../types/extensions';

export interface LatexEditorHandle {
  insertSnippet: (template: string) => void;
  focus: () => void;
}

export interface LatexEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  onCompileShortcut?: () => void;
  diagnostics?: LatexDiagnostic[];
  jumpTarget?: { line: number; token: number } | null;
  commands?: ExtensionCommand[];
  environments?: ExtensionEnvironment[];
  filename?: string;
}

const editorDarkTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: '#11161d',
      color: '#e6edf3',
      fontSize: '14px',
      fontFamily:
        '"JetBrains Mono", "Fira Code", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
    '.cm-scroller': {
      overflow: 'auto',
      lineHeight: '1.6',
      fontFamily: 'inherit',
    },
    '.cm-content': {
      padding: '14px 0',
      caretColor: '#58a6ff',
    },
    '.cm-line': {
      padding: '0 16px',
    },
    '.cm-gutters': {
      backgroundColor: '#0d1117',
      color: '#6e7681',
      borderRight: '1px solid #21262d',
      userSelect: 'none',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px 0 14px',
      minWidth: '42px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(88, 166, 255, 0.08)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(88, 166, 255, 0.14)',
      color: '#c9d1d9',
    },
    '&.cm-focused .cm-cursor': {
      borderLeftColor: '#58a6ff',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(56, 139, 253, 0.3)',
    },
    '&.cm-focused': {
      outline: 'none',
    },
  },
  { dark: true }
);

export const LatexEditor = forwardRef<LatexEditorHandle, LatexEditorProps>(
  function LatexEditor(
    {
      value,
      onChange,
      onCompileShortcut,
      diagnostics,
      jumpTarget,
      commands,
      environments,
      filename = 'documento.tex',
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const completionCompartmentRef = useRef<Compartment>(new Compartment());
    const autoCloseCompartmentRef = useRef<Compartment>(new Compartment());
    const onChangeRef = useRef(onChange);
    const onCompileShortcutRef = useRef(onCompileShortcut);
    const lastJumpTokenRef = useRef<number | null>(null);

    onChangeRef.current = onChange;
    onCompileShortcutRef.current = onCompileShortcut;

    useImperativeHandle(
      ref,
      () => ({
        insertSnippet: (template: string) => {
          const view = viewRef.current;
          if (!view) {
            return;
          }
          insertSnippetInView(view, template);
        },
        focus: () => {
          viewRef.current?.focus();
        },
      }),
      []
    );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const initialCommands = commands ?? [];
    const initialEnvironments = environments ?? [];

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        latexLanguageExtension(),
        latexDiagnosticsExtension(),
        completionCompartmentRef.current.of(
          latexAutocompletionExtension(initialCommands, initialEnvironments)
        ),
        autoCloseCompartmentRef.current.of(
          autoCloseEnvExtension(initialEnvironments)
        ),
        history(),
        EditorView.lineWrapping,
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              onCompileShortcutRef.current?.();
              return true;
            },
          },
          ...completionKeymap,
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        editorDarkTheme,
      ],
    });

    const view = new EditorView({
      state,
      parent: container,
    });
    viewRef.current = view;

    return () => {
      viewRef.current = null;
      view.destroy();
    };
    // El EditorView se crea una sola vez al montar; los cambios externos se sincronizan abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const currentDoc = view.state.doc.toString();
    if (value !== currentDoc) {
      view.dispatch({
        changes: {
          from: 0,
          to: currentDoc.length,
          insert: value,
        },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    updateEditorDiagnostics(view, diagnostics ?? []);
  }, [diagnostics]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const nextCommands = commands ?? [];
    const nextEnvironments = environments ?? [];
    view.dispatch({
      effects: [
        completionCompartmentRef.current.reconfigure(
          latexAutocompletionExtension(nextCommands, nextEnvironments)
        ),
        autoCloseCompartmentRef.current.reconfigure(
          autoCloseEnvExtension(nextEnvironments)
        ),
      ],
    });
  }, [commands, environments]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !jumpTarget) {
      return;
    }
    if (lastJumpTokenRef.current === jumpTarget.token) {
      return;
    }
    lastJumpTokenRef.current = jumpTarget.token;
    jumpToLine(view, jumpTarget.line);
  }, [jumpTarget]);

  return (
    <div className="latex-editor">
      <div className="latex-editor__header">
        <span className="latex-editor__title">{filename}</span>
        <span className="latex-editor__hint">
          Auto-compila al pausar (1s) · Ctrl+Enter
        </span>
      </div>
      <div ref={containerRef} className="latex-editor__canvas" />
    </div>
  );
});
