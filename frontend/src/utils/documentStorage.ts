export const DEFAULT_FILENAME = 'documento.tex';
export const STORAGE_SOURCE_KEY = 'latex-studio:doc:source';
export const STORAGE_FILENAME_KEY = 'latex-studio:doc:filename';

function resolveStorage(storage?: Storage): Storage | null {
  if (storage) {
    return storage;
  }
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Normaliza un nombre de archivo `.tex` limpiando caracteres inválidos y
 * asegurando la extensión `.tex`.
 */
export function normalizeTexFilename(name: string): string {
  const sanitized = name.trim().replace(/[\\/:*?"<>|]/g, '_');
  if (!sanitized) {
    return DEFAULT_FILENAME;
  }
  return /\.tex$/i.test(sanitized) ? sanitized : `${sanitized}.tex`;
}

/**
 * Convierte un nombre `.tex` en su equivalente `.pdf`.
 */
export function toPdfFilename(texFilename: string): string {
  return normalizeTexFilename(texFilename).replace(/\.tex$/i, '.pdf');
}

/**
 * Carga el borrador guardado en `Storage` de forma tolerante a errores.
 */
export function loadSavedDocument(storage?: Storage): {
  source: string | null;
  filename: string;
} {
  try {
    const target = resolveStorage(storage);
    if (!target) {
      return { source: null, filename: DEFAULT_FILENAME };
    }
    const source = target.getItem(STORAGE_SOURCE_KEY);
    const savedFilename = target.getItem(STORAGE_FILENAME_KEY);
    const filename = savedFilename
      ? normalizeTexFilename(savedFilename)
      : DEFAULT_FILENAME;
    return { source, filename };
  } catch {
    return { source: null, filename: DEFAULT_FILENAME };
  }
}

/**
 * Guarda código fuente y nombre normalizado en `Storage`.
 */
export function saveDocumentToStorage(
  source: string,
  filename: string,
  storage?: Storage
): boolean {
  try {
    const target = resolveStorage(storage);
    if (!target) {
      return false;
    }
    target.setItem(STORAGE_SOURCE_KEY, source);
    target.setItem(STORAGE_FILENAME_KEY, normalizeTexFilename(filename));
    return true;
  } catch {
    return false;
  }
}

/**
 * Elimina el borrador guardado en `Storage`.
 */
export function clearSavedDocument(storage?: Storage): void {
  try {
    const target = resolveStorage(storage);
    if (!target) {
      return;
    }
    target.removeItem(STORAGE_SOURCE_KEY);
    target.removeItem(STORAGE_FILENAME_KEY);
  } catch {
    // Ignorar errores de acceso a almacenamiento restringido.
  }
}
