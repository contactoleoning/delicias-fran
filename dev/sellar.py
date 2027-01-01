"""Pone el sello de versión en las páginas. Correr antes de cada publicación: python3 dev/sellar.py
Con el sello, el navegador nunca mezcla archivos viejos con nuevos y las páginas abiertas se actualizan solas."""
import hashlib, pathlib, re, sys

DOCS = pathlib.Path(__file__).resolve().parent.parent / "docs"
PAGINAS = [DOCS / "index.html", DOCS / "admin/index.html"]
limpiar = lambda t: re.sub(r'(\.(?:js|css))\?v=\w+', r'\1', re.sub(r'<meta name="version" content="\w*">', '<meta name="version" content="">', t))

suma = hashlib.sha256()
for f in sorted(DOCS.rglob("*")):
    if f.suffix in (".js", ".css", ".svg"): suma.update(f.read_bytes())
for p in PAGINAS: suma.update(limpiar(p.read_text("utf8")).encode())
sello = suma.hexdigest()[:10]

bien = (DOCS / "version.txt").exists() and (DOCS / "version.txt").read_text() == sello
if "--revisar" in sys.argv:
    print("sello al día" if bien else "FALTA correr dev/sellar.py"); sys.exit(not bien)
for p in PAGINAS:
    t = limpiar(p.read_text("utf8"))
    t = re.sub(r'((?:src|href)="(?!https?:)[^"]+\.(?:js|css))"', rf'\1?v={sello}"', t)
    p.write_text(t.replace('<meta name="version" content="">', f'<meta name="version" content="{sello}">'), "utf8")
(DOCS / "version.txt").write_text(sello)
print("sello", sello)
