# LaTeX Studio

Aplicación de escritorio local para editar y previsualizar documentos **LaTeX** en tiempo real, construida con **Electron**, **React**, **CodeMirror 6**, **PDF.js** y **Tectonic**.

## Características

- **Aplicación independiente**: ventana de escritorio propia con un único comando (`latex-studio`), sin tener que abrir varias terminales ni depender del navegador.
- **Vista previa estable**: recompilación automática con *debounce* (1000 ms), indicador no bloqueante si tarda >2 s y conservación del último PDF válido ante errores de sintaxis (mostrando línea exacta clicable).
- **Editor inteligente**: resaltado de sintaxis LaTeX, autocompletado de comandos y entornos, y cierre automático de `\begin{...}` -> `\end{...}`.
- **Barra de herramientas extensible**: botones de formato, tablas, fracciones, matrices y símbolos generados dinámicamente desde `/extensions/*.json`.
- **Paquetes locales**: soporte automático para tus archivos `.sty` y `.cls` en `/packages/`.
- **Trabajo local**: abrir `.tex` (desde la app o CLI), autoguardado en almacenamiento local y exportación directa a `.tex` y `.pdf`.

---

## Requisitos previos

1. **Node.js `>= 20` y `npm`**:
   - **Fedora**: `sudo dnf install nodejs npm`
   - **Ubuntu / Debian**: `sudo apt install nodejs npm`
   - **macOS**: `brew install node`
2. **Tectonic** (motor LaTeX moderno, rápido y autocontenido):
   - **Linux / macOS (instalador oficial)**:
     ```bash
     curl --proto '=https' --tlsv1.2 -fsSL https://drop-sh.fullyjustified.net | sh
     ```
   - **macOS (Homebrew)**: `brew install tectonic`
   - **Arch Linux**: `sudo pacman -S tectonic`

> La primera vez que compiles un documento, Tectonic descargará y cacheará sus paquetes estándar en `~/.cache/Tectonic`.

---

## Instalación rápida (desde GitHub)

```bash
git clone https://github.com/JavierGrinanMartinez/Latex-editor.git
cd Latex-editor
./install.sh
```

El script `install.sh` (sin necesidad de `sudo`):
- Instala las dependencias de raíz, `backend/` y `frontend/`.
- Compila la aplicación.
- Registra el comando `latex-studio` en `~/.local/bin/latex-studio`.
- En Linux, crea el acceso directo **LaTeX Studio** en tu menú de aplicaciones.

*(Alternativa multiplataforma sin bash: ejecuta `npm run setup` y luego `npm start`.)*

---

## Uso

```bash
# Abrir LaTeX Studio
latex-studio

# Abrir un archivo .tex concreto directamente
latex-studio mi_documento.tex

# Ver ayuda u opciones (puerto personalizado, versión)
latex-studio --help
```

También puedes abrir **LaTeX Studio** directamente desde el menú de aplicaciones de tu escritorio en Linux.

---

## Personalización

### Extensiones dinámicas (`/extensions/`)
Añade o edita archivos `*.json` dentro de `extensions/` (`core.json`, `math.json`, o los tuyos propios) para agregar comandos, entornos y botones a la barra de herramientas sin tocar el código fuente. Luego pulsa `↻` en la barra inferior para recargar al instante.

### Paquetes LaTeX locales (`/packages/`)
Guarda tus `.sty` o `.cls` dentro de `packages/` (incluye `miestilo.sty` como ejemplo). La aplicación configura automáticamente `TEXINPUTS` y `-Z search-path` hacia esa carpeta.

---

## Desarrollo y tests

```bash
# Desarrollo en vivo (dos terminales)
npm run dev:backend
npm run dev:frontend

# Verificación de tipos, tests y build
npm run typecheck
npm test
npm run build
```

## Desinstalación

```bash
./uninstall.sh
```
