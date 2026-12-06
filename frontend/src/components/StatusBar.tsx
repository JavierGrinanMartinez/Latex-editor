import type { LatexDiagnostic } from '../types/compiler';

export interface StatusBarProps {
  isPendingDebounce: boolean;
  isCompiling: boolean;
  isSlowCompiling: boolean;
  durationMs: number | null;
  errors: LatexDiagnostic[];
  localPackagesCount: number;
  extensionsCount?: number;
  commandsCount?: number;
  environmentsCount?: number;
  isLoadingExtensions?: boolean;
  savedLocally?: boolean;
  onClickErrors?: () => void;
  onReloadExtensions?: () => void;
}

export function StatusBar({
  isPendingDebounce,
  isCompiling,
  isSlowCompiling,
  durationMs,
  errors,
  localPackagesCount,
  extensionsCount = 0,
  commandsCount = 0,
  environmentsCount = 0,
  isLoadingExtensions = false,
  savedLocally = false,
  onClickErrors,
  onReloadExtensions,
}: StatusBarProps) {
  const renderLeftStatus = () => {
    if (isSlowCompiling) {
      return (
        <span
          className="status-bar__item status-bar__item--slow"
          data-slow-compiling="true"
        >
          <span className="status-bar__spinner" aria-hidden="true" />
          <span>Compilando (puede estar descargando paquetes)...</span>
        </span>
      );
    }

    if (isCompiling) {
      return (
        <span className="status-bar__item status-bar__item--compiling">
          Compilando...
        </span>
      );
    }

    if (isPendingDebounce) {
      return (
        <span className="status-bar__item status-bar__item--pending">
          Esperando pausa para compilar...
        </span>
      );
    }

    if (errors.length > 0) {
      const firstError = errors[0];
      const countText =
        errors.length === 1 ? '1 error' : `${errors.length} errores`;
      const lineText =
        firstError?.line !== null ? ` · Línea ${firstError.line}` : '';
      const summaryText = firstError?.message
        ? `: ${firstError.message}`
        : '';

      return (
        <button
          type="button"
          className="status-bar__error-btn"
          onClick={onClickErrors}
          title={firstError?.message}
        >
          {countText}
          {lineText}
          {summaryText}
        </button>
      );
    }

    if (durationMs !== null) {
      return (
        <span className="status-bar__item status-bar__item--success">
          Compilado en {durationMs} ms
        </span>
      );
    }

    return (
      <span className="status-bar__item status-bar__item--idle">Listo</span>
    );
  };

  return (
    <footer className="status-bar" aria-label="Estado de compilación">
      <div className="status-bar__left">{renderLeftStatus()}</div>
      <div className="status-bar__right">
        <span className="status-bar__extensions">
          <span className="status-bar__meta">
            Extensiones: {extensionsCount} ({commandsCount} cmd ·{' '}
            {environmentsCount} ent)
          </span>
          <button
            type="button"
            className="status-bar__reload-btn"
            data-reload-extensions="true"
            title="Recargar extensiones desde /extensions/"
            aria-label="Recargar extensiones desde /extensions/"
            onClick={onReloadExtensions}
            disabled={isLoadingExtensions}
          >
            ↻
          </button>
        </span>
        {savedLocally && (
          <span className="status-bar__meta status-bar__saved">
            Guardado localmente
          </span>
        )}
        {localPackagesCount > 0 && (
          <span className="status-bar__meta">
            Paquetes locales: {localPackagesCount}
          </span>
        )}
        <span className="status-bar__meta">Debounce: 1000 ms</span>
      </div>
    </footer>
  );
}
