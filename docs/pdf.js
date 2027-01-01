"use strict";
// Genera la cotización en PDF (tamaño carta) sin librerías. Letra Helvetica, incluida en todo lector de PDF.
(() => {
  const W = 612, H = 792, M = 48;
  const ANCHOS = [
    "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584",
    "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584"
  ].map(t => t.split(" ").map(Number));

  /** Deja solo letras que la fuente puede dibujar; los emojis se omiten. */
  function limpiar(t) {
    return Array.from(String(t).normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/\t/g, " "))
      .filter(c => { const n = c.codePointAt(0); return (n >= 32 && n < 127) || (n >= 160 && n < 256); }).join("");
  }
  function ancho(t, tam, negrita) {
    let s = 0;
    for (const c of t.normalize("NFD")) { const n = c.charCodeAt(0); if (n >= 768 && n < 880) continue; s += ANCHOS[negrita ? 1 : 0][n - 32] || 556; }
    return s * tam / 1000;
  }
  function partir(texto, max, tam, negrita) {
    const r = [];
    for (const parrafo of String(texto).split(/\r?\n/)) {
      let linea = "";
      for (let palabra of limpiar(parrafo).split(" ")) {
        while (ancho(palabra, tam, negrita) > max) { // palabra más larga que la línea
          let n = palabra.length; while (n > 1 && ancho(palabra.slice(0, n), tam, negrita) > max) n--;
          if (linea) { r.push(linea); linea = ""; }
          r.push(palabra.slice(0, n)); palabra = palabra.slice(n);
        }
        const junto = linea ? linea + " " + palabra : palabra;
        if (ancho(junto, tam, negrita) > max) { r.push(linea); linea = palabra; } else linea = junto;
      }
      r.push(linea);
    }
    return r;
  }
  const f = n => Number(n.toFixed(2));

  /** d: datos del documento. logo: {bytes, w, h} en JPEG, opcional. Devuelve Uint8Array. */
  function pdfBytes(d, logo) {
    const paginas = []; let ops, y;
    const color = c => ({ negro: "0.094 0.094 0.106", gris: "0.361 0.247 0.271", rosa: "1 0.941 0.953", linea: "0.898 0.835 0.847" })[c];
    const hoja = () => { ops = []; paginas.push(ops); y = H - M; };
    const cabe = alto => { if (y - alto < M + 16) hoja(); };
    const poner = (t, x, yy, tam, o = {}) => {
      t = limpiar(t);
      const xx = o.derecha ? x - ancho(t, tam, o.negrita) : x;
      ops.push("BT /F" + (o.negrita ? 2 : 1) + " " + tam + " Tf " + color(o.color || "negro") + " rg " + f(xx) + " " + f(yy) + " Td (" + t.replace(/[\\()]/g, "\\$&") + ") Tj ET");
    };
    const raya = (c = "linea", grosor = 0.8) => ops.push(color(c) + " RG " + grosor + " w " + M + " " + f(y) + " m " + (W - M) + " " + f(y) + " l S");
    const parrafo = (t, tam, o = {}) => partir(t, W - 2 * M, tam, o.negrita).forEach(l => { cabe(tam * 1.4); y -= tam * 1.4; poner(l, M, y, tam, o); });
    const titulo = t => { cabe(60); y -= 28; poner(t, M, y, 12, { negrita: true }); y -= 8; raya(); };

    hoja();
    // Encabezado
    let bajo = y;
    if (logo) {
      const k = Math.min(190 / logo.w, 64 / logo.h), w = logo.w * k, h = logo.h * k;
      ops.push("q " + f(w) + " 0 0 " + f(h) + " " + M + " " + f(y - h) + " cm /L Do Q");
      bajo = y - h;
    }
    poner(d.titulo, W - M, y - 14, 16, { negrita: true, derecha: true });
    poner("N° " + d.numero, W - M, y - 34, 12, { derecha: true });
    y = Math.min(bajo, y - 40) - 18;
    poner([d.negocio, d.bajada].filter(Boolean).join(", "), M, y, 10, { negrita: true });
    if (d.ubicacion) { y -= 14; poner(d.ubicacion, M, y, 10, { color: "gris" }); }
    y -= 12; raya("negro", 1);

    // Datos
    const pares = d.datos.filter(p => p[1]);
    y -= 6;
    pares.forEach(([k, v]) => {
      const lineas = partir(v, W - 2 * M - 120, 11);
      lineas.forEach((l, i) => { cabe(16); y -= 16; if (!i) poner(k, M, y, 11, { color: "gris" }); poner(l, M + 120, y, 11); });
    });

    titulo("Detalle");
    d.lineas.forEach(([texto, monto]) => {
      partir(texto, W - 2 * M - 110, 11).forEach((l, i) => { cabe(20); y -= i ? 14 : 18; poner(l, M, y, 11); if (!i) poner(monto, W - M, y, 11, { derecha: true }); });
      y -= 7; raya();
    });
    cabe(30 + 22 * d.totales.length);
    y -= 26;
    d.totales.forEach(([k, v, fuerte, fondo]) => {
      if (fondo) ops.push(color("rosa") + " rg " + M + " " + f(y - 7) + " " + (W - 2 * M) + " 21 re f");
      const tam = fuerte ? 15 : 11;
      poner(k, M + (fondo ? 8 : 0), y, tam, { negrita: fuerte || fondo }); poner(v, W - M - (fondo ? 8 : 0), y, tam, { negrita: fuerte || fondo, derecha: true });
      y -= 23;
    });
    d.secciones.filter(s => s[1]).forEach(([t, texto]) => { titulo(t); y -= 2; parrafo(texto, 10.5); });

    // Pie con número de página, solo si hay más de una
    if (paginas.length > 1) paginas.forEach((p, i) => { ops = p; poner("Página " + (i + 1) + " de " + paginas.length, W - M, 28, 9, { derecha: true, color: "gris" }); });

    // Archivo
    const partes = [], posiciones = []; let largo = 0;
    const sumar = x => { const b = typeof x === "string" ? Uint8Array.from(x, c => c.charCodeAt(0) & 255) : x; partes.push(b); largo += b.length; };
    const objeto = (n, ...contenido) => { posiciones[n] = largo; sumar(n + " 0 obj\n"); contenido.forEach(sumar); sumar("\nendobj\n"); };
    const base = 6;
    sumar("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
    objeto(1, "<< /Type /Catalog /Pages 2 0 R /Lang (es-CL) >>");
    objeto(2, "<< /Type /Pages /Count " + paginas.length + " /Kids [" + paginas.map((_, i) => (base + i * 2) + " 0 R").join(" ") + "] >>");
    objeto(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    objeto(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    if (logo) objeto(5, "<< /Type /XObject /Subtype /Image /Width " + logo.w + " /Height " + logo.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + logo.bytes.length + " >>\nstream\n", logo.bytes, "\nendstream");
    else objeto(5, "null");
    paginas.forEach((p, i) => {
      const c = p.join("\n");
      objeto(base + i * 2, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>" + (logo ? " /XObject << /L 5 0 R >>" : "") + " >> /Contents " + (base + i * 2 + 1) + " 0 R >>");
      objeto(base + i * 2 + 1, "<< /Length " + c.length + " >>\nstream\n" + c + "\nendstream");
    });
    const inicio = largo, n = posiciones.length;
    sumar("xref\n0 " + n + "\n0000000000 65535 f \n" + posiciones.slice(1).map(p => String(p).padStart(10, "0") + " 00000 n \n").join(""));
    sumar("trailer\n<< /Size " + n + " /Root 1 0 R >>\nstartxref\n" + inicio + "\n%%EOF");
    const r = new Uint8Array(largo); let k = 0;
    partes.forEach(b => { r.set(b, k); k += b.length; });
    return r;
  }

  const dia = f => f ? f.slice(0, 10).split("-").reverse().join("/") : "";
  const diaDe = iso => iso ? dia(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso))) : "";

  /** Arma el documento desde un pedido o cotización. a: ajustes del negocio. banco: datos bancarios o null. */
  function documento(p, a, banco) {
    const { pesos } = window.DF, conv = l => window.DF.montoLinea(l);
    return {
      titulo: p.tipo === "cotizacion" ? "COTIZACIÓN" : "PEDIDO", numero: p.numero,
      negocio: a.negocioNombre, bajada: a.negocioBajada, ubicacion: a.negocioUbicacion,
      datos: [["Fecha", diaDe(p.creado)], ["Fecha de entrega", dia(p.fecha) || "Por definir"], ["Cliente", p.nombre], ["Mensaje", p.mensaje]],
      // El despacho siempre va al final y siempre aparece.
      lineas: [...p.lineas.filter(l => l.grupo !== "entrega"), ...p.lineas.filter(l => l.grupo === "entrega")].map(l => [l.texto, conv(l)])
        .concat(p.lineas.some(l => l.grupo === "entrega") ? [] : [["Despacho", "No incluido"]]),
      totales: [[p.confirmar.length ? "Total sin lo por convenir" : "Total", pesos(p.total), true, false]]
        .concat(p.abono === null ? [] : [["Abono para reservar (" + p.abonoPct + "%)", pesos(p.abono), false, true], [p.estado === "entregado" ? "Saldo" : "Saldo pendiente", pesos(p.saldo), false, false]]),
      secciones: [
        ["Vigencia", p.tipo === "cotizacion" && p.vence ? "Válida hasta el " + dia(p.vence) + "." : ""],
        ["Condiciones", p.condiciones],
        ["Datos para transferencia", banco ? textoBanco(banco) : ""]]
    };
  }
  const textoBanco = b => [["Banco", b.banco], ["Tipo de cuenta", b.tipoCuenta], ["Número de cuenta", b.numeroCuenta], ["RUT", b.rut], ["Titular", b.titular], ["Correo", b.correo]]
    .filter(x => x[1]).map(x => x[0] + ": " + x[1]).join("\n");

  let logoListo;
  /** Se llama al abrir un pedido: el celular solo deja compartir justo después del toque, sin esperas largas. */
  const precargarLogo = (pedirLogo, respaldo) => (logoListo = logoListo || prepararLogo(pedirLogo, respaldo));

  /** Convierte el logo a JPEG con fondo blanco. pedirLogo entrega {base64, mime} desde el servidor. */
  async function prepararLogo(pedirLogo, respaldo) {
    let url = respaldo, propio = "";
    try {
      const r = await pedirLogo();
      if (r.base64) { propio = url = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.base64), c => c.charCodeAt(0))], { type: r.mime })); }
      const img = await window.DF.cargarImagen(url);
      const k = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const b = await new Promise(si => c.toBlob(si, "image/jpeg", 0.92));
      return { bytes: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height };
    } catch (e) { return null; } finally { if (propio) URL.revokeObjectURL(propio); }
  }

  /** Crea el PDF y lo entrega: en el celular abre "compartir" (WhatsApp y otros); si no, lo descarga. */
  async function entregarPdf(p, a, banco, pedirLogo, respaldo, compartir) {
    const bytes = pdfBytes(documento(p, a, banco), await precargarLogo(pedirLogo, respaldo));
    const nombre = (p.tipo === "cotizacion" ? "Cotizacion" : "Pedido") + "-" + p.numero + ".pdf";
    const archivo = new File([bytes], nombre, { type: "application/pdf" });
    if (compartir && navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo], title: nombre }); return "compartido"; }
      catch (e) { if (e.name === "AbortError") return "cancelado"; }
    }
    const url = URL.createObjectURL(archivo), l = document.createElement("a");
    l.href = url; l.download = nombre; document.body.append(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return "descargado";
  }

  Object.assign(window.DF, { pdfBytes, documento, textoBanco, entregarPdf, precargarLogo, dia, diaDe });
})();
