#!/usr/bin/env python3
"""Static dev server for EasyCAM5000.

Plain `python3 -m http.server` sends no Cache-Control header, which lets the
browser apply heuristic caching to the .js files. Edits then appear to have no
effect until the cache is cleared by hand. This server forbids caching outright.

Usage:
    python3 serve.py [--port 8000]
"""

import argparse
import mimetypes
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("application/javascript", ".js")


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def send_head(self):
        # Ignore revalidation headers so a stale validator can never win a 304.
        self.headers.__delitem__("If-Modified-Since")
        self.headers.__delitem__("If-None-Match")
        return super().send_head()

    def log_message(self, fmt, *args):
        if "GET" in (args[0] if args else ""):
            super().log_message(fmt, *args)


def main():
    parser = argparse.ArgumentParser(description="EasyCAM5000 no-cache dev server")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent
    handler = partial(NoCacheHandler, directory=str(root))
    server = ThreadingHTTPServer((args.host, args.port), handler)

    print(f"EasyCAM5000 served from {root}")
    print(f"  EasyTrace5000: http://{args.host}:{args.port}/easytrace5000/")
    print(f"  EasyShape5000: http://{args.host}:{args.port}/easyshape5000/")
    print(f"  EasyView5000: http://{args.host}:{args.port}/easyview5000/")
    print("Caching disabled - every reload fetches fresh files. Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
        server.server_close()


if __name__ == "__main__":
    main()
