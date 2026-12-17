#!/usr/bin/env python3
"""Servidor local para os testes: igual ao GitHub Pages, entrega /formation como formation.html (endereços limpos).
Uso (na raiz do site):  python3 tests/serve.py 8113"""
import os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class H(SimpleHTTPRequestHandler):
    def send_head(self):
        p = self.path.split('?', 1)[0].split('#', 1)[0]
        local = self.translate_path(p)
        if not os.path.exists(local) and not os.path.splitext(p)[1] and os.path.exists(local + '.html'):
            self.path = p + '.html' + self.path[len(p):]
        return super().send_head()

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8113), H).serve_forever()
