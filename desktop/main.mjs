import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, Menu, shell } from 'electron';
import { startServer } from '../backend/dist/server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const FRONTEND_DIST = path.join(ROOT_DIR, 'frontend', 'dist');
const ICON_PATH = path.join(__dirname, 'icon.png');

const DEFAULT_PORT = Number(process.env.LATEX_STUDIO_PORT) || 41731;
const IS_SMOKE_TEST = process.env.LATEX_STUDIO_SMOKE_TEST === '1';
const SMOKE_SHOT_PATH = process.env.LATEX_STUDIO_SMOKE_SHOT;
const INITIAL_FILE = process.env.LATEX_STUDIO_OPEN_FILE;

let mainWindow = null;
let serverHandle = null;

if (!IS_SMOKE_TEST) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
    });
  }
}

function buildAppMenu() {
  const template = [
    {
      label: 'Archivo',
      submenu: [
        {
          label: 'Recargar ventana',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.webContents.reload(),
        },
        { type: 'separator' },
        {
          label: 'Salir',
          accelerator: 'CmdOrCtrl+Q',
          role: 'quit',
        },
      ],
    },
    {
      label: 'Editar',
      submenu: [
        { label: 'Deshacer', role: 'undo' },
        { label: 'Rehacer', role: 'redo' },
        { type: 'separator' },
        { label: 'Cortar', role: 'cut' },
        { label: 'Copiar', role: 'copy' },
        { label: 'Pegar', role: 'paste' },
        { label: 'Seleccionar todo', role: 'selectAll' },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        { label: 'Acercar', role: 'zoomIn' },
        { label: 'Alejar', role: 'zoomOut' },
        { label: 'Zoom real', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Pantalla completa', role: 'togglefullscreen' },
        { label: 'Herramientas de desarrollo', role: 'toggleDevTools' },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function startEmbeddedServer() {
  if (process.env.ELECTRON_DEV_URL) {
    return { url: process.env.ELECTRON_DEV_URL, close: async () => {} };
  }

  try {
    return await startServer({
      port: DEFAULT_PORT,
      host: '127.0.0.1',
      staticDir: FRONTEND_DIST,
      initialFile: INITIAL_FILE,
    });
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'EADDRINUSE') {
      return startServer({
        port: 0,
        host: '127.0.0.1',
        staticDir: FRONTEND_DIST,
        initialFile: INITIAL_FILE,
      });
    }
    throw err;
  }
}

async function runSmokeCheck(win) {
  const deadline = Date.now() + 25_000;
  let lastState = null;

  while (Date.now() < deadline) {
    lastState = await win.webContents.executeJavaScript(`
      (() => {
        const pages = document.querySelector('.pdf-viewer__pages');
        const rendered = pages ? pages.getAttribute('data-pdf-rendered') === 'true' : false;
        const canvases = pages ? pages.querySelectorAll('canvas').length : 0;
        const toolbarGroups = document.querySelectorAll('[data-toolbar-group]').length;
        const filename = document.querySelector('[data-doc-filename="true"]')?.value || null;
        const cmText = document.querySelector('.cm-content')?.textContent || '';
        const statusText = document.querySelector('.status-bar')?.textContent?.trim() || '';
        return {
          rendered,
          canvases,
          toolbarGroups,
          filename,
          cmLen: cmText.length,
          statusText,
        };
      })()
    `);

    if (lastState?.rendered && lastState.canvases > 0 && lastState.toolbarGroups >= 5) {
      break;
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  if (SMOKE_SHOT_PATH) {
    await new Promise((r) => setTimeout(r, 300));
    const image = await win.webContents.capturePage();
    await fs.mkdir(path.dirname(SMOKE_SHOT_PATH), { recursive: true });
    await fs.writeFile(SMOKE_SHOT_PATH, image.toPNG());
  }

  console.log('SMOKE_RESULT:', JSON.stringify(lastState));
  const ok = Boolean(lastState?.rendered && lastState.canvases > 0 && lastState.toolbarGroups >= 5);
  await stopServer();
  app.exit(ok ? 0 : 1);
}

async function stopServer() {
  if (!serverHandle) return;
  const handle = serverHandle;
  serverHandle = null;
  try {
    await handle.close();
  } catch {
    // Ignorar errores al cerrar el servidor en salida
  }
}

async function createWindow() {
  buildAppMenu();
  serverHandle = await startEmbeddedServer();

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'LaTeX Studio',
    backgroundColor: '#0d1117',
    icon: fsSync.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    show: !IS_SMOKE_TEST,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow = win;

  win.once('ready-to-show', () => {
    if (!IS_SMOKE_TEST) {
      win.show();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.session.on('will-download', (_event, item) => {
    item.setSaveDialogOptions({
      defaultPath: item.getFilename(),
    });
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  await win.loadURL(serverHandle.url);

  if (IS_SMOKE_TEST) {
    await runSmokeCheck(win);
  }
}

app.whenReady().then(() => {
  void createWindow().catch(async (err) => {
    console.error('Error iniciando LaTeX Studio:', err);
    await stopServer();
    app.exit(1);
  });
});

app.on('before-quit', () => {
  void stopServer();
});

app.on('window-all-closed', () => {
  void stopServer().finally(() => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0 && !IS_SMOKE_TEST) {
    void createWindow();
  }
});
