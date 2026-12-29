"""Local stand-in for the two Razorpay endpoints the app calls. Test use only."""
import json, itertools
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
n = itertools.count(1)
class H(BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers.get("content-length", 0)))
        i = next(n)
        out = {"id": f"rfnd_test_{i}", "status": "processed"} if self.path.endswith("/refund") else {"id": f"order_test_{i}"}
        body = json.dumps(out).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
ThreadingHTTPServer(("127.0.0.1", 4600), H).serve_forever()
