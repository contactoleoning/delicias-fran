/**
 * Delicias Fran: servidor de la app de pedidos y cotización.
 * Administrador, catálogo, precios, fotos, ajustes, pedidos, comprobantes y cotizaciones.
 *
 * Este código va dentro de una hoja de cálculo de Google (Extensiones > Apps Script).
 * Sin sesión solo se puede leer el catálogo publicado, crear un pedido y ver o completar
 * un pedido propio con su clave secreta (la que viene en el link del pedido).
 * Todo lo demás exige una sesión de administrador.
 */

/* ---------- Estructura de datos ---------- */

// variantes: qué precios admite cada ítem.
//   'caja' = según el producto (ver VARIANTES_CAJA)
//   null = no lleva precio · 'moldes' = uno por molde · 'diseno' = único o por molde · lista = fijos
// cero: si acepta precio $0 (por ejemplo, un sabor incluido sin costo).
var ENTIDADES = {
  categorias: { hoja: 'Categorias', campos: {}, variantes: null },
  productos: {
    hoja: 'Productos',
    campos: { categoriaId: 'categoria', descripcion: 'texto', fotoId: 'foto', temporada: 'si' },
    variantes: ['unico'], cero: false
  },
  tipos: { hoja: 'TiposTorta', campos: { descripcion: 'texto', fotoId: 'foto' }, variantes: 'moldes', cero: false },
  moldes: { hoja: 'Moldes', campos: { personas: 'corto' }, variantes: ['adicional'], cero: true },
  opciones: {
    hoja: 'SaboresRellenosExtras',
    campos: { grupo: ['sabor', 'ingrediente', 'extra'], tipos: 'tipos', familia: ['', 'clasico', 'fruta', 'crema', 'mermelada'] }, // tipos: tortas en que se ofrece; vacío = todas
    variantes: 'moldes', cero: true
  },
  caja: {
    hoja: 'ProductosCaja',
    campos: { tipo: ['galleta', 'alfajor', 'cuchufli', 'caja_cuchufli'], descripcion: 'texto', fotoId: 'foto', temporada: 'si' },
    variantes: 'caja', cero: false
  },
  disenos: {
    hoja: 'Disenos',
    campos: { nivel: ['basico', 'medio', 'premium'], fotoId: 'foto', modoPrecio: ['unico', 'molde'], temporada: 'si' },
    variantes: 'diseno', cero: true
  },
  zonas: { hoja: 'Zonas', campos: { comunas: 'lista' }, variantes: ['valor'], cero: true }
};
// El cuchuflí se vende por unidad o en bolsita de 3 del mismo sabor.
var VARIANTES_CAJA = { cuchufli: ['unidad', 'pack3'], galleta: ['unidad', 'docena', 'ciento'], alfajor: ['unidad', 'docena', 'ciento'], caja_cuchufli: ['caja'] };
var CAMPOS_BASE = ['id', 'nombre', 'orden', 'oculto', 'noDisponible'];
var COLUMNAS_PRECIOS = ['itemId', 'variante', 'precio', 'actualizado', 'entidad'];
var PRECIO_MAXIMO = 10000000;

var AJUSTES = {
  negocioNombre: { tipo: 'corto', inicial: 'Delicias Fran' },
  negocioBajada: { tipo: 'corto', inicial: 'Pastelería y Repostería' },
  negocioUbicacion: { tipo: 'corto', inicial: 'Peñalolén, Santiago' },
  instagram: { tipo: 'instagram', inicial: 'delicias.fran83' },
  whatsapp: { tipo: 'whatsapp', inicial: '' },
  logoFotoId: { tipo: 'foto', inicial: '' },
  seccionDulces: { tipo: 'corto', inicial: 'Cuchuflí y dulces' },
  // Página de inicio. Lo que queda vacío no se muestra o usa un texto armado con los demás datos.
  inicioTitulo: { tipo: 'corto', inicial: '' },
  inicioTexto: { tipo: 'texto', inicial: '' },
  inicioProducto: { tipo: 'corto', inicial: '' },
  nosotros: { tipo: 'texto', inicial: '' },
  horarios: { tipo: 'texto', inicial: '' },
  temporadaActiva: { tipo: 'si', inicial: false },
  temporadaNombre: { tipo: 'corto', inicial: '' },
  disenoEspecialActivo: { tipo: 'si', inicial: false },
  banco: { tipo: 'corto', inicial: '' },
  tipoCuenta: { tipo: 'corto', inicial: '' },
  numeroCuenta: { tipo: 'corto', inicial: '' },
  rut: { tipo: 'corto', inicial: '' },
  titular: { tipo: 'corto', inicial: '' },
  correo: { tipo: 'correo', inicial: '' },
  maxSabores: { tipo: 'numero', min: 1, max: 20, inicial: '' },
  ingredientesIncluidos: { tipo: 'numero', min: 1, max: 10, inicial: 2 },
  maxIngredientes: { tipo: 'numero', min: 1, max: 20, inicial: '' },
  mezclaSiempre: { tipo: 'corto', inicial: 'Crema' },
  abonoPct: { tipo: 'numero', min: 1, max: 100, inicial: '' },
  diasMinimos: { tipo: 'numero', min: 0, max: 365, inicial: '' },
  maxPedidosDia: { tipo: 'numero', min: 1, max: 1000, inicial: '' },
  fechasBloqueadas: { tipo: 'fechas', inicial: '' },
  vigenciaDias: { tipo: 'numero', min: 1, max: 365, inicial: '' },
  condiciones: { tipo: 'texto', inicial: '' }
};
// Lo único de Ajustes que puede ver un visitante. Los datos bancarios no van aquí.
var AJUSTES_PUBLICOS = ['negocioNombre', 'negocioBajada', 'negocioUbicacion', 'instagram', 'whatsapp', 'seccionDulces',
  'inicioTitulo', 'inicioTexto', 'inicioProducto', 'nosotros', 'horarios',
  'temporadaActiva', 'temporadaNombre', 'disenoEspecialActivo', 'maxSabores', 'ingredientesIncluidos', 'maxIngredientes', 'mezclaSiempre', 'abonoPct', 'diasMinimos', 'fechasBloqueadas', 'condiciones'];

// Propuesta inicial, ordenada por cercanía a Peñalolén. Se edita desde el administrador.
var ZONAS_INICIALES = [
  ['Peñalolén', 'La Reina', 'Macul', 'Ñuñoa', 'La Florida'],
  ['Las Condes', 'Vitacura', 'Providencia', 'Santiago', 'San Joaquín', 'San Miguel', 'La Granja'],
  ['Lo Barnechea', 'Recoleta', 'Independencia', 'Huechuraba', 'Conchalí', 'Estación Central',
    'Pedro Aguirre Cerda', 'La Cisterna', 'San Ramón', 'El Bosque', 'La Pintana', 'Puente Alto'],
  ['Quinta Normal', 'Cerrillos', 'Lo Espejo', 'San Bernardo', 'Maipú', 'Pudahuel', 'Lo Prado',
    'Cerro Navia', 'Renca', 'Quilicura']
];

var HORAS_SESION = 12;
var DIAS_RECORDAR = 30; // si se marca "Mantener la sesión en este equipo"
var INTENTOS_MAXIMOS = 8;
var MINUTOS_BLOQUEO = 15;
var VUELTAS_CLAVE = 1000;
var LLAVE_CATALOGO = 'catalogo3'; // se cambia cuando cambia lo que se publica
var SEGUNDOS_CATALOGO = 21600; // 6 horas, el máximo; se renueva con cada cambio
var CARPETA_FOTOS = 'Delicias Fran - Fotos (públicas)';

