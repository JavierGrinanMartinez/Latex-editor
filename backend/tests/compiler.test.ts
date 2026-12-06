import assert from 'node:assert/strict';
import test from 'node:test';
import { compileLatex } from '../src/compiler.js';

test('compilación básica produce un PDF válido en base64', async () => {
  const source = [
    '\\documentclass[11pt]{article}',
    '\\begin{document}',
    'Hola mundo desde Tectonic.',
    '\\end{document}',
  ].join('\n');

  const result = await compileLatex(source);

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.ok(result.pdfBase64.length > 0);
    const header = Buffer.from(result.pdfBase64, 'base64').subarray(0, 5).toString('ascii');
    assert.equal(header, '%PDF-');
    assert.ok(result.durationMs >= 0);
  }
});

test('compila usando \\usepackage{miestilo} y \\cajaaviso{Hola} desde /packages/', async () => {
  const source = [
    '\\documentclass[11pt]{article}',
    '\\usepackage{miestilo}',
    '\\begin{document}',
    '\\cajaaviso{Hola}',
    '\\resaltar{Texto resaltado}',
    '\\end{document}',
  ].join('\n');

  const result = await compileLatex(source);

  assert.equal(result.ok, true);
  if (result.ok) {
    const header = Buffer.from(result.pdfBase64, 'base64').subarray(0, 5).toString('ascii');
    assert.equal(header, '%PDF-');
  }
});

test('devuelve diagnóstico estructurado con errors[0].line === 4 ante error en línea 4', async () => {
  const source = [
    '\\documentclass[11pt]{article}',
    '\\begin{document}',
    'Texto válido',
    '\\comandoInexistente',
    '\\end{document}',
  ].join('\n');

  const result = await compileLatex(source);

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.errors.length > 0);
    assert.equal(result.errors[0].file, 'main.tex');
    assert.equal(result.errors[0].line, 4);
    assert.equal(result.errors[0].severity, 'error');
  }
});

test('soporta cancelación con AbortController devolviendo aborted: true', async () => {
  const controller = new AbortController();
  const slowSource = [
    '\\documentclass[11pt]{article}',
    '\\begin{document}',
    '\\newcount\\n \\n=0',
    '\\loop \\ifnum\\n<5000000 \\advance\\n by 1 \\repeat',
    'Listo',
    '\\end{document}',
  ].join('\n');

  const timer = setTimeout(() => controller.abort(), 50);
  const result = await compileLatex(slowSource, { signal: controller.signal });
  clearTimeout(timer);

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.aborted, true);
    assert.equal(result.error, 'Compilación cancelada');
  }
});
