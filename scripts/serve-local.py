"""Local web server with public facts and an allowlisted guest consultation gateway."""
import argparse
import json
import subprocess
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, urlencode

class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        self.consultation_gateway('POST')

    def do_PATCH(self):
        self.consultation_gateway('PATCH')

    def consultation_gateway(self, method):
        target = urlsplit(self.path)
        paths = {
            'POST': ('/api/consultation-requests', '/api/consultation-requests/open', '/api/consultation-requests/notification',
                     '/api/consultation-requests/mine', '/api/consultation-requests/mine/detail'),
            'PATCH': ('/api/consultation-requests/mine/update',),
        }
        if target.path not in paths[method] or target.query:
            self.send_error(404)
            return
        host = self.headers.get('Host', '')
        origin = self.headers.get('Origin', '')
        allowed = {f'{name}:{self.server.server_port}' for name in ('localhost', '127.0.0.1')}
        if host not in allowed or origin != 'http://' + host or self.headers.get('Transfer-Encoding'):
            self.send_error(403)
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= (20000 if target.path == '/api/consultation-requests/mine' else 14000) or not self.headers.get('Content-Type', '').startswith('application/json'):
                self.send_error(400)
                return
            payload = self.rfile.read(length)
            json.loads(payload)
            # No browser credentials are forwarded. This local-only route supports guest requests and receipt-authorized access.
            result = subprocess.run(['curl', '--silent', '--show-error', '--max-time', '20',
                '--request', method, '--header', 'Content-Type: application/json',
                '--header', 'Origin: https://dolbomhannun.kr', '--data-binary', '@-',
                '--write-out', '\n%{http_code}', 'https://api.dolbomhannun.kr' + target.path],
                input=payload, capture_output=True, check=True, timeout=22).stdout
            body, code = result.rsplit(b'\n', 1)
            json.loads(body)
            self.send_response(int(code))
        except Exception:
            body = json.dumps({'error': {'message': '운영 상담 API에 연결하지 못했습니다. 입력 내용을 유지하고 다시 시도해 주세요.'}}, ensure_ascii=False).encode()
            self.send_response(502)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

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