/* ---------- Menú de la hoja ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Delicias Fran')
    .addItem('1. Preparar hojas', 'prepararHojas')
    .addItem('2. Crear o cambiar usuario y clave', 'crearAdministrador')
    .addToUi();
}

/** Si alguien edita la hoja a mano, el cliente también debe ver el cambio. */
function onEdit() {
  CacheService.getScriptCache().remove(LLAVE_CATALOGO);
  subirVersion_('CATALOGO');
}

/** Crea lo que falte. Se puede repetir: no borra ni reemplaza datos. */
function prepararHojas() {
  conBloqueo_(function () {
    var vacias = {};
    Object.keys(ENTIDADES).forEach(function (e) {
      vacias[e] = crearHoja_(ENTIDADES[e].hoja, columnas_(e));
    });
    crearHoja_('Precios', COLUMNAS_PRECIOS);
    crearHoja_('Pedidos', COL_PEDIDOS);
    if (crearHoja_('Ajustes', ['clave', 'valor'])) {
      escribirTabla_('Ajustes', ['clave', 'valor'], Object.keys(AJUSTES).map(function (k) {
        return { clave: k, valor: AJUSTES[k].inicial };
      }));
    }
    if (vacias.categorias) {
      sembrar_('categorias', ['Tortas', 'Cuchuflí', 'Alfajores', 'Galletas', 'Cajas de regalo']);
    }
    if (vacias.tipos) sembrar_('tipos', ['Bizcocho', 'Mil hojas', 'Hojarasca', 'Merengue']);
    if (vacias.zonas) {
      sembrar_('zonas', ['Zona 1', 'Zona 2', 'Zona 3', 'Zona 4'], function (item, i) {
        item.comunas = ZONAS_INICIALES[i];
      });
    }
    carpetaFotos_();
    CacheService.getScriptCache().remove(LLAVE_CATALOGO);
  });
  SpreadsheetApp.getActiveSpreadsheet().toast('Hojas listas.', 'Delicias Fran');
}

function crearAdministrador() {
  var ui = SpreadsheetApp.getUi();
  var r1 = ui.prompt('Usuario administrador', 'Escribe el nombre de usuario:', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  var r2 = ui.prompt('Clave', 'Mínimo 10 caracteres. No uses una clave de otro servicio:', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  try {
    guardarCredenciales_(r1.getResponseText(), r2.getResponseText());
    ui.alert('Listo. Ya puedes entrar al administrador.');
  } catch (e) {
    ui.alert(e.message);
  }
}

function guardarCredenciales_(usuario, clave) {
  usuario = normalizarUsuario_(usuario);
  clave = String(clave || '');
  if (!usuario) fallar_('Escribe un usuario.');
  if (clave.length < 10) fallar_('La clave debe tener al menos 10 caracteres.');
  var sal = Utilities.getUuid() + Utilities.getUuid();
  var p = PropertiesService.getScriptProperties();
  p.setProperty('ADMIN', JSON.stringify({ usuario: usuario, sal: sal, hash: hashClave_(clave, sal) }));
  p.deleteProperty('SESIONES'); // cambiar la clave cierra las sesiones abiertas
}

function sembrar_(entidad, nombres, completar) {
  escribirTabla_(ENTIDADES[entidad].hoja, columnas_(entidad), nombres.map(function (n, i) {
    var item = { id: nuevoId_(), nombre: n, orden: i + 1, oculto: false, noDisponible: false };
    if (completar) completar(item, i);
    return item;
  }));
}

/* ---------- Entradas web ---------- */

/** Link del cliente: solo lectura del catálogo publicado. */
function doGet() {
  return responder_(function () { return { catalogo: catalogoVigente_() }; });
}

function doPost(e) {
  return responder_(function () {
    var d;
    try { d = JSON.parse(e.postData.contents); } catch (x) { fallar_('Solicitud no válida.'); }
    if (!d || typeof d !== 'object') fallar_('Solicitud no válida.');
    if (d.accion === 'entrar') return entrar_(d);
    if (d.accion === 'crearPedido') return crearPedido_(d);
    if (d.accion === 'verPedido') return { pedido: vistaCliente_(pedidoDelCliente_(d)) };
    if (d.accion === 'subirArchivo') return subirArchivoCliente_(d);
    if (d.accion === 'logo') return logo_();

    exigirSesion_(d.token);
    switch (d.accion) {
      case 'version': return { version: version_('CATALOGO'), versionPedidos: version_('PEDIDOS') };
      case 'estado': return estadoAdmin_();
      case 'salir': cerrarSesion_(d.token); return {};
      case 'subirFoto': return subirFoto_(d);
      case 'pedidos': return listaPedidos_();
      case 'cambiarEstado': return cambiarEstado_(d);
      case 'ponerPrecios': return ponerPrecios_(d);
      case 'guardarCotizacion': return guardarCotizacion_(d);
      case 'verArchivo': return verArchivo_(d);
      case 'guardar': return cambiar_(function () { return guardar_(d); });
      case 'marcar': return cambiar_(function () { marcar_(d); });
      case 'ordenar': return cambiar_(function () { ordenar_(d); });
      case 'eliminar': return cambiar_(function () { eliminar_(d); });
      case 'guardarAjustes': return cambiar_(function () { guardarAjustes_(d); });
    }
    fallar_('Acción desconocida.');
  });
}

function responder_(fn) {
  var salida;
  TABLAS = {};
  try {
    salida = fn();
    salida.ok = true;
  } catch (e) {
    if (e.paraUsuario) {
      salida = { ok: false, error: e.message, codigo: e.codigo || '' };
    } else {
      console.error(e && e.stack || e);
      salida = { ok: false, error: 'Ocurrió un error en el servidor. Intenta de nuevo.', codigo: 'INTERNO' };
    }
  }
  return ContentService.createTextOutput(JSON.stringify(salida)).setMimeType(ContentService.MimeType.JSON);
}

function cambiar_(fn) {
  return conBloqueo_(function () {
    CacheService.getScriptCache().remove(LLAVE_CATALOGO);
    var id = fn();
    subirVersion_('CATALOGO');
    var t = leerTodo_();
    guardarCatalogo_(catalogoPublico_(t));
    var r = estadoAdmin_(t);
    if (id) r.id = id;
    return r;
  });
}

/* Versiones: cada equipo pregunta si algo cambió y solo entonces vuelve a traer los datos. */
function version_(cual) {
  return Number(PropertiesService.getScriptProperties().getProperty('VERSION_' + cual) || 0);
}
function subirVersion_(cual) {
  PropertiesService.getScriptProperties().setProperty('VERSION_' + cual, String(Math.max(version_(cual) + 1, Date.now())));
}

/** Huella de un dato. Si no coincide con la que tenía la pantalla, otro equipo lo cambió antes. */
function huella_(x) {
  var t = JSON.stringify(x), h = 5381;
  for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36) + t.length;
}
function huellaItem_(ent, i, precios) {
  if (incluido_(i)) precios = {};
  return huella_([i.nombre, i.oculto, i.noDisponible]
    .concat(Object.keys(ENTIDADES[ent].campos).map(function (c) { return i[c]; }))
    .concat(Object.keys(precios).sort().map(function (v) { return v + '=' + precios[v]; })));
}
function chocar_() {
  fallar_('Esto cambió en otro equipo mientras lo editabas. Cierra esta ventana y ábrela de nuevo para ver lo último.', 'CHOQUE');
}

/** Catálogo publicado. Se guarda listo para responder rápido y se renueva con cada cambio del administrador. */
function catalogoVigente_() {
  var listo = CacheService.getScriptCache().get(LLAVE_CATALOGO);
  if (listo) return JSON.parse(listo);
  // Con candado, para no guardar una versión vieja encima de un cambio recién hecho.
  return conBloqueo_(function () {
    var c = catalogoPublico_(leerTodo_());
    guardarCatalogo_(c);
    return c;
  });
}

function guardarCatalogo_(c) {
  try { CacheService.getScriptCache().put(LLAVE_CATALOGO, JSON.stringify(c), SEGUNDOS_CATALOGO); }
  catch (e) { console.warn('Catálogo muy grande para la memoria rápida: ' + e); }
}

function hoy_() { return Utilities.formatDate(new Date(), 'America/Santiago', 'yyyy-MM-dd'); }

/* ---------- Sesión ---------- */

function entrar_(d) {
  var usuario = normalizarUsuario_(d.usuario);
  var clave = String(d.clave || '');
  if (!usuario || !clave) fallar_('Ingresa tu usuario y clave.');
  if (usuario.length > 100 || clave.length > 200) fallar_('Usuario o clave incorrectos.');
  return conBloqueo_(function () {
    var cache = CacheService.getScriptCache();
    var llave = 'intentos_' + sha_(usuario);
    var intentos = Number(cache.get(llave) || 0);
    if (intentos >= INTENTOS_MAXIMOS) {
      fallar_('Demasiados intentos. Espera ' + MINUTOS_BLOQUEO + ' minutos.');
    }
    var p = PropertiesService.getScriptProperties();
    var admin = JSON.parse(p.getProperty('ADMIN') || 'null');
    if (!admin) fallar_('Falta crear el usuario y la clave desde el menú de la hoja.');
    var hash = hashClave_(clave, admin.sal);
    if (!iguales_(hash, admin.hash) || usuario !== admin.usuario) {
      cache.put(llave, String(intentos + 1), MINUTOS_BLOQUEO * 60);
      fallar_('Usuario o clave incorrectos.');
    }
    cache.remove(llave);
    var token = Utilities.getUuid() + Utilities.getUuid();
    var sesiones = sesionesVigentes_();
    sesiones[sha_(token)] = Date.now() + (d.recordar === true ? DIAS_RECORDAR * 24 : HORAS_SESION) * 3600000;
    p.setProperty('SESIONES', JSON.stringify(sesiones));
    var r = estadoAdmin_();
    r.token = token;
    return r;
  });
}

function sesionesVigentes_() {
  var todas = JSON.parse(PropertiesService.getScriptProperties().getProperty('SESIONES') || '{}');
  var ahora = Date.now(), r = {};
  Object.keys(todas).sort(function (a, b) { return todas[b] - todas[a]; }).slice(0, 20)
    .forEach(function (k) { if (todas[k] > ahora) r[k] = todas[k]; });
  return r;
}

function exigirSesion_(token) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 100 ||
      !Object.prototype.hasOwnProperty.call(sesionesVigentes_(), sha_(token))) {
    fallar_('Tu sesión terminó. Vuelve a ingresar.', 'SESION');
  }
}

