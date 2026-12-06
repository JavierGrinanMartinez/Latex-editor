import assert from 'node:assert/strict';
import test from 'node:test';
import { parseTectonicLog } from '../src/logParser.js';

test('parsea Undefined control sequence con contexto y normaliza path de main.tex', () => {
  const stdout = 'note: Running TeX ...\n';
  const stderr = [
    'error: /tmp/latex-app-abc123/main.tex:4: Undefined control sequence',
    'error: something bad happened inside XeTeX; its output follows:',
    '===============================================================================',
    '! Undefined control sequence.',
    'l.4 \\comandoinexistente',
    '===============================================================================',
    'error: the XeTeX engine had an unrecoverable error',
  ].join('\n');

  const diagnostics = parseTectonicLog(stdout, stderr);

  assert.equal(diagnostics.length, 1);
  assert.deepEqual(diagnostics[0], {
    file: 'main.tex',
    line: 4,
    message: 'Undefined control sequence',
    context: '\\comandoinexistente',
    severity: 'error',
  });
});

test('parsea entorno sin cerrar en stderr', () => {
  const stderr = [
    'error: main.tex:5: LaTeX Error: \\begin{itemize} on input line 3 ended by \\end{document}.',
    'l.5 \\end{document}',
  ].join('\n');

  const diagnostics = parseTectonicLog('', stderr);

  assert.equal(diagnostics.length, 1);
  assert.deepEqual(diagnostics[0], {
    file: 'main.tex',
    line: 5,
    message: 'LaTeX Error: \\begin{itemize} on input line 3 ended by \\end{document}.',
    context: '\\end{document}',
    severity: 'error',
  });
});

test('parsea paquete inexistente limpiando prefijo ! redundante', () => {
  const stderr = "error: /tmp/run1/main.tex:2: ! LaTeX Error: File `inexistente.sty' not found.";
  const log = [
    "! LaTeX Error: File `inexistente.sty' not found.",
    'l.2 \\usepackage{inexistente}',
  ].join('\n');

  const diagnostics = parseTectonicLog('', stderr, log);

  assert.equal(diagnostics.length, 1);
  assert.deepEqual(diagnostics[0], {
    file: 'main.tex',
    line: 2,
    message: "LaTeX Error: File `inexistente.sty' not found.",
    context: '\\usepackage{inexistente}',
    severity: 'error',
  });
});

test('parsea error matemático (Missing $ inserted)', () => {
  const stderr = [
    'error: main.tex:7: Missing $ inserted',
    '! Missing $ inserted.',
    '<inserted text>',
    '                $',
    'l.7 \\end{document}',
  ].join('\n');

  const diagnostics = parseTectonicLog('', stderr);

  assert.equal(diagnostics.length, 1);
  assert.deepEqual(diagnostics[0], {
    file: 'main.tex',
    line: 7,
    message: 'Missing $ inserted',
    context: '\\end{document}',
    severity: 'error',
  });
});

test('usa fallback clásico TeX cuando no hay línea error: file:line:', () => {
  const log = [
    'This is XeTeX, Version 3.141592653',
    '! Undefined control sequence.',
    '\\@something ->\\badmacro',
    'l.12 \\miComandoRoto',
    '                    {arg}',
  ].join('\n');

  const diagnostics = parseTectonicLog('', '', log);

  assert.equal(diagnostics.length, 1);
  assert.deepEqual(diagnostics[0], {
    file: 'main.tex',
    line: 12,
    message: 'Undefined control sequence.',
    context: '\\miComandoRoto',
    severity: 'error',
  });
});

test('preserva basename para errores en archivos .cls y deduplica repetidos', () => {
  const stderr = [
    'error: /workspace/packages/tema/miclase.cls:18: ! Illegal parameter number in definition',
    'error: /workspace/packages/tema/miclase.cls:18: ! Illegal parameter number in definition',
  ].join('\n');
  const log = 'l.18 \\newcommand{\\bad}{#2}';

  const diagnostics = parseTectonicLog('', stderr, log);

  assert.equal(diagnostics.length, 1);
  assert.deepEqual(diagnostics[0], {
    file: 'miclase.cls',
    line: 18,
    message: 'Illegal parameter number in definition',
    context: '\\newcommand{\\bad}{#2}',
    severity: 'error',
  });
});

test('fallback genérico filtra mensajes envoltorio cuando hay error específico', () => {
  const stderr = [
    'error: something bad happened inside XeTeX; its output follows:',
    'error: failed to initialize output format',
    'error: the XeTeX engine had an unrecoverable error',
  ].join('\n');

  const diagnostics = parseTectonicLog('', stderr);

  assert.equal(diagnostics.length, 1);
  assert.deepEqual(diagnostics[0], {
    file: 'main.tex',
    line: null,
    message: 'failed to initialize output format',
    severity: 'error',
  });
});
