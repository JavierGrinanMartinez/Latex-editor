import type { Extension } from '@codemirror/state';
import {
  HighlightStyle,
  StreamLanguage,
  syntaxHighlighting,
} from '@codemirror/language';
import { tags } from '@lezer/highlight';

type MathMode = 'none' | 'inlineDollar' | 'displayDollar' | 'displayBracket';

interface LatexParserState {
  mathMode: MathMode;
  expectEnvName: boolean;
}

const functionTag = tags.function(tags.variableName);

/**
 * Parser incremental en flujo para sintaxis LaTeX (comentarios, entornos, comandos y modo matemático).
 */
export const latexStreamLanguage = StreamLanguage.define<LatexParserState>({
  name: 'latex',
  tokenTable: {
    function: functionTag,
  },
  startState(): LatexParserState {
    return {
      mathMode: 'none',
      expectEnvName: false,
    };
  },
  copyState(state: LatexParserState): LatexParserState {
    return {
      mathMode: state.mathMode,
      expectEnvName: state.expectEnvName,
    };
  },
  blankLine(state: LatexParserState): void {
    state.expectEnvName = false;
    if (state.mathMode === 'inlineDollar') {
      state.mathMode = 'none';
    }
  },
  token(stream, state): string | null {
    if (state.expectEnvName) {
      if (stream.eatSpace()) {
        return null;
      }
      if (stream.eat('{')) {
        return 'bracket';
      }
      if (stream.match(/^[a-zA-Z*]+/)) {
        state.expectEnvName = false;
        return 'typeName';
      }
      state.expectEnvName = false;
    }

    if (stream.peek() === '%') {
      stream.skipToEnd();
      return 'comment';
    }

    if (state.mathMode === 'none' && stream.match('\\[')) {
      state.mathMode = 'displayBracket';
      return 'atom';
    }

    if (state.mathMode === 'displayBracket' && stream.match('\\]')) {
      state.mathMode = 'none';
      return 'atom';
    }

    if (stream.match('$$')) {
      if (state.mathMode === 'displayDollar') {
        state.mathMode = 'none';
      } else if (state.mathMode === 'none') {
        state.mathMode = 'displayDollar';
      }
      return 'atom';
    }

    if (stream.eat('$')) {
      if (state.mathMode === 'inlineDollar') {
        state.mathMode = 'none';
      } else if (state.mathMode === 'none') {
        state.mathMode = 'inlineDollar';
      }
      return 'atom';
    }

    if (stream.eatSpace()) {
      return null;
    }

    if (stream.peek() === '\\') {
      if (stream.match(/^\\(?:begin|end)(?![a-zA-Z@])/)) {
        state.expectEnvName = true;
        return 'keyword';
      }
      if (stream.match(/^\\[\\$%{}&_#~^ ]/)) {
        return 'keyword';
      }
      if (stream.match(/^\\[a-zA-Z@]+\*?/)) {
        return 'function';
      }
      if (stream.match(/^\\./)) {
        return 'keyword';
      }
      stream.next();
      return 'keyword';
    }

    if (stream.eat(/[{}[\]]/)) {
      return 'bracket';
    }

    if (stream.match(/^\d+(?:\.\d+)?/)) {
      return 'number';
    }

    if (state.mathMode !== 'none') {
      if (!stream.eatWhile(/[^\\$%{}[\]\d\s]+/)) {
        stream.next();
      }
      return 'string';
    }

    if (!stream.eatWhile(/[^\\$%{}[\]\d\s]+/)) {
      stream.next();
    }
    return null;
  },
});

/**
 * Paleta oscura de alto contraste diseñada sobre `#11161d` para sintaxis LaTeX.
 */
export const latexHighlightStyle = HighlightStyle.define([
  { tag: tags.comment, color: '#8b949e', fontStyle: 'italic' },
  { tag: tags.keyword, color: '#ff7b72', fontWeight: '600' },
  { tag: tags.typeName, color: '#ffa657', fontWeight: '600' },
  { tag: functionTag, color: '#d2a8ff' },
  { tag: tags.string, color: '#a5d6ff' },
  { tag: tags.atom, color: '#79c0ff', fontWeight: '600' },
  { tag: tags.bracket, color: '#e3b341' },
  { tag: tags.number, color: '#56d364' },
]);

/**
 * Extensión CodeMirror 6 con el lenguaje LaTeX y su resaltado oscuro.
 */
export function latexLanguageExtension(): Extension {
  return [
    latexStreamLanguage.extension,
    syntaxHighlighting(latexHighlightStyle),
  ];
}
