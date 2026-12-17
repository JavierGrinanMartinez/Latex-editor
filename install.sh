#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

echo "==> Instalando LaTeX Studio desde: $REPO_DIR"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Error: necesitas Node.js (>= 20) y npm instalados para continuar."
  echo "  Fedora: sudo dnf install nodejs npm"
  echo "  Ubuntu/Debian: sudo apt install nodejs npm"
  echo "  macOS: brew install node"
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Error: se requiere Node.js >= 20 (tienes $(node -v))."
  exit 1
fi

if ! command -v tectonic >/dev/null 2>&1; then
  echo "Aviso: 'tectonic' no está en tu PATH. La app se instalará, pero para compilar PDFs instala Tectonic:"
  echo "  curl --proto '=https' --tlsv1.2 -fsSL https://drop-sh.fullyjustified.net | sh"
  echo "  (o en Fedora/Arch/macOS con tu gestor de paquetes)"
fi

echo "==> Instalando dependencias..."
npm --prefix "$REPO_DIR" install
npm --prefix "$REPO_DIR/backend" install
npm --prefix "$REPO_DIR/frontend" install

echo "==> Compilando backend y frontend..."
npm --prefix "$REPO_DIR" run build

chmod +x "$REPO_DIR/bin/latex-studio.mjs" "$REPO_DIR/install.sh" "$REPO_DIR/uninstall.sh"

BIN_DIR="$HOME/.local/bin"
mkdir -p "$BIN_DIR"
ln -sf "$REPO_DIR/bin/latex-studio.mjs" "$BIN_DIR/latex-studio"
echo "==> Comando instalado en: $BIN_DIR/latex-studio"

if [ "$(uname -s)" = "Linux" ]; then
  APPS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$APPS_DIR"
  cat > "$APPS_DIR/latex-studio.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=LaTeX Studio
Comment=Editor y visor local de LaTeX en tiempo real
Exec="$BIN_DIR/latex-studio" %f
Icon=$REPO_DIR/desktop/icon.svg
Terminal=false
Categories=Office;Utility;TextEditor;
MimeType=text/x-tex;
StartupWMClass=LaTeX Studio
EOF
  echo "==> Acceso directo creado en: $APPS_DIR/latex-studio.desktop"
fi

case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *)
    echo ""
    echo "Nota: añade $BIN_DIR a tu PATH para usar 'latex-studio' desde cualquier carpeta:"
    echo "  export PATH=\"\$HOME/.local/bin:\$PATH\""
    ;;
esac

echo ""
echo "¡Listo! Ya puedes lanzar la aplicación con:"
echo "  latex-studio"
echo "  latex-studio mi_documento.tex"
