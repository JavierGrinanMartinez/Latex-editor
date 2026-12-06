import { snippet } from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { ExtensionEnvironment } from '../types/extensions';

export interface AutoCloseEnvResult {
  envName: string;
  indent: string;
  template: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Calcula si al escribir `}` tras `\begin{nombre` debe insertarse el cierre `\end{nombre}`.
 */
export function computeAutoCloseEnv(
  docText: string,
  pos: number,
  insertedText: string,
  environments: ExtensionEnvironment[]
): AutoCloseEnvResult | null {
  if (insertedText !== '}') {
    return null;
  }

  const safePos = Math.max(0, Math.min(pos, docText.length));
  const lastNewline = docText.lastIndexOf('\n', safePos - 1);
  const lineStart = lastNewline === -1 ? 0 : lastNewline + 1;
  const lineWithClose = `${docText.slice(lineStart, safePos)}}`;

  const match = /^([ \t]*).*\\begin\{([a-zA-Z*]+)\}$/.exec(lineWithClose);
  if (!match) {
    return null;
  }

  const indent = match[1] ?? '';
  const envName = match[2];
  if (!envName) {
    return null;
  }

  const escapedName = escapeRegExp(envName);
  const beginCount =
    docText.match(new RegExp(`\\\\begin\\{${escapedName}\\}`, 'g'))?.length ??
    0;
  const endCount =
    docText.match(new RegExp(`\\\\end\\{${escapedName}\\}`, 'g'))?.length ?? 0;

  if (beginCount < endCount) {
    return null;
  }

  const envDef = environments.find((env) => env.name === envName);
  const body = envDef?.bodyTemplate ? envDef.bodyTemplate : '${1}';

  return {
    envName,
    indent,
    template: `}\n${indent}\t${body}\n${indent}\\end{${envName}}\${0}`,
  };
}

/**
 * Extensión CodeMirror 6 que cierra automáticamente entornos `\begin{...}` al escribir `}`.
 */
export function autoCloseEnvExtension(
  environments: ExtensionEnvironment[]
): Extension {
  return EditorView.inputHandler.of((view, from, to, text) => {
    if (from !== to || text !== '}') {
      return false;
    }

    const result = computeAutoCloseEnv(
      view.state.doc.toString(),
      from,
      text,
      environments
    );
    if (!result) {
      return false;
    }

    snippet(result.template)(view, null, from, to);
    return true;
  });
}
