"use strict";
(() => {
  const app = document.getElementById("app");
  const LLAVE = "deliciasFranSesion";
  let D = null, pestana = "pedidos", ocupado = false;
  let versionPedidos = 0, pendiente = false; // pendiente: llegó algo de otro equipo y falta mostrarlo
  let pedidos = null, errorPedidos = "", filtro = "activos";
  const abiertas = new Set(["Tamaños"]);
  const borradores = new Map(); // secciones de Ajustes con cambios sin guardar

  /* ---------- Utilidades ---------- */
  const { h, pesos, montoLinea, avisar, achicar, enBase64, dia, diaDe } = window.DF;
  const fecha = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" }); };
  function leerPrecio(t) {
    t = t.replace(/[$\s]/g, "");
    if (!t) return null;
    if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(t)) throw new Error("Revisa el precio \"" + t + "\". Escribe solo números, por ejemplo 25.000.");
    return Number(t.replace(/\./g, ""));
  }

  /** La sesión vive en esta pestaña, o en el equipo si se marcó "Mantener la sesión". */
  const sesion = {
    leer: () => sessionStorage.getItem(LLAVE) || localStorage.getItem(LLAVE),
    guardar: (t, recordar) => { sesion.borrar(); (recordar ? localStorage : sessionStorage).setItem(LLAVE, t); },
    borrar: () => { sessionStorage.removeItem(LLAVE); localStorage.removeItem(LLAVE); }
  };

  async function api(accion, datos) {
    let r;
    try {
      // text/plain evita la consulta previa CORS, que Apps Script no responde.
      const res = await fetch(window.DELICIAS_API, {
        method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ accion, token: sesion.leer(), ...datos })
      });
      r = await res.json();
    } catch (e) { throw new Error("Sin conexión con el servidor. Revisa tu internet e intenta de nuevo."); }
    if (!r.ok) {
      if (r.codigo === "CHOQUE") traerCambios(true);
      if (r.codigo === "SESION") { sesion.borrar(); D = null; document.querySelectorAll("dialog").forEach(d => d.close()); verEntrada(r.error); }
      throw Object.assign(new Error(r.error), { codigo: r.codigo });
    }
    // Una respuesta atrasada no reemplaza a una más nueva.
    if (r.datos && !(D && D.version > r.datos.version)) D = r.datos;
    if (r.pedidos && !(pedidos && versionPedidos > r.versionPedidos)) { pedidos = r.pedidos; versionPedidos = r.versionPedidos || 0; errorPedidos = ""; }
    return r;
  }

  /** Ejecuta un cambio con el botón bloqueado; nunca dos a la vez. */
  async function hacer(boton, fn, listo) {
    if (ocupado) return;
    ocupado = true;
    const texto = boton.textContent, conTexto = !boton.matches(".icono,[role=switch]");
    boton.disabled = true;
    if (conTexto) boton.textContent = "Guardando…";
    try { await fn(); if (D) pintar(); if (listo) avisar(listo); }
    catch (e) { avisar(e.message, true); }
    finally { ocupado = false; boton.disabled = false; if (conTexto && boton.isConnected) boton.textContent = texto; mostrarPendiente(); }
  }

  /* ---------- Entrada ---------- */
  function verEntrada(mensaje) {
    const error = h("p", { class: "error", role: "alert", hidden: !mensaje }, mensaje || "");
    const usuario = h("input", { autocomplete: "username", autocapitalize: "none", required: true });
    const clave = h("input", { type: "password", autocomplete: "current-password", required: true });
    const boton = h("button", { class: "principal ancho" }, "Ingresar");
    const recordar = h("input", { type: "checkbox" });
    const ver = h("input", { type: "checkbox", onchange: () => { clave.type = ver.checked ? "text" : "password"; } });
    app.replaceChildren(h("main", { class: "entrar" },
      h("img", { src: "../logo.png", alt: "Delicias Fran, Pastelería y Repostería" }),
      h("form", { class: "tarjeta", onsubmit: async ev => {
        ev.preventDefault();
        boton.disabled = true; boton.textContent = "Ingresando…"; error.hidden = true;
        try {
          const r = await api("entrar", { usuario: usuario.value, clave: clave.value, recordar: recordar.checked });
          sesion.guardar(r.token, recordar.checked);
          pintar(); traerPedidos();
        } catch (e) { error.textContent = e.message; error.hidden = false; boton.disabled = false; boton.textContent = "Ingresar"; }
      } },
        h("h1", {}, "Administrador"), error,
        h("label", { class: "campo" }, "Usuario", usuario),
        h("div", {}, h("label", { class: "campo" }, "Clave", clave), h("label", { class: "casilla" }, ver, "Mostrar clave"),
          h("label", { class: "casilla" }, recordar, "Mantener la sesión 30 días en este equipo")),
        h("p", { class: "suave" }, "Márcalo solo en tu celular o computador, nunca en uno prestado."),
        boton)));
  }

  /* ---------- Panel ---------- */
  function pintar() {
    pendiente = false;
    const y = scrollY;
    const tab = (id, texto) => h("button", { role: "tab", "aria-selected": String(pestana === id), onclick: () => { pestana = id; pintar(); scrollTo(0, 0); } }, texto);
    app.replaceChildren(
      h("header", { class: "barra" }, h("div", {},
        h("img", { src: D.logoUrl || "../logo.png", alt: D.ajustes.negocioNombre || "Logo" }),
        h("button", { onclick: async () => { try { await api("salir"); } catch (e) { /* igual se cierra aquí */ } sesion.borrar(); D = null; pedidos = null; borradores.clear(); verEntrada(); } }, "Salir"))),
      h("main", { class: "pagina" },
        h("div", { class: "pestanas tres", role: "tablist", "aria-label": "Secciones" }, tab("pedidos", "Pedidos"), tab("catalogo", "Catálogo"), tab("ajustes", "Ajustes")),
        { pedidos: verPedidos, catalogo: verCatalogo, ajustes: verAjustes }[pestana]()));
    scrollTo(0, y);
  }

  const TIPOS_CAJA = { galleta: "Galletas", alfajor: "Alfajores", cuchufli: "Cuchuflí", caja_cuchufli: "Cajitas especiales" };
  const NIVELES = { basico: "Básico", medio: "Medio", premium: "Premium" };
  const VARIANTES = { unico: "Precio", unidad: "Unidad", pack3: "Bolsita de 3", docena: "Docena", ciento: "Ciento", caja: "Precio de la caja", valor: "Valor del despacho", adicional: "Ingrediente adicional" };
  const FAMILIAS = { clasico: "Clásico", fruta: "Fruta", crema: "Crema", mermelada: "Mermelada" };
  const nombreVariante = v => VARIANTES[v] || (D.moldes.find(m => m.id === v) || {}).nombre || "";
  const porCampo = (ent, campo, nombres) => Object.keys(nombres).map(k => ({ titulo: nombres[k], items: D[ent].filter(i => i[campo] === k), nuevo: { [campo]: k } }));

  const soloGrupo = g => [{ items: D.opciones.filter(o => o.grupo === g), nuevo: { grupo: g } }];

  function verCatalogo() {
    const a = D.ajustes;
    return h("div", { class: "pagina" },
      h("p", { class: "nota" }, h("strong", {}, "Cómo se arma el precio: "), "torta completa según su tamaño, más los extras y el diseño que elija el cliente. El sabor va incluido."),
      interruptor("Sección Temporada", a.temporadaActiva ? "Encendida: se ven los productos marcados como temporada." : "Apagada: los productos de temporada están ocultos.", "temporadaActiva"),
      interruptor("Diseño especial", a.disenoEspecialActivo ? "Encendido: el cliente podrá enviar una foto. Queda por confirmar y sin pago hasta cotizarlo." : "Apagado: el cliente solo elige de la galería.", "disenoEspecialActivo"),
      seccion("Tamaños", "moldes", "Agregar tamaño", [{ items: D.moldes, nuevo: {} }], "Según la cantidad de personas."),
      seccion("Tortas y su precio", "tipos", "Agregar torta", [{ items: D.tipos, nuevo: {} }], "Precio de la torta completa, por tamaño."),
      seccion("Sabores de la casa", "opciones", "Agregar sabor", soloGrupo("sabor"), "Combinaciones listas, incluidas en el precio de la torta. En Editar eliges en qué tortas se ofrece cada una."),
      seccion("Ingredientes para mezcla propia", "opciones", "Agregar ingrediente", soloGrupo("ingrediente"),
        "El cliente elige " + (a.ingredientesIncluidos || 2) + " incluidos en el precio" + (a.mezclaSiempre ? ", más " + a.mezclaSiempre.toLowerCase() : "") + ". Lo que cobra cada adicional se pone en Tamaños."),
      seccion("Extras que se cobran", "opciones", "Agregar extra", soloGrupo("extra"), "Lo adicional que suma al precio, por ejemplo doble manjar."),
      seccion("Diseños", "disenos", "Agregar diseño", porCampo("disenos", "nivel", NIVELES)),
      seccion("Galletas, alfajores, cuchuflí y cajitas", "caja", "Agregar", porCampo("caja", "tipo", TIPOS_CAJA), "Cada grupo es una pestaña en la sección de dulces. Mientras no tenga productos con precio, el cliente ve un aviso para escribir por WhatsApp."),
      seccion("Categorías", "categorias", "Agregar categoría", [{ items: D.categorias, nuevo: {} }]),
      seccion("Lo que hemos hecho (solo para mirar)", "productos", "Agregar producto", D.categorias.map(c => ({ titulo: c.nombre, items: D.productos.filter(p => p.categoriaId === c.id), nuevo: { categoriaId: c.id } })),
        "Es la última sección de la página. Aquí se ven todos, tengan precio o no. Si les pones precio, además se pueden comprar: en la sección de tortas si la categoría lleva la palabra Torta; si no, en la de dulces."));
  }

  function interruptor(titulo, texto, clave) {
    return h("div", { class: "interruptor" },
      h("div", {}, h("h2", {}, titulo), h("p", { class: "suave" }, texto)),
      h("button", { role: "switch", "aria-label": titulo, "aria-checked": String(D.ajustes[clave]),
        onclick: ev => hacer(ev.currentTarget, () => api("guardarAjustes", { valores: { [clave]: !D.ajustes[clave] }, antes: { [clave]: D.ajustes[clave] } }), "Guardado") }));
  }

  function plegable(titulo, detalle, ...cuerpo) {
    return h("details", { class: "seccion", open: abiertas.has(titulo), ontoggle: ev => { ev.currentTarget.open ? abiertas.add(titulo) : abiertas.delete(titulo); } },
      h("summary", {}, h("div", {}, h("h2", {}, titulo), h("p", { class: "suave" }, detalle))),
      h("div", { class: "cuerpo" }, cuerpo));
  }

  function seccion(titulo, ent, agregar, grupos, explica) {
    const todos = grupos.flatMap(g => g.items), total = todos.length, ven = todos.filter(i => !i.motivoOculto).length;
    const detalle = !total ? "Vacío" : total + (total === 1 ? " creado" : " creados") + ", " + ven + " a la vista del cliente";
    return plegable(titulo, detalle,
      explica && h("p", { class: "suave" }, explica),
      grupos.map(g => h("div", { class: "grupo" },
        g.titulo && h("h3", {}, g.titulo),
        g.items.length ? h("ul", { class: "lista" }, g.items.map((i, n) => fila(ent, i, n, g.items))) : h("p", { class: "suave" }, "Aún no hay nada aquí."),
        h("button", { "aria-label": g.titulo ? agregar + ": " + g.titulo : agregar, onclick: () => editar(ent, null, g.nuevo) }, "+ " + agregar))),
      !grupos.length && h("p", { class: "suave" }, "Crea primero una categoría."));
  }

  const incluido = i => i.grupo === "sabor" || i.grupo === "ingrediente";
  const paraTortas = i => {
    const n = D.tipos.filter(t => i.tipos && i.tipos.includes(t.id)).map(t => t.nombre);
    return !i.tipos || !i.tipos.length ? "En todas las tortas" : n.length ? "Solo en: " + n.join(", ") : "Sin torta asignada";
  };
  function resumenPrecios(i) {
    if (incluido(i)) return null;
    const p = Object.entries(i.precios || {});
    if (!p.length) return null;
    const ultima = p.map(x => x[1].actualizado).sort().pop();
    // En orden de los moldes, no de cómo se guardaron.
    const orden = v => D.moldes.findIndex(m => m.id === v);
    return [h("p", { class: "num" }, p.sort((a, b) => orden(a[0]) - orden(b[0])).map(([v, x]) => (v === "unico" || v === "valor" ? "" : nombreVariante(v) + " ") + pesos(x.valor)).join(" · ")),
      h("p", { class: "suave" }, "Precio actualizado el " + fecha(ultima))];
  }

  function fila(ent, i, n, grupo) {
    const conFoto = ["tipos", "productos", "caja", "disenos"].includes(ent), pausa = !["categorias", "zonas"].includes(ent);
    const mover = paso => ev => {
      const ids = grupo.map(x => x.id);
      [ids[n], ids[n + paso]] = [ids[n + paso], ids[n]];
      hacer(ev.currentTarget, () => api("ordenar", { entidad: ent, ids }));
    };
    const estado = i.motivoOculto ? h("span", { class: "chip" }, i.motivoOculto)
      : i.noDisponible ? h("span", { class: "chip pausa" }, "No disponible") : h("span", { class: "chip ve" }, ent === "productos" && !Object.keys(i.precios || {}).length ? "A la vista, sin venta" : "A la vista");
    return h("li", { class: "fila" },
      h("div", { class: "datos" },
        conFoto && (i.fotoUrl ? h("img", { src: i.fotoUrl, alt: "", loading: "lazy" }) : h("span", { class: "sin-foto" }, "Sin foto")),
        h("div", {}, h("h3", {}, i.nombre + (i.personas ? " (" + i.personas + " personas)" : "")),
          ent === "opciones" && incluido(i) && h("p", { class: "suave" }, (i.grupo === "ingrediente" && FAMILIAS[i.familia] ? FAMILIAS[i.familia] + ". " : "") + paraTortas(i)),
          ent === "zonas" && h("p", { class: "suave" }, i.comunas.join(", ") || "Sin comunas"),
          resumenPrecios(i), estado, i.temporada && h("span", { class: "chip" }, "Temporada"))),
      h("div", { class: "acciones" },
        h("button", { class: "crece", "aria-label": "Editar " + i.nombre, onclick: () => editar(ent, i) }, "Editar"),
        pausa && h("button", { class: "crece", "aria-pressed": String(i.noDisponible), "aria-label": "No disponible: " + i.nombre,
          onclick: ev => hacer(ev.currentTarget, () => api("marcar", { entidad: ent, id: i.id, campo: "noDisponible", valor: !i.noDisponible }), i.noDisponible ? "Disponible otra vez" : "Marcado como no disponible") },
          i.noDisponible ? "Volver a ofrecer" : "No disponible"),
        h("button", { class: "icono", "aria-label": "Subir " + i.nombre, disabled: n === 0, onclick: mover(-1) }, "↑"),
        h("button", { class: "icono", "aria-label": "Bajar " + i.nombre, disabled: n === grupo.length - 1, onclick: mover(1) }, "↓")));
  }

  /* ---------- Editor ---------- */
  const TITULOS = { categorias: "categoría", productos: "producto", tipos: "torta", moldes: "tamaño", caja: "dulce", disenos: "diseño", zonas: "zona" };
  const campo = (texto, control, ayuda) => h("label", { class: "campo" }, texto, ayuda && h("span", { class: "suave" }, ayuda), control);
  const elegir = (opciones, valor) => h("select", {}, Object.entries(opciones).map(([k, t]) => { const o = h("option", { value: k }, t); o.selected = k === valor; return o; }));
  const casilla = (texto, si) => { const c = h("input", { type: "checkbox", checked: !!si }); return { nodo: h("label", { class: "casilla" }, c, texto), get valor() { return c.checked; } }; };

  function editar(ent, item, base) {
    const i = item || base || {}, partes = [], lee = {};
    const nombre = h("input", { value: i.nombre || "", required: true, maxlength: 120 });
    const [pregunta, ejemplo] = { tipos: ["Nombre de la torta", "Por ejemplo: Bizcocho."],
      opciones: { sabor: ["Nombre del sabor", "Escribe la combinación completa. Por ejemplo: Manjar, Piña, Crema."], ingrediente: ["Nombre del ingrediente", "Uno solo. Por ejemplo: Manjar."], extra: ["Nombre del extra", "Por ejemplo: Doble manjar."] }[i.grupo] }[ent] || ["Nombre"];
    if (ent === "moldes") {
      // El tamaño es la cantidad de personas: "30" se guarda como "30 personas".
      nombre.value = nombre.value.replace(/\s*personas?$/i, ""); nombre.setAttribute("inputmode", "numeric");
      partes.push(campo("¿Para cuántas personas?", nombre, "Solo el número. Por ejemplo: 30."));
      lee.nombre = () => {
        const n = nombre.value.trim().replace(/\s*personas?$/i, "");
        if (!/^\d{1,3}$/.test(n) || Number(n) < 1) throw new Error("Escribe la cantidad de personas, por ejemplo 30.");
        return Number(n) + (Number(n) === 1 ? " persona" : " personas");
      };
      lee.personas = () => "";
    } else {
      partes.push(campo(pregunta, nombre, ejemplo));
      lee.nombre = () => nombre.value;
    }
    const lista = (clave, texto, opciones) => { const s = elegir(opciones, i[clave]); partes.push(campo(texto, s)); lee[clave] = () => s.value; return s; };

    if (ent === "productos") lista("categoriaId", "Categoría", Object.fromEntries(D.categorias.map(c => [c.id, c.nombre])));
    if (ent === "opciones") lee.grupo = () => i.grupo;
    if (i.grupo === "ingrediente") { const s = elegir(FAMILIAS, i.familia || "clasico"); partes.push(campo("Grupo", s, "Para ordenarlo en la página del cliente.")); lee.familia = () => s.value; }
    if (ent === "opciones" && incluido(i)) {
      const casillas = D.tipos.map(t => [t.id, casilla(t.nombre, !(i.tipos || []).length || i.tipos.includes(t.id))]);
      partes.push(h("fieldset", {}, h("legend", {}, "¿En qué tortas se ofrece?"), h("div", { class: "comunas" }, casillas.map(c => c[1].nodo))));
      lee.tipos = () => {
        const si = casillas.filter(c => c[1].valor).map(c => c[0]);
        if (casillas.length && !si.length) throw new Error("Marca al menos una torta.");
        return si.length === casillas.length ? [] : si; // todas marcadas: vale también para las tortas que agregues después
      };
    }
    const tipoCaja = ent === "caja" && lista("tipo", "Tipo", { galleta: "Galleta", alfajor: "Alfajor", cuchufli: "Cuchuflí", caja_cuchufli: "Cajita especial" });
    if (ent === "disenos") lista("nivel", "Nivel", NIVELES);
    if (["productos", "tipos", "caja"].includes(ent)) { const t = h("textarea", { value: i.descripcion || "", maxlength: 3000 }); partes.push(campo("Descripción (opcional)", t)); lee.descripcion = () => t.value; }

    let foto = null;
    if (["tipos", "productos", "caja", "disenos"].includes(ent)) { foto = selectorFoto(i.fotoId, i.fotoUrl); partes.push(foto.nodo); }

    let precios = null;
    const moldes = D.moldes.map(m => m.id);
    if (["productos"].includes(ent)) precios = tablaPrecios(["unico"], i);
    if (ent === "caja") {
      // Las formas de venta dependen del tipo elegido.
      const otros = tablaPrecios(["unidad", "docena", "ciento"], i), formas = { cuchufli: tablaPrecios(["unidad", "pack3"], i), caja_cuchufli: tablaPrecios(["caja"], i) };
      const actual = () => formas[tipoCaja.value] || otros;
      const ver = () => [otros, ...Object.values(formas)].forEach(t => { t.nodo.hidden = t !== actual(); });
      tipoCaja.addEventListener("change", ver); ver();
      partes.push(otros.nodo, ...Object.values(formas).map(t => t.nodo));
      precios = { leer: () => actual().leer() };
    }
    if (ent === "zonas") precios = tablaPrecios(["valor"], i);
    if (ent === "moldes") precios = tablaPrecios(["adicional"], i, false, "Mezcla propia: valor de cada ingrediente adicional");
    if (ent === "tipos") precios = tablaPrecios(moldes, i, true, "Precio de la torta completa");
    if (ent === "opciones" && !incluido(i)) precios = tablaPrecios(moldes, i, true, "Cuánto se suma al precio");
    if (precios && precios.nodo) partes.push(precios.nodo);
    if (ent === "disenos") {
      const unico = tablaPrecios(["unico"], i, false, "Cuánto suma este diseño"), molde = tablaPrecios(moldes, i, true, "Cuánto suma este diseño");
      const modo = elegir({ unico: "Lo mismo en todos los tamaños", molde: "Distinto según el tamaño" }, i.modoPrecio || "unico");
      const ver = () => { unico.nodo.hidden = modo.value !== "unico"; molde.nodo.hidden = modo.value === "unico"; };
      modo.addEventListener("change", ver); ver();
      partes.push(campo("¿Suma lo mismo siempre?", modo), unico.nodo, molde.nodo);
      lee.modoPrecio = () => modo.value;
      precios = { leer: () => (modo.value === "unico" ? unico : molde).leer() };
    }
    const nota = { moldes: "Se cobra desde el ingrediente número " + ((D.ajustes.ingredientesIncluidos || 2) + 1) + ". Vacío: no se permiten adicionales.", zonas: "Vacío: el despacho sale \"a convenir\". $0: despacho gratis.", disenos: "Pon 0 si el diseño va incluido en el precio.",
      tipos: "Incluye el sabor. Deja vacío el tamaño que no vendas.", opciones: precios && "Deja vacío el tamaño en que no lo ofrezcas." }[ent];
    if (nota) partes.push(h("p", { class: "suave" }, nota));
    if (ent === "zonas") { const c = selectorComunas(i); partes.push(c.nodo); lee.comunas = c.leer; }

    if (["productos", "caja", "disenos"].includes(ent)) { const t = casilla("Es de temporada", i.temporada); partes.push(t.nodo); lee.temporada = () => t.valor; }
    const oculto = casilla("Ocultar al cliente", i.oculto);
    partes.push(oculto.nodo);

    const dlg = abrirDialogo((item ? "Editar " : "Agregar ") + (ent === "opciones" ? i.grupo : TITULOS[ent]), partes, async () => {
      const nuevo = { id: item ? item.id : undefined, huella: i.huella, oculto: oculto.valor, noDisponible: !!i.noDisponible };
      for (const k in lee) nuevo[k] = lee[k]();
      if (precios) nuevo.precios = precios.leer(); // valida antes de subir la foto
      if (foto) nuevo.fotoId = await foto.subir();
      await api("guardar", { entidad: ent, item: nuevo });
    }, item && (boton => {
      if (!boton.classList.contains("seguro")) {
        boton.classList.add("seguro"); boton.textContent = "Sí, eliminar";
        avisar(ent === "moldes" ? "Se borrarán también los precios de este tamaño. Toca de nuevo para eliminar." : "No se puede deshacer. Toca de nuevo para eliminar.", true);
        return;
      }
      return hacer(boton, async () => { await api("eliminar", { entidad: ent, id: item.id }); dlg.close(); }, "Eliminado");
    }));
  }

  function abrirDialogo(titulo, partes, guardar, eliminar) {
    const boton = guardar && h("button", { class: "principal" }, "Guardar");
    let tocado = false, avisado = false;
    const cerrar = () => {
      if (ocupado) return;
      if (tocado && !avisado) { avisado = true; avisar("Tienes cambios sin guardar. Toca cerrar de nuevo para descartarlos.", true); return; }
      dlg.close();
    };
    const dlg = h("dialog", { "aria-label": titulo, oncancel: ev => { ev.preventDefault(); cerrar(); }, onclose: () => { dlg.remove(); mostrarPendiente(); }, oninput: () => { tocado = true; avisado = false; } },
      h("form", { novalidate: "", onsubmit: ev => {
        ev.preventDefault();
        if (guardar) hacer(boton, async () => { await guardar(); dlg.close(); }, "Guardado");
      } },
        h("div", { class: "cabeza" }, h("h2", {}, titulo), h("button", { type: "button", class: "icono", "aria-label": "Cerrar", onclick: cerrar }, "✕")),
        h("div", { class: "contenido" }, partes),
        guardar && h("div", { class: "pie" }, eliminar && h("button", { type: "button", class: "peligro", onclick: ev => eliminar(ev.currentTarget) }, "Eliminar"), boton)));
    document.body.append(dlg);
    dlg.showModal();
    return dlg;
  }

  function tablaPrecios(variantes, i, porMolde, titulo) {
    if (porMolde && !variantes.length) return { nodo: h("p", { class: "nota" }, "Crea primero un tamaño para poner el precio."), leer: () => ({}) };
    const entradas = {};
    const filas = variantes.map(v => {
      const p = (i.precios || {})[v];
      const e = entradas[v] = h("input", { inputmode: "numeric", placeholder: "$", autocomplete: "off", value: p ? pesos(p.valor) : "",
        onblur: () => { try { const n = leerPrecio(e.value); e.value = n === null ? "" : pesos(n); } catch (x) { /* se avisa al guardar */ } } });
      return h("label", { class: "precio" }, h("span", {}, nombreVariante(v), p && h("span", { class: "suave" }, "Actualizado el " + fecha(p.actualizado))), e);
    });
    return {
      nodo: h("fieldset", {}, h("legend", {}, titulo || "Precio en pesos"), filas,
        porMolde && variantes.length > 1 && h("button", { type: "button", onclick: ev => {
          const primero = entradas[variantes[0]].value;
          variantes.forEach(v => { entradas[v].value = primero; });
          ev.currentTarget.dispatchEvent(new Event("input", { bubbles: true }));
        } }, "Copiar el primer precio a todos")),
      leer: () => Object.fromEntries(variantes.map(v => [v, leerPrecio(entradas[v].value)]))
    };
  }

  function selectorComunas(zona) {
    const otra = {}, casillas = [];
    D.zonas.forEach(z => { if (z.id !== zona.id) z.comunas.forEach(c => { otra[c] = z.nombre; }); });
    const todas = [...new Set([...(zona.comunas || []), ...D.comunasBase, ...Object.keys(otra)])].sort((a, b) => a.localeCompare(b, "es"));
    const caja = h("div", { class: "comunas" });
    const poner = (c, si) => { const k = casilla(c + (otra[c] ? " (" + otra[c] + ")" : ""), si); casillas.push([c, k]); return k.nodo; };
    caja.append(...todas.map(c => poner(c, (zona.comunas || []).includes(c))));
    const nueva = h("input", { maxlength: 60 });
    return {
      nodo: h("fieldset", {}, h("legend", {}, "Comunas de esta zona"),
        h("p", { class: "suave" }, "Si marcas una comuna de otra zona, se cambia a esta. Las que no estén en ninguna zona salen \"a convenir\"."), caja,
        h("div", { class: "agregar" }, campo("Otra comuna", nueva), h("button", { type: "button", onclick: () => {
          const c = nueva.value.trim(); if (!c) return;
          if (casillas.some(x => x[0].toLowerCase() === c.toLowerCase())) { avisar("Esa comuna ya está en la lista.", true); return; }
          caja.append(poner(c, true)); nueva.value = "";
        } }, "Agregar"))),
      leer: () => casillas.filter(x => x[1].valor).map(x => x[0])
    };
  }

  /* ---------- Fotos ---------- */
  function selectorFoto(id, url, titulo) {
    let archivo = null, editor = null, subida = false, actual = id || "", preparando = Promise.resolve();
    const conEncuadre = !titulo; // el logo se sube entero
    const marco = h("div", {}), quitar = h("button", { type: "button", onclick: ev => { archivo = editor = null; actual = ""; ver(""); ev.currentTarget.dispatchEvent(new Event("input", { bubbles: true })); } }, "Quitar");
    const ver = u => { marco.replaceChildren(u ? h("img", { src: u, alt: "Foto elegida" }) : h("span", { class: "sin-foto" }, "Sin foto")); quitar.hidden = !u; centrar.hidden = !u || !conEncuadre || !!editor; caja.replaceChildren(...editor ? [editor.nodo] : []); marco.hidden = !!editor; };
    const editar = img => { subida = false; editor = window.DF.editorFoto(img, () => { subida = false; caja.dispatchEvent(new Event("input", { bubbles: true })); }); ver(img.src); caja.scrollIntoView({ block: "center" }); };
    // Foto ya guardada: se abre desde Google con permiso para recortarla aquí.
    const abrirGuardada = () => new Promise((si, no) => {
      const m = /[?&]id=([\w-]+)/.exec(url || ""), i = new Image();
      i.crossOrigin = "anonymous"; i.onload = () => si(i); i.onerror = () => no(new Error("No se pudo abrir la foto. Elígela de nuevo desde tu equipo."));
      i.src = m ? "https://lh3.googleusercontent.com/d/" + m[1] + "=w1400" : url;
    });
    const caja = h("div", {}), centrar = h("button", { type: "button", onclick: async ev => {
      const b = ev.currentTarget; b.disabled = true;
      try { editar(await abrirGuardada()); caja.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) { avisar(e.message, true); } finally { b.disabled = false; }
    } }, "Centrar foto");
    ver(url);
    const texto = titulo || "Foto";
    const entrada = h("input", { type: "file", accept: "image/*", "aria-label": "Elegir " + texto.toLowerCase(), onchange: () => {
      const f = entrada.files[0]; entrada.value = "";
      if (!f) return;
      preparando = achicar(f).then(async a => {
        const u = URL.createObjectURL(a);
        if (conEncuadre) editar(await window.DF.cargarImagen(u)); else { archivo = a; ver(u); }
        return "";
      }).catch(() => "No se pudo leer esa imagen. Prueba con una foto JPG o PNG.");
      preparando.then(problema => { if (problema) avisar(problema, true); });
    } });
    return {
      nodo: h("fieldset", {}, h("legend", {}, texto), h("div", { class: "foto" }, marco, h("div", {}, h("span", { class: "archivo" }, "Elegir foto", entrada), centrar, quitar)), caja),
      subir: async () => {
        const problema = await preparando; // si se guarda muy rápido, se espera a que la foto esté lista
        if (problema) { preparando = Promise.resolve(); throw new Error(problema); }
        if (editor && !subida) archivo = await editor.recorte();
        if (archivo) {
          const base64 = await enBase64(archivo);
          actual = (await api("subirFoto", { base64 })).fotoId;
          archivo = null; subida = true; // si falla el guardado, no se sube dos veces
        }
        return actual;
      }
    };
  }

  /* ---------- Pedidos ---------- */
  const ESTADOS = { cotizacion: "Cotización", recibido: "Recibido", por_confirmar: "Por confirmar", abonado: "Abonado", en_produccion: "En producción", entregado: "Entregado", anulado: "Anulado" };
  const FILTROS = { activos: "Activos", ...ESTADOS };
  const porRevisar = p => p.estado === "recibido" && p.comprobantes.length > 0;
  const pasa = (p, f) => f === "activos" ? !["cotizacion", "entregado", "anulado"].includes(p.estado) : p.estado === f;
  const pedirLogo = () => api("logo");
  const chipEstado = p => h("span", { class: "chip " + ({ por_confirmar: "pausa", abonado: "ve", en_produccion: "ve" }[p.estado] || "") }, ESTADOS[p.estado]);

  async function traerPedidos(avisa) {
    try { await api("pedidos"); if (avisa) avisar("Pedidos al día"); }
    catch (e) {
      errorPedidos = e.message;
      // Servidor de una versión anterior: el resto del panel sigue funcionando.
      if (e.message === "Acción desconocida.") { errorPedidos = "Los pedidos se activarán al actualizar el servidor."; if (D && pestana === "pedidos") { pestana = "catalogo"; pintar(); } return; }
    }
    // Sin interrumpir: solo se redibuja si se están mirando los pedidos y no hay una ventana abierta.
    if (D && pestana === "pedidos" && !document.querySelector("dialog[open]")) pintar();
  }

  /* ---------- Celular y computador al día ---------- */
  // Cada equipo pregunta si algo cambió y solo entonces trae los datos.
  let preguntando = false;
  async function traerCambios(ya) {
    if (!D || preguntando || (document.hidden && !ya) || (ocupado && !ya)) return;
    preguntando = true;
    try {
      const v = await api("version");
      const cat = v.version > (D.version || 0), ped = pedidos && v.versionPedidos > versionPedidos;
      const antes = pedidos ? pedidos.length : 0;
      if (cat) await api("estado");
      if (ped) await api("pedidos");
      if (cat || ped) { pendiente = true; mostrarPendiente(); }
      if (ped && pedidos.length > antes) avisar(pedidos[0].tipo === "cotizacion" ? "Cotización nueva desde otro equipo" : "Llegó un pedido nuevo");
    } catch (e) { /* sin internet o servidor ocupado: se intenta en la próxima vuelta */ }
    preguntando = false;
  }
  /** Muestra lo nuevo sin interrumpir: espera si hay una ventana abierta o se está escribiendo. */
  function mostrarPendiente() {
    if (!pendiente || !D || ocupado || document.querySelector("dialog[open]")) return;
    const f = document.activeElement;
    if (f && app.contains(f) && f.matches("input,textarea,select")) return;
    pendiente = false;
    pintar();
  }
  setInterval(() => { mostrarPendiente(); traerCambios(); }, 15000);
  document.addEventListener("visibilitychange", () => traerCambios());
  window.addEventListener("online", () => traerCambios());

  function verPedidos() {
    if (!pedidos) return h("div", { class: "cargando" }, errorPedidos ? [h("p", {}, errorPedidos), h("br"), h("button", { onclick: () => { errorPedidos = ""; pintar(); traerPedidos(); } }, "Reintentar")] : "Cargando pedidos…");
    // Primero lo que se entrega antes; las cotizaciones y los cerrados, del más nuevo al más antiguo.
    const lista = pedidos.filter(p => pasa(p, filtro)).sort((a, b) => ["cotizacion", "entregado", "anulado"].includes(filtro) ? b.numero - a.numero : (a.fecha || "9").localeCompare(b.fecha || "9") || a.numero - b.numero);
    const revisar = pedidos.filter(porRevisar).length;
    return h("div", { class: "pagina" },
      revisar > 0 && h("p", { class: "nota" }, revisar === 1 ? "Hay 1 comprobante por revisar en tu banco." : "Hay " + revisar + " comprobantes por revisar en tu banco."),
      h("div", { class: "acciones" }, h("button", { class: "principal crece", onclick: () => editarCotizacion() }, "+ Nueva cotización"),
        h("button", { onclick: ev => hacer(ev.currentTarget, () => traerPedidos(true)) }, "Actualizar")),
      h("div", { class: "filtros", role: "group", "aria-label": "Filtrar por estado" }, Object.keys(FILTROS).map(f => h("button", { "aria-pressed": String(f === filtro), onclick: () => { filtro = f; pintar(); } }, FILTROS[f] + " (" + pedidos.filter(p => pasa(p, f)).length + ")"))),
      lista.length ? lista.map(p => h("button", { class: "pedido", onclick: () => verPedido(p.id) },
        h("span", { class: "arriba" }, h("span", {}, "N° " + p.numero + " " + p.nombre), h("span", { class: "num" }, pesos(p.total))),
        h("span", { class: "suave" }, p.fecha ? "Entrega " + dia(p.fecha) : "Sin fecha de entrega"),
        h("span", {}, chipEstado(p), porRevisar(p) && [" ", h("span", { class: "chip pausa" }, "Comprobante por revisar")])))
        : h("p", { class: "cargando" }, filtro === "activos" ? "No hay pedidos activos." : "No hay nada en este estado."));
  }

  /** Link del cliente para este pedido. En el computador de prueba no sirve para otras personas. */
  const linkCliente = p => ["localhost", "127.0.0.1"].includes(location.hostname) ? "" : new URL("../", location.href).href.split("#")[0] + "#p=" + p.id + "." + p.clave;

  function textoWhatsApp(p) {
    const cot = p.tipo === "cotizacion", l = linkCliente(p);
    const saludo = "Hola " + p.nombre + ", ";
    const cuerpo = {
      cotizacion: "te envío la cotización N° " + p.numero + ".", recibido: "este es el detalle de tu pedido N° " + p.numero + ". Para reservarlo, transfiere el abono y sube el comprobante.",
      por_confirmar: "recibimos tu pedido N° " + p.numero + ". Te confirmaremos el valor final.", abonado: "verificamos tu abono. Tu pedido N° " + p.numero + " está confirmado.",
      en_produccion: "tu pedido N° " + p.numero + " ya está en producción.", entregado: "gracias por tu compra. Tu pedido N° " + p.numero + " fue entregado.", anulado: "tu pedido N° " + p.numero + " fue anulado."
    }[p.estado];
    const detalle = ["cotizacion", "recibido"].includes(p.estado) ? ["", ...p.lineas.map(x => "- " + x.texto + ": " + montoLinea(x).toLowerCase()), "", "Total: " + pesos(p.total),
      p.abono !== null && "Abono (" + p.abonoPct + "%): " + pesos(p.abono), p.abono !== null && (p.estado === "entregado" ? "Saldo" : "Saldo pendiente") + ": " + pesos(p.saldo), cot && p.vence && "Válida hasta el " + dia(p.vence)].filter(x => x !== false && x !== null && x !== "" || x === "") : [];
    return [saludo + cuerpo, p.fecha && "Entrega: " + dia(p.fecha), ...detalle, l && "", l && "Ver aquí: " + l].filter(x => x !== false && x !== undefined && x !== null).join("\n").trim();
  }

  function verPedido(id) {
    const p = pedidos.find(x => x.id === id);
    if (!p) return;
    window.DF.precargarLogo(pedirLogo, "../logo.png");
    let dlg;
    const accion = (boton, nombre, datos, listo) => hacer(boton, async () => { await api(nombre, { id: p.id, desde: p.estado, ...datos }); dlg.close(); }, listo).then(() => { if (!dlg.open) verPedido(id); });
    // Las acciones delicadas piden un segundo toque.
    const conAviso = (texto, aviso, clase, fn) => h("button", { type: "button", class: clase, onclick: ev => {
      const b = ev.currentTarget;
      if (!b.dataset.listo) { b.dataset.listo = "1"; b.textContent = aviso; return; }
      fn(b);
    } }, texto);
    const estado = (e, texto, aviso, clase) => aviso ? conAviso(texto, aviso, clase, b => accion(b, "cambiarEstado", { estado: e }, "Estado: " + ESTADOS[e]))
      : h("button", { type: "button", class: clase, onclick: ev => accion(ev.currentTarget, "cambiarEstado", { estado: e }, "Estado: " + ESTADOS[e]) }, texto);
    const renglon = (a, b, c) => h("div", { class: "renglon " + (c || "") }, h("span", {}, a), h("span", { class: "num" }, b));
    const precios = {};
    const lineas = p.lineas.map((l, i) => {
      if (l.monto !== null) return renglon(l.texto, montoLinea(l));
      const e = precios[i] = h("input", { inputmode: "numeric", placeholder: "Valor" });
      return h("label", { class: "precio" }, h("span", {}, l.texto), e);
    });
    const caja = h("div", { class: "ver-archivo" });
    const archivo = (aid, texto) => h("button", { type: "button", onclick: ev => { const b = ev.currentTarget, t = b.textContent; b.disabled = true; b.textContent = "Abriendo…";
      api("verArchivo", { id: p.id, archivoId: aid }).then(r => {
        const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.base64), c => c.charCodeAt(0))], { type: r.mime }));
        caja.replaceChildren(r.mime === "application/pdf" ? h("a", { class: "boton", href: url, target: "_blank", rel: "noopener" }, "Abrir PDF del comprobante") : h("img", { src: url, alt: texto }));
      }).catch(e => avisar(e.message, true)).finally(() => { b.disabled = false; b.textContent = t; });
    } }, texto);

    const botones = {
      cotizacion: [h("button", { type: "button", onclick: () => { dlg.close(); editarCotizacion(p); } }, "Editar cotización"), estado("recibido", "El cliente aceptó: pasar a pedido", null, "principal")],
      por_confirmar: [h("button", { type: "button", class: "principal", onclick: ev => {
        const montos = {};
        try { for (const i in precios) { const n = leerPrecio(precios[i].value); if (n === null) throw new Error("Pon un valor a cada línea por confirmar. Puede ser 0."); montos[i] = n; } } catch (e) { avisar(e.message, true); return; }
        accion(ev.currentTarget, "ponerPrecios", { montos }, "Precio confirmado. Avísale al cliente.");
      } }, "Confirmar precio")],
      recibido: [estado("abonado", "Marcar abono verificado", "¿Ya viste el dinero en tu banco? Sí, confirmar", "principal")],
      abonado: [estado("en_produccion", "Pasar a producción", null, "principal")],
      en_produccion: [estado("entregado", "Marcar entregado", null, "principal")],
      entregado: [], anulado: [estado("recibido", "Recuperar pedido", "Sí, recuperar", "")]
    }[p.estado];
    if (p.estado === "anulado" && p.confirmar.length) botones.splice(0, 1, estado("por_confirmar", "Recuperar pedido", "Sí, recuperar", ""));
    const volver = { abonado: "recibido", en_produccion: "abonado", entregado: "en_produccion" }[p.estado];

    dlg = abrirDialogo("N° " + p.numero + " " + p.nombre, [
      h("div", {}, chipEstado(p), h("p", {}, p.fecha ? "Entrega: " + dia(p.fecha) : "Sin fecha de entrega"), h("p", { class: "suave" }, "Creado el " + diaDe(p.creado)),
        p.telefono && h("p", {}, "Teléfono: +" + p.telefono), p.direccion && h("p", {}, "Dirección: " + p.direccion), p.mensaje && h("p", { class: "nota" }, "Mensaje: " + p.mensaje)),
      h("div", {}, lineas, renglon("Total", pesos(p.total), "fuerte"), p.abono !== null && [renglon("Abono (" + p.abonoPct + "%)", pesos(p.abono)), renglon(p.estado === "entregado" ? "Saldo" : "Saldo pendiente", pesos(p.saldo))]),
      p.especial && !p.referencia && h("p", { class: "nota" }, "El cliente aún no sube la foto de referencia."),
      (p.referencia || p.comprobantes.length > 0) && h("div", { class: "pila" }, p.referencia && archivo(p.referencia, "Ver foto de referencia"), p.comprobantes.map((c, i) => archivo(c, "Ver comprobante" + (p.comprobantes.length > 1 ? " " + (i + 1) : ""))), caja),
      h("div", { class: "pila" }, botones,
        p.telefono && h("a", { class: "boton", href: "https://wa.me/" + p.telefono + "?text=" + encodeURIComponent(textoWhatsApp(p)), target: "_blank", rel: "noopener noreferrer" }, "Enviar por WhatsApp"),
        h("button", { type: "button", onclick: async ev => {
          const b = ev.currentTarget; b.disabled = true;
          try { if (await window.DF.entregarPdf(p, D.ajustes, p.confirmar.length || !D.ajustes.banco ? null : D.ajustes, pedirLogo, "../logo.png", true) === "descargado") avisar("PDF descargado"); }
          catch (e) { avisar("No se pudo crear el PDF.", true); }
          b.disabled = false;
        } }, "Compartir o descargar PDF"),
        volver && estado(volver, "Volver a " + ESTADOS[volver].toLowerCase(), "Sí, volver", ""),
        !["anulado", "entregado"].includes(p.estado) && estado("anulado", "Anular", "Sí, anular", "peligro"))
    ]);
  }

  function editarCotizacion(p) {
    const envio = p && p.lineas.find(l => l.grupo === "entrega");
    const e = (v, o) => h("input", { value: v === null || v === undefined ? "" : String(v), autocomplete: "off", ...o });
    const nombre = e(p && p.nombre, { maxlength: 120 }), telefono = e(p && p.telefono && "+" + p.telefono, { type: "tel" }), fecha = e(p && p.fecha, { type: "date" });
    const pct = e(p ? p.abonoPct : D.ajustes.abonoPct, { inputmode: "numeric" }), envioTexto = e(envio && envio.texto, { placeholder: "Ej.: Despacho a tu comuna", maxlength: 200 }), envioMonto = e(envio && pesos(envio.monto), { inputmode: "numeric", placeholder: "$" });
    const mensaje = h("textarea", { value: (p && p.mensaje) || "", maxlength: 500 });
    const items = [], lista = h("div", { class: "pila" }), total = h("p", { class: "renglon fuerte" });
    const sumar = () => { let s = 0; [...items.map(i => i.monto), envioMonto].forEach(m => { try { s += leerPrecio(m.value) || 0; } catch (x) { /* se avisa al guardar */ } }); total.replaceChildren(h("span", {}, "Total"), h("span", { class: "num" }, pesos(s))); };
    const agregar = l => {
      const i = { texto: e(l && l.texto, { maxlength: 200, "aria-label": "Detalle" }), monto: e(l && pesos(l.monto), { inputmode: "numeric", placeholder: "$", "aria-label": "Valor" }) };
      i.nodo = h("div", { class: "item-libre" }, i.texto, i.monto, h("button", { type: "button", "aria-label": "Quitar ítem", onclick: () => { items.splice(items.indexOf(i), 1); i.nodo.remove(); sumar(); } }, "✕"));
      items.push(i); lista.append(i.nodo);
    };
    (p ? p.lineas.filter(l => l.grupo !== "entrega") : [null]).forEach(agregar);
    const cuerpo = h("div", { class: "contenido", oninput: sumar }); cuerpo.className = "pila";
    cuerpo.append(h("fieldset", {}, h("legend", {}, "Ítems y valor"), lista, h("button", { type: "button", onclick: () => { agregar(); items[items.length - 1].texto.focus(); } }, "+ Agregar ítem")),
      h("fieldset", {}, h("legend", {}, "Despacho (opcional)"), h("div", { class: "item-libre" }, envioTexto, envioMonto)), total);
    sumar();
    abrirDialogo(p ? "Editar cotización N° " + p.numero : "Nueva cotización", [
      campo("Nombre del cliente", nombre), campo("WhatsApp (opcional)", telefono, "Para poder enviársela. Celular chileno."), campo("Fecha de entrega (opcional)", fecha),
      cuerpo, campo("Abono (% del total)", pct), campo("Mensaje o nota (opcional)", mensaje)
    ], async () => {
      const lineas = items.filter(i => i.texto.value.trim() || i.monto.value.trim()).map(i => {
        const monto = leerPrecio(i.monto.value);
        if (!i.texto.value.trim() || monto === null) throw new Error("Cada ítem necesita detalle y valor.");
        return { grupo: "libre", texto: i.texto.value, monto };
      });
      const m = leerPrecio(envioMonto.value);
      if (m !== null || envioTexto.value.trim()) { if (m === null) throw new Error("Pon el valor del despacho, o borra su texto."); lineas.push({ grupo: "entrega", texto: envioTexto.value.trim() || "Despacho", monto: m }); }
      const r = await api("guardarCotizacion", { cotizacion: { id: p && p.id, antes: p && p.lineas, nombre: nombre.value, telefono: telefono.value, fecha: fecha.value, abonoPct: pct.value, mensaje: mensaje.value, lineas } });
      filtro = "cotizacion";
      setTimeout(() => verPedido(r.id), 50);
    });
  }

  /* ---------- Ajustes ---------- */
  function verAjustes() {
    const a = D.ajustes;
    const falta = [["whatsapp", "WhatsApp"], ["banco", "banco"], ["numeroCuenta", "número de cuenta"], ["titular", "titular"], ["rut", "RUT"], ["abonoPct", "% de abono"], ["diasMinimos", "días de anticipación"], ["vigenciaDias", "vigencia"]].filter(x => a[x[0]] === "").map(x => x[1]);
    const c = (clave, texto, extra, ayuda) => ({ clave, texto, extra, ayuda });
    const entero = { inputmode: "numeric" };
    return h("div", { class: "pagina" },
      falta.length > 0 && h("p", { class: "nota" }, "Falta completar: " + falta.join(", ") + "."),
      formulario("Negocio y contacto", a.negocioNombre, [c("negocioNombre", "Nombre"), c("negocioBajada", "Bajada"), c("negocioUbicacion", "Ubicación"),
        c("whatsapp", "WhatsApp que recibe los pedidos", { type: "tel" }, "Celular chileno, por ejemplo +56 9 y ocho números."), c("instagram", "Usuario de Instagram", { autocapitalize: "none" }),
        c("seccionDulces", "Nombre de la sección de cuchuflí, galletas y alfajores", {}, "Así la ve el cliente en el menú.")], "logoFotoId"),
      formulario("Página de inicio", a.inicioTexto || a.nosotros || a.horarios ? "Con tus textos" : "Con textos automáticos", [
        c("inicioTitulo", "Título", { maxlength: 120 }, "Vacío: se arma con la bajada y la ubicación."),
        c("inicioTexto", "Frase de presentación", "largo", "Vacío: nombra tus categorías."),
        c("inicioProducto", "Foto principal", { opciones: { "": "La primera de la lista", ...Object.fromEntries(D.productos.filter(p => p.fotoUrl && !p.motivoOculto).map(p => [p.id, p.nombre])) } }, "Elige la foto de uno de tus productos."),
        c("nosotros", "Quiénes somos", "largo", "Sale al comienzo de «Lo que hemos hecho». Vacío: no se muestra."),
        c("horarios", "Horarios", "largo", "Vacío: no se muestra.")]),
      formulario("Datos bancarios y abono", a.banco || "Sin completar", [c("banco", "Banco"), c("tipoCuenta", "Tipo de cuenta"), c("numeroCuenta", "Número de cuenta", entero), c("rut", "RUT"), c("titular", "Titular"), c("correo", "Correo", { type: "email" }), c("abonoPct", "Abono (% del total)", entero)]),
      seccion("Zonas de despacho", "zonas", "Agregar zona", [{ items: D.zonas, nuevo: {} }]),
      formulario("Armado de torta", "El cliente elige " + (a.maxSabores || 1) + (a.maxSabores > 1 ? " sabores" : " sabor"), [c("maxSabores", "Sabores de la casa que puede elegir por torta", entero, "Vacío: uno."),
        c("ingredientesIncluidos", "Mezcla propia: ingredientes incluidos en el precio", entero, "Vacío: dos."),
        c("maxIngredientes", "Mezcla propia: máximo de ingredientes en total", entero, "Vacío: dos más que los incluidos."),
        c("mezclaSiempre", "Mezcla propia: lo que siempre va incluido", {}, "No cuenta como ingrediente. Por ejemplo: Crema.")]),
      formulario("Fechas de entrega", a.diasMinimos === "" ? "Sin completar" : a.diasMinimos + " días de anticipación", [c("diasMinimos", "Días mínimos de anticipación", entero), c("maxPedidosDia", "Máximo de pedidos por día (opcional)", entero, "Vacío: sin límite."), c("fechasBloqueadas", "", "fechas")]),
      formulario("Cotización y temporada", a.vigenciaDias === "" ? "Sin completar" : "Vigencia de " + a.vigenciaDias + " días", [c("vigenciaDias", "Vigencia de la cotización (días)", entero), c("condiciones", "Condiciones", "largo"), c("temporadaNombre", "Nombre de la temporada", {}, "Título que verá el cliente cuando esté encendida.")]));
  }

  function formulario(titulo, detalle, campos, claveFoto) {
    if (borradores.has(titulo)) return borradores.get(titulo);
    const lee = {}, a = D.ajustes;
    const foto = claveFoto && selectorFoto(a[claveFoto], D.logoUrl, "Logo");
    const partes = campos.map(c => {
      if (c.extra === "fechas") { const f = selectorFechas(a[c.clave]); lee[c.clave] = f.leer; return f.nodo; }
      const e = c.extra && c.extra.opciones ? elegir(c.extra.opciones, a[c.clave]) : h(c.extra === "largo" ? "textarea" : "input", { value: String(a[c.clave]), autocomplete: "off", ...(typeof c.extra === "object" ? c.extra : {}) });
      lee[c.clave] = () => e.value;
      return campo(c.texto, e, c.ayuda);
    });
    const boton = h("button", { class: "principal" }, "Guardar");
    const nodo = plegable(titulo, detalle, h("form", { class: "cuerpo", novalidate: "", oninput: () => borradores.set(titulo, nodo), onsubmit: ev => {
      ev.preventDefault();
      hacer(boton, async () => {
        const valores = {};
        for (const k in lee) valores[k] = lee[k]();
        if (foto) valores[claveFoto] = await foto.subir();
        const antes = {};
        for (const k in valores) antes[k] = a[k];
        try { await api("guardarAjustes", { valores, antes }); }
        catch (e) {
          if (e.codigo !== "CHOQUE") throw e;
          borradores.delete(titulo); pendiente = true; // se muestra lo que guardó el otro equipo
          throw new Error("Esto cambió en otro equipo. Te mostramos lo último: revisa y guarda de nuevo.");
        }
        borradores.delete(titulo);
      }, "Guardado");
    } }, foto && foto.nodo, partes, boton));
    return nodo;
  }

  function selectorFechas(texto) {
    let fechas = texto ? texto.split(",") : [];
    const lista = h("div", { class: "fechas" }), entrada = h("input", { type: "date" });
    const cambio = () => lista.dispatchEvent(new Event("input", { bubbles: true }));
    const bonita = f => f.split("-").reverse().join("/");
    const ver = () => lista.replaceChildren(...fechas.map(f => h("button", { type: "button", "aria-label": "Quitar " + bonita(f), onclick: () => { fechas = fechas.filter(x => x !== f); ver(); cambio(); } }, bonita(f) + " ✕")));
    ver();
    return {
      nodo: h("fieldset", {}, h("legend", {}, "Fechas sin entregas"), lista,
        h("div", { class: "agregar" }, campo("Fecha", entrada), h("button", { type: "button", onclick: () => { if (entrada.value && !fechas.includes(entrada.value)) { fechas = [...fechas, entrada.value].sort(); ver(); cambio(); } entrada.value = ""; } }, "Agregar"))),
      leer: () => fechas.join(",")
    };
  }

  /* ---------- Inicio ---------- */
  async function iniciar() {
    if (!window.DELICIAS_API) { app.replaceChildren(h("p", { class: "cargando" }, "Falta conectar el servidor: pega la dirección de Apps Script en config.js.")); return; }
    if (!sesion.leer()) { verEntrada(); return; }
    try { await api("estado"); pintar(); traerPedidos(); }
    catch (e) {
      if (!sesion.leer()) return; // ya se mostró la entrada
      app.replaceChildren(h("div", { class: "cargando" }, h("p", {}, e.message), h("br"), h("button", { onclick: iniciar }, "Reintentar")));
    }
  }
  iniciar();
  window.DF.vigilarVersion("../", () => !ocupado && !borradores.size && !document.querySelector("dialog[open]")
    && !document.activeElement.matches("input:not([type=checkbox]),textarea,select"));
})();
