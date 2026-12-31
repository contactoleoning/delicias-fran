"""Prueba local: sirve docs/ y ejecuta Code.gs con servicios de Google simulados. Solo para este computador."""
import base64, json, pathlib, secrets, struct, subprocess, tempfile, threading, zlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

RAIZ = pathlib.Path(__file__).resolve().parent.parent
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
TMP = pathlib.Path(tempfile.mkdtemp())
ESTADO, candado = TMP / "estado.json", threading.Lock()
ESTADO.write_text("")
USUARIO = RAIZ / "dev" / "usuario-de-prueba.json"
if not USUARIO.exists():
    USUARIO.write_text(json.dumps({"usuario": "prueba", "clave": secrets.token_hex(8)}))

def ejecutar(solicitud):
    with candado:
        (TMP / "s.json").write_text(json.dumps(solicitud))
        p = subprocess.run([JSC, str(RAIZ / "dev/puente.js"), "--", str(RAIZ), str(ESTADO), str(TMP / "s.json")],
                           capture_output=True, text=True, check=True)
        d = json.loads(p.stdout)
        ESTADO.write_text(d["estado"])
        return d["r"].replace("https://drive.google.com/thumbnail?id=", "/foto/")

class Servidor(SimpleHTTPRequestHandler):
    def __init__(self, *a): super().__init__(*a, directory=str(RAIZ / "docs"))
    def enviar(self, cuerpo, tipo):
        self.send_response(200); self.send_header("Content-Type", tipo); self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers(); self.wfile.write(cuerpo)
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()
    def do_GET(self):
        if self.path.split("?")[0] == "/config.js": self.enviar(b'window.DELICIAS_API = "/api";', "text/javascript")
        elif self.path.startswith("/api"): self.enviar(ejecutar({"metodo": "GET"}).encode(), "application/json")
        elif self.path.startswith("/foto/"):
            f = json.loads(ESTADO.read_text())["archivos"].get(self.path[6:].split("&")[0])
            self.enviar(base64.b64decode(f["base64"]), f["mime"]) if f else self.send_error(404)
        else: super().do_GET()
    def do_POST(self):
        cuerpo = self.rfile.read(int(self.headers["Content-Length"])).decode()
        self.enviar(ejecutar({"metodo": "POST", "cuerpo": cuerpo}).encode(), "application/json")

def png(r, g, b, lado=240):
    """Foto de relleno: degradado del color pedido."""
    filas = b"".join(b"\0" + bytes(v for x in range(lado) for v in (max(0, c - (x + y) // 8) for c in (r, g, b))) for y in range(lado))
    parte = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return base64.b64encode(b"\x89PNG\r\n\x1a\n" + parte(b"IHDR", struct.pack(">IIBBBBB", lado, lado, 8, 2, 0, 0, 0)) + parte(b"IDAT", zlib.compress(filas)) + parte(b"IEND", b"")).decode()

ejecutar({"preparar": True, "fotos": [png(245, 194, 204), png(222, 190, 150), png(200, 215, 190), png(150, 110, 95)], **json.loads(USUARIO.read_text())})
print("Cliente: http://localhost:8765/  Administrador: http://localhost:8765/admin/", flush=True)
ThreadingHTTPServer(("127.0.0.1", 8765), Servidor).serve_forever()
