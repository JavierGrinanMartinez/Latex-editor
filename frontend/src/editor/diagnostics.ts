import {
  RangeSet,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type Extension,
  type Text,
} from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  gutter,
  GutterMarker,
} from '@codemirror/view';
import type { LatexDiagnostic } from '../types/compiler';

export const setErrorLinesEffect = StateEffect.define<LatexDiagnostic[]>();

const errorLineDecoration = Decoration.line({
  attributes: { class: 'cm-error-line' },
});

class ErrorGutterMarker extends GutterMarker {
  readonly message: string;

  constructor(message: string) {
    super();
    this.message = message;
  }

  eq(other: GutterMarker): boolean {
    return other instanceof ErrorGutterMarker && other.message === this.message;
  }

  toDOM(): HTMLElement {
    const marker = document.createElement('span');
    marker.className = 'cm-error-gutter-marker';
    if (this.message) {
      marker.title = this.message;
      marker.setAttribute('aria-label', this.message);
    }
    marker.textContent = '●';
    return marker;
  }
}

function collectLineDiagnostics(
  diagnostics: LatexDiagnostic[],
  doc: Text
): Array<{ lineNumber: number; message: string }> {
  const byLine = new Map<number, string[]>();

  for (const diag of diagnostics) {
    if (
      diag.file !== 'main.tex' ||
      diag.line === null ||
      !Number.isFinite(diag.line)
    ) {
      continue;
    }
    const lineNumber = Math.trunc(diag.line);
    if (lineNumber < 1 || lineNumber > doc.lines) {
      continue;
    }
    const existing = byLine.get(lineNumber);
    if (existing) {
      if (diag.message && !existing.includes(diag.message)) {
        existing.push(diag.message);
      }
    } else {
      byLine.set(lineNumber, diag.message ? [diag.message] : []);
    }
  }

  return Array.from(byLine.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([lineNumber, messages]) => ({
      lineNumber,
      message: messages.join(' · '),
    }));
}

function buildErrorDecorations(
  diagnostics: LatexDiagnostic[],
  doc: Text
): DecorationSet {
  const entries = collectLineDiagnostics(diagnostics, doc);
  if (entries.length === 0) {
    return Decoration.none;
  }
  const builder = new RangeSetBuilder<Decoration>();
  for (const entry of entries) {
    const line = doc.line(entry.lineNumber);
    builder.add(line.from, line.from, errorLineDecoration);
  }
  return builder.finish();
}

function buildErrorMarkers(
  diagnostics: LatexDiagnostic[],
  doc: Text
): RangeSet<GutterMarker> {
  const entries = collectLineDiagnostics(diagnostics, doc);
  if (entries.length === 0) {
    return RangeSet.empty;
  }
  const builder = new RangeSetBuilder<GutterMarker>();
  for (const entry of entries) {
    const line = doc.line(entry.lineNumber);
    builder.add(line.from, line.from, new ErrorGutterMarker(entry.message));
  }
  return builder.finish();
}

function findLastDiagnosticsEffect(
  effects: readonly StateEffect<unknown>[]
): LatexDiagnostic[] | null {
  let latest: LatexDiagnostic[] | null = null;
  for (const effect of effects) {
    if (effect.is(setErrorLinesEffect)) {
      latest = effect.value;
    }
  }
  return latest;
}

export const errorLinesField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(value, tr) {
    const nextDiagnostics = findLastDiagnosticsEffect(tr.effects);
    if (nextDiagnostics !== null) {
      return buildErrorDecorations(nextDiagnostics, tr.state.doc);
    }

    if (tr.docChanged && value !== Decoration.none) {
      const mapped = value.map(tr.changes);
      const builder = new RangeSetBuilder<Decoration>();
      const seenLineFrom = new Set<number>();
      const cursor = mapped.iter();
      while (cursor.value) {
        const lineFrom = tr.state.doc.lineAt(cursor.from).from;
        if (!seenLineFrom.has(lineFrom)) {
          seenLineFrom.add(lineFrom);
          builder.add(lineFrom, lineFrom, errorLineDecoration);
        }
        cursor.next();
      }
      return builder.finish();
    }

    return value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const errorMarkersField = StateField.define<RangeSet<GutterMarker>>({
  create() {
    return RangeSet.empty;
  },
  update(value, tr) {
    const nextDiagnostics = findLastDiagnosticsEffect(tr.effects);
    if (nextDiagnostics !== null) {
      return buildErrorMarkers(nextDiagnostics, tr.state.doc);
    }

    if (tr.docChanged && value !== RangeSet.empty) {
      const mapped = value.map(tr.changes);
      const builder = new RangeSetBuilder<GutterMarker>();
      const seenLineFrom = new Set<number>();
      const cursor = mapped.iter();
      while (cursor.value) {
        const lineFrom = tr.state.doc.lineAt(cursor.from).from;
        if (!seenLineFrom.has(lineFrom)) {
          seenLineFrom.add(lineFrom);
          builder.add(lineFrom, lineFrom, cursor.value);
        }
        cursor.next();
      }
      return builder.finish();
    }

    return value;
  },
});

export const errorGutter = gutter({
  class: 'cm-error-gutter',
  renderEmptyElements: false,
  markers: (view) => view.state.field(errorMarkersField),
  initialSpacer: () => new ErrorGutterMarker(''),
});

/**
 * Extensión CodeMirror 6 para resaltar líneas con error y mostrar marcadores en el gutter.
 */
export function latexDiagnosticsExtension(): Extension {
  return [errorLinesField, errorMarkersField, errorGutter];
}

/**
 * Sincroniza los diagnósticos de compilación con el EditorView.
 */
export function updateEditorDiagnostics(
  view: EditorView,
  diagnostics: LatexDiagnostic[]
): void {
  view.dispatch({
    effects: setErrorLinesEffect.of(diagnostics),
  });
}

/**
 * Desplaza el editor hacia una línea específica y coloca el foco en ella.
 */
export function jumpToLine(view: EditorView, lineNumber: number): void {
  const totalLines = view.state.doc.lines;
  const target = Math.max(1, Math.min(totalLines, Math.trunc(lineNumber)));
  const line = view.state.doc.line(target);

  view.dispatch({
    selection: { anchor: line.from },
    effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
  });
  view.focus();
}
