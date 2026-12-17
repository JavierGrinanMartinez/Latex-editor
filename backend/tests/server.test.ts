import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { startServer } from '../src/server.js';

test('startServer sirve archivos estáticos, SPA fallback y endpoints /api', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'latex-srv-static-'));
  await fs.writeFile(
    path.join(tmpDir, 'index.html'),
    '<!doctype html><html><body>LaTeX Studio OK</body></html>',
    'utf8'
  );

  const started = await startServer({ port: 0, staticDir: tmpDir });
  try {
    const htmlRes = await fetch(`${started.url}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(await htmlRes.text(), /LaTeX Studio OK/);

    const spaRes = await fetch(`${started.url}/editor/cualquier-ruta`);
    assert.equal(spaRes.status, 200);
    assert.match(await spaRes.text(), /LaTeX Studio OK/);

    const healthRes = await fetch(`${started.url}/api/health`);
    const health = (await healthRes.json()) as { status: string; tectonic?: { available: boolean } };
    assert.equal(health.status, 'ok');
    assert.equal(health.tectonic?.available, true);
  } finally {
    await started.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('GET /api/initial-file entrega el archivo indicado una sola vez', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'latex-srv-file-'));
  const texPath = path.join(tmpDir, 'apuntes.tex');
  await fs.writeFile(texPath, '\\documentclass{article}\n\\begin{document}Hola\\end{document}', 'utf8');

  const withoutFile = await startServer({ port: 0 });
  try {
    const resEmpty = await fetch(`${withoutFile.url}/api/initial-file`);
    assert.deepEqual(await resEmpty.json(), { hasFile: false });
  } finally {
    await withoutFile.close();
  }

  const withFile = await startServer({ port: 0, initialFile: texPath });
  try {
    const res1 = await fetch(`${withFile.url}/api/initial-file`);
    const payload1 = (await res1.json()) as { hasFile: boolean; filename?: string; source?: string };
    assert.equal(payload1.hasFile, true);
    assert.equal(payload1.filename, 'apuntes.tex');
    assert.match(payload1.source ?? '', /\\begin\{document\}Hola/);

    const res2 = await fetch(`${withFile.url}/api/initial-file`);
    assert.deepEqual(await res2.json(), { hasFile: false });
  } finally {
    await withFile.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
