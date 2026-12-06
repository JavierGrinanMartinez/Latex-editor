import {
  autocompletion,
  CompletionContext,
  snippetCompletion,
  type Completion,
  type CompletionSource,
} from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';
import type {
  ExtensionCommand,
  ExtensionEnvironment,
} from '../types/extensions';

function buildEnvironmentCompletion(env: ExtensionEnvironment): Completion {
  const body = env.bodyTemplate ? env.bodyTemplate : '${1}';
  const template = `${env.name}}\n\t${body}\n\\end{${env.name}}\${0}`;

  const infoParts: string[] = [];
  if (env.detail) {
    infoParts.push(env.detail);
  }
  if (env.requiresPackage) {
    infoParts.push(`Requiere paquete: ${env.requiresPackage}`);
  }

  return snippetCompletion(template, {
    label: env.name,
    detail: env.detail,
    info: infoParts.length > 0 ? infoParts.join('\n') : undefined,
    type: 'class',
  });
}

function buildCommandCompletion(cmd: ExtensionCommand): Completion {
  const detailParts: string[] = [];
  if (cmd.detail) {
    detailParts.push(cmd.detail);
  }
  if (cmd.requiresPackage) {
    detailParts.push(`[${cmd.requiresPackage}]`);
  }

  const infoParts: string[] = [];
  if (cmd.label && cmd.label !== cmd.trigger) {
    infoParts.push(cmd.label);
  }
  if (cmd.detail) {
    infoParts.push(cmd.detail);
  }
  if (cmd.requiresPackage) {
    infoParts.push(`Requiere paquete: ${cmd.requiresPackage}`);
  }
  if (cmd.category) {
    infoParts.push(`Categoría: ${cmd.category}`);
  }

  return snippetCompletion(cmd.snippet, {
    label: cmd.trigger,
    detail: detailParts.length > 0 ? detailParts.join(' ') : cmd.label,
    info: infoParts.length > 0 ? infoParts.join('\n') : undefined,
    type: 'function',
  });
}

/**
 * Crea la fuente de autocompletado contextual para entornos `\begin{...}` y comandos `\...`.
 */
export function createLatexCompletionSource(
  commands: ExtensionCommand[],
  environments: ExtensionEnvironment[]
): CompletionSource {
  const envOptions = environments.map(buildEnvironmentCompletion);
  const cmdOptions = commands.map(buildCommandCompletion);

  return (context: CompletionContext) => {
    const envMatch = context.matchBefore(/\\begin\{[a-zA-Z*]*/);
    if (envMatch) {
      if (envOptions.length === 0) {
        return null;
      }
      const from = envMatch.from + '\\begin{'.length;
      const nextChar = context.state.sliceDoc(context.pos, context.pos + 1);
      const to = nextChar === '}' ? context.pos + 1 : context.pos;

      return {
        from,
        to,
        options: envOptions,
        validFor: /^[a-zA-Z*]*$/,
      };
    }

    const cmdMatch = context.matchBefore(/\\[a-zA-Z]*/);
    if (cmdMatch && (cmdMatch.text.length >= 2 || context.explicit)) {
      if (cmdOptions.length === 0) {
        return null;
      }
      return {
        from: cmdMatch.from,
        options: cmdOptions,
        validFor: /^\\[a-zA-Z]*$/,
      };
    }

    return null;
  };
}

/**
 * Extensión CodeMirror 6 de autocompletado alimentada por las extensiones JSON cargadas.
 */
export function latexAutocompletionExtension(
  commands: ExtensionCommand[],
  environments: ExtensionEnvironment[]
): Extension {
  const source = createLatexCompletionSource(commands, environments);
  return autocompletion({
    override: [source],
    activateOnTyping: true,
    maxRenderedOptions: 25,
  });
}