function cerrarSesion_(token) {
  conBloqueo_(function () {
    var s = sesionesVigentes_();
    delete s[sha_(token)];
    PropertiesService.getScriptProperties().setProperty('SESIONES', JSON.stringify(s));
  });
}

function normalizarUsuario_(u) { return String(u || '').trim().toLowerCase(); }

function hashClave_(clave, sal) {
  var h = sal;
  for (var i = 0; i < VUELTAS_CLAVE; i++) {
    h = Utilities.base64Encode(Utilities.computeHmacSha256Signature(h + sal, clave, Utilities.Charset.UTF_8));
  }
  return h;
}

function sha_(t) {
  return Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8));
}

function iguales_(a, b) {
  if (a.length !== b.length) return false;
  var dif = 0;
  for (var i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

/* ---------- Lectura ---------- */

function leerTodo_() {
  var t = { ajustes: leerAjustes_() };
  var precios = {};
  leerTabla_('Precios').forEach(function (f) {
    if (f.precio === '' || isNaN(Number(f.precio))) return;
    var id = String(f.itemId);
    (precios[id] = precios[id] || {})[String(f.variante)] = {
      valor: Number(f.precio), actualizado: fechaTexto_(f.actualizado)
    };
  });
  Object.keys(ENTIDADES).forEach(function (e) {
    t[e] = leerItems_(e);
    if (ENTIDADES[e].variantes) t[e].forEach(function (i) { i.precios = precios[i.id] || {}; });
  });
  // Sabores e ingredientes no llevan valor propio: se ofrecen en todos los moldes, incluidos en el precio de la torta.
  t.opciones.filter(incluido_).forEach(function (o) {
    o.precios = {};
    t.moldes.forEach(function (m) { o.precios[m.id] = { valor: 0, actualizado: '' }; });
  });
  return t;
}

function incluido_(i) { return i.grupo === 'sabor' || i.grupo === 'ingrediente'; }

function leerItems_(entidad) {
  var campos = ENTIDADES[entidad].campos;
  return leerTabla_(ENTIDADES[entidad].hoja).filter(function (f) { return f.id !== ''; }).map(function (f) {
    var i = {
      id: String(f.id), nombre: String(f.nombre), orden: Number(f.orden) || 0,
      oculto: esSi_(f.oculto), noDisponible: esSi_(f.noDisponible)
    };
    Object.keys(campos).forEach(function (c) {
      var v = f[c] === undefined ? '' : f[c]; // columna agregada en una versión más nueva
      if (campos[c] === 'si') i[c] = esSi_(v);
      else if (campos[c] === 'lista' || campos[c] === 'tipos') i[c] = String(v).split(',').map(recortar_).filter(String);
      else i[c] = String(v);
    });
    // Los rellenos ya no existen: los que se habían creado pasan a extras, ocultos hasta que tengan precio.
    if (i.grupo === 'relleno') { i.grupo = 'extra'; i.tipos = []; }
    return i;
  }).sort(function (a, b) { return a.orden - b.orden; });
}

function leerAjustes_() {
  var filas = {}, r = {};
  leerTabla_('Ajustes').forEach(function (f) { filas[f.clave] = f.valor; });
  Object.keys(AJUSTES).forEach(function (k) {
    var v = filas[k] === undefined ? AJUSTES[k].inicial : filas[k];
    if (AJUSTES[k].tipo === 'si') r[k] = esSi_(v);
    else if (AJUSTES[k].tipo === 'numero') r[k] = v === '' ? '' : Number(v);
    else r[k] = String(v);
  });
  return r;
}

function estadoAdmin_(leido) {
  var version = version_('CATALOGO'); // antes de leer: si algo cambia justo ahora, se vuelve a traer
  var t = leido || leerTodo_();
  t.version = version;
  Object.keys(ENTIDADES).forEach(function (e) {
    t[e].forEach(function (i) {
      i.motivoOculto = motivoOculto_(e, i, t);
      if (i.fotoId) i.fotoUrl = urlFoto_(i.fotoId);
      var valores = {};
      Object.keys(i.precios || {}).forEach(function (v) { valores[v] = i.precios[v].valor; });
      i.huella = huellaItem_(e, i, valores);
    });
  });
  t.logoUrl = t.ajustes.logoFotoId ? urlFoto_(t.ajustes.logoFotoId) : '';
  t.comunasBase = [].concat.apply([], ZONAS_INICIALES);
  return { datos: t };
}

/** Por qué el cliente no ve un ítem. Vacío = sí lo ve. Única regla para el panel y el link del cliente. */
function motivoOculto_(entidad, item, t) {
  if (item.oculto) return 'Oculto';
  var moldes = t.moldes.filter(function (m) { return !m.oculto; });
  function porMolde(i) { return moldes.some(function (m) { return i.precios[m.id]; }); }

  if (entidad === 'categorias') {
    return t.productos.some(function (p) { return p.categoriaId === item.id && !motivoOculto_('productos', p, t); })
      ? '' : 'Sin productos visibles';
  }
  if (entidad === 'moldes') {
    return t.tipos.some(function (x) { return !x.oculto && x.precios[item.id]; })
      ? '' : 'Ninguna torta tiene precio en este tamaño';
  }
  if (entidad === 'tipos' || entidad === 'opciones' || (entidad === 'disenos' && item.modoPrecio === 'molde')) {
    if (!moldes.length) return 'Falta crear un tamaño';
    if (!porMolde(item)) return 'Sin precio';
    if (incluido_(item) && !t.tipos.some(function (x) { return ofreceEn(item, x.id) && !motivoOculto_('tipos', x, t); })) {
      return 'Falta el precio de su torta';
    }
  } else if (entidad !== 'productos' && !Object.keys(item.precios).length) { // el catálogo muestra también lo que no tiene precio
    return entidad === 'zonas' ? 'Sin valor: sale "a convenir"' : 'Sin precio';
  }
  if (item.temporada && !t.ajustes.temporadaActiva) return 'Temporada apagada';
  if (entidad === 'productos') {
    var cat = t.categorias.filter(function (c) { return c.id === item.categoriaId; })[0];
    if (!cat) return 'Sin categoría';
    if (cat.oculto) return 'Categoría oculta';
  }
  return '';
}

function catalogoPublico_(t) {
  var r = { ajustes: {} };
  AJUSTES_PUBLICOS.forEach(function (k) { r.ajustes[k] = t.ajustes[k]; });
  r.ajustes.logoUrl = t.ajustes.logoFotoId ? urlFoto_(t.ajustes.logoFotoId) : '';
  var visibles = {};
  Object.keys(ENTIDADES).forEach(function (e) {
    visibles[e] = t[e].filter(function (i) { return !motivoOculto_(e, i, t); });
  });
  // Comunas conocidas sin valor de despacho: el cliente las ve como "a convenir".
  r.fechasLlenas = fechasLlenas_();
  r.comunasConvenir = [];
  t.zonas.forEach(function (z) { if (visibles.zonas.indexOf(z) < 0) r.comunasConvenir = r.comunasConvenir.concat(z.comunas); });
  var moldeVisible = {};
  visibles.moldes.forEach(function (m) { moldeVisible[m.id] = true; });
  Object.keys(ENTIDADES).forEach(function (e) {
    r[e] = visibles[e].map(function (i) {
      var s = { id: i.id, nombre: i.nombre, noDisponible: i.noDisponible };
      Object.keys(ENTIDADES[e].campos).forEach(function (c) {
        if (c === 'fotoId') s.fotoUrl = i.fotoId ? urlFoto_(i.fotoId) : '';
        else s[c] = i[c];
      });
      if (i.precios) {
        var porMolde = e === 'tipos' || e === 'opciones' || i.modoPrecio === 'molde';
        s.precios = {};
        Object.keys(i.precios).forEach(function (v) {
          if (!porMolde || moldeVisible[v]) s.precios[v] = i.precios[v].valor;
        });
      }
      return s;
    });
  });
  return r;
}

/* ---------- Cambios del administrador ---------- */

function guardar_(d) {
  var def = entidad_(d.entidad), ent = d.entidad, nuevo = d.item || {};
  var items = leerItems_(ent), item;
  if (nuevo.id) {
    item = buscar_(items, nuevo.id);
    if (nuevo.huella) {
      var valores = {};
      if (def.variantes) leerTabla_('Precios').forEach(function (f) { if (String(f.itemId) === item.id) valores[String(f.variante)] = Number(f.precio); });
      if (huellaItem_(ent, item, valores) !== nuevo.huella) chocar_();
    }
  } else {
    item = { id: nuevoId_(), oculto: false, noDisponible: false,
      orden: items.reduce(function (m, i) { return Math.max(m, i.orden); }, 0) + 1 };
    items.push(item);
  }
  var fotoAnterior = item.fotoId || '';

  item.nombre = validar_('corto', nuevo.nombre, 'Nombre');
  if (!item.nombre) fallar_('Escribe un nombre.');
  item.oculto = nuevo.oculto === true;
  item.noDisponible = nuevo.noDisponible === true;
  Object.keys(def.campos).forEach(function (c) { item[c] = validar_(def.campos[c], nuevo[c], c); });

  var repetido = items.some(function (i) {
    return i !== item && i.nombre.toLowerCase() === item.nombre.toLowerCase() &&
      (ent !== 'opciones' || i.grupo === item.grupo) && (ent !== 'disenos' || i.nivel === item.nivel) &&
      (ent !== 'productos' || i.categoriaId === item.categoriaId) && (ent !== 'caja' || i.tipo === item.tipo);
  });
  if (repetido) fallar_('Ya existe "' + item.nombre + '".');

  // Una comuna pertenece a una sola zona: al elegirla aquí, sale de las demás.
  if (ent === 'zonas') {
    items.forEach(function (z) {
      if (z !== item) z.comunas = z.comunas.filter(function (c) { return item.comunas.indexOf(c) < 0; });
    });
  }

  var precios = def.variantes ? prepararPrecios_(ent, item, nuevo.precios || {}) : null;
  guardarItems_(ent, items);
  if (precios) escribirTabla_('Precios', COLUMNAS_PRECIOS, precios);
  if (fotoAnterior && fotoAnterior !== item.fotoId) botarFoto_(fotoAnterior);
  return item.id;
}

/** Devuelve la tabla completa de precios con los del ítem al día. La fecha solo cambia si cambia el precio. */
function prepararPrecios_(ent, item, nuevos) {
  var def = ENTIDADES[ent], v = def.variantes;
  if (v === 'caja') v = VARIANTES_CAJA[item.tipo];
  if (v === 'diseno') v = item.modoPrecio === 'molde' ? 'moldes' : ['unico'];
  if (v === 'moldes') v = leerItems_('moldes').map(function (m) { return m.id; });
  if (incluido_(item)) v = [];
  var tabla = leerTabla_('Precios'), antes = {};
  var otras = tabla.filter(function (f) {
    if (String(f.itemId) !== item.id) return true;
    antes[String(f.variante)] = f;
    return false;
  });
  v.forEach(function (variante) {
    var p = nuevos[variante];
    if (p === null || p === undefined || p === '') return;
    if (typeof p !== 'number' || p % 1 !== 0 || p < 0 || p > PRECIO_MAXIMO) {
      fallar_('Revisa los precios: deben ser números enteros en pesos.');
    }
    if (p === 0 && !def.cero) fallar_('El precio no puede ser $0. Déjalo vacío para no mostrarlo.');
    var a = antes[variante];
    otras.push({ itemId: item.id, variante: variante, precio: p, entidad: ent,
      actualizado: a && Number(a.precio) === p ? fechaTexto_(a.actualizado) : new Date().toISOString() });
  });
  return otras;
}

function marcar_(d) {
  entidad_(d.entidad);
  if (d.campo !== 'oculto' && d.campo !== 'noDisponible') fallar_('Campo no válido.');
  var items = leerItems_(d.entidad);
  buscar_(items, d.id)[d.campo] = d.valor === true;
  guardarItems_(d.entidad, items);
}

/** Reordena los ids recibidos entre los lugares que ya ocupaban (sirve para un grupo dentro de la lista). */
function ordenar_(d) {
  entidad_(d.entidad);
  var items = leerItems_(d.entidad);
  if (!Array.isArray(d.ids) || !d.ids.length) fallar_('Orden no válido.');
  var vistos = {};
  var elegidos = d.ids.map(function (id) {
    if (vistos[id]) fallar_('Orden no válido.');
    vistos[id] = true;
    return buscar_(items, id);
  });
  var lugares = elegidos.map(function (i) { return i.orden; }).sort(function (a, b) { return a - b; });
  elegidos.forEach(function (i, n) { i.orden = lugares[n]; });
  guardarItems_(d.entidad, items);
}

function eliminar_(d) {
  entidad_(d.entidad);
  var items = leerItems_(d.entidad), item = buscar_(items, d.id);
  if (d.entidad === 'categorias' &&
      leerItems_('productos').some(function (p) { return p.categoriaId === item.id; })) {
    fallar_('Esta categoría tiene productos. Muévelos o elimínalos primero.');
  }
  guardarItems_(d.entidad, items.filter(function (i) { return i !== item; }));
  escribirTabla_('Precios', COLUMNAS_PRECIOS, leerTabla_('Precios').filter(function (f) {
    return String(f.itemId) !== item.id && String(f.variante) !== item.id;
  }));
  if (item.fotoId) botarFoto_(item.fotoId);
}

function guardarAjustes_(d) {
  var actual = leerAjustes_(), logoAnterior = actual.logoFotoId;
  Object.keys(d.valores || {}).forEach(function (k) {
    if (!Object.prototype.hasOwnProperty.call(AJUSTES, k)) fallar_('Ajuste desconocido.');
    var nuevo = validar_(AJUSTES[k].tipo, d.valores[k], k, AJUSTES[k]);
    if (d.antes && k in d.antes && actual[k] !== d.antes[k] && actual[k] !== nuevo) chocar_();
    actual[k] = nuevo;
  });
  escribirTabla_('Ajustes', ['clave', 'valor'], Object.keys(AJUSTES).map(function (k) {
    return { clave: k, valor: actual[k] };
  }));
  if (logoAnterior && logoAnterior !== actual.logoFotoId) botarFoto_(logoAnterior);
}

/* ---------- Total del pedido ---------- */

/* CALCULO: este bloque es idéntico en docs/calculo.js y apps-script/Code.gs (lo revisa dev/pruebas.js).
   El cliente lo usa para el total en vivo; el servidor lo repite con los precios guardados y manda. */
function calcularPedido(cat, pedido, hoy) {
  var lineas = [], confirmar = [], errores = [], total = 0;
  var p = pedido && typeof pedido === 'object' ? pedido : {};
  function lista(x) { return Array.isArray(x) ? x.slice(0, 200) : []; }
  function buscar(items, id) { return items.filter(function (i) { return i.id === id; })[0]; }
  function precio(item, v) { return item.precios && Object.prototype.hasOwnProperty.call(item.precios, v) ? item.precios[v] : null; }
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
      // El sabor va incluido: uno de la casa, o una mezcla propia hecha con ingredientes.
      var sabores = [], ingredientes = [], extras = [], vistas = {}, mezcla = t.mezcla === true;
      elegidas.forEach(function (id) {
        if (vistas['_' + id]) return;
        vistas['_' + id] = true;
        var o = buscar(cat.opciones, id);
        if (!sirve(o, 'opciones')) return;
        if (precio(o, molde.id) === null) { error(o.grupo, o.nombre + ' no se ofrece en ese tamaño.'); return; }
        if (tipo && !ofreceEn(o, tipo.id)) { error(o.grupo, o.nombre + ' no se ofrece en ' + tipo.nombre + '.'); return; }
        (o.grupo === 'sabor' ? sabores : o.grupo === 'ingrediente' ? ingredientes : extras).push(o);
      });
      if (mezcla) {
        var regla = reglaMezcla(cat, molde), nombres = ingredientes.map(function (o) { return o.nombre; });
        if (sabores.length) error('ingrediente', 'Elige un sabor de la casa o tu propia mezcla, no ambos.');
        if (!ingredientes.length) error('ingrediente', 'Elige los ingredientes de tu mezcla.');
        else if (ingredientes.length > regla.maximo) error('ingrediente', 'Tu mezcla puede llevar hasta ' + regla.maximo + ' ingredientes.');
        else {
          linea('torta', 'Mezcla propia: ' + nombres.slice(0, regla.incluidos).join(' y ') + (regla.siempre ? ', con ' + regla.siempre : ''), 0);
          nombres.slice(regla.incluidos).forEach(function (n) { linea('torta', 'Ingrediente adicional: ' + n, regla.adicional); });
        }
      } else {
        var maximo = cat.ajustes.maxSabores || 1;
        sabores.forEach(function (o) { linea('torta', 'Sabor ' + o.nombre, 0); });
        if (ingredientes.length) error('ingrediente', 'Para usar ingredientes, elige crear tu propia mezcla.');
        if (sabores.length > maximo) error('sabor', 'Puedes elegir hasta ' + maximo + (maximo === 1 ? ' sabor.' : ' sabores.'));
        if (!sabores.length && cat.opciones.some(function (o) { return o.grupo !== 'extra' && !o.noDisponible && precio(o, molde.id) !== null && (!tipo || ofreceEn(o, tipo.id)); })) {
          error('sabor', 'Elige el sabor de la torta.');
        }
      }
      extras.forEach(function (o) { linea('torta', 'Extra ' + o.nombre, precio(o, molde.id)); });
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
    if (typeof n === 'number' && n % 1 === 0 && n >= 1 && n <= 999) return true;
    error(campo, 'Revisa las cantidades: deben ir de 1 a 999.');
    return false;
  }
  var medidas = { unidad: 'unidad', pack3: 'bolsita de 3', docena: 'docena', ciento: 'ciento', caja: 'caja' };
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
    var v = precio(i, 'unico');
    if (v === null) { error('productos', i.nombre + ' solo está para ver, no tiene precio.'); return; }
    linea('productos', i.nombre + ' x ' + c.cantidad, v * c.cantidad);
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
/** Cuántos ingredientes van incluidos y cuánto vale cada adicional. Sin valor para ese tamaño, no se permiten adicionales. */
function reglaMezcla(cat, molde) {
  var a = cat.ajustes, incluidos = a.ingredientesIncluidos || 2;
  var adicional = molde.precios && typeof molde.precios.adicional === 'number' ? molde.precios.adicional : null;
  return { incluidos: incluidos, adicional: adicional, siempre: a.mezclaSiempre || '',
    maximo: adicional === null ? incluidos : Math.max(incluidos, a.maxIngredientes || incluidos + 2) };
}
function fechaMinima(cat, hoy) {
  return new Date(new Date(hoy + 'T12:00:00Z').getTime() + (cat.ajustes.diasMinimos || 0) * 86400000).toISOString().slice(0, 10);
}
/* FIN CALCULO */

/* ---------- Pedidos y cotizaciones ---------- */

// Cada pedido guarda sus líneas con el precio del momento: cambiar el catálogo no lo altera.
var ESTADOS = ['cotizacion', 'recibido', 'por_confirmar', 'abonado', 'en_produccion', 'entregado', 'anulado'];
var COL_PEDIDOS = ['id', 'numero', 'tipo', 'estado', 'creado', 'fecha', 'nombre', 'telefono', 'total', 'abono',
  'comprobantes', 'referencia', 'clave', 'intento', 'datos'];
var DATOS_PEDIDO = ['lineas', 'confirmar', 'abonoPct', 'direccion', 'mensaje', 'vence', 'condiciones', 'especial'];
var CARPETA_PRIVADA = 'Delicias Fran - Comprobantes (privados)';
var MAX_COMPROBANTES = 3;
var MAX_PEDIDOS_HORA = 60;
var MAX_PEDIDOS_TELEFONO = 5;

function leerPedidos_() {
  crearHoja_('Pedidos', COL_PEDIDOS);
  var filas = hoja_('Pedidos').getDataRange().getValues(), r = [];
  for (var i = 1; i < filas.length; i++) {
    if (filas[i][0] === '') continue;
    var p = { fila: i + 1 };
    COL_PEDIDOS.forEach(function (c, j) { if (c !== 'datos') p[c] = String(filas[i][j]); });
    p.numero = Number(p.numero);
    p.comprobantes = p.comprobantes ? p.comprobantes.split(',') : [];
    var d = JSON.parse(filas[i][COL_PEDIDOS.length - 1]);
    DATOS_PEDIDO.forEach(function (c) { p[c] = d[c]; });
    r.push(sumar_(p));
  }
  return r;
}

function sumar_(p) {
  p.total = p.lineas.reduce(function (s, l) { return s + (l.monto || 0); }, 0);
  p.abono = p.confirmar.length || !p.abonoPct ? null : Math.round(p.total * p.abonoPct / 100);
  p.saldo = p.abono === null ? null : p.total - p.abono;
  return p;
}

function escribirPedido_(p) {
  sumar_(p);
  var d = {};
  DATOS_PEDIDO.forEach(function (c) { d[c] = p[c]; });
  var fila = COL_PEDIDOS.map(function (c) {
    if (c === 'datos') return celda_(JSON.stringify(d));
    return c === 'comprobantes' ? celda_(p.comprobantes.join(',')) : celda_(p[c]);
  });
  var h = hoja_('Pedidos');
  if (!p.fila) {
    p.fila = h.getLastRow() + 1;
    if (p.fila > h.getMaxRows()) h.insertRowsAfter(h.getMaxRows(), 100);
  }
  h.getRange(p.fila, 1, 1, fila.length).setValues([fila]);
  subirVersion_('PEDIDOS');
}

function nuevoPedido_(tipo, estado) {
  var props = PropertiesService.getScriptProperties(), n = Number(props.getProperty('NUMERO') || 0) + 1;
  props.setProperty('NUMERO', String(n));
  return { id: 'p' + nuevoId_(), numero: n, tipo: tipo, estado: estado, creado: new Date().toISOString(), fecha: '',
    nombre: '', telefono: '', comprobantes: [], referencia: '', intento: '',
    clave: (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''),
    lineas: [], confirmar: [], abonoPct: '', direccion: '', mensaje: '', vence: '', condiciones: '', especial: false };
}

function validarTelefono_(t, obligatorio) {
  t = String(t || '').replace(/\D/g, '');
  if (t.length === 9) t = '56' + t;
  if ((t || obligatorio) && !/^569\d{8}$/.test(t)) fallar_('El teléfono debe ser un celular chileno, por ejemplo +56 9 y ocho números.');
  return t;
}

function crearPedido_(d) {
  var c = d.datos || {}, catalogo = catalogoVigente_();
  var nombre = validar_('corto', c.nombre), telefono = validarTelefono_(c.telefono, true);
  if (!nombre) fallar_('Escribe tu nombre.');
  var despacho = !!(d.pedido && d.pedido.entrega && d.pedido.entrega.modo === 'despacho');
  var direccion = despacho ? validar_('corto', c.direccion) : '';
  if (despacho && !direccion) fallar_('Escribe la dirección de entrega.');
  var mensaje = recortar_(c.mensaje || '').slice(0, 500);
  var intento = String(d.intento || '');
  if (!/^[\w-]{16,64}$/.test(intento)) fallar_('Solicitud no válida.');

  return conBloqueo_(function () {
    var pedidos = leerPedidos_();
    // Si el cliente reintenta porque se cortó internet, recibe el mismo pedido y no uno doble.
    var previo = pedidos.filter(function (p) { return p.intento === intento; })[0];
    if (previo) return { pedido: vistaCliente_(previo), id: previo.id, clave: previo.clave };

    catalogo.fechasLlenas = fechasLlenas_(pedidos);
    var calculo = calcularPedido(catalogo, d.pedido, hoy_());
    if (calculo.errores.length || calculo.total !== d.totalVisto) return { cambio: true, calculo: calculo, catalogo: catalogo };

    var cache = CacheService.getScriptCache(), hora = Number(cache.get('ped_hora') || 0), tel = Number(cache.get('ped_' + telefono) || 0);
    if (hora >= MAX_PEDIDOS_HORA || tel >= MAX_PEDIDOS_TELEFONO) fallar_('Recibimos muchos pedidos seguidos. Intenta más tarde o escríbenos por WhatsApp.');
    cache.put('ped_hora', String(hora + 1), 3600);
    cache.put('ped_' + telefono, String(tel + 1), 3600);

    var a = leerAjustes_(), p = nuevoPedido_('pedido', calculo.confirmar.length ? 'por_confirmar' : 'recibido');
    p.intento = intento; p.nombre = nombre; p.telefono = telefono; p.direccion = direccion; p.mensaje = mensaje;
    p.fecha = d.pedido.fecha; p.lineas = calculo.lineas; p.confirmar = calculo.confirmar;
    p.abonoPct = a.abonoPct; p.condiciones = a.condiciones;
    p.especial = calculo.confirmar.indexOf('el diseño especial') >= 0;
    escribirPedido_(p);
    renovarFechas_();
    return { pedido: vistaCliente_(p), id: p.id, clave: p.clave };
  });
}

function buscarPedido_(id, pedidos) {
  var p = (pedidos || leerPedidos_()).filter(function (x) { return x.id === id; })[0];
  if (!p) fallar_('No encontramos ese pedido.');
  return p;
}
function pedidoDelCliente_(d) {
  var p = leerPedidos_().filter(function (x) { return x.id === d.id; })[0];
  if (!p || typeof d.clave !== 'string' || !iguales_(d.clave, p.clave)) fallar_('No encontramos ese pedido. Revisa que el link esté completo.');
  return p;
}

/** Lo que ve quien tiene el link del pedido: sin teléfono, dirección ni archivos. */
function vistaCliente_(p) {
  var a = leerAjustes_(), r = {};
  ['numero', 'tipo', 'estado', 'creado', 'fecha', 'nombre', 'lineas', 'confirmar', 'total', 'abono', 'saldo', 'abonoPct',
    'mensaje', 'vence', 'condiciones', 'especial'].forEach(function (c) { r[c] = p[c]; });
  r.comprobantes = p.comprobantes.length;
  r.referencia = !!p.referencia;
  r.puedeSubir = p.estado === 'recibido' && p.abono !== null && p.comprobantes.length < MAX_COMPROBANTES;
  // Los datos bancarios aparecen solo cuando hay un monto que pagar.
  r.banco = !p.confirmar.length && ['cotizacion', 'recibido', 'abonado'].indexOf(p.estado) >= 0 ? datosBanco_(a) : null;
  return r;
}
function datosBanco_(a) {
  if (!a.banco || !a.numeroCuenta || !a.titular || !a.rut) return null;
  return { banco: a.banco, tipoCuenta: a.tipoCuenta, numeroCuenta: a.numeroCuenta, rut: a.rut, titular: a.titular, correo: a.correo };
}

function subirArchivoCliente_(d) {
  function revisar(p) {
    if (d.tipo === 'referencia') {
      if (!p.especial || p.estado !== 'por_confirmar') fallar_('Este pedido ya no recibe fotos de referencia.');
    } else if (d.tipo === 'comprobante') {
      if (p.estado !== 'recibido' || p.abono === null) fallar_('Este pedido no está esperando un comprobante.');
      if (p.comprobantes.length >= MAX_COMPROBANTES) fallar_('Ya subiste el máximo de comprobantes. Escríbenos por WhatsApp.');
    } else fallar_('Solicitud no válida.');
  }
  var p = pedidoDelCliente_(d);
  revisar(p);
  var a = leerArchivo_(d.base64, d.tipo === 'comprobante');
  var archivo = carpeta_('CARPETA_PRIVADA', CARPETA_PRIVADA).createFile(
    Utilities.newBlob(a.bytes, a.mime, 'pedido-' + p.numero + '-' + d.tipo + a.extension));
  try {
    return conBloqueo_(function () {
      var q = pedidoDelCliente_(d);
      revisar(q);
      if (d.tipo === 'referencia') q.referencia = archivo.getId();
      else q.comprobantes.push(archivo.getId());
      escribirPedido_(q);
      return { pedido: vistaCliente_(q) };
    });
  } catch (e) { archivo.setTrashed(true); throw e; }
}

/* Administrador */

function listaPedidos_() {
  var version = version_('PEDIDOS'), todos = leerPedidos_();
  return { versionPedidos: version, pedidos: todos.sort(function (a, b) { return b.numero - a.numero; }).slice(0, 500), totalPedidos: todos.length };
}

function conPedido_(d, fn) {
  return conBloqueo_(function () {
    var p = buscarPedido_(d.id);
    if (d.desde && p.estado !== d.desde) chocar_();
    fn(p);
    escribirPedido_(p);
    renovarFechas_();
    return listaPedidos_();
  });
}

function cambiarEstado_(d) {
  return conPedido_(d, function (p) {
    if (ESTADOS.indexOf(d.estado) < 0 || d.estado === 'cotizacion') fallar_('Estado no válido.');
    if (p.confirmar.length && ['por_confirmar', 'anulado'].indexOf(d.estado) < 0) fallar_('Primero pon el valor de lo que falta por confirmar.');
    if (p.tipo === 'cotizacion' && ['recibido', 'anulado'].indexOf(d.estado) < 0) fallar_('Primero pasa la cotización a pedido.');
    if (d.estado === 'recibido') p.tipo = 'pedido';
    p.estado = d.estado;
  });
}

/** Pone valor a lo que quedó "a convenir" y deja el pedido listo para pagar. */
function ponerPrecios_(d) {
  return conPedido_(d, function (p) {
    if (p.estado !== 'por_confirmar') fallar_('Este pedido no está por confirmar.');
    var montos = d.montos || {};
    p.lineas.forEach(function (l, i) { if (l.monto === null) l.monto = montoLibre_(montos[i]); });
    p.confirmar = [];
    p.abonoPct = leerAjustes_().abonoPct;
    p.estado = 'recibido';
  });
}

function montoLibre_(n) {
  if (typeof n !== 'number' || n % 1 !== 0 || n < 0 || n > PRECIO_MAXIMO) fallar_('Revisa los montos: deben ser números enteros en pesos.');
  return n;
}

function guardarCotizacion_(d) {
  var c = d.cotizacion || {}, a = leerAjustes_();
  var nombre = validar_('corto', c.nombre), telefono = validarTelefono_(c.telefono, false);
  if (!nombre) fallar_('Escribe el nombre del cliente.');
  var fecha = validar_('fechas', c.fecha);
  if (fecha.indexOf(',') >= 0) fallar_('Fecha no válida.');
  var lineas = (Array.isArray(c.lineas) ? c.lineas : []).slice(0, 60).map(function (l) {
    var texto = recortar_(l.texto || '').slice(0, 200);
    if (!texto) fallar_('Escribe el detalle de cada ítem.');
    return { grupo: l.grupo === 'entrega' ? 'entrega' : 'libre', texto: texto, monto: montoLibre_(l.monto) };
  });
  if (!lineas.some(function (l) { return l.grupo === 'libre'; })) fallar_('Agrega al menos un ítem.');
  var pct = validar_('numero', c.abonoPct, '', { min: 1, max: 100 });
  return conBloqueo_(function () {
    var p = c.id ? buscarPedido_(c.id) : nuevoPedido_('cotizacion', 'cotizacion');
    if (c.id && c.antes && JSON.stringify(p.lineas) !== JSON.stringify(c.antes)) chocar_();
    if (p.estado !== 'cotizacion') fallar_('Esta cotización ya pasó a pedido y no se puede editar.');
    p.nombre = nombre; p.telefono = telefono; p.fecha = fecha; p.lineas = lineas; p.abonoPct = pct;
    p.mensaje = recortar_(c.mensaje || '').slice(0, 500);
    p.condiciones = a.condiciones;
    p.vence = a.vigenciaDias ? new Date(new Date(hoy_() + 'T12:00:00Z').getTime() + a.vigenciaDias * 86400000).toISOString().slice(0, 10) : '';
    escribirPedido_(p);
    var r = listaPedidos_();
    r.id = p.id;
    return r;
  });
}

function verArchivo_(d) {
  var p = buscarPedido_(d.id);
  if (!d.archivoId || p.comprobantes.concat(p.referencia).indexOf(d.archivoId) < 0) fallar_('Ese archivo no es de este pedido.');
  var b;
  try { b = DriveApp.getFileById(d.archivoId).getBlob(); } catch (e) { fallar_('El archivo ya no está en Drive.'); }
  return { base64: Utilities.base64Encode(b.getBytes()), mime: b.getContentType() };
}

/** Logo para el PDF. La página no puede leer los bytes directamente desde Drive. */
function logo_() {
  var id = leerAjustes_().logoFotoId;
  if (!id) return { base64: '' };
  try {
    var b = DriveApp.getFileById(id).getBlob();
    return { base64: Utilities.base64Encode(b.getBytes()), mime: b.getContentType() };
  } catch (e) { return { base64: '' }; }
}

function fechasLlenas_(pedidos) {
  var max = leerAjustes_().maxPedidosDia, cuenta = {};
  if (!max) return [];
  (pedidos || leerPedidos_()).forEach(function (p) {
    if (p.tipo === 'pedido' && p.estado !== 'anulado' && p.fecha) cuenta[p.fecha] = (cuenta[p.fecha] || 0) + 1;
  });
  return Object.keys(cuenta).filter(function (f) { return cuenta[f] >= max; }).sort();
}
function renovarFechas_() {
  var listo = CacheService.getScriptCache().get(LLAVE_CATALOGO);
  if (!listo) return;
  var c = JSON.parse(listo), antes = JSON.stringify(c.fechasLlenas);
  c.fechasLlenas = fechasLlenas_();
  if (JSON.stringify(c.fechasLlenas) !== antes) guardarCatalogo_(c);
}

/* ---------- Validación ---------- */

function validar_(tipo, valor, nombre, def) {
  if (Array.isArray(tipo)) {
    if (valor === undefined && tipo[0] === '') return '';
    if (tipo.indexOf(valor) < 0) fallar_('Elige una opción válida.');
    return valor;
  }
  if (tipo === 'si') return valor === true;
  if (tipo === 'tipos') {
    if (!Array.isArray(valor)) return [];
    var existen = leerItems_('tipos').map(function (x) { return x.id; });
    return existen.filter(function (id) { return valor.indexOf(id) >= 0; });
  }
  if (tipo === 'lista') {
    if (!Array.isArray(valor)) return [];
    var vistos = {};
    return valor.map(function (v) { return recortar_(v).replace(/,/g, ' ').slice(0, 60); }).filter(function (v) {
      var k = v.toLowerCase();
      if (!v || vistos[k]) return false;
      return (vistos[k] = true);
    }).slice(0, 100);
  }
  var t = recortar_(valor === null || valor === undefined ? '' : valor);
  if (tipo === 'numero') {
    if (t === '') return '';
    var n = Number(t);
    if (n % 1 !== 0 || n < def.min || n > def.max) {
      fallar_('Debe ser un número entre ' + def.min + ' y ' + def.max + '.');
    }
    return n;
  }
  if (tipo === 'categoria') {
    if (!leerItems_('categorias').some(function (c) { return c.id === t; })) fallar_('Elige una categoría.');
    return t;
  }
  if (tipo === 'foto') {
    if (t && !/^[\w-]{5,120}$/.test(t)) fallar_('Foto no válida.');
    return t;
  }
  if (tipo === 'correo') {
    if (t && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) fallar_('Revisa el correo.');
    return t;
  }
  if (tipo === 'instagram') {
    t = t.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[\/?].*$/, '').replace(/^@/, '');
    if (t && !/^[\w.]{1,30}$/.test(t)) fallar_('Revisa el usuario de Instagram.');
    return t;
  }
  if (tipo === 'whatsapp') {
    t = t.replace(/\D/g, '');
    if (t.length === 9 && t[0] === '9') t = '56' + t;
    if (t && !/^569\d{8}$/.test(t)) fallar_('El WhatsApp debe ser un celular chileno, por ejemplo +56 9 1234 5678.');
    return t;
  }
  if (tipo === 'fechas') {
    var fechas = t.split(',').map(recortar_).filter(String);
    fechas.forEach(function (f) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || isNaN(new Date(f + 'T12:00:00Z').getTime())) fallar_('Fecha no válida.');
    });
    return fechas.sort().filter(function (f, i, a) { return a.indexOf(f) === i; }).join(',');
  }
  var max = tipo === 'corto' ? 120 : 3000;
  if (t.length > max) fallar_('Texto demasiado largo (máximo ' + max + ' caracteres).');
  return t;
}

