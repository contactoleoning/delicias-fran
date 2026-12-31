"use strict";
// Lo que comparten la página del cliente y el administrador.
window.DF = (() => {
  // Todo texto entra como nodo de texto: nada escrito por un usuario se interpreta como HTML.
  function h(tag, props, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "class") e.className = v;
      else if (["value", "checked", "disabled", "hidden", "open", "required"].includes(k)) e[k] = v;
      else e.setAttribute(k, v);
    }
    e.append(...hijos.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
    return e;
  }
  const pesos = n => "$" + String(n).replace(/\B(?=(\d{3})+$)/g, ".");
  /** Valor de una línea del pedido. Lo que va dentro del precio de la torta dice "Incluido". */
  const montoLinea = l => l.monto === null ? "A convenir" : l.monto === 0 && l.grupo === "torta" ? "Incluido" : pesos(l.monto);
  let reloj;
  function avisar(texto, mal) {
    const aviso = document.getElementById("aviso");
    aviso.textContent = texto;
    aviso.className = "aviso" + (mal ? " mal" : "");
    // Como popover queda por encima de un diálogo abierto.
    if (aviso.showPopover) { if (aviso.matches(":popover-open")) aviso.hidePopover(); aviso.showPopover(); }
    clearTimeout(reloj);
    reloj = setTimeout(() => { aviso.textContent = ""; if (aviso.hidePopover && aviso.matches(":popover-open")) aviso.hidePopover(); }, mal ? 6000 : 2500);
  }
  // Con onload y no decode(): decode() se detiene si la página queda en segundo plano.
  const cargarImagen = url => new Promise((si, no) => { const i = new Image(); i.onload = () => si(i); i.onerror = () => no(new Error("imagen")); i.src = url; });

  /** Reduce la foto a 1400 px para que suba y cargue rápido. Los PNG (logos) conservan transparencia. */
  async function achicar(f) {
    const u = URL.createObjectURL(f);
    try {
      const img = await cargarImagen(u);
      const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = h("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const hacerBlob = (tipo, q) => new Promise((si, no) => c.toBlob(b => b ? si(b) : no(new Error("imagen")), tipo, q));
      if (f.type === "image/png") { const b = await hacerBlob("image/png"); if (b.size < 1500000) return b; }
      return await hacerBlob("image/jpeg", 0.85);
    } finally { URL.revokeObjectURL(u); }
  }
  const enBase64 = archivo => new Promise((si, no) => { const l = new FileReader(); l.onload = () => si(l.result.split(",")[1]); l.onerror = no; l.readAsDataURL(archivo); });
  /** Si se publicó una versión nueva, recarga la página. "libre" dice si se puede sin perder lo que alguien escribe. */
  function vigilarVersion(base, libre) {
    const actual = document.querySelector('meta[name="version"]').content;
    let nueva = "", revisado = 0;
    const revisar = async () => {
      if (document.hidden) return;
      if (!nueva && Date.now() - revisado > 55000) {
        revisado = Date.now();
        try {
          const r = await fetch(base + "version.txt?t=" + Date.now(), { cache: "no-store" }), v = (await r.text()).trim();
          if (r.ok && /^\w{10}$/.test(v) && v !== actual) nueva = v;
        } catch (e) { return; } // sin internet: se intenta después
      }
      if (!nueva || !libre()) return;
      // Una sola recarga por versión, para no quedar dando vueltas si la red aún entrega la anterior.
      try { if (sessionStorage.getItem("recargado") === nueva) return; sessionStorage.setItem("recargado", nueva); if (!document.getElementById("portada")) sessionStorage.setItem("sinPortada", "1"); } catch (e) { return; }
      location.reload();
    };
    revisar();
    setInterval(revisar, 10000);
    document.addEventListener("visibilitychange", revisar);
  }

  return { vigilarVersion, h, pesos, montoLinea, avisar, achicar, enBase64, cargarImagen };
})();
