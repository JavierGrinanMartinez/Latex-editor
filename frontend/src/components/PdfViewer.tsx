import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfViewerProps {
  pdfBytes: Uint8Array | null;
  isCompiling: boolean;
  error: string | null;
  isSlowCompiling?: boolean;
  hasErrors?: boolean;
  errorCount?: number;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.1;

function clampZoom(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

function isCancellationError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name: string }).name === 'RenderingCancelledException'
  );
}

export function PdfViewer({
  pdfBytes,
  isCompiling,
  error,
  isSlowCompiling = false,
  hasErrors = false,
  errorCount = 0,
}: PdfViewerProps) {
  const [zoom, setZoom] = useState(1);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [rendered, setRendered] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const canvasMapRef = useRef<Map<number, HTMLCanvasElement>>(new Map());

  useEffect(() => {
    setRendered(false);
    setRenderError(null);
    setPdfDoc(null);

    if (!pdfBytes || pdfBytes.byteLength === 0) {
      setNumPages(0);
      return;
    }

    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;
    // Se copia con slice() para evitar que el worker desconecte el ArrayBuffer original.
    const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });

    loadingTask.promise
      .then((doc) => {
        if (cancelled) {
          void doc.destroy();
          return;
        }
        loadedDoc = doc;
        setNumPages(doc.numPages);
        setPdfDoc(doc);
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        const message =
          err instanceof Error ? err.message : 'No se pudo cargar el documento PDF.';
        setRenderError(message);
        setNumPages(0);
      });

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.destroy();
      }
      void loadingTask.destroy();
    };
  }, [pdfBytes]);

  useEffect(() => {
    if (!pdfDoc) {
      return;
    }

    let cancelled = false;
    const activeTasks: RenderTask[] = [];
    setRendered(false);
    setRenderError(null);

    const renderPages = async () => {
      const dpr = window.devicePixelRatio || 1;

      for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber += 1) {
        if (cancelled) {
          return;
        }
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) {
          return;
        }
        const canvas = canvasMapRef.current.get(pageNumber);
        if (!canvas) {
          continue;
        }

        const viewport = page.getViewport({ scale: zoom });
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const renderTask = page.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        activeTasks.push(renderTask);

        try {
          await renderTask.promise;
        } catch (err: unknown) {
          if (cancelled || isCancellationError(err)) {
            return;
          }
          throw err;
        }
      }

      if (!cancelled) {
        setRendered(true);
      }
    };

    void renderPages().catch((err: unknown) => {
      if (!cancelled) {
        const message =
          err instanceof Error ? err.message : 'Error al renderizar las páginas PDF.';
        setRenderError(message);
      }
    });

    return () => {
      cancelled = true;
      for (const task of activeTasks) {
        task.cancel();
      }
    };
  }, [pdfDoc, zoom]);

  const pageNumbers = Array.from({ length: numPages }, (_, index) => index + 1);
  const displayedError = error ?? renderError;
  const showStaleBadge = Boolean((hasErrors || error) && pdfBytes);
  const pageCountLabel =
    numPages === 1 ? '1 página' : `${numPages} páginas`;

  return (
    <div className="pdf-viewer">
      <div className="pdf-viewer__toolbar">
        <div className="pdf-viewer__zoom-controls">
          <button
            type="button"
            className="pdf-viewer__btn"
            aria-label="Alejar zoom"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom((current) => clampZoom(current - ZOOM_STEP))}
          >
            -
          </button>
          <span className="pdf-viewer__zoom-value">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="pdf-viewer__btn"
            aria-label="Acercar zoom"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom((current) => clampZoom(current + ZOOM_STEP))}
          >
            +
          </button>
          <button
            type="button"
            className="pdf-viewer__btn"
            onClick={() => setZoom(1)}
          >
            100%
          </button>
        </div>

        <div className="pdf-viewer__meta">
          {showStaleBadge && (
            <span
              className="pdf-viewer__stale-badge"
              data-stale-pdf="true"
              title={
                errorCount > 0
                  ? `${errorCount} ${errorCount === 1 ? 'error' : 'errores'} de compilación`
                  : undefined
              }
            >
              Mostrando última versión válida
            </span>
          )}
          {isCompiling && (
            <span className="pdf-viewer__compiling-badge">Actualizando...</span>
          )}
          <span className="pdf-viewer__page-count">{pageCountLabel}</span>
        </div>
      </div>

      <div className="pdf-viewer__stage">
        {isSlowCompiling && (
          <>
            <div className="pdf-viewer__progress-bar" aria-hidden="true" />
            <div
              className="pdf-viewer__slow-toast"
              role="status"
              aria-live="polite"
            >
              Compilando... puede estar descargando paquetes
            </div>
          </>
        )}

        {pdfBytes && renderError && (
          <div className="pdf-viewer__error-banner" role="alert">
            <strong>Error al renderizar PDF:</strong> {renderError}
          </div>
        )}

        <div className="pdf-viewer__viewport">
          {!pdfBytes ? (
            <div className="pdf-viewer__empty">
              {displayedError ? (
                <div className="pdf-viewer__empty-error" role="alert">
                  <strong>Error de compilación:</strong> {displayedError}
                </div>
              ) : isCompiling ? (
                'Compilando documento inicial...'
              ) : (
                'No hay ningún PDF compilado todavía.'
              )}
            </div>
          ) : (
            <div
              className="pdf-viewer__pages"
              data-pdf-rendered={rendered ? 'true' : 'false'}
              data-page-count={numPages}
            >
              {pageNumbers.map((pageNumber) => (
                <div key={pageNumber} className="pdf-viewer__page-card">
                  <canvas
                    className="pdf-viewer__canvas"
                    ref={(node) => {
                      if (node) {
                        canvasMapRef.current.set(pageNumber, node);
                      } else {
                        canvasMapRef.current.delete(pageNumber);
                      }
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
