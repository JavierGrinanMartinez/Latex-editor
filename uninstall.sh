#!/usr/bin/env bash
set -euo pipefail

BIN_LINK="$HOME/.local/bin/latex-studio"
DESKTOP_FILE="${XDG_DATA_HOME:-$HOME/.local/share}/applications/latex-studio.desktop"

removed=0
if [ -L "$BIN_LINK" ] || [ -f "$BIN_LINK" ]; then
  rm -f "$BIN_LINK"
  echo "Eliminado: $BIN_LINK"
  removed=1
fi

if [ -f "$DESKTOP_FILE" ]; then
  rm -f "$DESKTOP_FILE"
  echo "Eliminado: $DESKTOP_FILE"
  removed=1
fi

if [ "$removed" -eq 0 ]; then
  echo "No había enlaces instalados que eliminar."
else
  echo "LaTeX Studio desinstalado del sistema (el código del repositorio se mantiene intacto)."
fi
