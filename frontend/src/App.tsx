import { type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ErrorPanel } from './components/ErrorPanel';
import { LatexEditor, type LatexEditorHandle } from './components/LatexEditor';
import { PdfViewer } from './components/PdfViewer';
import { SplitPane } from './components/SplitPane';
import { StatusBar } from './components/StatusBar';
import { Toolbar } from './components/Toolbar';
import { SAMPLE_DOCUMENT } from './data/sampleDocument';
import { useExtensions } from './hooks/useExtensions';
import { useLatexCompiler } from './hooks/useLatexCompiler';
import { checkHealth, fetchInitialFile } from './services/api';
import {
  clearSavedDocument,
  DEFAULT_FILENAME,
  loadSavedDocument,
  normalizeTexFilename,
  saveDocumentToStorage,
} from './utils/documentStorage';
import {
  downloadPdfFile,
  downloadTexFile,
  readTextFile,
} from './utils/fileExport';

const AUTOSAVE_DELAY_MS = 300;

export function App() {
  const [initialDoc] = useState(() => loadSavedDocument());
  const [source, setSource] = useState<string>(
    () => initialDoc.source ?? SAMPLE_DOCUMENT
  );
  const [filename, setFilename] = useState<string>(
    () => initialDoc.filename || DEFAULT_FILENAME
  );
  const [savedLocally, setSavedLocally] = useState<boolean>(
    () => initialDoc.source !== null
  );
  const [localPackagesCount, setLocalPackagesCount] = useState<number>(0);
  const [jumpTarget, setJumpTarget] = useState<{
    line: number;
    token: number;
  } | null>(null);

  const editorRef = useRef<LatexEditorHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isFirstMountRef = useRef<boolean>(true);
  const skipNextAutosaveRef = useRef<boolean>(false);

  const {
    extensions,
    commands,
    environments,
    toolbarGroups,
    isLoading: isLoadingExtensions,
    reload: reloadExtensions,
  } = useExtensions();

  const {
    pdfBytes,
    isPendingDebounce,
    isCompiling,
    isSlowCompiling,
    errors,
    errorSummary,
    rawLog,
    durationMs,
    compileNow,
  } = useLatexCompiler(source);

  useEffect(() => {
    let cancelled = false;
    void checkHealth().then((health) => {
      if (!cancelled) {
        setLocalPackagesCount(health.packages?.files.length ?? 0);
      }
    });
    void fetchInitialFile().then((initialFile) => {
      if (cancelled || !initialFile.hasFile || typeof initialFile.source !== 'string') {
        return;
      }
      setSource(initialFile.source);
      if (initialFile.filename) {
        setFilename(normalizeTexFilename(initialFile.filename));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      const saved = saveDocumentToStorage(source, filename);
      if (saved) {
        setSavedLocally(true);
      }
    }, AUTOSAVE_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [source, filename]);

  const handleImportFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) {
        return;
      }

      try {
        const content = await readTextFile(file);
        setSource(content);
        setFilename(normalizeTexFilename(file.name));
      } catch {
        // Ignorar errores de lectura de archivo cancelado o corrupto.
      }
    },
    []
  );

  const handleResetDocument = useCallback(() => {
    if (source !== SAMPLE_DOCUMENT || filename !== DEFAULT_FILENAME) {
      skipNextAutosaveRef.current = true;
    }
    clearSavedDocument();
    setSavedLocally(false);
    setSource(SAMPLE_DOCUMENT);
    setFilename(DEFAULT_FILENAME);
  }, [source, filename]);

  const handleJumpToLine = useCallback((line: number) => {
    setJumpTarget((prev) => ({
      line,
      token: (prev?.token ?? 0) + 1,
    }));
  }, []);

  const handleClickStatusErrors = useCallback(() => {
    const firstWithLine = errors.find(
      (err) => err.file === 'main.tex' && err.line !== null
    );
    if (firstWithLine && firstWithLine.line !== null) {
      handleJumpToLine(firstWithLine.line);
    }
  }, [errors, handleJumpToLine]);

  const renderStatus = () => {
    if (isSlowCompiling) {
      return (
        <span className="app-header__status app-header__status--compiling">
          Compilando (descargando paquetes)...
        </span>
      );
    }
    if (isCompiling) {
      return (
        <span className="app-header__status app-header__status--compiling">
          Compilando...
        </span>
      );
    }
    if (isPendingDebounce) {
      return (
        <span className="app-header__status app-header__status--idle">
          Esperando pausa...
        </span>
      );
    }
    if (errors.length > 0 && errorSummary) {
      return (
        <span
          className="app-header__status app-header__status--error"
          title={errorSummary}
        >
          Error: {errorSummary}
        </span>
      );
    }
    if (durationMs !== null) {
      return (
        <span className="app-header__status app-header__status--success">
          Compilado en {durationMs} ms
        </span>
      );
    }
    return (
      <span className="app-header__status app-header__status--idle">Listo</span>
    );
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__brand">
          <span className="app-header__logo" aria-hidden="true">
            TeX
          </span>
          <h1 className="app-header__title">LaTeX Studio</h1>
          <input
            type="text"
            className="app-header__filename"
            data-doc-filename="true"
            aria-label="Nombre del documento"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            onBlur={() => setFilename((prev) => normalizeTexFilename(prev))}
          />
        </div>

        <div className="app-header__actions">
          <div className="app-header__file-actions">
            <input
              ref={fileInputRef}
              type="file"
              accept=".tex,.txt,text/plain"
              hidden
              onChange={(e) => {
                void handleImportFile(e);
              }}
            />
            <button
              type="button"
              className="app-header__btn"
              data-import-tex="true"
              onClick={() => fileInputRef.current?.click()}
            >
              Abrir .tex
            </button>
            <button
              type="button"
              className="app-header__btn"
              data-reset-doc="true"
              onClick={handleResetDocument}
            >
              Plantilla
            </button>
            <button
              type="button"
              className="app-header__btn"
              data-export-tex="true"
              onClick={() => {
                const normalized = normalizeTexFilename(filename);
                setFilename(normalized);
                downloadTexFile(source, normalized);
              }}
            >
              Guardar .tex
            </button>
            <button
              type="button"
              className="app-header__btn"
              data-export-pdf="true"
              disabled={!pdfBytes}
              title={
                errors.length > 0
                  ? 'Exportará el último PDF válido compilado'
                  : 'Descargar PDF compilado'
              }
              onClick={() => pdfBytes && downloadPdfFile(pdfBytes, filename)}
            >
              Exportar .pdf
            </button>
          </div>

          {renderStatus()}
          <button
            type="button"
            className="app-header__compile-btn"
            onClick={compileNow}
          >
            Compilar (Ctrl+Enter)
          </button>
        </div>
      </header>

      <Toolbar
        groups={toolbarGroups}
        isLoading={isLoadingExtensions}
        onInsertSnippet={(snippet) => editorRef.current?.insertSnippet(snippet)}
      />

      <main className="app-main">
        <SplitPane
          initialRatio={0.5}
          minRatio={0.25}
          maxRatio={0.75}
          left={
            <div className="editor-pane">
              <div className="editor-pane__editor">
                <LatexEditor
                  ref={editorRef}
                  value={source}
                  filename={normalizeTexFilename(filename)}
                  onChange={setSource}
                  onCompileShortcut={compileNow}
                  diagnostics={errors}
                  jumpTarget={jumpTarget}
                  commands={commands}
                  environments={environments}
                />
              </div>
              <ErrorPanel
                errors={errors}
                rawLog={rawLog}
                onJumpToLine={handleJumpToLine}
              />
            </div>
          }
          right={
            <PdfViewer
              pdfBytes={pdfBytes}
              isCompiling={isCompiling}
              isSlowCompiling={isSlowCompiling}
              hasErrors={errors.length > 0}
              errorCount={errors.length}
              error={errorSummary}
            />
          }
        />
      </main>

      <StatusBar
        isPendingDebounce={isPendingDebounce}
        isCompiling={isCompiling}
        isSlowCompiling={isSlowCompiling}
        durationMs={durationMs}
        errors={errors}
        localPackagesCount={localPackagesCount}
        extensionsCount={extensions.length}
        commandsCount={commands.length}
        environmentsCount={environments.length}
        isLoadingExtensions={isLoadingExtensions}
        savedLocally={savedLocally}
        onClickErrors={handleClickStatusErrors}
        onReloadExtensions={() => {
          void reloadExtensions();
        }}
      />
    </div>
  );
}

export default App;
