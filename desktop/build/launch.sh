#!/bin/bash
set -euo pipefail

RESOURCES="$(cd "$(dirname "$0")" && pwd)"
ROOT="$RESOURCES/easycam"
PID_FILE="$RESOURCES/.easycam-server.pid"
LOG_FILE="$RESOURCES/server.log"
PORT_START=18765

alert() {
  osascript -e "display alert \"EasyCAM5000\" message \"$1\" as critical" >/dev/null 2>&1 || true
}

if [[ ! -f "$ROOT/easytrace5000/index.html" ]]; then
  alert "Nie znaleziono plików CAM (Resources/easycam)."
  exit 1
fi

if [[ -f "$PID_FILE" ]]; then
  oldpid="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ -n "${oldpid:-}" ]] && kill -0 "$oldpid" 2>/dev/null; then
    kill "$oldpid" 2>/dev/null || true
    sleep 0.2
  fi
  rm -f "$PID_FILE"
fi

pick_port() {
  local p="$PORT_START"
  while [[ $p -lt $((PORT_START + 30)) ]]; do
    if ! lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1; then
      echo "$p"
      return 0
    fi
    p=$((p + 1))
  done
  return 1
}

PORT="$(pick_port)" || { alert "Brak wolnego portu od $PORT_START."; exit 1; }

export EASYCAM_ROOT="$ROOT"
export EASYCAM_PORT="$PORT"
/usr/bin/env python3 - <<'PY' >>"$LOG_FILE" 2>&1 &
import http.server, socketserver, os, mimetypes, sys

root = os.environ["EASYCAM_ROOT"]
port = int(os.environ["EASYCAM_PORT"])
os.chdir(root)
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/javascript", ".mjs")

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **getattr(http.server.SimpleHTTPRequestHandler, "extensions_map", {}),
        ".wasm": "application/wasm",
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".webp": "image/webp",
    }
    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("127.0.0.1", port), Handler) as httpd:
    httpd.serve_forever()
PY
echo $! >"$PID_FILE"

ok=0
for _ in $(seq 1 50); do
  if curl -sf "http://127.0.0.1:${PORT}/easytrace5000/" >/dev/null 2>&1; then
    ok=1
    break
  fi
  sleep 0.1
done
[[ "$ok" -eq 1 ]] || { alert "Timeout startu serwera (port ${PORT})."; exit 1; }

URL="http://127.0.0.1:${PORT}/easytrace5000/"
PROFILE="$RESOURCES/chrome-profile"
mkdir -p "$PROFILE"

if [[ -d "/Applications/Google Chrome.app" ]]; then
  open -na "Google Chrome" --args \
    --user-data-dir="$PROFILE" \
    --no-first-run \
    --no-default-browser-check \
    --disable-extensions \
    --app="$URL"
else
  open "$URL"
fi
