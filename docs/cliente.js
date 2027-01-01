"use strict";
(() => {
  const { h, pesos, montoLinea, avisar, achicar, enBase64, cargarImagen, textoBanco, dia } = window.DF;
  const app = document.getElementById("app");
  const LLAVE = "deliciasFranPedido";
  const NIVELES = { basico: "Básico", medio: "Medio", premium: "Premium" };
  const TIPOS_CAJA = { galleta: "Galletas", alfajor: "Alfajores", cuchufli: "Cuchuflí", caja_cuchufli: "Cajitas especiales" };
  const MEDIDAS = { unidad: "Unidad", pack3: "Bolsita de 3", docena: "Docena", ciento: "Ciento", caja: "Caja" };
  const OTRA = "__otra";

  let C = null, leido = 0, vista = "inicio", nivel = "", mostrarErrores = false, fotoEspecial = null;
  let intento = "", enviado = null, llave = null; // pedido ya enviado y su {id, clave}
  const nuevo = () => ({ torta: { moldeId: "", tipoId: "", mezcla: false, opciones: [], disenoId: "" }, productos: {}, caja: {}, entrega: { modo: "retiro", comuna: "", otra: "" }, fecha: "" });
  let P = nuevo();
  // Nombre, teléfono, dirección y mensaje no se guardan en el navegador: solo se envían con el pedido.
  const datos = { nombre: "", telefono: "", direccion: "", mensaje: "" };

  /* ---------- Datos ---------- */
  async function pedir(opciones) {
    const r = await (await fetch(window.DELICIAS_API, opciones)).json();
    if (!r.ok) throw new Error(r.error);
    return r;
  }
  const enviar = (accion, d) => pedir({ method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ accion, ...d }) });
  const pedirLogo = () => enviar("logo");
  /** Arriba va un logo alargado, para que se lea. Si el cargado es redondo o cuadrado, queda el alargado de la página. */
  let logoVisto = "", logoAncho = "";
  function elegirLogo(url) {
    if (url === logoVisto) return;
    logoVisto = url;
    const poner = x => { if (logoVisto !== url) return; logoAncho = x; const i = document.querySelector(".barra img"); if (i) i.src = x || "logo-letras.png"; };
    if (url) cargarImagen(url).then(i => poner(i.naturalWidth >= i.naturalHeight * 1.8 ? url : "")).catch(() => { logoVisto = ""; });
    else poner("");
  }
  /** Cambia el catálogo y avisa si se cayó algo que el cliente ya había elegido. */
  function usarCatalogo(c) {
    const cambio = JSON.stringify(c) !== JSON.stringify(C), antes = C && calculo().total;
    C = c; leido = Date.now();
    elegirLogo(c.ajustes.logoUrl);
    document.title = [c.ajustes.negocioNombre || "Pedidos", [c.ajustes.negocioBajada, c.ajustes.negocioUbicacion].filter(Boolean).join(" en ")].filter(Boolean).join(" | ");
    const quitados = limpiar();
    if (cambio && quitados.length) avisar("Ya no se ofrece: " + [...new Set(quitados)].join(", ") + ". Lo quitamos de tu pedido.", true);
    else if (cambio && antes !== null && antes !== calculo().total) avisar("La tienda actualizó sus precios. Revisa el total.", true);
    return cambio;
  }
  const porId = (lista, id) => lista.find(x => x.id === id);
  const tiene = (item, v) => !!item && Object.prototype.hasOwnProperty.call(item.precios, v);
  /** Copia ordenada de menor a mayor precio. Si empatan, queda el orden del administrador. */
  const porPrecio = (lista, valor) => lista.map(x => [x, valor(x)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const menor = precios => Math.min(...Object.values(precios));
  const precioDiseno = d => { const v = d.modoPrecio === "molde" ? P.torta.moldeId : "unico"; return tiene(d, v) ? d.precios[v] : null; };

  /** Quita del pedido lo que no existe, está pausado o no se ofrece en el molde elegido. Devuelve los nombres. */
  function limpiar() {
    const t = P.torta, fuera = [], vale = i => i && !i.noDisponible;
    const nombre = i => fuera.push(i ? i.nombre : "algo que habías elegido");
    if (t.moldeId && !vale(porId(C.moldes, t.moldeId))) { nombre(porId(C.moldes, t.moldeId)); t.moldeId = ""; }
    if (t.tipoId) { const i = porId(C.tipos, t.tipoId); if (!vale(i) || (t.moldeId && !tiene(i, t.moldeId))) { nombre(i); t.tipoId = ""; } }
    t.opciones = t.opciones.filter(id => { const i = porId(C.opciones, id); if (vale(i) && (!t.moldeId || tiene(i, t.moldeId)) && (!t.tipoId || window.ofreceEn(i, t.tipoId))) return true; nombre(i); return false; });
    const ingredientes = t.opciones.filter(id => porId(C.opciones, id).grupo === "ingrediente"), medida = porId(C.moldes, t.moldeId);
    if (t.mezcla && t.tipoId && !C.opciones.some(o => o.grupo === "ingrediente" && window.ofreceEn(o, t.tipoId))) t.mezcla = false;
    if (t.mezcla && medida) ingredientes.slice(window.reglaMezcla(C, medida).maximo).forEach(id => { nombre(porId(C.opciones, id)); t.opciones = t.opciones.filter(x => x !== id); });
    if (t.disenoId === "especial") { if (!C.ajustes.disenoEspecialActivo) { fuera.push("el diseño especial"); t.disenoId = ""; } }
    else if (t.disenoId) { const i = porId(C.disenos, t.disenoId); if (!vale(i) || (t.moldeId && precioDiseno(i) === null)) { nombre(i); t.disenoId = ""; } }
    for (const id in P.productos) if (!vale(porId(C.productos, id)) || !tiene(porId(C.productos, id), "unico")) { nombre(porId(C.productos, id)); delete P.productos[id]; }
    for (const k in P.caja) { const [id, v] = k.split("|"), i = porId(C.caja, id); if (!vale(i) || !tiene(i, v)) { nombre(i); delete P.caja[k]; } }
    const e = P.entrega;
    if (e.comuna && e.comuna !== OTRA && !comunas().some(c => c.nombre === e.comuna)) e.comuna = "";
    return fuera;
  }

  const TRABAJOS = "Lo que hemos hecho"; // la vitrina de trabajos: solo para mirar, al final del menú
  const nombreDulces = () => C.ajustes.seccionDulces || "Cuchuflí y dulces";
  const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const comunas = () => [...C.zonas.flatMap(z => z.comunas.map(c => ({ nombre: c, valor: z.precios.valor }))), ...C.comunasConvenir.map(c => ({ nombre: c, valor: null }))]
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  /** El pedido tal como lo recibe el servidor: solo elecciones, nunca precios. */
  function pedido() {
    const e = P.entrega;
    return {
      torta: P.torta,
      caja: Object.entries(P.caja).map(([k, n]) => ({ id: k.split("|")[0], variante: k.split("|")[1], cantidad: n })),
      productos: Object.entries(P.productos).map(([id, n]) => ({ id, cantidad: n })),
      entrega: { modo: e.modo, comuna: e.comuna === OTRA ? e.otra : e.comuna },
      fecha: P.fecha
    };
  }
  const calculo = () => window.calcularPedido(C, pedido(), hoy());
  const hayAlgo = () => { const t = P.torta; return !!(t.moldeId || t.tipoId || t.opciones.length || t.disenoId || Object.keys(P.productos).length || Object.keys(P.caja).length); };

  /* ---------- Dibujo ---------- */
  let quitado = null; // lo último que se quitó del pedido, para poder deshacer
  function guardar() {
    quitado = null;
    intento = ""; // pedido distinto: ya no es un reintento
    try { sessionStorage.setItem(LLAVE, JSON.stringify(P)); } catch (e) { /* sin almacenamiento: sigue igual */ }
  }
  function cambiar(fn) { fn(); guardar(); pintar(); }
  /** Actualiza solo los totales, sin tocar lo que la persona está escribiendo. */
  function refrescar() {
    const antes = app.querySelector(".flotante"), ahora = barraPedido(calculo());
    if (antes && ahora) antes.replaceWith(ahora); else if (antes) antes.remove(); else if (ahora) app.append(ahora);
    const r = document.getElementById("resumen-cuchufli");
    if (r) r.textContent = resumenCuchufli();
    const t = document.getElementById("totales");
    if (t) t.replaceWith(totales(calculo()));
    subtotales.forEach((valor, e) => { e.textContent = pesos(valor()); });
  }
  /** Quita algo del pedido y deja la opción de deshacer. */
  function quitar(texto, fn) {
    const copia = { texto, P: JSON.parse(JSON.stringify(P)), foto: fotoEspecial };
    fn(); guardar(); quitado = copia; pintar(); scrollTo(0, 0);
  }
  function deshacer() { const q = quitado; P = q.P; fotoEspecial = q.foto; limpiar(); guardar(); pintar(); }
  let ultima = "";
  /** Cambia de sección. Con ancla, baja hasta esa parte. */
  function ir(v, ancla) {
    if (v === "pedido" && vista !== "pedido") ultima = vista;
    vista = v; mostrarErrores = false; pintar();
    const e = ancla && document.getElementById(ancla);
    if (e) e.scrollIntoView(); else scrollTo(0, 0);
  }

  function cabecera() {
    const a = C.ajustes;
    return h("header", { class: "barra" }, h("div", {},
      h("img", { src: logoAncho || "logo-letras.png", width: 1212, height: 291, alt: [a.negocioNombre, a.negocioBajada].filter(Boolean).join(", ") }),
      a.instagram && h("a", { class: "insta", href: "https://instagram.com/" + encodeURIComponent(a.instagram), target: "_blank", rel: "noopener noreferrer" }, "Instagram")));
  }

  const barraPedido = k => vista !== "pedido" && hayAlgo() && h("div", { class: "flotante" }, h("div", {},
      vista === "catalogo" || vista === "inicio" ? h("span", { class: "suave" }, "Tienes un pedido empezado")
        : h("div", {}, h("span", { class: "suave" }, "Total hasta ahora"), h("strong", { "aria-live": "polite" }, pesos(k.total))),
      h("button", { id: "ver-pedido", class: "principal", onclick: () => ir("pedido") }, "Ver pedido")));

  function pintar() {
    if (llave) { pintarEnviado(); return; }
    const y = scrollY, foco = document.activeElement && document.activeElement.id;
    const k = calculo();
    const conTorta = C.moldes.length > 0 || productosDe("torta").length > 0, conCaja = C.caja.length > 0 || productosDe("caja").length > 0, conProductos = C.productos.length > 0;
    const pestanas = [(conProductos || conTorta || conCaja) && ["inicio", "Inicio"], conTorta && ["torta", "Elige o arma tu torta"], conCaja && ["caja", nombreDulces()], conProductos && ["catalogo", TRABAJOS]].filter(Boolean);
    if (vista !== "pedido" && pestanas.length && !pestanas.some(p => p[0] === vista)) vista = pestanas[0][0];

    let cuerpo;
    if (vista === "pedido") cuerpo = verPedido(k);
    else if (!pestanas.length) cuerpo = h("div", { class: "vacio" }, h("h1", {}, "Estamos preparando la página"), h("p", {}, "Vuelve pronto para ver nuestros productos y precios."));
    else cuerpo = { inicio: verInicio, catalogo: verCatalogo, torta: verTorta, caja: verCaja }[vista](k);

    app.replaceChildren(...[
      cabecera(),
      h("main", { class: "pagina" + (vista === "inicio" ? " ancha inicio" : vista === "caja" ? " ancha" : "") },
        vista === "pedido" ? h("button", { id: "volver", onclick: () => ir(ultima || (pestanas.length ? pestanas[0][0] : "catalogo")) }, "← Seguir eligiendo")
          : pestanas.length > 1 && h("nav", { class: "pestanas" + (pestanas.length === 3 ? " tres" : pestanas.length === 4 ? " cuatro" : ""), role: "tablist", "aria-label": "Secciones" },
            pestanas.map(([id, t]) => h("button", { id: "tab-" + id, role: "tab", "aria-selected": String(vista === id), onclick: () => ir(id) }, t))),
        cuerpo),
      barraPedido(k)
    ].filter(Boolean));
    scrollTo(0, y);
    if (foco) { const e = document.getElementById(foco); if (e) e.focus({ preventScroll: true }); }
  }

  /* Cada foto se muestra con el producto al centro. Las cuadradas ya vienen centradas desde el administrador. */
  const encuadres = new Map(); // foto → estilo ya calculado
  function fotoCentrada(url, texto) {
    const id = /^https:\/\/drive\.google\.com\/thumbnail\?id=([\w-]+)/.exec(url);
    const poner = e => { Object.assign(img.style, e); img.classList.add("lista"); };
    const img = h("img", { alt: texto, loading: "lazy", crossorigin: "anonymous",
      onload: () => {
        if (!encuadres.has(url)) {
          const W = img.naturalWidth, H = img.naturalHeight;
          let e = {};
          if (img.crossOrigin && Math.abs(W - H) > 4) {
            try {
              const m = window.DF.encuadrar(img), p = n => n / m.lado * 100 + "%";
              e = { width: p(W), height: p(H), left: p(-m.x), top: p(-m.y) };
            } catch (x) { /* queda el centro de la foto */ }
          }
          encuadres.set(url, e);
        }
        poner(encuadres.get(url));
      },
      onerror: () => { if (img.crossOrigin) { img.removeAttribute("crossorigin"); img.src = url; } else poner({}); }
    });
    if (encuadres.has(url)) poner(encuadres.get(url));
    img.src = id ? "https://lh3.googleusercontent.com/d/" + id[1] + "=w1000" : url;
    return img;
  }
  const imagen = (i, texto) => h("div", { class: "marco" }, i.fotoUrl ? fotoCentrada(i.fotoUrl, texto || i.nombre) : "Sin foto");

  /** Contador con número: se escribe la cantidad o se usa − y +. Escribir no redibuja la página, así no se pierde el toque siguiente. */
  const MAXIMO = 999;
  function contador(id, nombre, donde, clave) {
    const poner = ponerEn(donde, clave), cuanto = () => donde[clave] || 0;
    const numero = h("input", { id: id + "-n", type: "text", inputmode: "numeric", pattern: "[0-9]*", maxlength: 3, autocomplete: "off", value: String(cuanto()), "aria-label": "Cantidad de " + nombre,
      onfocus: () => numero.select(),
      oninput: () => { numero.value = numero.value.replace(/\D/g, ""); poner(Number(numero.value)); menos.disabled = !cuanto(); mas.disabled = cuanto() >= MAXIMO; caja.classList.toggle("con", cuanto() > 0); guardar(); refrescar(); },
      onblur: () => { numero.value = String(cuanto()); },
      onkeydown: ev => { if (ev.key === "Enter") numero.blur(); } });
    const menos = h("button", { type: "button", id: id + "-menos", "aria-label": "Quitar uno: " + nombre, disabled: !cuanto(), onclick: () => cambiar(() => poner(cuanto() - 1)) }, "−");
    const mas = h("button", { type: "button", id: id + "-mas", "aria-label": "Agregar uno: " + nombre, disabled: cuanto() >= MAXIMO, onclick: () => cambiar(() => poner(cuanto() + 1)) }, "+");
    const caja = h("div", { class: "contador" + (cuanto() ? " con" : ""), role: "group", "aria-label": nombre }, menos, numero, mas);
    return caja;
  }
  const ponerEn = (donde, k) => n => { if (n > 0) donde[k] = n; else delete donde[k]; };

  /* ---------- Inicio ---------- */
  // Todo sale de lo cargado en el administrador. Lo que falta no se muestra: aquí no se inventa nada.
  const enlaceWhatsApp = (texto, clase) => C.ajustes.whatsapp && h("a", { class: clase, target: "_blank", rel: "noopener noreferrer",
    href: "https://wa.me/" + C.ajustes.whatsapp + "?text=" + encodeURIComponent("Hola, quiero hacer una consulta.") }, texto);
  const enLista = l => l.length > 1 ? l.slice(0, -1).join(", ") + " y " + l[l.length - 1] : l.join("");

  /** De una categoría a donde se compra: las tortas a su sección; el resto a Dulces, con su pestaña abierta. */
  function comprar(c) {
    if (seccionDe(c) === "torta") { ir("torta"); return; }
    if (!C.caja.length && !productosDe("caja").length) { ir("catalogo", "cat-" + c.id); return; }
    const nombre = simple(c.nombre), igual = Object.keys(TIPOS_CAJA).find(t => simple(TIPOS_CAJA[t]) === nombre);
    const propia = productosDe("caja").some(p => p.categoriaId === c.id); // tiene su propia pestaña
    const parecida = [["caja_cuchufli", /\bcaj/], ["cuchufli", /cuchufl/], ["alfajor", /alfajor/], ["galleta", /galleta/]].find(x => x[1].test(nombre));
    dulce = igual || (propia ? c.id : parecida ? parecida[0] : "");
    ir("caja", "dulces");
  }

  const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)");
  /** Como la barra de un Mac: la foto bajo el mouse crece, las vecinas un poco menos, y todas se corren para hacer espacio. */
  function barraMac(barra) {
    const CRECE = .2, fotos = [...barra.children];
    let x = 0, pedido = 0;
    const mover = () => {
      pedido = 0;
      if (!barra.isConnected) return;
      const caja = barra.getBoundingClientRect(), px = x - caja.left, base = barra.offsetLeft;
      const d = fotos.map(f => { const izq = f.offsetLeft - base, an = f.offsetWidth, lejos = Math.abs(px - izq - an / 2) / (an * 1.9); return { izq, an, mas: lejos < 1 ? CRECE * (1 + Math.cos(Math.PI * lejos)) / 2 : 0 }; });
      // Lo que queda justo bajo el mouse no se mueve; el resto se abre hacia los lados.
      const ancla = d.reduce((t, e) => t + e.an * e.mas * Math.min(1, Math.max(0, (px - e.izq) / e.an)), 0);
      let suma = 0;
      d.forEach((e, n) => {
        const extra = e.an * e.mas;
        fotos[n].style.transform = "translateX(" + (suma + extra / 2 - ancla).toFixed(2) + "px) scale(" + (1 + e.mas).toFixed(4) + ")";
        fotos[n].style.zIndex = String(Math.round(e.mas * 100));
        suma += extra;
      });
    };
    barra.addEventListener("pointermove", ev => {
      if (ev.pointerType !== "mouse" || sinMovimiento.matches || fotos.some(f => f.offsetTop !== fotos[0].offsetTop)) return; // solo con mouse y en una sola fila
      x = ev.clientX; barra.classList.add("viva");
      if (!pedido) pedido = requestAnimationFrame(mover);
    });
    barra.addEventListener("pointerleave", () => { cancelAnimationFrame(pedido); pedido = 0; barra.classList.remove("viva"); fotos.forEach(f => { f.style.transform = ""; f.style.zIndex = ""; }); });
    return barra;
  }
  /** Al elegir una, da un salto antes de abrirse. */
  function saltar(foto, despues) {
    if (sinMovimiento.matches || !foto.animate) { despues(); return; }
    if (foto.dataset.salta) return;
    foto.dataset.salta = "1";
    foto.animate({ translate: ["0 0", "0 -22px", "0 0", "0 -7px", "0 0"], easing: ["ease-out", "ease-in", "ease-out", "ease-in"] }, { duration: 460 });
    setTimeout(() => { if (foto.isConnected) despues(); }, 430);
  }

  function verInicio() {
    const a = C.ajustes, conFoto = C.productos.filter(p => p.fotoUrl), principal = conFoto.find(p => p.id === a.inicioProducto) || conFoto[0];
    const grupos = C.categorias.map(c => ({ c, items: C.productos.filter(p => p.categoriaId === c.id && !p.temporada) })).filter(g => g.items.length);
    const lugares = comunas().map(c => c.nombre), nombres = enLista(grupos.map(g => g.c.nombre.toLowerCase()));
    const puedePedir = C.moldes.length > 0 || productosDe("torta").length > 0;
    const dias = a.diasMinimos > 0 && "Pide con al menos " + a.diasMinimos + (a.diasMinimos === 1 ? " día" : " días") + " de anticipación. ";
    const pasos = [
      ["Elige", "Escoge tu torta o tus dulces."],
      ["Pon la fecha", (dias || "Dinos para cuándo lo necesitas. ") + (lugares.length ? "Puedes retirar o pedir despacho." : "")],
      ["Envía tu pedido", "Ves el total al momento" + (a.abonoPct ? " y reservas con un abono del " + a.abonoPct + "%." : ".")],
      ["Disfruta", (a.negocioUbicacion ? "Retira en " + a.negocioUbicacion : "Retira tu pedido") + (lugares.length ? ", o recíbelo en tu comuna." : ".")]
    ];
    return [
      h("section", { class: "heroe" },
        principal && h("div", { class: "heroe-foto" }, imagen(principal)),
        h("div", { class: "heroe-texto" },
          h("h1", {}, a.inicioTitulo || [a.negocioBajada, a.negocioUbicacion].filter(Boolean).join(" en ") || a.negocioNombre),
          (a.inicioTexto || nombres) && h("p", { class: "parrafos" }, a.inicioTexto || nombres[0].toUpperCase() + nombres.slice(1) + " por encargo."),
          h("div", { class: "heroe-botones" },
            puedePedir && h("button", { id: "ir-torta", class: "principal", onclick: () => ir("torta") }, "Pedir una torta"),
            C.productos.length > 0 && h("button", { id: "ir-catalogo", onclick: () => ir("catalogo") }, TRABAJOS)))),
      grupos.length > 1 && h("section", { class: "franja" }, h("h2", {}, "Lo que hacemos"),
        barraMac(h("div", { class: "variedades" }, grupos.map(g => {
          const p = g.items.find(x => x.fotoUrl && x !== principal) || g.items.find(x => x.fotoUrl) || g.items[0];
          return h("button", { id: "var-" + g.c.id, onclick: ev => saltar(ev.currentTarget, () => comprar(g.c)) }, h("span", { class: "recorte" }, imagen(p, "")), h("span", {}, g.c.nombre));
        })))),
      h("section", { class: "franja rosada" }, h("h2", {}, "Cómo pedir"),
        h("ol", { class: "pasos" }, pasos.map(([t, x]) => h("li", {}, h("h3", {}, t), h("p", {}, x))))),
      (a.horarios || lugares.length > 0) && h("section", { class: "franja datos" },
        a.horarios && h("div", {}, h("h2", {}, "Horarios"), h("p", { class: "parrafos" }, a.horarios)),
        lugares.length > 0 && h("div", {}, h("h2", {}, "Retiro y despacho"),
          h("p", {}, (a.negocioUbicacion ? "Retiro en " + a.negocioUbicacion + ". " : "") + "Despacho a " + lugares.length + (lugares.length === 1 ? " comuna." : " comunas.")),
          h("details", {}, h("summary", {}, "Ver comunas"), h("p", {}, enLista(lugares) + ".")))),
      (a.whatsapp || a.instagram) && h("section", { class: "franja oscura" }, h("h2", {}, "¿Tienes una idea en mente?"), h("p", {}, "Escríbenos y la conversamos."),
        h("div", { class: "heroe-botones" }, enlaceWhatsApp("Escribir por WhatsApp", "boton-claro"),
          a.instagram && h("a", { class: "boton-borde", href: "https://instagram.com/" + encodeURIComponent(a.instagram), target: "_blank", rel: "noopener noreferrer" }, "@" + a.instagram)))
    ];
  }

  /* ---------- Catálogo ---------- */
  // El catálogo es una vitrina: solo foto, nombre y descripción, sin precios ni botones. Cada categoría se compra en su sección:
  // las que dicen "torta" en el nombre, en la de tortas; el resto, en la de dulces.
  const seccionDe = c => /torta/i.test(c.nombre) ? "torta" : "caja";
  const productosDe = seccion => porPrecio(C.productos.filter(p => { const c = porId(C.categorias, p.categoriaId); return c && tiene(p, "unico") && seccionDe(c) === seccion; }), p => p.precios.unico);
  const ficha = (p, ...resto) => h("article", { class: "producto" + (p.noDisponible ? " pausado" : "") },
    imagen(p), h("h3", {}, p.nombre), p.descripcion && h("p", { class: "suave" }, p.descripcion), ...resto,
    p.noDisponible && h("span", {}, h("span", { class: "chip pausa" }, "No disponible")));
  const enVenta = p => ficha(p, h("p", { class: "precio-grande num" }, pesos(p.precios.unico)),
    !p.noDisponible && contador("p-" + p.id, p.nombre, P.productos, p.id));

  // En el orden que se le da en el administrador, con o sin precio.
  function verCatalogo() {
    const productos = C.productos, temporada = productos.filter(p => p.temporada);
    return [
      h("div", { class: "bloque" }, h("h1", {}, TRABAJOS), h("p", { class: "suave" }, "Una muestra de nuestros trabajos. Para pedir, entra a las secciones de tortas o dulces.")),
      C.ajustes.nosotros && h("section", { class: "bloque nosotros" }, h("h2", {}, "Quiénes somos"), h("p", { class: "parrafos" }, C.ajustes.nosotros)),
      temporada.length > 0 && h("section", { class: "bloque temporada" }, h("h2", {}, C.ajustes.temporadaNombre || "Temporada"), h("div", { class: "rejilla" }, temporada.map(p => ficha(p)))),
      C.categorias.map(c => {
        const items = productos.filter(p => p.categoriaId === c.id && !p.temporada);
        return items.length > 0 && h("section", { class: "bloque", id: "cat-" + c.id },
          h("h2", {}, c.nombre),
          h("div", { class: "rejilla" }, items.map(p => ficha(p))));
      })
    ];
  }

  /** Productos del catálogo con su precio y su botón, dentro de la sección que les toca. */
  const ventaDe = seccion => C.categorias.filter(c => seccionDe(c) === seccion).map(c => {
    const items = productosDe(seccion).filter(p => p.categoriaId === c.id);
    return items.length > 0 && h("section", { class: "bloque" }, h("h2", {}, c.nombre), h("div", { class: "rejilla" }, items.map(enVenta)));
  });

  /* ---------- Armar torta ---------- */
  function verTorta(k) {
    const t = P.torta, molde = porId(C.moldes, t.moldeId), a = C.ajustes;
    const falta = campo => mostrarErrores && k.errores.filter(e => e.campo === campo).map(e => h("p", { class: "falta", role: "alert" }, e.texto));
    const fila = (tipo, grupo, i, marcada, precio, detalle, alCambiar) => h("label", { class: "opcion" },
      h("input", { type: tipo, name: grupo, id: grupo + "-" + i.id, checked: marcada, disabled: i.noDisponible, onchange: ev => alCambiar(ev.currentTarget.checked) }),
      h("span", {}, h("b", {}, i.nombre), detalle && h("span", { class: "suave" }, detalle)),
      i.noDisponible ? h("span", { class: "chip pausa" }, "No disponible") : precio !== null && h("span", { class: "num" }, precio));

    const elegirMolde = m => cambiar(() => {
      t.moldeId = m.id;
      const fuera = limpiar();
      if (fuera.length) avisar("En este tamaño no se ofrece: " + fuera.join(", ") + ".", true);
    });
    const minimo = m => Math.min(...C.tipos.filter(x => tiene(x, m.id) && !x.noDisponible).map(x => x.precios[m.id])); // Infinity si no hay
    const desde = m => isFinite(minimo(m)) ? "desde " + pesos(minimo(m)) : null;
    const tortas = molde ? porPrecio(C.tipos.filter(x => tiene(x, molde.id)), x => x.precios[molde.id]) : [];
    const elegirTorta = x => cambiar(() => {
      t.tipoId = x.id;
      const fuera = limpiar();
      if (fuera.length) avisar("En " + x.nombre + " no se ofrece: " + fuera.join(", ") + ". Elige otro.", true);
    });

    const grupo = (clave, titulo, max, uno, varios) => {
      const items = porPrecio(C.opciones.filter(o => o.grupo === clave && tiene(o, t.moldeId) && window.ofreceEn(o, t.tipoId)), o => o.precios[t.moldeId]);
      if (!items.length) return null;
      const elegidas = t.opciones.filter(id => items.some(i => i.id === id));
      const incluido = clave !== "extra";
      const ayuda = (max === 1 ? "Elige " + uno : max ? "Elige hasta " + max : "Puedes agregar " + varios) + (incluido ? ", va incluido en el precio" : ", se suman al precio");
      return h("fieldset", { id: "paso-" + clave }, h("legend", {}, titulo), h("p", { class: "suave" }, ayuda + (clave === "sabor" ? "." : ". Es opcional.")),
        h("div", { class: "opciones" }, items.map(i => fila(max === 1 && clave === "sabor" ? "radio" : "checkbox", clave, i, elegidas.includes(i.id), incluido ? null : i.precios[t.moldeId] ? "+ " + pesos(i.precios[t.moldeId]) : "Incluido", null, si => {
          if (si && max && max > 1 && elegidas.length >= max) { avisar("Puedes elegir hasta " + max + ". Quita uno para cambiarlo.", true); pintar(); return; }
          cambiar(() => {
            const otras = max === 1 && si ? t.opciones.filter(id => !elegidas.includes(id)) : t.opciones.filter(id => id !== i.id);
            t.opciones = si ? [...otras, i.id] : otras;
          });
        }))), falta(clave));
    };

    const listas = productosDe("torta").length > 0;
    if (!C.moldes.length) return [h("h1", {}, "Elige tu torta"), ventaDe("torta")];
    return [
      listas && [h("h1", {}, "Elige o arma tu torta"), ventaDe("torta")],
      h("div", { class: "titulo-fila", id: "armar" }, listas ? h("h2", {}, "Arma tu torta") : h("h1", {}, "Elige o arma tu torta"),
        (t.moldeId || t.tipoId) && h("button", { id: "quitar-torta", onclick: () => { fotoEspecial = null; cambiar(() => { P.torta = nuevo().torta; }); } }, "Quitar torta")),
      h("fieldset", { id: "paso-molde" }, h("legend", {}, "Tamaño"),
        h("div", { class: "opciones" }, porPrecio(C.moldes, m => Math.min(minimo(m), 1e9)).map(m => fila("radio", "molde", m, t.moldeId === m.id, desde(m), m.personas && "Rinde para " + m.personas + " personas", () => elegirMolde(m)))), falta("molde")),
      !molde && h("p", { class: "suave" }, "Elige el tamaño para ver los tipos, sabores y diseños con su precio."),
      molde && [
        h("fieldset", { id: "paso-tipo" }, h("legend", {}, "Tipo de torta"),
          // Con fotos se eligen como tarjetas; mientras ninguna tenga foto, como lista.
          tortas.some(x => x.fotoUrl)
            ? h("div", { class: "rejilla tortas" }, tortas.map(x => h("label", { class: "diseno" },
              imagen(x, "Torta " + x.nombre),
              h("input", { type: "radio", name: "tipo", id: "tipo-" + x.id, checked: t.tipoId === x.id, disabled: x.noDisponible, onchange: () => elegirTorta(x) }),
              h("span", {}, h("b", {}, x.nombre), x.noDisponible ? h("span", { class: "chip pausa" }, "No disponible") : h("span", { class: "num" }, pesos(x.precios[molde.id])), x.descripcion && h("span", { class: "suave bloque-texto" }, x.descripcion)))))
            : h("div", { class: "opciones" }, tortas.map(x => fila("radio", "tipo", x, t.tipoId === x.id, pesos(x.precios[molde.id]), x.descripcion, () => elegirTorta(x)))), falta("tipo")),
        !t.tipoId && h("p", { class: "suave" }, "Elige el tipo de torta para ver sus sabores."),
        t.tipoId && verSabor(molde, grupo, falta),
        grupo("extra", "Extras", 0, "", "los que quieras"),
        verDisenos(falta)
      ]
    ];
  }

  const FAMILIAS = { clasico: "Clásicos", fruta: "Frutas", crema: "Cremas", mermelada: "Mermeladas", "": "Otros" };
  const grupoDe = id => (porId(C.opciones, id) || {}).grupo;

  /** Dos caminos: un sabor de la casa o una mezcla propia. Si solo hay uno, va directo. */
  function verSabor(molde, grupo, falta) {
    const t = P.torta, ofrece = g => C.opciones.some(o => o.grupo === g && window.ofreceEn(o, t.tipoId));
    const casa = ofrece("sabor"), propia = ofrece("ingrediente"), regla = window.reglaMezcla(C, molde);
    if (!propia) return grupo("sabor", "Sabor", C.ajustes.maxSabores || 1, "un sabor");
    // Al cambiar de camino se conservan los extras, no el sabor.
    const camino = m => cambiar(() => { t.mezcla = m; t.opciones = t.opciones.filter(id => grupoDe(id) === "extra"); });
    if (!casa && !t.mezcla) t.mezcla = true;
    const via = (m, id, titulo, texto) => h("label", { class: "opcion" }, h("input", { type: "radio", name: "camino", id, checked: t.mezcla === m, onchange: () => camino(m) }),
      h("span", {}, h("b", {}, titulo), h("span", { class: "suave" }, texto)));
    return [
      casa && h("fieldset", { id: "paso-camino" }, h("legend", {}, "¿Cómo la quieres?"), h("div", { class: "opciones" },
        via(false, "camino-casa", "Sabor de la casa", "Combinaciones listas. Solo eliges una."),
        via(true, "camino-mezcla", "Crea tu propia mezcla", "Eliges " + regla.incluidos + " ingredientes incluidos en el precio" + (regla.siempre ? ", más " + regla.siempre.toLowerCase() : "") + "."))),
      t.mezcla ? verMezcla(regla, falta) : grupo("sabor", "Sabor de la casa", C.ajustes.maxSabores || 1, "un sabor")
    ];
  }

  function verMezcla(regla, falta) {
    const t = P.torta, items = C.opciones.filter(o => o.grupo === "ingrediente" && window.ofreceEn(o, t.tipoId));
    const elegidos = t.opciones.filter(id => grupoDe(id) === "ingrediente"), n = elegidos.length, lleno = n >= regla.maximo;
    const usados = Math.min(n, regla.incluidos), mas = n - usados;
    const valor = regla.adicional ? "+ " + pesos(regla.adicional) : "Incluido";
    // El valor aparece antes de tocar: apenas se completan los incluidos, cada ingrediente libre muestra cuánto suma.
    const avisoMezcla = "Llevas " + usados + " de " + regla.incluidos + " incluidos" + (mas ? " y " + mas + (mas === 1 ? " adicional (" : " adicionales (") + (regla.adicional ? "+ " + pesos(regla.adicional * mas) : "incluido") + ")" : "") + "."
      + (lleno ? " Quita uno para cambiarlo." : usados === regla.incluidos ? (regla.adicional ? " Cada ingrediente adicional suma " + pesos(regla.adicional) + "." : " Puedes agregar más sin costo.") : "");
    return h("fieldset", { id: "paso-ingrediente" }, h("legend", {}, "Tus ingredientes"),
      h("p", { class: "nota", "aria-live": "polite" }, avisoMezcla, regla.siempre && [h("br"), "Siempre lleva " + regla.siempre.toLowerCase() + ", sin contar como ingrediente."]),
      Object.keys(FAMILIAS).map(f => {
        const suyos = items.filter(i => (i.familia || "") === f);
        return suyos.length > 0 && h("div", { class: "familia" }, h("h3", {}, FAMILIAS[f]), h("div", { class: "opciones dos-col" }, suyos.map(i => {
          const si = elegidos.includes(i.id), pagado = elegidos.indexOf(i.id) >= regla.incluidos;
          return h("label", { class: "opcion" },
            h("input", { type: "checkbox", id: "ing-" + i.id, checked: si, disabled: i.noDisponible || (!si && lleno), onchange: ev => {
              const marcar = ev.currentTarget.checked;
              cambiar(() => { t.opciones = marcar ? [...t.opciones, i.id] : t.opciones.filter(id => id !== i.id); });
            } }),
            h("span", {}, h("b", {}, i.nombre), i.noDisponible ? h("span", { class: "chip pausa" }, "No disponible") : (pagado || (!si && !lleno && n >= regla.incluidos)) && h("span", { class: "suave num" }, valor)));
        })));
      }), falta("ingrediente"), falta("sabor"));
  }

  function verDisenos(falta) {
    const t = P.torta, sirven = porPrecio(C.disenos.filter(d => precioDiseno(d) !== null), precioDiseno);
    const niveles = Object.keys(NIVELES).filter(n => sirven.some(d => d.nivel === n));
    const especial = C.ajustes.disenoEspecialActivo;
    if (!niveles.length && !especial) return null;
    const elegido = porId(sirven, t.disenoId);
    if (!niveles.includes(nivel)) nivel = elegido ? elegido.nivel : niveles[0] || "";
    const poner = id => cambiar(() => { t.disenoId = id; if (id !== "especial") fotoEspecial = null; });
    const archivo = h("input", { type: "file", id: "foto-especial", accept: "image/*", onchange: ev => {
      const f = ev.currentTarget.files[0];
      if (!f) return;
      if (!f.type.startsWith("image/")) { avisar("Elige una foto.", true); return; }
      if (fotoEspecial) URL.revokeObjectURL(fotoEspecial.url);
      fotoEspecial = { archivo: f, url: URL.createObjectURL(f) };
      pintar();
    } });
    return h("fieldset", { id: "paso-diseno" }, h("legend", {}, "Diseño"), h("p", { class: "suave" }, "Es opcional. Elige un nivel para ver sus fotos."),
      niveles.length > 1 && h("div", { class: "pestanas" + (niveles.length === 3 ? " tres" : "") }, niveles.map(n => h("button", { type: "button", id: "nivel-" + n, "aria-pressed": String(n === nivel), "aria-selected": String(n === nivel), role: "tab", onclick: () => { nivel = n; pintar(); } }, NIVELES[n]))),
      h("div", { class: "rejilla" }, sirven.filter(d => d.nivel === nivel).map(d => h("label", { class: "diseno" },
        imagen(d, "Diseño " + d.nombre),
        h("input", { type: "radio", name: "diseno", id: "diseno-" + d.id, checked: t.disenoId === d.id, disabled: d.noDisponible, onchange: () => poner(d.id) }),
        h("span", {}, h("b", {}, d.nombre), d.noDisponible ? h("span", { class: "chip pausa" }, "No disponible") : h("span", { class: "num" }, precioDiseno(d) ? "+ " + pesos(precioDiseno(d)) : "Incluido"))))),
      especial && h("label", { class: "opcion" }, h("input", { type: "radio", name: "diseno", id: "diseno-especial", checked: t.disenoId === "especial", onchange: () => poner("especial") }),
        h("span", {}, h("b", {}, "Diseño especial"), h("span", { class: "suave" }, "Con tu foto de referencia. Te confirmamos el precio antes de que pagues."))),
      t.disenoId === "especial" && h("div", { class: "foto" }, h("div", {}, fotoEspecial ? h("img", { src: fotoEspecial.url, alt: "Tu foto de referencia" }) : h("span", { class: "sin-foto" }, "Sin foto")),
        h("div", {}, h("span", { class: "archivo" }, fotoEspecial ? "Cambiar foto" : "Elegir foto", archivo))),
      t.disenoId && h("button", { type: "button", id: "sin-diseno", onclick: () => poner("") }, "Quitar diseño"),
      falta("diseno"));
  }

  /* ---------- Armar caja ---------- */
  // El cuchuflí se vende en bolsitas de 3; suelto, para cantidades especiales. Se elige una forma y cada sabor muestra un solo contador.
  let forma = "pack3", dulce = ""; // dulce: pestaña abierta en la sección
  const simple = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  const FORMAS = { pack3: ["En bolsitas de 3", "Cada bolsita trae 3 cuchuflí del mismo sabor."], unidad: ["Por unidad", "Para cantidades especiales: escribe cuántos cuchuflí quieres de cada sabor."] };
  const plural = (n, uno, varios) => n + " " + (n === 1 ? uno : varios);
  const sueltos = n => plural(n, "suelto", "sueltos"), bolsitas = n => plural(n, "bolsita", "bolsitas");
  const cuchuflies = () => C.caja.filter(i => i.tipo === "cuchufli");
  function resumenCuchufli() {
    const suma = v => cuchuflies().reduce((t, i) => t + (P.caja[i.id + "|" + v] || 0), 0), b = suma("pack3"), u = suma("unidad");
    return b || u ? "Llevas " + (b * 3 + u) + " cuchuflí: " + [b && bolsitas(b), u && sueltos(u)].filter(Boolean).join(" y ") + "." : "Aún no agregas cuchuflí."; // siempre hay texto: así los botones no se mueven
  }

  function verCaja() {
    const medida = (i, v) => h("div", { class: "medida" },
      h("span", {}, MEDIDAS[v] + " ", h("strong", { class: "num" }, pesos(i.precios[v]))),
      contador("c-" + i.id + "-" + v, i.nombre + ", " + MEDIDAS[v].toLowerCase(), P.caja, i.id + "|" + v));
    const elegirForma = cuchuflies().some(i => tiene(i, "pack3")) && cuchuflies().some(i => tiene(i, "unidad"));
    const medidas = i => {
      const todas = Object.keys(MEDIDAS).filter(v => tiene(i, v));
      if (i.tipo !== "cuchufli" || !elegirForma) return todas.map(v => medida(i, v));
      const otra = forma === "pack3" ? "unidad" : "pack3", lleva = P.caja[i.id + "|" + otra];
      return [tiene(i, forma) ? medida(i, forma) : h("p", { class: "suave" }, forma === "pack3" ? "Este sabor se vende solo por unidad." : "Este sabor se vende solo en bolsitas."),
        lleva && h("p", { class: "suave" }, "También llevas " + (otra === "pack3" ? bolsitas(lleva) : sueltos(lleva)) + ".")];
    };
    const tarjeta = (i, venta) => h("article", { class: "producto" + (i.noDisponible ? " pausado" : "") }, imagen(i),
      h("div", {}, h("h3", {}, i.nombre), i.descripcion && h("p", { class: "suave" }, i.descripcion), i.temporada && h("span", { class: "chip" }, C.ajustes.temporadaNombre || "Temporada")),
      h("div", { class: "venta" }, i.noDisponible ? h("span", {}, h("span", { class: "chip pausa" }, "No disponible")) : venta(i)));
    const ventaProducto = p => h("div", { class: "medida" }, h("strong", { class: "num" }, pesos(p.precios.unico)), contador("p-" + p.id, p.nombre, P.productos, p.id));

    // Un grupo por tipo de dulce y uno por cada categoría del catálogo que tenga precios. Si se llaman igual, van juntos.
    const grupos = Object.keys(TIPOS_CAJA).map(tipo => ({ id: tipo, nombre: TIPOS_CAJA[tipo], dulces: porPrecio(C.caja.filter(i => i.tipo === tipo), i => menor(i.precios)), productos: [] }));
    C.categorias.filter(c => seccionDe(c) === "caja").forEach(c => {
      const productos = productosDe("caja").filter(p => p.categoriaId === c.id), igual = grupos.find(g => simple(g.nombre) === simple(c.nombre));
      if (igual) igual.productos = igual.productos.concat(productos); else grupos.push({ id: c.id, nombre: c.nombre, dulces: [], productos });
    });
    // Los tipos de dulce se ven siempre; una categoría del catálogo, solo si tiene algo en venta. Se abre el primero con productos.
    const tiene1 = x => x.dulces.length || x.productos.length, pestanas = grupos.filter(x => TIPOS_CAJA[x.id] || tiene1(x));
    const g = pestanas.find(x => x.id === dulce) || pestanas.find(tiene1);
    return [
      h("div", { class: "bloque", id: "dulces" }, h("h1", {}, nombreDulces()), h("p", { class: "suave" }, "Elige cuántos quieres de cada uno. El total se suma solo.")),
      h("div", { class: "submenu", role: "tablist", "aria-label": "Tipos de dulces" }, pestanas.map(x => h("button", { type: "button", id: "dulce-" + x.id, role: "tab", "aria-selected": String(x === g), onclick: () => { dulce = x.id; pintar(); } }, x.nombre))),
      h("section", {}, h("h2", { class: "oculto" }, g.nombre),
        g.id === "cuchufli" && elegirForma && h("div", { class: "forma" },
          h("div", { class: "pestanas", role: "tablist", "aria-label": "¿Cómo quieres los cuchuflí?" }, Object.keys(FORMAS).map(f => h("button", { type: "button", id: "forma-" + f, role: "tab", "aria-selected": String(f === forma), onclick: () => { forma = f; pintar(); } }, FORMAS[f][0]))),
          h("p", { class: "suave" }, FORMAS[forma][1]),
          h("p", { class: "nota", id: "resumen-cuchufli", "aria-live": "polite" }, resumenCuchufli())),
        tiene1(g) ? h("div", { class: "rejilla dulces" }, g.dulces.map(i => tarjeta(i, medidas)), g.productos.map(p => tarjeta(p, ventaProducto)))
          : h("div", { class: "vacio" }, h("p", {}, "Estamos preparando esta sección. Si buscas " + g.nombre.toLowerCase() + ", escríbenos."), enlaceWhatsApp("Escribir por WhatsApp", "boton-verde")))
    ];
  }

  /* ---------- Pedido ---------- */
  function errorTelefono() { const n = datos.telefono.replace(/\D/g, ""); return /^(56)?9\d{8}$/.test(n) ? "" : "Escribe un celular chileno, por ejemplo +56 9 y ocho números."; }

  const DE_TORTA = ["molde", "tipo", "sabor", "ingrediente", "extra", "opciones", "diseno"];
  const subtotales = new Map(); // elemento → función que calcula su valor
  const tortaMala = k => k.errores.some(x => DE_TORTA.includes(x.campo));
  const lineaPedido = l => h("div", { class: "linea" }, h("span", {}, l.texto), h("span", { class: "num" }, montoLinea(l)));
  const totales = k => h("div", { id: "totales", "aria-live": "polite" },
    k.lineas.filter(l => l.grupo === "entrega").map(lineaPedido),
    h("div", { class: "linea total" }, h("span", {}, k.confirmar.length ? "Total sin lo por convenir" : "Total"), h("span", { class: "num" }, pesos(k.total))),
    k.abono !== null && !tortaMala(k) && [
      h("div", { class: "linea abono" }, h("span", {}, "Abono para reservar (" + C.ajustes.abonoPct + "%)"), h("span", { class: "num" }, pesos(k.abono))),
      h("div", { class: "linea" }, h("span", {}, "Saldo pendiente"), h("span", { class: "num" }, pesos(k.saldo)))],
    k.confirmar.length > 0 && h("p", { class: "nota" }, "Falta confirmar " + k.confirmar.join(" y ") + ". No pagas nada hasta que te enviemos el valor final."));

  /** Lo elegido, una ficha por cosa: se puede cambiar la cantidad o quitarla. */
  function carrito(k) {
    subtotales.clear();
    const t = P.torta, conTorta = t.moldeId || t.tipoId || t.opciones.length || t.disenoId, tipo = porId(C.tipos, t.tipoId), molde = porId(C.moldes, t.moldeId);
    const deTorta = k.lineas.filter(l => l.grupo === "torta");
    const fila = (item, detalle, precio, donde, clave, id) => {
      const sub = h("strong", { class: "num" }, pesos(precio * donde[clave]));
      subtotales.set(sub, () => precio * (donde[clave] || 0));
      return h("article", { class: "item" }, imagen(item, ""),
        h("div", { class: "item-texto" }, h("h3", {}, item.nombre), h("p", { class: "suave" }, detalle + pesos(precio) + " c/u")),
        sub,
        h("div", { class: "item-acciones" }, contador(id, item.nombre + (detalle ? ", " + detalle.replace(/: $/, "").toLowerCase() : ""), donde, clave),
          h("button", { type: "button", class: "enlace", "aria-label": "Quitar " + item.nombre, onclick: () => quitar("Quitaste " + item.nombre + ".", () => { delete donde[clave]; }) }, "Quitar")));
    };
    return h("div", { class: "carrito" },
      conTorta && h("article", { class: "item" }, tipo ? imagen(tipo, "") : h("div", { class: "marco" }, "Torta"),
        h("div", { class: "item-texto" }, h("h3", {}, deTorta.length ? deTorta[0].texto : molde ? "Torta para " + molde.nombre : "Torta"),
          deTorta.slice(1).map(l => h("p", { class: "suave" }, l.texto + (l.monto === 0 ? "" : ": " + montoLinea(l))))),
        h("strong", { class: "num" }, pesos(deTorta.reduce((x, l) => x + (l.monto || 0), 0))),
        h("div", { class: "item-acciones" }, h("button", { type: "button", id: "cambiar-torta", onclick: () => ir("torta", "armar") }, "Cambiar torta"),
          h("button", { type: "button", class: "enlace", id: "quitar-del-pedido", onclick: () => quitar("Quitaste la torta.", () => { fotoEspecial = null; P.torta = nuevo().torta; }) }, "Quitar")),
        tortaMala(k) && h("div", { class: "nota item-nota" }, h("p", {}, "Tu torta está incompleta: " + k.errores.filter(x => DE_TORTA.includes(x.campo)).map(x => x.texto).join(" ")),
          h("button", { id: "completar", onclick: () => { ir("torta", "armar"); mostrarErrores = true; pintar(); } }, "Completar torta"))),
      Object.keys(P.caja).map(c => { const [id, v] = c.split("|"), i = porId(C.caja, id); return fila(i, MEDIDAS[v] + ": ", i.precios[v], P.caja, c, "k-" + id + "-" + v); }),
      Object.keys(P.productos).map(id => { const i = porId(C.productos, id); return fila(i, "", i.precios.unico, P.productos, id, "kp-" + id); }));
  }

  const avisoQuitado = () => quitado && h("div", { class: "nota deshacer", role: "status" }, h("span", {}, quitado.texto), h("button", { type: "button", id: "deshacer", onclick: deshacer }, "Deshacer"));

  function verPedido(k) {
    if (!hayAlgo()) return [avisoQuitado(), h("div", { class: "vacio" }, h("h1", {}, "Tu pedido está vacío"), h("p", {}, "Elige una torta o algo dulce para empezar."),
      h("div", { class: "heroe-botones" }, h("button", { type: "button", id: "vacio-torta", onclick: () => ir("torta") }, "Ver tortas"), h("button", { type: "button", id: "vacio-dulces", onclick: () => ir("caja") }, "Ver " + nombreDulces().toLowerCase())))];
    const e = P.entrega, a = C.ajustes;
    const falta = (...campos) => mostrarErrores && k.errores.filter(x => campos.includes(x.campo)).map(x => h("p", { class: "falta", role: "alert" }, x.texto));
    // Los textos no redibujan la página: así no se pierde el cursor.
    const texto = (clave, etiqueta, props, error) => {
      const en = h(props.largo ? "textarea" : "input", { id: "d-" + clave, value: datos[clave], maxlength: props.largo ? 500 : 120, ...props, largo: null, oninput: () => { datos[clave] = en.value; } });
      return h("div", {}, h("label", { class: "campo" }, etiqueta, en), mostrarErrores && error && h("p", { class: "falta", role: "alert" }, error));
    };
    const minima = window.fechaMinima(C, hoy());
    const opcionComuna = (valor, t) => { const o = h("option", { value: valor }, t); o.selected = e.comuna === valor; return o; };
    const otra = h("input", { id: "otra", value: e.otra, maxlength: 60, onchange: () => cambiar(() => { e.otra = otra.value.trim(); }) });

    return [
      avisoQuitado(),
      h("section", { class: "bloque" },
        h("div", { class: "titulo-fila" }, h("h1", {}, "Tu pedido"),
          h("button", { type: "button", id: "vaciar", onclick: () => quitar("Descartaste todo el pedido.", () => { fotoEspecial = null; P = nuevo(); }) }, "Descartar todo")),
        carrito(k), falta("caja", "productos"), totales(k)),

      h("fieldset", {}, h("legend", {}, "Entrega"),
        h("div", { class: "opciones dos-col" },
          h("label", { class: "opcion" }, h("input", { type: "radio", name: "modo", id: "retiro", checked: e.modo === "retiro", onchange: () => cambiar(() => { e.modo = "retiro"; }) }), h("span", {}, h("b", {}, "Retiro"), h("span", { class: "suave" }, "$0"))),
          h("label", { class: "opcion" }, h("input", { type: "radio", name: "modo", id: "despacho", checked: e.modo === "despacho", onchange: () => cambiar(() => { e.modo = "despacho"; }) }), h("span", {}, h("b", {}, "Despacho"), h("span", { class: "suave" }, "Según comuna")))),
        e.modo === "despacho" && [
          h("label", { class: "campo" }, "Comuna", h("select", { id: "comuna", onchange: ev => { const v = ev.currentTarget.value; cambiar(() => { e.comuna = v; }); } },
            opcionComuna("", "Elige tu comuna"), comunas().map(c => opcionComuna(c.nombre, c.nombre + (c.valor === null ? " (a convenir)" : " (" + pesos(c.valor) + ")"))), opcionComuna(OTRA, "Otra comuna (a convenir)"))),
          e.comuna === OTRA && h("label", { class: "campo" }, "¿Cuál comuna?", otra),
          falta("comuna"),
          texto("direccion", "Dirección", { autocomplete: "street-address" }, !datos.direccion.trim() && "Escribe la dirección de entrega.")]),

      h("fieldset", {}, h("legend", {}, "Fecha y datos"),
        h("div", {}, h("label", { class: "campo" }, "Fecha de entrega",
          h("input", { type: "date", id: "fecha", min: minima, value: P.fecha, onchange: ev => { const v = ev.currentTarget.value; cambiar(() => { P.fecha = v; }); } })),
          (mostrarErrores || P.fecha) && k.errores.filter(x => x.campo === "fecha").map(x => h("p", { class: "falta", role: "alert" }, x.texto)) || null,
          a.diasMinimos > 0 && h("p", { class: "suave" }, "Pide con al menos " + a.diasMinimos + (a.diasMinimos === 1 ? " día" : " días") + " de anticipación.")),
        texto("nombre", "Tu nombre", { autocomplete: "name" }, !datos.nombre.trim() && "Escribe tu nombre."),
        texto("telefono", "Teléfono", { type: "tel", autocomplete: "tel" }, errorTelefono()),
        texto("mensaje", "Mensaje o dedicatoria (opcional)", { largo: true })),

      a.condiciones && h("div", {}, h("h2", {}, "Condiciones"), h("p", { class: "suave parrafos" }, a.condiciones)),
      h("button", { id: "enviar", class: "principal ancho", onclick: enviarPedido }, k.confirmar.length ? "Enviar para confirmar valor" : "Enviar pedido y ver datos de pago")
    ];
  }

  async function enviarPedido(ev) {
    const boton = ev.currentTarget, k = calculo(), texto = boton.textContent;
    const conFoto = P.torta.disenoId === "especial";
    if (k.errores.length || !datos.nombre.trim() || errorTelefono() || (P.entrega.modo === "despacho" && !datos.direccion.trim())) {
      mostrarErrores = true; pintar();
      const primero = app.querySelector(".falta, .nota");
      if (primero) primero.scrollIntoView({ block: "center" });
      avisar("Falta completar algunos datos.", true);
      return;
    }
    if (conFoto && !fotoEspecial) { ir("torta"); document.getElementById("paso-diseno").scrollIntoView({ block: "center" }); avisar("Agrega la foto de referencia del diseño especial.", true); return; }
    boton.disabled = true; boton.textContent = "Enviando…";
    try {
      intento = intento || crypto.randomUUID();
      const r = await enviar("crearPedido", { pedido: pedido(), totalVisto: k.total, intento, datos: { ...datos } });
      if (r.cambio) {
        usarCatalogo(r.catalogo);
        mostrarErrores = r.calculo.errores.length > 0;
        pintar(); scrollTo(0, 0);
        avisar(mostrarErrores ? r.calculo.errores[0].texto : "La tienda actualizó sus precios. Revisa el total y envía de nuevo.", true);
        return;
      }
      llave = { id: r.id, clave: r.clave }; enviado = r.pedido;
      // La clave va después del #: el navegador no la envía a ningún servidor.
      history.replaceState(null, "", "#p=" + r.id + "." + r.clave);
      P = nuevo(); intento = ""; quitado = null; mostrarErrores = false; vista = "inicio"; datos.mensaje = "";
      try { sessionStorage.removeItem(LLAVE); } catch (e) { /* nada que borrar */ }
      const foto = fotoEspecial; fotoEspecial = null;
      pintar(); scrollTo(0, 0);
      if (conFoto) await subir("referencia", foto.archivo);
    } catch (e) { avisar(e.message, true); if (boton.isConnected) { boton.disabled = false; boton.textContent = texto; } }
  }

  /* ---------- Pedido enviado: pago y comprobante ---------- */
  const ESTADOS = {
    cotizacion: ["Cotización", "Revisa el detalle. Si estás de acuerdo, avísanos por WhatsApp para reservar."],
    recibido: ["Pedido recibido", "Para reservar, transfiere el abono y sube tu comprobante. Queda confirmado cuando verifiquemos el pago en el banco."],
    por_confirmar: ["Por confirmar", "Vamos a revisar tu pedido y a poner el valor que falta. No pagues todavía."],
    abonado: ["Abono verificado", "Tu pedido está confirmado."],
    en_produccion: ["En producción", "Estamos preparando tu pedido."],
    entregado: ["Entregado", "Gracias por tu compra."],
    anulado: ["Anulado", "Este pedido fue anulado. Si es un error, escríbenos."]
  };
  let subiendo = false;

  async function subir(tipo, archivo) {
    if (!archivo || subiendo) return;
    const esPdf = archivo.type === "application/pdf";
    if (!esPdf && !archivo.type.startsWith("image/")) { avisar("Elige una foto o un PDF.", true); return; }
    if (esPdf && archivo.size > 4000000) { avisar("El PDF pesa más de 4 MB. Sube una captura de pantalla.", true); return; }
    subiendo = true; pintar();
    try {
      let listo = archivo;
      if (!esPdf) { try { listo = await achicar(archivo); } catch (e) { throw new Error("No se pudo leer esa imagen. Prueba con una captura de pantalla."); } }
      const r = await enviar("subirArchivo", { ...llave, tipo, base64: await enBase64(listo) });
      enviado = r.pedido;
      avisar(tipo === "comprobante" ? "Comprobante recibido." : "Foto recibida.");
    } catch (e) { avisar(e.message, true); }
    subiendo = false; pintar();
  }

  function selector(id, texto, tipo, acepta) {
    return h("span", { class: "archivo" + (tipo === "comprobante" && enviado.comprobantes ? "" : " principal-suave") }, subiendo ? "Subiendo…" : texto,
      h("input", { type: "file", id, accept: acepta, disabled: subiendo, "aria-label": texto, onchange: ev => subir(tipo, ev.currentTarget.files[0]) }));
  }

  function pintarEnviado() {
    const p = enviado, a = C.ajustes, [titulo, ayuda] = ESTADOS[p.estado];
    window.DF.precargarLogo(pedirLogo, "logo.png");
    const espera = p.estado === "recibido" && p.comprobantes > 0;
    const nombreDoc = p.tipo === "cotizacion" ? "la cotización" : "el pedido";
    const mensaje = "Hola, soy " + p.nombre + ". Te escribo por " + nombreDoc + " N° " + p.numero + (p.fecha ? ", para el " + dia(p.fecha) : "") + ". "
      + (p.estado === "cotizacion" ? "Estoy de acuerdo y quiero reservar." : p.estado === "por_confirmar" ? "Quedo atento al valor final." : p.comprobantes ? "Ya subí el comprobante del abono de " + pesos(p.abono) + "." : "Total: " + pesos(p.total) + ".");
    const fila = (t, v, c) => h("div", { class: "linea" + (c ? " " + c : "") }, h("span", {}, t), h("span", { class: "num" }, v));
    const y = scrollY;
    app.replaceChildren(cabecera(), h("main", { class: "pagina enviado" },
      h("section", { class: "bloque" }, h("p", { class: "suave" }, "N° " + p.numero + (p.fecha ? ", para el " + dia(p.fecha) : "")),
        h("h1", {}, espera ? "Comprobante recibido" : titulo),
        h("p", {}, espera ? "Revisaremos el pago en el banco y confirmaremos tu pedido." : p.estado === "recibido" && !(p.banco && p.abono !== null) ? "Ya tenemos tu pedido." : ayuda),
        p.estado === "por_confirmar" && h("p", { class: "nota" }, "Falta confirmar " + p.confirmar.join(" y ") + "."),
        p.estado === "por_confirmar" && p.especial && !p.referencia && h("div", {}, selector("subir-ref", "Subir foto de referencia", "referencia", "image/*"))),

      p.estado === "recibido" && (p.banco && p.abono !== null ? h("section", { class: "tarjeta" },
        h("div", { class: "titulo-fila" }, h("h2", {}, espera ? "Abono informado: " + pesos(p.abono) : "Transfiere " + pesos(p.abono)),
          !espera && h("button", { id: "copiar", onclick: async () => {
            try { await navigator.clipboard.writeText(textoBanco(p.banco) + "\nMonto: " + pesos(p.abono)); avisar("Datos copiados"); }
            catch (e) { avisar("No se pudo copiar. Mantén presionado el texto para copiarlo.", true); }
          } }, "Copiar datos")),
        !espera && h("p", { class: "parrafos" }, textoBanco(p.banco)),
        p.puedeSubir && h("div", { class: "bloque" }, h("p", { class: "suave" }, p.comprobantes ? "No vuelvas a transferir. Si te equivocaste de archivo, puedes subir otro." : "Después de transferir, sube la captura o el PDF. Solo lo ve la tienda."),
          selector("subir-comp", p.comprobantes ? "Subir otro comprobante" : "Subir comprobante", "comprobante", "image/*,application/pdf")))
        : h("p", { class: "nota" }, "Te enviaremos los datos para pagar por WhatsApp.")),

      a.whatsapp && h("a", { class: "boton-verde", id: "whatsapp", href: "https://wa.me/" + a.whatsapp + "?text=" + encodeURIComponent(mensaje), target: "_blank", rel: "noopener noreferrer" }, "Avisar por WhatsApp"),

      h("section", {}, h("h2", {}, "Detalle"), p.lineas.map(l => fila(l.texto, montoLinea(l))),
        fila(p.confirmar.length ? "Total sin lo por convenir" : "Total", pesos(p.total), "total"),
        p.abono !== null && [fila("Abono para reservar (" + p.abonoPct + "%)", pesos(p.abono), "abono"), fila(p.estado === "entregado" ? "Saldo" : "Saldo pendiente", pesos(p.saldo))],
        p.mensaje && h("p", { class: "suave parrafos" }, "Mensaje: " + p.mensaje),
        p.tipo === "cotizacion" && p.vence && h("p", { class: "suave" }, "Válida hasta el " + dia(p.vence) + ".")),
      h("button", { id: "pdf", onclick: async ev => {
        const b = ev.currentTarget; b.disabled = true;
        try { await window.DF.entregarPdf(p, a, p.banco, pedirLogo, "logo.png", false); } catch (e) { avisar("No se pudo crear el PDF.", true); }
        b.disabled = false;
      } }, "Descargar PDF"),
      h("p", { class: "suave" }, "Guarda el link de esta página para volver a ver tu pedido."),
      h("button", { id: "otro", onclick: () => { llave = enviado = null; history.replaceState(null, "", location.pathname); pintar(); scrollTo(0, 0); } }, "Hacer otro pedido")));
    scrollTo(0, y);
  }

  /** Lee el link de un pedido: #p=id.clave */
  async function abrirLink() {
    const m = /^#p=([\w-]+)\.([\w-]+)$/.exec(location.hash);
    if (!m) return false;
    const l = { id: m[1], clave: m[2] };
    enviado = (await enviar("verPedido", l)).pedido; llave = l;
    return true;
  }

  /* ---------- Inicio ---------- */
  async function iniciar() {
    try {
      const [r] = await Promise.all([pedir(), abrirLink().catch(e => { avisar(e.message, true); return false; })]);
      try {
        const g = JSON.parse(sessionStorage.getItem(LLAVE)), n = nuevo();
        if (g && g.torta && Array.isArray(g.torta.opciones) && g.entrega) P = { ...n, ...g, torta: { ...n.torta, ...g.torta }, entrega: { ...n.entrega, ...g.entrega } };
      } catch (e) { P = nuevo(); }
      usarCatalogo(r.catalogo);
      pintar();
    } catch (e) {
      app.replaceChildren(h("div", { class: "vacio" }, h("h1", {}, "No pudimos cargar la página"), h("p", {}, "Revisa tu internet e intenta de nuevo."), h("button", { onclick: iniciar }, "Reintentar")));
    }
    window.PORTADA.abrir();
  }
  // Al volver a la página se traen los cambios de la tienda, sin interrumpir a quien está escribiendo.
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden || !C || subiendo || Date.now() - leido < 30000) return;
    try {
      if (llave) { const l = llave, r = await enviar("verPedido", l); leido = Date.now(); if (llave === l && JSON.stringify(r.pedido) !== JSON.stringify(enviado)) { enviado = r.pedido; pintar(); } return; }
      const r = await pedir();
      if (usarCatalogo(r.catalogo)) pintar();
    } catch (e) { /* se sigue con lo que hay; el servidor revisa al enviar */ }
  });
  // Con la página abierta también se renueva cada minuto, salvo mientras se escribe.
  setInterval(() => {
    const f = document.activeElement;
    if (Date.now() - leido > 55000 && !(f && f.matches("input:not([type=radio]):not([type=checkbox]),textarea,select"))) document.dispatchEvent(new Event("visibilitychange"));
  }, 15000);
  // El borde grueso de selección es para quien navega con teclado; con mouse o dedo no hace falta.
  const raiz = document.documentElement;
  addEventListener("pointerdown", () => raiz.classList.add("con-puntero"), true);
  addEventListener("keydown", ev => { if (ev.key === "Tab" || ev.key.startsWith("Arrow")) raiz.classList.remove("con-puntero"); }, true);
  window.addEventListener("hashchange", async () => { try { if (await abrirLink()) { pintar(); scrollTo(0, 0); } } catch (e) { avisar(e.message, true); } });
  iniciar();
  // Las elecciones se conservan al recargar; el nombre, teléfono y foto no, así que con ellos escritos se espera.
  window.DF.vigilarVersion("", () => !subiendo && !fotoEspecial && !intento && !Object.values(datos).some(Boolean)
    && !document.activeElement.matches("input:not([type=radio]):not([type=checkbox]),textarea,select"));
})();
