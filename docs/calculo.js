/* CALCULO: este bloque es idéntico en docs/calculo.js y apps-script/Code.gs (lo revisa dev/pruebas.js).
   El cliente lo usa para el total en vivo; el servidor lo repite con los precios guardados y manda. */
function calcularPedido(cat, pedido, hoy) {
  var lineas = [], confirmar = [], errores = [], total = 0;
  var p = pedido && typeof pedido === 'object' ? pedido : {};
  function lista(x) { return Array.isArray(x) ? x.slice(0, 200) : []; }
  function buscar(items, id) { return items.filter(function (i) { return i.id === id; })[0]; }
  function precio(item, v) { return Object.prototype.hasOwnProperty.call(item.precios, v) ? item.precios[v] : null; }
  function error(campo, texto) { errores.push({ campo: campo, texto: texto }); }
  function linea(grupo, texto, monto) { lineas.push({ grupo: grupo, texto: texto, monto: monto }); total += monto || 0; }
  function sirve(item, campo) {
    if (!item) { error(campo, 'Algo que elegiste ya no se ofrece. Revisa tu pedido.'); return false; }
    if (item.noDisponible) { error(campo, item.nombre + ' no está disponible por ahora.'); return false; }
    return true;
  }

  // Torta
  var t = p.torta && typeof p.torta === 'object' ? p.torta : {}, elegidas = lista(t.opciones);
  if (t.moldeId || t.tipoId || t.disenoId || elegidas.length) {
    var molde = buscar(cat.moldes, t.moldeId), tipo = buscar(cat.tipos, t.tipoId);
    if (!t.moldeId) error('molde', 'Elige el tamaño de la torta.');
    else if (sirve(molde, 'molde')) {
      if (!t.tipoId) error('tipo', 'Elige el tipo de torta.');
      else if (sirve(tipo, 'tipo')) {
        if (precio(tipo, molde.id) === null) error('tipo', tipo.nombre + ' no se ofrece en ese tamaño.');
        else linea('torta', 'Torta ' + tipo.nombre + ', ' + molde.nombre + (molde.personas ? ' (' + molde.personas + ' personas)' : ''), precio(tipo, molde.id));
      }
      var cuenta = { sabor: 0, relleno: 0, extra: 0 }, vistas = {};
      var nombres = { sabor: 'Sabor', relleno: 'Relleno', extra: 'Extra' };
      elegidas.forEach(function (id) {
        if (vistas['_' + id]) return;
        vistas['_' + id] = true;
        var o = buscar(cat.opciones, id);
        if (!sirve(o, 'opciones')) return;
        if (precio(o, molde.id) === null) { error(o.grupo, o.nombre + ' no se ofrece en ese tamaño.'); return; }
        if (tipo && !ofreceEn(o, tipo.id)) { error(o.grupo, o.nombre + ' no se ofrece en ' + tipo.nombre + '.'); return; }
        cuenta[o.grupo]++;
        linea('torta', nombres[o.grupo] + ' ' + o.nombre, precio(o, molde.id));
      });
      // Van incluidos en el precio de la torta: sin un máximo configurado, se elige uno.
      [['sabor', cat.ajustes.maxSabores || 1, 'sabores'], ['relleno', cat.ajustes.maxRellenos || 1, 'rellenos']].forEach(function (m) {
        if (cuenta[m[0]] > m[1]) error(m[0], 'Puedes elegir hasta ' + m[1] + ' ' + (m[1] === 1 ? m[0] : m[2]) + '.');
      });
      if (!cuenta.sabor && cat.opciones.some(function (o) { return o.grupo === 'sabor' && !o.noDisponible && precio(o, molde.id) !== null && (!tipo || ofreceEn(o, tipo.id)); })) {
        error('sabor', 'Elige el sabor de la torta.');
      }
      if (t.disenoId === 'especial') {
        if (cat.ajustes.disenoEspecialActivo) {
          linea('torta', 'Diseño especial', null);
          confirmar.push('el diseño especial');
        } else error('diseno', 'El diseño especial no está disponible por ahora.');
      } else if (t.disenoId) {
        var d = buscar(cat.disenos, t.disenoId);
        if (sirve(d, 'diseno')) {
          var pd = precio(d, d.modoPrecio === 'molde' ? molde.id : 'unico');
          if (pd === null) error('diseno', d.nombre + ' no se ofrece en ese tamaño.');
          else linea('torta', 'Diseño ' + d.nombre, pd);
        }
      }
    }
  }

  // Caja y productos
  function cantidad(n, campo) {
    if (typeof n === 'number' && n % 1 === 0 && n >= 1 && n <= 99) return true;
    error(campo, 'Revisa las cantidades: deben ir de 1 a 99.');
    return false;
  }
  var medidas = { unidad: 'unidad', docena: 'docena', ciento: 'ciento' };
  lista(p.caja).forEach(function (c) {
    var i = c && buscar(cat.caja, c.id);
    if (!sirve(i, 'caja') || !cantidad(c.cantidad, 'caja')) return;
    var v = precio(i, c.variante);
    if (v === null) { error('caja', i.nombre + ' cambió su forma de venta. Elige de nuevo.'); return; }
    linea('caja', i.nombre + ', ' + medidas[c.variante] + ' x ' + c.cantidad, v * c.cantidad);
  });
  lista(p.productos).forEach(function (c) {
    var i = c && buscar(cat.productos, c.id);
    if (!sirve(i, 'productos') || !cantidad(c.cantidad, 'productos')) return;
    linea('productos', i.nombre + ' x ' + c.cantidad, precio(i, 'unico') * c.cantidad);
  });
  if (!lineas.length && !errores.length) error('pedido', 'Tu pedido está vacío.');

  // Entrega
  var e = p.entrega && typeof p.entrega === 'object' ? p.entrega : {};
  if (e.modo === 'despacho') {
    var comuna = String(e.comuna || '').trim().slice(0, 60);
    var zona = cat.zonas.filter(function (z) { return z.comunas.indexOf(comuna) >= 0; })[0];
    if (!comuna) error('comuna', 'Elige la comuna de despacho.');
    else if (zona) linea('entrega', 'Despacho a ' + comuna, precio(zona, 'valor'));
    else { linea('entrega', 'Despacho a ' + comuna, null); confirmar.push('el valor del despacho'); }
  } else linea('entrega', 'Retiro en ' + (cat.ajustes.negocioUbicacion || 'la tienda'), 0);

  // Fecha
  var f = String(p.fecha || ''), minima = fechaMinima(cat, hoy);
  if (!f) error('fecha', 'Elige la fecha de entrega.');
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || isNaN(new Date(f + 'T12:00:00Z').getTime())) error('fecha', 'La fecha no es válida.');
  else if (f < minima) error('fecha', 'La fecha más próxima es el ' + minima.split('-').reverse().join('/') + '.');
  else if (String(cat.ajustes.fechasBloqueadas).split(',').indexOf(f) >= 0) error('fecha', 'Ese día no hay entregas. Elige otra fecha.');
  else if ((cat.fechasLlenas || []).indexOf(f) >= 0) error('fecha', 'Ese día ya no quedan cupos. Elige otra fecha.');

  var pct = cat.ajustes.abonoPct, abono = confirmar.length || !pct ? null : Math.round(total * pct / 100);
  return { lineas: lineas, total: total, confirmar: confirmar, errores: errores,
    abono: abono, saldo: abono === null ? null : total - abono };
}
/** Un sabor sin tortas marcadas se ofrece en todas. */
function ofreceEn(opcion, tipoId) {
  return !opcion.tipos || !opcion.tipos.length || opcion.tipos.indexOf(tipoId) >= 0;
}
function fechaMinima(cat, hoy) {
  return new Date(new Date(hoy + 'T12:00:00Z').getTime() + (cat.ajustes.diasMinimos || 0) * 86400000).toISOString().slice(0, 10);
}
/* FIN CALCULO */
