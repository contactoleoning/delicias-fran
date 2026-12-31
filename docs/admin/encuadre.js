"use strict";
// Encuentra el producto en una foto y propone el cuadrado que lo deja al centro. Todo ocurre en este equipo.
(() => {
  /** Letras o números escritos encima: manchas blancas parejas, chicas y en fila. Devuelve las zonas que se ignoran. */
  function letras(d, w, h) {
    const blanco = i => d[i * 4] > 243 && d[i * 4 + 1] > 243 && d[i * 4 + 2] > 243;
    const visto = new Uint8Array(w * h), partes = [];
    for (let i = 0; i < w * h; i++) {
      if (visto[i] || !blanco(i)) continue;
      const pila = [i]; visto[i] = 1;
      let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0;
      while (pila.length) {
        const p = pila.pop(), x = p % w, y = (p - x) / w; n++;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          const q = b * w + a;
          if (a >= 0 && b >= 0 && a < w && b < h && !visto[q] && blanco(q)) { visto[q] = 1; pila.push(q); }
        }
      }
      const an = x1 - x0 + 1, al = y1 - y0 + 1;
      if (al >= h * 0.008 && al < h * 0.09 && an < w * 0.3 && n > an * al * 0.2) partes.push({ x0, x1, y0, y1, al });
    }
    partes.sort((a, b) => a.x0 - b.x0);
    const zonas = [], usada = new Set();
    for (const p of partes) {
      if (usada.has(p)) continue;
      const fila = [p];
      for (const q of partes) {
        const u = fila[fila.length - 1];
        // Misma línea (también inclinada), tamaño parecido y pegada a la letra anterior.
        if (q !== p && !usada.has(q) && q.x0 >= u.x0 + 1 && q.x0 - u.x1 < Math.max(u.al, q.al) * 1.3 && Math.abs(q.y1 - u.y1) < Math.max(u.al, q.al) * 0.45 && q.al < u.al * 2.2 && u.al < q.al * 2.2) fila.push(q);
      }
      if (fila.length < 4) continue;
      fila.forEach(q => usada.add(q));
      const al = Math.max(...fila.map(q => q.al));
      // Un poco más a la derecha, por si termina en un emoji.
      zonas.push({ x0: Math.min(...fila.map(q => q.x0)) - al, x1: Math.max(...fila.map(q => q.x1)) + al * 2.5, y0: Math.min(...fila.map(q => q.y0)) - al * 0.6, y1: Math.max(...fila.map(q => q.y1)) + al * 0.6 });
    }
    return zonas;
  }

  /** Recibe una imagen cargada. Devuelve {x, y, lado} del cuadrado, en puntos de la imagen original. */
  function encuadrar(img) {
    const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height, corto = Math.min(W, H);
    const leer = lado => {
      const k = Math.min(1, lado / Math.max(W, H)), c = document.createElement("canvas");
      c.width = Math.max(8, Math.round(W * k)); c.height = Math.max(8, Math.round(H * k));
      const t = c.getContext("2d", { willReadFrequently: true }); t.drawImage(img, 0, 0, c.width, c.height);
      return { d: t.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
    };
    const grande = leer(700), zonas = letras(grande.d, grande.w, grande.h).map(z => ({ x0: z.x0 / grande.w, x1: z.x1 / grande.w, y0: z.y0 / grande.h, y1: z.y1 / grande.h }));
    const { d, w, h } = leer(120), n = w * h;

    // Color de cada punto: claridad (pesa menos, para no confundirse con sombras) y dos ejes de color.
    const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), cuenta = new Map(), clave = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      L[i] = (0.3 * r + 0.59 * g + 0.11 * b) * 0.75; A[i] = (r - g) * 0.8; B[i] = ((r + g) / 2 - b) * 0.8;
      clave[i] = (r >> 5) << 10 | (g >> 5) << 5 | b >> 5;
      const c = cuenta.get(clave[i]) || [0, 0, 0, 0]; c[0]++; c[1] += L[i]; c[2] += A[i]; c[3] += B[i]; cuenta.set(clave[i], c);
    }
    // Lo que se distingue del resto de la foto es el producto; lo que más se repite es el fondo.
    const grupos = [...cuenta.values()].map(c => [c[0] / n, c[1] / c[0], c[2] / c[0], c[3] / c[0]]), raro = new Map();
    let maxRaro = 1;
    [...cuenta.keys()].forEach((k, i) => {
      const a = grupos[i]; let s = 0;
      for (const b of grupos) s += b[0] * Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]);
      raro.set(k, s); if (a[0] > 0.004) maxRaro = Math.max(maxRaro, s);
    });
    // Detalle: bordes por zona.
    const borde = new Float32Array(n);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      borde[i] = Math.min(70, Math.hypot(L[i + 1] - L[i - 1], L[i + w] - L[i - w]) + Math.hypot(A[i + 1] - A[i - 1], A[i + w] - A[i - w]) * 0.7);
    }
    const suave = (v, r) => {
      const s = new Float32Array((w + 1) * (h + 1)), o = new Float32Array(n);
      for (let y = 0; y < h; y++) for (let x = 0, f = 0; x < w; x++) { f += v[y * w + x]; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + f; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const a = Math.max(0, x - r), b = Math.min(w, x + r + 1), c = Math.max(0, y - r), e = Math.min(h, y + r + 1);
        o[y * w + x] = (s[e * (w + 1) + b] - s[c * (w + 1) + b] - s[e * (w + 1) + a] + s[c * (w + 1) + a]) / ((b - a) * (e - c));
      }
      return o;
    };
    const detalle = suave(borde, 4), color = suave(Float32Array.from(clave, k => Math.min(1, raro.get(k) / maxRaro)), 2);
    let maxDet = 1; for (const v of detalle) maxDet = Math.max(maxDet, v);
    const peso = new Float32Array(n); let media = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, u = (x + 0.5) / w, v = (y + 0.5) / h;
      const centro = 1 - 0.55 * Math.min(1, Math.hypot((u - 0.5) * 1.5, (v - 0.5) * 1.5) ** 2);
      peso[i] = zonas.some(z => u >= z.x0 && u <= z.x1 && v >= z.y0 && v <= z.y1) ? 0 : (color[i] * 0.45 + detalle[i] / maxDet * 0.55) * centro;
      media += peso[i] / n;
    }
    let total = 0; const col = new Float32Array(w), fil = new Float32Array(h);
    for (let i = 0; i < n; i++) { const p = Math.max(0, peso[i] - media * 1.25) ** 1.3; total += p; col[i % w] += p; fil[Math.floor(i / w)] += p; }
    if (!(total > 0)) return { x: (W - corto) / 2, y: (H - corto) / 2, lado: corto };
    const corte = (v, q) => { let s = 0; for (let i = 0; i < v.length; i++) { if (s + v[i] >= total * q) return i + (total * q - s) / (v[i] || 1); s += v[i]; } return v.length; };
    const x0 = corte(col, 0.025) / w * W, x1 = corte(col, 0.975) / w * W, y0 = corte(fil, 0.025) / h * H, y1 = corte(fil, 0.975) / h * H;
    // Si el producto es chico, se acerca un poco; nunca tanto que se vea borroso.
    const lado = Math.min(corto, Math.max(corto * 0.75, Math.max(x1 - x0, y1 - y0) * 1.35));
    const poner = (a, b, m) => Math.max(0, Math.min(m - lado, (a + b) / 2 - lado / 2));
    return { x: poner(x0, x1, W), y: poner(y0, y1, H), lado, letras: zonas };
  }
  /** Foto cuadrada que se mueve con el dedo o el mouse y se acerca con la barra. */
  function editorFoto(img, alCambiar) {
    const { h } = window.DF, W = img.naturalWidth, H = img.naturalHeight, corto = Math.min(W, H), LADO = 520;
    let m = encuadrar(img), tomado = null;
    const lienzo = h("canvas", { width: LADO, height: LADO, role: "img", tabindex: "0", "aria-label": "Foto del producto. Muévela con el dedo o con las flechas." });
    const acercar = h("input", { type: "range", min: "1", max: "3", step: "0.01", "aria-label": "Acercar o alejar", oninput: () => { const v = corto / acercar.value; m = { x: m.x + (m.lado - v) / 2, y: m.y + (m.lado - v) / 2, lado: v }; pintar(); alCambiar(); } });
    const dibujar = (c, lado) => { const t = c.getContext("2d"); t.fillStyle = "#fff"; t.fillRect(0, 0, lado, lado); t.imageSmoothingQuality = "high"; t.drawImage(img, m.x, m.y, m.lado, m.lado, 0, 0, lado, lado); };
    function pintar() {
      m.x = Math.max(0, Math.min(W - m.lado, m.x)); m.y = Math.max(0, Math.min(H - m.lado, m.y));
      acercar.value = corto / m.lado;
      dibujar(lienzo, LADO);
    }
    const mover = (dx, dy) => { m.x += dx; m.y += dy; pintar(); alCambiar(); };
    lienzo.addEventListener("pointerdown", e => { tomado = [e.clientX, e.clientY]; lienzo.setPointerCapture(e.pointerId); });
    lienzo.addEventListener("pointermove", e => {
      if (!tomado) return;
      const k = m.lado / lienzo.clientWidth, [x, y] = tomado; tomado = [e.clientX, e.clientY];
      mover((x - e.clientX) * k, (y - e.clientY) * k);
    });
    for (const fin of ["pointerup", "pointercancel"]) lienzo.addEventListener(fin, () => { tomado = null; });
    lienzo.addEventListener("keydown", e => {
      const p = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (p) { e.preventDefault(); mover(p[0] * m.lado * 0.03, p[1] * m.lado * 0.03); }
    });
    pintar();
    return {
      nodo: h("div", { class: "encuadre" }, lienzo,
        h("label", { class: "acercar" }, "Acercar", acercar),
        h("p", { class: "suave" }, "Centramos el producto por ti. Si no quedó bien, mueve la foto con el dedo."),
        h("button", { type: "button", onclick: () => { m = encuadrar(img); pintar(); alCambiar(); } }, "Centrar de nuevo")),
      recorte: () => new Promise((si, no) => {
        const lado = Math.min(1400, Math.round(m.lado)), c = h("canvas"); c.width = c.height = lado; dibujar(c, lado);
        c.toBlob(b => b ? si(b) : no(new Error("No se pudo preparar la foto.")), "image/jpeg", 0.88);
      })
    };
  }
  Object.assign(window.DF, { encuadrar, editorFoto });
})();