/* ---------- Fotos ---------- */

function subirFoto_(d) {
  var a = leerArchivo_(d.base64, false);
  var archivo = carpetaFotos_().createFile(Utilities.newBlob(a.bytes, a.mime, 'foto-' + nuevoId_() + a.extension));
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { fotoId: archivo.getId(), fotoUrl: urlFoto_(archivo.getId()) };
}

/** Reconoce el tipo por el contenido, no por el nombre ni por lo que diga quien lo envía. */
function leerArchivo_(base64, aceptaPdf) {
  var b64 = String(base64 || '');
  if (!b64 || b64.length > 5600000) fallar_('El archivo es demasiado grande (máximo 4 MB).');
  var bytes;
  try { bytes = Utilities.base64Decode(b64); } catch (e) { fallar_('No se pudo leer el archivo.'); }
  var b = bytes.slice(0, 4).map(function (x) { return x & 255; }).join();
  if (b.indexOf('255,216,') === 0) return { bytes: bytes, mime: 'image/jpeg', extension: '.jpg' };
  if (b === '137,80,78,71') return { bytes: bytes, mime: 'image/png', extension: '.png' };
  if (aceptaPdf && b === '37,80,68,70') return { bytes: bytes, mime: 'application/pdf', extension: '.pdf' };
  fallar_(aceptaPdf ? 'El archivo debe ser JPG, PNG o PDF.' : 'La foto debe ser JPG o PNG.');
}

