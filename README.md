# LaTeX Studio

Aplicación local de edición y previsualización de LaTeX en tiempo real con React, TypeScript, CodeMirror 6, PDF.js y Tectonic.

## Requisitos

- **Node.js** `>= 20` y **npm**
- **Tectonic** (`>= 0.15`, probado con `Tectonic 0.17.0`) accesible en `PATH`

## Estructura del proyecto

```text
proyecto latex/
├── frontend/     # React + TypeScript + Vite + CodeMirror 6 + PDF.js
├── backend/      # Servidor Express + Tectonic + parser de errores + cargador de extensiones
├── extensions/   # Archivos JSON dinámicos (core.json, math.json, etc.)
└── packages/     # Paquetes LaTeX locales (.sty / .cls), p. ej. miestilo.sty
```

## Comandos principales

```bash
# Instalar dependencias (solo la primera vez)
npm --prefix backend install
npm --prefix frontend install

# Desarrollo (en dos terminales)
npm run dev:backend
npm run dev:frontend

# Verificación de tipos, tests y build
npm run typecheck
npm test
npm run build
```

Abrir `http://127.0.0.1:5173/` en el navegador.

> La primera compilación de Tectonic descarga y cachea su bundle en `~/.cache/Tectonic`.

## Extensiones dinámicas (`/extensions/`)

Cada archivo `*.json` en `/extensions/` se lee dinámicamente desde `GET /api/extensions` para alimentar el autocompletado, el cierre automático de entornos y la barra de herramientas de escritura sin recompilar React:

- `commands`: comandos `\...` con `trigger`, `label`, `snippet` (tab-stops `${1:...}`) y `detail`.
- `environments`: entornos `\begin{...}` con `name`, `bodyTemplate` y `detail`.
- `toolbar`: grupos `inline` o `dropdown` con botones y snippets.

Tras añadir o editar un `.json`, pulsa el botón `↻` en la barra inferior para recargar las extensiones al instante.

## Paquetes locales (`/packages/`)

Coloca archivos `.sty` o `.cls` dentro de `/packages/`. El backend configura `TEXINPUTS` y `-Z search-path` hacia esa carpeta en cada compilación. Puedes probarlo con `\usepackage{miestilo}` y `\cajaaviso{Texto}`.
