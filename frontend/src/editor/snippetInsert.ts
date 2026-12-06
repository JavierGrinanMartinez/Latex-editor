import { snippet } from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';

const FIRST_TABSTOP_REGEX = /\$\{1(?::[^{}]*)?\}/;

/**
 * Prepara un snippet de barra de herramientas envolviendo `selectedText` en el
 * primer tabstop `${1...}` si existe, preservando llaves LaTeX escapadas y `$`.
 */
export function prepareToolbarSnippet(
  template: string,
  selectedText: string
): string {
  if (selectedText.length === 0 || !FIRST_TABSTOP_REGEX.test(template)) {
    return template;
  }

  const escaped = selectedText.replace(/\\([{}])/g, '\\\\$1');
  return template.replace(FIRST_TABSTOP_REGEX, () => escaped);
}

/**
 * Inserta un snippet en el `EditorView` activo reemplazando la selección actual
 * (o envolviéndola en `${1...}` cuando aplica) y devuelve el foco al editor.
 */
export function insertSnippetInView(view: EditorView, template: string): void {
  const { from, to } = view.state.selection.main;
  const selectedText = from !== to ? view.state.sliceDoc(from, to) : '';
  const prepared = prepareToolbarSnippet(template, selectedText);

  snippet(prepared)(view, null, from, to);
  view.focus();
}