function carpetaFotos_() { return carpeta_('CARPETA_FOTOS', CARPETA_FOTOS); }

function carpeta_(llave, nombre) {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty(llave);
  if (id) {
    try {
      var c = DriveApp.getFolderById(id);
      if (!c.isTrashed()) return c;
    } catch (e) { /* se borró: se crea otra */ }
  }
  var nueva = DriveApp.createFolder(nombre);
  p.setProperty(llave, nueva.getId());
  return nueva;
}

/** Manda a la papelera una foto reemplazada, solo si está en la carpeta de la app. */
function botarFoto_(id) {
  try {
    var archivo = DriveApp.getFileById(id), carpeta = carpetaFotos_().getId(), padres = archivo.getParents();
    while (padres.hasNext()) {
      if (padres.next().getId() === carpeta) { archivo.setTrashed(true); return; }
    }
  } catch (e) { console.warn('No se pudo quitar la foto ' + id + ': ' + e); }
}

function urlFoto_(id) { return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1000'; }

/* ---------- Hojas ---------- */

function columnas_(entidad) { return CAMPOS_BASE.concat(Object.keys(ENTIDADES[entidad].campos)); }

function crearHoja_(nombre, columnas) {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  if (libro.getSheetByName(nombre)) return false;
  var h = libro.insertSheet(nombre);
  h.getRange(1, 1, 1, columnas.length).setValues([columnas]).setFontWeight('bold');
  h.setFrozenRows(1);
  return true;
}

function hoja_(nombre) {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre);
  if (!h) fallar_('Falta preparar las hojas desde el menú "Delicias Fran".');
  return h;
}

