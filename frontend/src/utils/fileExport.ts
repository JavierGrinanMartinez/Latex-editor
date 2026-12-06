import { normalizeTexFilename, toPdfFilename } from './documentStorage';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Descarga el código fuente LaTeX como archivo `.tex` con nombre normalizado.
 */
export function downloadTexFile(source: string, filename: string): string {
  const normalized = normalizeTexFilename(filename);
  const blob = new Blob([source], { type: 'application/x-tex;charset=utf-8' });
  triggerBlobDownload(blob, normalized);
  return normalized;
}

/**
 * Descarga un PDF compilado usando el nombre `.pdf` derivado del documento.
 */
export function downloadPdfFile(
  pdfBytes: Uint8Array,
  filename: string
): string {
  const pdfFilename = toPdfFilename(filename);
  const blob = new Blob([pdfBytes.slice()], { type: 'application/pdf' });
  triggerBlobDownload(blob, pdfFilename);
  return pdfFilename;
}

/**
 * Lee el contenido textual de un archivo local seleccionado por el usuario.
 */
export function readTextFile(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo.'));
    reader.readAsText(file, 'utf-8');
  });
}
