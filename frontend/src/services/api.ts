import type { CompileResponse, HealthResponse } from '../types/compiler';
import type { ExtensionsResponse } from '../types/extensions';

/**
 * Envía el código fuente LaTeX al backend para compilarlo con Tectonic.
 */
export async function compileLatex(
  source: string,
  signal?: AbortSignal
): Promise<CompileResponse> {
  const startedAt = performance.now();
  const response = await fetch('/api/compile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source }),
    signal,
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    const message = `Error HTTP ${response.status} al comunicarse con el compilador.`;
    return {
      ok: false,
      error: message,
      errors: [
        {
          file: 'main.tex',
          line: null,
          message,
          severity: 'error',
        },
      ],
      rawLog: '',
      durationMs: Math.round(performance.now() - startedAt),
    };
  }

  if (
    typeof payload === 'object' &&
    payload !== null &&
    'ok' in payload &&
    typeof (payload as { ok: unknown }).ok === 'boolean'
  ) {
    return payload as CompileResponse;
  }

  const message = `Respuesta inesperada del servidor (HTTP ${response.status}).`;
  return {
    ok: false,
    error: message,
    errors: [
      {
        file: 'main.tex',
        line: null,
        message,
        severity: 'error',
      },
    ],
    rawLog: '',
    durationMs: Math.round(performance.now() - startedAt),
  };
}

/**
 * Consulta el estado de salud del servidor backend y los paquetes locales disponibles.
 */
export async function checkHealth(): Promise<HealthResponse> {
  try {
    const response = await fetch('/api/health');
    const payload = (await response.json()) as Partial<HealthResponse>;
    if (
      payload &&
      (payload.status === 'ok' || payload.status === 'error') &&
      payload.tectonic &&
      typeof payload.tectonic.available === 'boolean'
    ) {
      return payload as HealthResponse;
    }
    return {
      status: 'error',
      tectonic: {
        available: false,
        error: `Error HTTP ${response.status} al consultar /api/health.`,
      },
    };
  } catch (err: unknown) {
    return {
      status: 'error',
      tectonic: {
        available: false,
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo consultar el estado del servidor.',
      },
    };
  }
}

/**
 * Carga dinámicamente los packs de extensiones desde `/api/extensions`.
 */
export async function fetchExtensions(): Promise<ExtensionsResponse> {
  const response = await fetch('/api/extensions', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(
      `Error HTTP ${response.status} al cargar /api/extensions.`
    );
  }

  const payload = (await response.json()) as Partial<ExtensionsResponse>;
  if (!payload || !Array.isArray(payload.extensions)) {
    throw new Error('Respuesta inválida del servidor al cargar /api/extensions.');
  }

  return {
    extensions: payload.extensions,
    warnings: Array.isArray(payload.warnings) ? payload.warnings : [],
    loadedFrom: typeof payload.loadedFrom === 'string' ? payload.loadedFrom : '',
  };
}

export type InitialFileResponse = {
  hasFile: boolean;
  filename?: string;
  source?: string;
};

/**
 * Comprueba si la app fue abierta con un archivo `.tex` desde línea de comandos.
 */
export async function fetchInitialFile(): Promise<InitialFileResponse> {
  try {
    const response = await fetch('/api/initial-file', { cache: 'no-store' });
    if (!response.ok) {
      return { hasFile: false };
    }
    const payload = (await response.json()) as Partial<InitialFileResponse>;
    if (
      payload &&
      payload.hasFile === true &&
      typeof payload.source === 'string'
    ) {
      return {
        hasFile: true,
        filename:
          typeof payload.filename === 'string'
            ? payload.filename
            : 'documento.tex',
        source: payload.source,
      };
    }
    return { hasFile: false };
  } catch {
    return { hasFile: false };
  }
}

/**
 * Convierte una cadena Base64 en un Uint8Array listo para PDF.js.
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}
