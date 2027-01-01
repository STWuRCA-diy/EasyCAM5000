#!/bin/bash
# Package desktop/ into a macOS .app using the local Electron binary (no electron-builder).
set -euo pipefail

DESK="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$DESK/.." && pwd)"
ELECTRON_APP="$DESK/node_modules/electron/dist/Electron.app"
OUT="$DESK/dist/EasyCAM5000.app"

if [[ ! -d "$ELECTRON_APP" ]]; then
  echo "Brak Electron.app — najpierw pobierz binarkę (patrz README w desktop/)."
  exit 1
fi

rm -rf "$OUT"
mkdir -p "$DESK/dist"
cp -R "$ELECTRON_APP" "$OUT"

# Rename executable
mv "$OUT/Contents/MacOS/Electron" "$OUT/Contents/MacOS/EasyCAM5000"

# App sources
APP_DIR="$OUT/Contents/Resources/app"
mkdir -p "$APP_DIR"
cp "$DESK/main.js" "$DESK/preload.js" "$APP_DIR/"
cat > "$APP_DIR/package.json" << 'EOF'
{
  "name": "easycam5000-desktop",
  "version": "1.7.9",
  "main": "main.js",
  "productName": "EasyCAM5000"
}
EOF

# CAM suite next to Electron resources
ln -sfn "$REPO" "$OUT/Contents/Resources/easycam"

# Info.plist
PLIST="$OUT/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName EasyCAM5000" "$PLIST" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string EasyCAM5000" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleName EasyCAM5000" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier design.eltryus.easycam5000" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleExecutable EasyCAM5000" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString 1.7.9" "$PLIST" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleShortVersionString string 1.7.9" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion 1.7.9" "$PLIST" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleVersion string 1.7.9" "$PLIST"

# Helper so Electron finds Resources/app (default looks for app.asar or app)
# Electron uses CFBundleExecutable folder's ../Resources

xattr -cr "$OUT" 2>/dev/null || true

# Dev launcher (.command)
cat > "$DESK/EasyCAM5000.command" << CMD
#!/bin/bash
cd "\$(dirname "\$0")"
exec "./dist/EasyCAM5000.app/Contents/MacOS/EasyCAM5000"
CMD
chmod +x "$DESK/EasyCAM5000.command"

echo "OK: $OUT"
echo "Uruchom z Findera: open \"$OUT\""
echo "Lub: \"$OUT/Contents/MacOS/EasyCAM5000\""
