import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import {
  checkTectonic,
  compileLatex,
  getPackagesDir,
  listLocalPackages,
} from './compiler.js';
import { loadExtensions } from './extensionsLoader.js';

export type CreateAppOptions = {
  staticDir?: string;
  packagesDir?: string;
  extensionsDir?: string;
  initialFile?: string;
};

export type StartServerOptions = CreateAppOptions & {
  port?: number;
  host?: string;
};

export type StartedServer = {
  server: Server;
  port: number;
  host: string;
  url: string;
  close: () => Promise<void>;
};

/**
 * Crea la aplicación Express con los endpoints de LaTeX y servicio opcional del frontend compilado.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  let pendingInitialFile: string | undefined =
    options.initialFile ?? process.env.LATEX_STUDIO_OPEN_FILE;

  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', async (_req: Request, res: Response) => {
    const packagesDir = getPackagesDir(options.packagesDir);
    const [health, localPackageFiles, extRes] = await Promise.all([
      checkTectonic(),
      listLocalPackages(packagesDir),
      loadExtensions(options.extensionsDir),
    ]);

    res.status(health.available ? 200 : 503).json({
      status: health.available ? 'ok' : 'error',
      tectonic: health,
      packages: {
        dir: packagesDir,
        files: localPackageFiles,
      },
      extensions: {
        dir: extRes.loadedFrom,
        count: extRes.extensions.length,
        files: extRes.extensions.map((e) => e.id),
      },
    });
  });

  app.get('/api/extensions', async (_req: Request, res: Response) => {
    const extRes = await loadExtensions(options.extensionsDir);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(extRes);
  });

  app.get('/api/initial-file', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const filePath = pendingInitialFile;
    pendingInitialFile = undefined;

    if (!filePath || filePath.trim().length === 0) {
      res.status(200).json({ hasFile: false });
      return;
    }

    try {
      const source = await fs.readFile(filePath, 'utf8');
      res.status(200).json({
        hasFile: true,
        filename: path.basename(filePath),
        source,
      });
    } catch {
      res.status(200).json({ hasFile: false });
    }
  });

  app.post('/api/compile', async (req: Request, res: Response) => {
    const source = req.body?.source;

    if (typeof source !== 'string' || source.trim().length === 0) {
      const message = 'El campo source es obligatorio';
      res.status(400).json({
        ok: false,
        error: message,
        errors: [{ file: 'main.tex', line: null, message, severity: 'error' }],
        rawLog: '',
        durationMs: 0,
      });
      return;
    }

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const result = await compileLatex(source, {
        packagesDir: options.packagesDir,
        signal: abortController.signal,
      });
      if (res.writableEnded || res.destroyed) return;
      res.status(200).json(result);
    } catch (err) {
      if (res.writableEnded || res.destroyed) return;
      const message = err instanceof Error ? err.message : 'Error interno al compilar';
      res.status(500).json({
        ok: false,
        error: message,
        errors: [{ file: 'main.tex', line: null, message, severity: 'error' }],
        rawLog: message,
        durationMs: 0,
      });
    }
  });

  if (options.staticDir && fsSync.existsSync(options.staticDir)) {
    const staticDir = options.staticDir;
    app.use(express.static(staticDir));
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  return app;
}

/**
 * Arranca el servidor HTTP local de forma programática (para CLI/Electron o ejecución directa).
 */
export function startServer(options: StartServerOptions = {}): Promise<StartedServer> {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? (Number(process.env.PORT) || 3001);
  const app = createApp(options);

  return new Promise((resolve, reject) => {
    const server = app.listen(port, host);

    const onError = (err: Error) => {
      server.off('listening', onListening);
      reject(err);
    };

    const onListening = () => {
      server.off('error', onError);
      const addr = server.address() as AddressInfo | null;
      const assignedPort = addr?.port ?? port;
      resolve({
        server,
        port: assignedPort,
        host,
        url: `http://${host}:${assignedPort}`,
        close: () =>
          new Promise<void>((resolveClose, rejectClose) => {
            server.close((closeErr) => {
              if (closeErr) rejectClose(closeErr);
              else resolveClose();
            });
          }),
      });
    };

    server.once('error', onError);
    server.once('listening', onListening);
  });
}

function isDirectExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    return (
      fsSync.realpathSync(process.argv[1]) ===
      fsSync.realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  startServer()
    .then(({ url }) => {
      console.log(`Backend escuchando en ${url}`);
    })
    .catch((err: unknown) => {
      console.error('No se pudo arrancar el backend:', err);
      process.exit(1);
    });
}
