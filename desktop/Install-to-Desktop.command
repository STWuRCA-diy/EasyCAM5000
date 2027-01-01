#!/bin/bash
# Dwuklik → kopiuje EasyCAM5000.app na Biurko i uruchamia.
set -euo pipefail
SRC="$(cd "$(dirname "$0")" && pwd)/dist/EasyCAM5000.app"
DEST="$HOME/Desktop/EasyCAM5000.app"
if [[ ! -d "$SRC" ]]; then
  osascript -e 'display alert "EasyCAM5000" message "Brak dist/EasyCAM5000.app — uruchom pack-electron-app.sh" as critical'
  exit 1
fi
rm -rf "$DEST"
cp -R "$SRC" "$DEST"
# odśwież symlink do źródeł
REPO="$(cd "$(dirname "$0")/.." && pwd)"
ln -sfn "$REPO" "$DEST/Contents/Resources/easycam"
xattr -cr "$DEST" 2>/dev/null || true
open "$DEST"
osascript -e 'display notification "EasyCAM5000 skopiowane na Biurko" with title "EasyCAM5000"'