/** Cada hoja se lee una sola vez por solicitud. */
var TABLAS = {};
function leerTabla_(nombre) {
  if (TABLAS[nombre]) return TABLAS[nombre].slice();
  var datos = hoja_(nombre).getDataRange().getValues(), columnas = datos[0];
  TABLAS[nombre] = datos.slice(1).filter(function (f) { return f.join('') !== ''; }).map(function (f) {
    var o = {};
    columnas.forEach(function (c, i) { o[c] = f[i]; });
    return o;
  });
  return TABLAS[nombre].slice();
}

function guardarItems_(entidad, items) {
  escribirTabla_(ENTIDADES[entidad].hoja, columnas_(entidad), items);
}

function escribirTabla_(nombre, columnas, filas) {
  var copia = filas.map(function (f) {
    var o = {};
    columnas.forEach(function (c) { var v = f[c]; o[c] = v === null || v === undefined ? '' : Array.isArray(v) ? v.join(', ') : v; });
    return o;
  });
  if (TABLAS[nombre] && JSON.stringify(TABLAS[nombre]) === JSON.stringify(copia)) return; // nada cambió
  delete TABLAS[nombre];
  var h = hoja_(nombre), antes = h.getLastRow() - 1;
  var valores = filas.map(function (f) { return columnas.map(function (c) { return celda_(f[c]); }); });
  // Las filas sobrantes se vacían en la misma escritura, para no dejar la tabla a medias.
  while (valores.length < antes) valores.push(columnas.map(function () { return ''; }));
  if (!valores.length) { TABLAS[nombre] = copia; return; }
  var faltan = valores.length + 1 - h.getMaxRows();
  if (faltan > 0) h.insertRowsAfter(h.getMaxRows(), faltan);
  // Con los títulos incluidos, para que una columna nueva quede con su nombre.
  h.getRange(1, 1, valores.length + 1, columnas.length).setValues([columnas].concat(valores));
  TABLAS[nombre] = copia;
}

