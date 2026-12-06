import { useState } from 'react';
import type { LatexDiagnostic } from '../types/compiler';

export interface ErrorPanelProps {
  errors: LatexDiagnostic[];
  rawLog: string;
  onJumpToLine: (line: number) => void;
}

export function ErrorPanel({ errors, rawLog, onJumpToLine }: ErrorPanelProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showRawLog, setShowRawLog] = useState(false);

  if (errors.length === 0) {
    return null;
  }

  const countLabel =
    errors.length === 1 ? '1 error' : `${errors.length} errores`;

  return (
    <section
      className={`error-panel${isCollapsed ? ' error-panel--collapsed' : ''}`}
      aria-label="Errores de compilación"
    >
      <header className="error-panel__header">
        <div className="error-panel__title-group">
          <span className="error-panel__dot" aria-hidden="true" />
          <span className="error-panel__title">{countLabel}</span>
        </div>

        <div className="error-panel__actions">
          <button
            type="button"
            className="error-panel__btn"
            onClick={() => setShowRawLog((prev) => !prev)}
          >
            {showRawLog ? 'Ocultar log' : 'Ver log'}
          </button>
          <button
            type="button"
            className="error-panel__btn"
            aria-expanded={!isCollapsed}
            onClick={() => setIsCollapsed((prev) => !prev)}
          >
            {isCollapsed ? 'Expandir' : 'Colapsar'}
          </button>
        </div>
      </header>

      {!isCollapsed && (
        <div className="error-panel__body">
          <ul className="error-panel__list">
            {errors.map((err, index) => {
              const isJumpable = err.line !== null && err.file === 'main.tex';
              const key = `${err.file}-${err.line ?? 'none'}-${index}`;

              const content = (
                <>
                  <span className="error-panel__badges">
                    {err.line !== null && (
                      <span className="error-panel__line-badge">
                        Línea {err.line}
                      </span>
                    )}
                    {err.file !== 'main.tex' && (
                      <span className="error-panel__file-badge">
                        {err.file}
                      </span>
                    )}
                  </span>
                  <span className="error-panel__details">
                    <span className="error-panel__message">{err.message}</span>
                    {err.context && (
                      <code className="error-panel__context">{err.context}</code>
                    )}
                  </span>
                </>
              );

              return (
                <li key={key} className="error-panel__item">
                  {isJumpable ? (
                    <button
                      type="button"
                      className="error-panel__item-btn"
                      data-error-line={err.line ?? undefined}
                      onClick={() => {
                        if (err.line !== null) {
                          onJumpToLine(err.line);
                        }
                      }}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className="error-panel__item-row">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>

          {showRawLog && (
            <pre className="error-panel__raw-log">
              {rawLog || 'Sin salida de log disponible.'}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}
