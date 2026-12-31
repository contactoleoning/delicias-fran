"""Crea docs/logo-portada.png: el logo con el fondo blanco vuelto transparente. Correr si cambia docs/logo.png."""
import pathlib, struct, zlib
DOCS = pathlib.Path(__file__).resolve().parent.parent / "docs"
d, i, datos = (DOCS / "logo.png").read_bytes(), 8, b""
while i < len(d):
    n, t = struct.unpack(">I4s", d[i:i + 8]); c = d[i + 8:i + 8 + n]; i += 12 + n
    if t == b"IHDR": w, h, bits, tipo, _, _, entre = struct.unpack(">IIBBBBB", c); assert (bits, tipo, entre) == (8, 2, 0)
    if t == b"IDAT": datos += c
datos, ant, filas = zlib.decompress(datos), bytearray(w * 3), b""
for y in range(h):
    f, fila = datos[y * (w * 3 + 1)], bytearray(datos[y * (w * 3 + 1) + 1:(y + 1) * (w * 3 + 1)])
    for x in range(w * 3):
        a, b, c = fila[x - 3] if x > 2 else 0, ant[x], ant[x - 3] if x > 2 else 0
        p = a + b - c
        fila[x] = (fila[x] + [0, a, b, (a + b) // 2, min((abs(p - a), 0, a), (abs(p - b), 1, b), (abs(p - c), 2, c))[2]][f]) & 255
    ant = fila; filas += b"\0"
    for x in range(w):
        rgb = [min(255, v * 1.08) for v in fila[x * 3:x * 3 + 3]]  # aclara: el blanco del logo trae manchas grises
        k = 1 - min(rgb) / 255
        filas += bytes(round(max(0, min(255, (v - 255 * (1 - k)) / k))) for v in rgb) + bytes([round(k * 255)]) if k else b"\0\0\0\0"
parte = lambda t, c: struct.pack(">I", len(c)) + t + c + struct.pack(">I", zlib.crc32(t + c))
(DOCS / "logo-portada.png").write_bytes(b"\x89PNG\r\n\x1a\n" + parte(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + parte(b"IDAT", zlib.compress(filas, 9)) + parte(b"IEND", b""))
