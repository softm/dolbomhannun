"""Exercise the local-only consultation gateway without sending real requests."""
import importlib.util
import io
import json
import unittest
from email.message import Message
from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path

spec = importlib.util.spec_from_file_location('local_server', Path(__file__).resolve().parents[1] / 'scripts/serve-local.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class GatewayTest(unittest.TestCase):
    def handler(self, path='/api/consultation-requests', host='127.0.0.1:3000', origin='http://127.0.0.1:3000', payload=b'{}'):
        h = object.__new__(module.Handler)
        h.path, h.server = path, SimpleNamespace(server_port=3000)
        h.headers = Message()
        for k,v in {'Host':host,'Origin':origin,'Content-Type':'application/json','Content-Length':str(len(payload)),'Cookie':'must-not-forward','Authorization':'must-not-forward'}.items(): h.headers[k]=v
        h.rfile, h.wfile = io.BytesIO(payload), io.BytesIO()
        h.send_response = h.send_error = lambda status: setattr(h, 'status', status)
        h.send_header = lambda *args: None
        h.end_headers = lambda: None
        return h
    def test_rejects_foreign_origin_host_and_routes(self):
        for args,expected in [({'origin':'https://foreign.example'},403),({'host':'foreign.example:3000'},403),({'path':'/api/auth/login'},404),({'path':'/api/consultation-requests?redirect=1'},404),({'payload':b'x'*14001},400)]:
            with self.subTest(args=list(args)), patch.object(module.subprocess,'run') as call:
                h=self.handler(**args); h.do_POST(); self.assertEqual(h.status,expected); call.assert_not_called()
    def test_forwards_json_without_credentials_and_preserves_api_status(self):
        with patch.object(module.subprocess,'run',return_value=SimpleNamespace(stdout=b'{"data":{"accepted":true}}\n201')) as call:
            h=self.handler(payload=b'{"test":1}'); h.do_POST(); self.assertEqual(h.status,201)
            cmd=call.call_args.args[0]; self.assertEqual(cmd[-1],'https://api.dolbomhannun.kr/api/consultation-requests')
            self.assertNotIn('must-not-forward',' '.join(cmd)); self.assertEqual(call.call_args.kwargs['input'],b'{"test":1}')
            self.assertTrue(json.loads(h.wfile.getvalue())['data']['accepted'])
    def test_transport_failure_is_retriable_error(self):
        with patch.object(module.subprocess,'run',side_effect=TimeoutError):
            h=self.handler(); h.do_POST(); self.assertEqual(h.status,502); self.assertIn('error',json.loads(h.wfile.getvalue()))

if __name__=='__main__': unittest.main()
