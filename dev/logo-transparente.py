"""Crea docs/logo-letras.png: solo las letras y dibujos del logo redondo, con fondo transparente.
Uso: sips -s format png dev/logo-original.jpg --out /tmp/l.png && python3 dev/logo-transparente.py /tmp/l.png"""
import pathlib, struct, sys, zlib
SALIDA = pathlib.Path(__file__).resolve().parent.parent / "docs/logo-letras.png"
d, i, datos = pathlib.Path(sys.argv[1]).read_bytes(), 8, b""
while i < len(d):
    n, t = struct.unpack(">I4s", d[i:i + 8]); c = d[i + 8:i + 8 + n]; i += 12 + n
    if t == b"IHDR": w, h, bits, tipo, _, _, entre = struct.unpack(">IIBBBBB", c); assert bits == 8 and tipo in (2, 6) and not entre; N = 3 if tipo == 2 else 4
    if t == b"IDAT": datos += c
datos, ant, L, px = zlib.decompress(datos), bytearray(w * N), w * N + 1, []
for y in range(h):
    f, fila = datos[y * L], bytearray(datos[y * L + 1:(y + 1) * L])
    for x in range(w * N):
        a, b, c = fila[x - N] if x >= N else 0, ant[x], ant[x - N] if x >= N else 0
        p = a + b - c
        fila[x] = (fila[x] + [0, a, b, (a + b) // 2, min((abs(p - a), 0, a), (abs(p - b), 1, b), (abs(p - c), 2, c))[2]][f]) & 255
    ant = fila; px.append(fila)
# Franja de las letras dentro del círculo.
X0, X1, Y0, Y1 = int(w * .045), int(w * .945), int(h * .32), int(h * .56)
W, H = X1 - X0, Y1 - Y0
color = [[tuple(px[Y0 + y][(X0 + x) * N:(X0 + x) * N + 3]) for x in range(W)] for y in range(H)]
# El papel es casi blanco con textura: solo queda lo que es claramente más oscuro o rosado.
alfa = [[max(0, min(1, (222 - min(c)) / 32)) for c in f] for f in color]
visto = [[False] * W for _ in range(H)]
for y in range(H):
    for x in range(W):
        if visto[y][x] or not alfa[y][x]: continue
        mancha, pila = [], [(x, y)]; visto[y][x] = True
        while pila:
            a, b = pila.pop(); mancha.append((a, b))
            for p in range(max(0, a - 1), min(W, a + 2)):
                for q in range(max(0, b - 1), min(H, b + 2)):
                    if not visto[q][p] and alfa[q][p]: visto[q][p] = True; pila.append((p, q))
        if len(mancha) < 40 and min(min(color[b][a]) for a, b in mancha) > 90:  # punto de la textura
            for a, b in mancha: alfa[b][a] = 0
xs = [x for f in alfa for x, v in enumerate(f) if v]; ys = [y for y, f in enumerate(alfa) if any(f)]
x0, x1, y0, y1 = max(0, min(xs) - 2), min(W, max(xs) + 3), max(0, ys[0] - 2), min(H, ys[-1] + 3)
filas = b"".join(b"\0" + b"".join(bytes(color[y][x]) + bytes([round(alfa[y][x] * 255)]) if alfa[y][x] else b"\0\0\0\0" for x in range(x0, x1)) for y in range(y0, y1))
parte = lambda t, c: struct.pack(">I", len(c)) + t + c + struct.pack(">I", zlib.crc32(t + c))
SALIDA.write_bytes(b"\x89PNG\r\n\x1a\n" + parte(b"IHDR", struct.pack(">IIBBBBB", x1 - x0, y1 - y0, 8, 6, 0, 0, 0)) + parte(b"IDAT", zlib.compress(filas, 9)) + parte(b"IEND", b""))
print(x1 - x0, "x", y1 - y0)
