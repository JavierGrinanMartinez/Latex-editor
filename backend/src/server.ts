import cors from 'cors';
import express, { type Request, type Response } from 'express';
import {
  checkTectonic,
  compileLatex,
  getPackagesDir,
  listLocalPackages,
} from './compiler.js';
import { loadExtensions } from './extensionsLoader.js';

const PORT = Number(process.env.PORT) || 3001;
const HOST = '127.0.0.1';

const app = express();

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', async (_req: Request, res: Response) => {
  const packagesDir = getPackagesDir();
  const [health, localPackageFiles, extRes] = await Promise.all([
    checkTectonic(),
    listLocalPackages(packagesDir),
    loadExtensions(),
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
  const extRes = await loadExtensions();
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(extRes);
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
    const result = await compileLatex(source, { signal: abortController.signal });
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

app.listen(PORT, HOST, () => {
  console.log(`Backend escuchando en http://${HOST}:${PORT}`);
});
