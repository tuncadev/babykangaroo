"""Bounded HTTPS read-only bridge to an isolated preview's Unix socket."""
import argparse
import http.client
import re
import socket
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

HOST = "127.0.0.1"
PORT = 18929
ROUTES = re.compile(r"^/(?:product/(?:space-0507|unrelated-fixture)(?:/variant/(?:1649|1651))?/?|feeds/google[.]xml|_next/static/[A-Za-z0-9/_.-]+|_next/image|media/fixture/(?:1649|1651|base)[.]png|fonts/[A-Za-z0-9/_.-]+|icons/[A-Za-z0-9/_.-]+|favicon[.]ico|api/site-config|api/products/1643/options)$")
MAX_BODY = 16 * 1024 * 1024


class LocalConnection(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX)
        self.sock.settimeout(20)
        self.sock.connect(self.sockname)


class Bridge(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        target = urlsplit(self.path)
        if (self.headers.get("Host") != f"{HOST}:{PORT}" or len(self.path) > 4096 or
                target.scheme or target.netloc or target.fragment or not ROUTES.fullmatch(target.path) or
                ".." in target.path.split("/") or self.headers.get("Content-Length") or self.headers.get("Transfer-Encoding")):
            return self.send_error(404)
        conn = LocalConnection(f"{HOST}:{PORT}", timeout=20)
        conn.sockname = self.server.preview_socket
        try:
            conn.request("GET", self.path, headers={"Host": f"{HOST}:{PORT}", "User-Agent": "Local-Variant-Review",
                         "Accept-Encoding": "identity", "X-Forwarded-Proto": "https"})
            result = conn.getresponse()
            body = result.read(MAX_BODY + 1)
            if len(body) > MAX_BODY or 300 <= result.status < 400:
                return self.send_error(502)
        except (OSError, http.client.HTTPException):
            return self.send_error(502)
        finally:
            conn.close()
        self.send_response(result.status)
        self.send_header("Content-Type", result.getheader("Content-Type", "application/octet-stream"))
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--socket", required=True)
    parser.add_argument("--cert", required=True)
    parser.add_argument("--key", required=True)
    args = parser.parse_args()
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.minimum_version = ssl.TLSVersion.TLSv1_2
    tls.load_cert_chain(args.cert, args.key)
    with ThreadingHTTPServer((HOST, PORT), Bridge) as server:
        server.preview_socket = args.socket
        server.socket = tls.wrap_socket(server.socket, server_side=True)
        server.serve_forever()