/** El apóstrofo obliga a Sheets a guardar texto tal cual: sin fórmulas, fechas ni ceros perdidos. */
function celda_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  return "'" + (Array.isArray(v) ? v.join(', ') : String(v));
}

/* ---------- Utilidades ---------- */

function conBloqueo_(fn) {
  var candado = LockService.getScriptLock();
  if (!candado.tryLock(20000)) fallar_('Hay otro cambio en curso. Intenta de nuevo.');
  TABLAS = {}; // lo leído antes del candado puede estar viejo
  try {
    var r = fn();
    SpreadsheetApp.flush();
    return r;
  } finally { candado.releaseLock(); }
}

function entidad_(e) {
  if (!Object.prototype.hasOwnProperty.call(ENTIDADES, e)) fallar_('Sección desconocida.');
  return ENTIDADES[e];
}

function buscar_(items, id) {
  var r = items.filter(function (i) { return i.id === id; })[0];
  if (!r) fallar_('Ese elemento ya no existe. Actualiza la página.');
  return r;
}

function fallar_(mensaje, codigo) {
  var e = new Error(mensaje);
  e.paraUsuario = true;
  e.codigo = codigo;
  throw e;
}

function nuevoId_() { return 'i' + Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function recortar_(t) { return String(t).trim(); }
function esSi_(v) { return v === true || String(v).toLowerCase() === 'true'; }
function fechaTexto_(v) { return v instanceof Date ? v.toISOString() : String(v); }
