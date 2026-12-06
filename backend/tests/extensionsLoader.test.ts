import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadExtensions } from '../src/extensionsLoader.js';

test('loadExtensions() carga core.json y math.json reales en orden con comandos, entornos y toolbar', async () => {
  const result = await loadExtensions();

  assert.deepEqual(result.warnings, []);
  assert.ok(result.loadedFrom.endsWith(path.sep + 'extensions'));
  assert.deepEqual(
    result.extensions.map((ext) => ext.id),
    ['core', 'math']
  );

  const [core, math] = result.extensions;

  assert.equal(core.name, 'Núcleo LaTeX');
  assert.equal(core.order, 1);
  assert.ok(core.commands.length >= 20);
  assert.ok(core.commands.some((cmd) => cmd.trigger === '\\section'));
  assert.ok(core.environments.some((env) => env.name === 'itemize'));
  assert.ok(core.toolbar.some((group) => group.group === 'text-format'));
  assert.ok(core.toolbar.some((group) => group.group === 'lists-tables'));

  const sectionCmd = core.commands.find((cmd) => cmd.trigger === '\\section');
  assert.equal(sectionCmd?.snippet, '\\section{${1:Título}}${0}');

  assert.equal(math.name, 'Matemáticas');
  assert.equal(math.order, 2);
  assert.ok(math.commands.some((cmd) => cmd.trigger === '\\frac'));
  assert.ok(math.environments.some((env) => env.name === 'align'));
  assert.ok(math.environments.some((env) => env.name === 'pmatrix'));
  assert.ok(math.toolbar.some((group) => group.group === 'math-structures'));
  assert.ok(math.toolbar.some((group) => group.group === 'math-matrices'));
  assert.ok(math.toolbar.some((group) => group.group === 'math-symbols'));
});

test('loadExtensions(tmpDir) incluye inmediatamente un nuevo custom.json añadido al directorio', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'latex-ext-'));

  try {
    const initial = await loadExtensions(tmpDir);
    assert.deepEqual(initial.extensions, []);
    assert.equal(initial.loadedFrom, path.resolve(tmpDir));

    await fs.writeFile(
      path.join(tmpDir, 'custom.json'),
      JSON.stringify({
        id: 'custom-pack',
        name: 'Paquete Personalizado',
        order: 5,
        commands: [
          {
            trigger: '\\micomando',
            label: '\\micomando{arg}',
            snippet: '\\micomando{${1:valor}}${0}',
            detail: 'Comando personalizado',
          },
        ],
        environments: [
          {
            name: 'mibloque',
            bodyTemplate: '${1:contenido}',
          },
        ],
        toolbar: [
          {
            group: 'custom-group',
            groupLabel: 'Personalizado',
            display: 'inline',
            items: [
              {
                id: 'custom-btn',
                label: 'Mi botón',
                tooltip: 'Inserta \\micomando',
                snippet: '\\micomando{${1:valor}}${0}',
              },
            ],
          },
        ],
      }),
      'utf8'
    );

    const updated = await loadExtensions(tmpDir);
    assert.deepEqual(updated.warnings, []);
    assert.equal(updated.extensions.length, 1);
    assert.equal(updated.extensions[0].id, 'custom-pack');
    assert.equal(updated.extensions[0].commands[0].trigger, '\\micomando');
    assert.equal(updated.extensions[0].environments[0].name, 'mibloque');
    assert.equal(updated.extensions[0].toolbar[0].items[0].id, 'custom-btn');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('loadExtensions(tmpDir) devuelve las extensiones válidas y añade warning si hay un JSON malformado', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'latex-ext-bad-'));

  try {
    await fs.writeFile(
      path.join(tmpDir, 'valid.json'),
      JSON.stringify({
        id: 'valid',
        name: 'Extensión Válida',
        order: 10,
        commands: [
          {
            trigger: '\\ok',
            label: '\\ok',
            snippet: '\\ok',
          },
        ],
        environments: [],
        toolbar: [],
      }),
      'utf8'
    );

    await fs.writeFile(path.join(tmpDir, 'broken.json'), '{ invalid json', 'utf8');

    const result = await loadExtensions(tmpDir);

    assert.equal(result.extensions.length, 1);
    assert.equal(result.extensions[0].id, 'valid');
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0], /broken\.json/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
