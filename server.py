#!/usr/bin/env python3
"""Static development server with restrictive baseline security headers."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import argparse
import mimetypes

ROOT = Path(__file__).resolve().parent
CSP = (
    "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval' 'sha256-4V1UclJClx9/FV6gHP29z3mTvSralDNQnI7ho0PBBtY='; style-src 'self'; style-src-elem 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://cdn.jsdelivr.net https://storage.googleapis.com data: blob:; worker-src 'self' blob:; media-src 'self' blob:; font-src 'self' data:; manifest-src 'self'; upgrade-insecure-requests"
)

class SecureStaticHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def guess_type(self, path):
        suffix = Path(path).suffix.lower()
        if suffix == '.glb':
            return 'model/gltf-binary'
        if suffix == '.wasm':
            return 'application/wasm'
        if suffix == '.webmanifest':
            return 'application/manifest+json'
        return super().guess_type(path)

    def end_headers(self):
        self.send_header('Content-Security-Policy', CSP)
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'strict-origin-when-cross-origin')
        self.send_header('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()')
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('X-Permitted-Cross-Domain-Policies', 'none')
        super().end_headers()

    def log_message(self, fmt, *args):
        # Keep request logging concise while retaining useful local diagnostics.
        super().log_message(fmt, *args)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Serve the Seven Speed 3D viewer locally.')
    parser.add_argument('--host', default='127.0.0.1', help='Bind address (default: 127.0.0.1)')
    parser.add_argument('--port', type=int, default=8080, help='HTTP port (default: 8080)')
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), SecureStaticHandler)
    server.daemon_threads = True
    try:
        print(f'Seven Speed viewer: http://localhost:{args.port}')
        print('Camera access is available on localhost. Production deployment must use HTTPS.')
        print('Press Ctrl+C to stop the server.')
        server.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        print('\nSeven Speed viewer stopped.')
    finally:
        server.server_close()
