"""Local static web server with a read-only public facts proxy."""
import argparse
import json
import subprocess
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, urlencode

class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        request = urlsplit(self.path)
        if request.path != '/api/public/service-facts':
            return super().do_GET()
        query = parse_qs(request.query)
        ids = query.get('ids', [])
        if ids and (len(ids) != 1 or any(not part.isdigit() for part in ids[0].split(',')) or len(ids[0].split(',')) > 50):
            self.send_error(400)
            return
        endpoint = 'https://api.dolbomhannun.kr/api/public/service-facts'
        if ids:
            endpoint += '?' + urlencode({'ids': ids[0]})
        try:
            # curl uses the OS trust store; keep certificate verification enabled.
            body = subprocess.run(['curl', '--fail', '--silent', '--show-error', '--max-time', '8', endpoint], capture_output=True, check=True, timeout=10).stdout
            json.loads(body)
            self.send_response(200)
        except Exception:
            body = b'{"error":{"message":"Public information temporarily unavailable"}}'
            self.send_response(502)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=3000)
    args = parser.parse_args()
    handler = partial(Handler, directory=str(Path(__file__).resolve().parent.parent))
    ThreadingHTTPServer(('127.0.0.1', args.port), handler).serve_forever()
