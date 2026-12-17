#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const realScriptPath = fs.realpathSync(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(path.dirname(realScriptPath), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));

function printHelp() {
  console.log(`LaTeX Studio v${pkg.version} — Editor y visor local de LaTeX

Uso:
  latex-studio [archivo.tex] [opciones]

Opciones:
  -p, --port <puerto>   Puerto local para el servidor embebido (por defecto: 41731)
      --no-sandbox      Pasa --no-sandbox al proceso Electron
  -v, --version         Muestra la versión instalada
  -h, --help            Muestra esta ayuda
`);
}

const args = process.argv.slice(2);
let portArg = '';
let fileArg = '';
let noSandbox = false;

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '-h' || arg === '--help') {
    printHelp();
    process.exit(0);
  }
  if (arg === '-v' || arg === '--version') {
    console.log(`LaTeX Studio v${pkg.version}`);
    process.exit(0);
  }
  if (arg === '--no-sandbox') {
    noSandbox = true;
    continue;
  }
  if (arg === '-p' || arg === '--port') {
    const next = args[i + 1];
    if (!next || !/^\d+$/.test(next)) {
      console.error('Error: --port requiere un número de puerto válido.');
      process.exit(1);
    }
    portArg = next;
    i += 1;
    continue;
  }
  if (arg.startsWith('--port=')) {
    const value = arg.slice('--port='.length);
    if (!/^\d+$/.test(value)) {
      console.error('Error: --port requiere un número de puerto válido.');
      process.exit(1);
    }
    portArg = value;
    continue;
  }
  if (!arg.startsWith('-') && !fileArg) {
    fileArg = arg;
    continue;
  }
  console.error(`Opción desconocida: ${arg}`);
  printHelp();
  process.exit(1);
}

const serverEntry = path.join(ROOT_DIR, 'backend', 'dist', 'server.js');
const frontendIndex = path.join(ROOT_DIR, 'frontend', 'dist', 'index.html');
if (!fs.existsSync(serverEntry) || !fs.existsSync(frontendIndex)) {
  console.error(
    'Faltan archivos compilados (backend/dist o frontend/dist).\n' +
      `Ejecuta "./install.sh" o "npm run setup" dentro de: ${ROOT_DIR}`
  );
  process.exit(1);
}

const env = { ...process.env };
if (portArg) {
  env.LATEX_STUDIO_PORT = portArg;
}

if (fileArg) {
  const resolvedFile = path.resolve(process.cwd(), fileArg);
  if (!fs.existsSync(resolvedFile)) {
    console.error(`No se encontró el archivo: ${resolvedFile}`);
    process.exit(1);
  }
  env.LATEX_STUDIO_OPEN_FILE = resolvedFile;
}

const tectonicCheck = spawnSync('tectonic', ['--version'], {
  encoding: 'utf8',
  shell: false,
});
if (tectonicCheck.error || tectonicCheck.status !== 0) {
  console.warn(
    'Aviso: no se detectó "tectonic" en PATH. La ventana se abrirá, pero necesitarás instalar Tectonic para compilar PDFs:\n' +
      '  - Fedora / Linux / macOS: https://tectonic-typesetting.github.io/'
  );
}

let electronBin;
try {
  const require = createRequire(path.join(ROOT_DIR, 'package.json'));
  electronBin = require('electron');
} catch {
  console.error(
    'No se encontró Electron instalado en la raíz del proyecto.\n' +
      `Ejecuta "npm install" o "./install.sh" dentro de: ${ROOT_DIR}`
  );
  process.exit(1);
}

const electronArgs = [];
if (process.platform === 'linux') {
  electronArgs.push('--ozone-platform-hint=auto');
}
if (noSandbox) {
  electronArgs.push('--no-sandbox');
}
electronArgs.push(path.join(ROOT_DIR, 'desktop', 'main.mjs'));

const child = spawn(electronBin, electronArgs, {
  cwd: ROOT_DIR,
  env,
  stdio: 'inherit',
  shell: false,
});

child.on('error', (err) => {
  console.error('Error al lanzar Electron:', err.message);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
