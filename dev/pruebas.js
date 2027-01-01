load(arguments[0] + '/dev/google-simulado.js'); load(arguments[0] + '/apps-script/Code.gs');
var ok = 0, mal = 0;
function es(nombre, a, b) { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { mal++; print('FALLA ' + nombre + '\n  obtuvo  ' + JSON.stringify(a) + '\n  esperaba ' + JSON.stringify(b)); } }
var token, D;
function api(accion, d) { var r = JSON.parse(doPost({ postData: { contents: JSON.stringify(Object.assign({ accion, token }, d)) } }).getContent()); if (r.datos) D = r.datos; if (r.codigo === 'INTERNO') { mal++; print('ERROR INTERNO ' + accion + ' ' + ESTADO.ultimoError); } return r; }
var publico = () => JSON.parse(doGet().getContent()).catalogo;
var guardar = (entidad, item) => api('guardar', { entidad, item });
var de = (e, id) => D[e].find(x => x.id === id);

// SHA-256 y HMAC de referencia (NIST y RFC 4231, caso 2)
var hex = b => b.map(x => ((x & 255) + 256).toString(16).slice(1)).join('');
es('sha', hex(Utilities.computeDigest(1, 'abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
es('hmac', hex(Utilities.computeHmacSha256Signature('what do ya want for nothing?', 'Jefe')), '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');

es('sin preparar', JSON.parse(doGet().getContent()).ok, false);
prepararHojas();
var clave = Utilities.getUuid();
try { guardarCredenciales_('Fran', 'corta'); es('clave corta', 1, 0); } catch (e) { ok++; }
guardarCredenciales_('Fran', clave);
es('clave no guardada en texto', JSON.stringify(ESTADO).includes(clave), false);

// Acceso
['estado', 'guardar', 'marcar', 'ordenar', 'eliminar', 'guardarAjustes', 'subirFoto', 'salir'].forEach(a => es('sin sesión ' + a, api(a).codigo, 'SESION'));
token = '__proto__'.repeat(6); es('token raro', api('estado').codigo, 'SESION'); token = null;
es('clave mala', api('entrar', { usuario: 'fran', clave: 'x' }).ok, false);
var e1 = api('entrar', { usuario: ' FRAN ', clave }); token = e1.token; es('entra', e1.ok, true);
for (var i = 0; i < 8; i++) api('entrar', { usuario: 'otro', clave: 'x' });
es('bloqueo', /Demasiados/.test(api('entrar', { usuario: 'otro', clave: 'x' }).error), true);
es('bloqueo no afecta a la dueña', api('entrar', { usuario: 'fran', clave }).ok, true);

// Datos iniciales: nada con precio, nada visible
var pub = publico();
es('cliente vacío', ['categorias', 'productos', 'tipos', 'moldes', 'opciones', 'caja', 'disenos', 'zonas'].map(k => pub[k].length), [0, 0, 0, 0, 0, 0, 0, 0]);
es('tipos', D.tipos.map(t => t.nombre), ['Bizcocho', 'Mil hojas', 'Hojarasca', 'Merengue']);
var comunas = [].concat(...D.zonas.map(z => z.comunas));
es('34 comunas sin repetir', [comunas.length, new Set(comunas).size, D.zonas.length], [34, 34, 4]);

// Moldes y precios
var m1 = guardar('moldes', { nombre: '=1+1', personas: '10-12' }).id, m2 = guardar('moldes', { nombre: '007', personas: '20' }).id;
es('texto intacto', [de('moldes', m1).nombre, de('moldes', m1).personas, de('moldes', m2).nombre], ['=1+1', '10-12', '007']);
var biz = Object.assign({}, D.tipos[0], { huella: undefined });
es('motivo', biz.motivoOculto, 'Sin precio');
guardar('tipos', Object.assign({}, biz, { precios: { [m1]: 1000 } }));
es('visible', de('tipos', biz.id).motivoOculto, '');
es('molde con y sin precio', [publico().moldes.map(m => m.id), de('moldes', m2).motivoOculto !== ''], [[m1], true]);
var f1 = de('tipos', biz.id).precios[m1].actualizado; var hasta = Date.now() + 5; while (Date.now() < hasta);
guardar('tipos', Object.assign({}, biz, { nombre: 'Bizcocho nuevo', precios: { [m1]: 1000, [m2]: 2000 } }));
es('fecha no cambia si precio igual', de('tipos', biz.id).precios[m1].actualizado, f1);
guardar('tipos', Object.assign({}, biz, { precios: { [m1]: 1500, [m2]: 2000 } }));
es('fecha cambia con el precio', de('tipos', biz.id).precios[m1].actualizado !== f1, true);
[0, -1, 1.5, '1000', 99999999, true].forEach(p => es('precio inválido ' + p, guardar('tipos', Object.assign({}, biz, { precios: { [m1]: p } })).ok, false));
es('rechazo no altera', de('tipos', biz.id).precios[m1].valor, 1500);
es('tipo repetido', guardar('tipos', { nombre: 'merengue' }).ok, false);

// Sabores: $0 permitido; mismo nombre en otro grupo permitido
var sab = guardar('opciones', { nombre: 'Prueba', grupo: 'sabor', precios: { [m1]: 0 } }).id;
es('sabor incluido en todos los tamaños', publico().opciones[0].precios, { [m1]: 0, [m2]: 0 });
es('otro grupo', guardar('opciones', { nombre: 'Prueba', grupo: 'extra' }).ok, true);
es('relleno ya no existe', guardar('opciones', { nombre: 'R', grupo: 'relleno' }).ok, false);
es('grupo inválido', guardar('opciones', { nombre: 'X', grupo: 'nada' }).ok, false);

// Disponible, ocultar, ordenar
api('marcar', { entidad: 'opciones', id: sab, campo: 'noDisponible', valor: true });
es('no disponible sigue a la vista, marcado', publico().opciones.filter(o => o.id === sab).map(o => o.noDisponible), [true]);
api('marcar', { entidad: 'opciones', id: sab, campo: 'oculto', valor: true }); es('oculto', publico().opciones.some(o => o.id === sab), false);
es('campo prohibido', api('marcar', { entidad: 'opciones', id: sab, campo: 'nombre', valor: true }).ok, false);
api('ordenar', { entidad: 'tipos', ids: [D.tipos[1].id, D.tipos[0].id] });
es('orden', D.tipos.map(t => t.nombre), ['Mil hojas', 'Bizcocho', 'Hojarasca', 'Merengue']);

// Productos, categorías y temporada
var cat = D.categorias[0].id, pr = guardar('productos', { nombre: '<b>x</b>', categoriaId: cat, temporada: true, precios: { unico: 5000 } }).id;
es('temporada apagada', [publico().productos.length, de('productos', pr).motivoOculto], [0, 'Temporada apagada']);
api('guardarAjustes', { valores: { temporadaActiva: true } }); es('temporada activa', publico().productos.length, 1);
es('categoría con productos', api('eliminar', { entidad: 'categorias', id: cat }).ok, false);
api('marcar', { entidad: 'categorias', id: cat, campo: 'oculto', valor: true }); es('categoría oculta', publico().productos.length, 0);
es('sin categoría', guardar('productos', { nombre: 'y' }).ok, false);

// Caja, fotos y diseños
guardar('caja', { nombre: 'Caja', tipo: 'alfajor', precios: { docena: 100, inventada: 5 } }); es('caja solo docena', publico().caja[0].precios, { docena: 100 });
var jpg = Utilities.base64Encode([255, 216, 255, 224, 1, 2]);
es('no imagen', api('subirFoto', { base64: Utilities.base64Encode([60, 104, 116, 109]) }).ok, false);
var fo = api('subirFoto', { base64: jpg }).fotoId, di = guardar('disenos', { nombre: 'D', nivel: 'medio', modoPrecio: 'unico', fotoId: fo, precios: { unico: 300, [m1]: 9 } }).id;
es('diseño único', [publico().disenos[0].precios, 'fotoId' in publico().disenos[0]], [{ unico: 300 }, false]);
var fo2 = api('subirFoto', { base64: jpg }).fotoId;
guardar('disenos', { id: di, nombre: 'D', nivel: 'medio', modoPrecio: 'molde', fotoId: fo2, precios: { unico: 300, [m1]: 400 } });
es('diseño por molde', publico().disenos[0].precios, { [m1]: 400 });
es('foto reemplazada a papelera', [ESTADO.archivos[fo].papelera, ESTADO.archivos[fo2].papelera, ESTADO.archivos[fo2].publica], [true, false, true]);
ESTADO.archivos.ajena_123 = { carpeta: 'otra', papelera: false };
guardar('disenos', { id: di, nombre: 'D', nivel: 'medio', modoPrecio: 'molde', fotoId: 'ajena_123', precios: {} }); api('eliminar', { entidad: 'disenos', id: di });
es('no toca archivos ajenos', ESTADO.archivos.ajena_123.papelera, false);

// Zonas
var z = D.zonas; guardar('zonas', Object.assign({}, z[0], { comunas: z[0].comunas.concat('Maipú', 'maipú', 'Colina'), precios: { valor: 3000 } }));
es('comuna se mueve', [D.zonas[0].comunas.filter(c => /maip/i.test(c)), D.zonas[3].comunas.includes('Maipú'), D.zonas[0].comunas.includes('Colina')], [['Maipú'], false, true]);
es('zona pública', publico().zonas.map(x => x.precios), [{ valor: 3000 }]);

// Eliminar un molde borra sus precios
api('eliminar', { entidad: 'moldes', id: m1 });
es('precios del molde', ESTADO.hojas.Precios.filter(f => f.includes(m1)).length, 0);
es('id inexistente', guardar('moldes', { id: 'nada', nombre: 'x' }).ok, false);

// Ajustes
var a = api('guardarAjustes', { valores: { whatsapp: '+56 9 1234 5678', numeroCuenta: '00123', instagram: 'https://instagram.com/delicias.fran83/', abonoPct: '50', fechasBloqueadas: '2027-01-02,2027-01-01,2027-01-02', condiciones: '=HOLA\nlínea 2', banco: 'BancoX' } });
es('ajustes', ['whatsapp', 'numeroCuenta', 'instagram', 'abonoPct', 'fechasBloqueadas', 'condiciones'].map(k => D.ajustes[k]), ['56912345678', '00123', 'delicias.fran83', 50, '2027-01-01,2027-01-02', '=HOLA\nlínea 2']);
[{ abonoPct: 101 }, { abonoPct: 'x' }, { whatsapp: '123' }, { correo: 'a' }, { fechasBloqueadas: '31/12' }, { otra: 1 }, { __proto__x: 1 }].forEach(v => es('ajuste inválido ' + JSON.stringify(v), api('guardarAjustes', { valores: v }).ok, false));
var texto = JSON.stringify(publico()); es('banco no es público', /BancoX|00123|numeroCuenta|maxPedidos/.test(texto), false);

prepararHojas(); api('estado'); es('repetir preparación conserva datos', [D.ajustes.banco, D.tipos.length], ['BancoX', 4]);
var viejo = token; api('salir'); es('salir', api('estado').codigo, 'SESION');
token = api('entrar', { usuario: 'fran', clave }).token; guardarCredenciales_('fran', clave + '1'); es('cambiar clave cierra sesiones', api('estado').codigo, 'SESION');
es('JSON roto', JSON.parse(doPost({ postData: { contents: '{' } }).getContent()).ok, false);

// ---------- Etapa 2 ----------
var bloque = t => t.slice(t.indexOf('/* CALCULO'), t.indexOf('/* FIN CALCULO'));
es('mismo cálculo en cliente y servidor', bloque(readFile(arguments[0] + '/docs/calculo.js')) === bloque(readFile(arguments[0] + '/apps-script/Code.gs')), true);
token = api('entrar', { usuario: 'fran', clave: clave + '1' }).token;
var A = guardar('moldes', { nombre: 'A', personas: '10' }).id, B = guardar('moldes', { nombre: 'B', personas: '20' }).id;
var T = guardar('tipos', { nombre: 'T', precios: { [A]: 10000, [B]: 18000 } }).id, T2 = guardar('tipos', { nombre: 'T2', precios: { [A]: 9000 } }).id;
var op = (nombre, grupo, a, b) => guardar('opciones', { nombre, grupo, precios: { [A]: a, [B]: b } }).id;
var S1 = op('S1', 'sabor', 0, 500), S2 = op('S2', 'sabor', 100, 200), X1 = op('X1', 'extra', 300, null);
var DU = guardar('disenos', { nombre: 'DU', nivel: 'basico', modoPrecio: 'unico', precios: { unico: 5000 } }).id, DM = guardar('disenos', { nombre: 'DM', nivel: 'medio', modoPrecio: 'molde', precios: { [A]: 7000, [B]: 8000 } }).id;
var C = guardar('caja', { nombre: 'C', tipo: 'galleta', precios: { unidad: 500, docena: 5000 } }).id;
api('marcar', { entidad: 'categorias', id: cat, campo: 'oculto', valor: false });
var P = guardar('productos', { nombre: 'P', categoriaId: cat, precios: { unico: 2500 } }).id;
api('guardarAjustes', { valores: { abonoPct: 50, diasMinimos: 3, fechasBloqueadas: '2030-01-05', maxSabores: 1, disenoEspecialActivo: false } });
// El catálogo muestra también los productos sin precio, pero no se pueden comprar.
var SP = guardar('productos', { nombre: 'SP', categoriaId: cat }).id;
es('producto sin precio a la vista', [de('productos', SP).motivoOculto, publico().productos.filter(p => p.id === SP).map(p => p.precios)], ['', [{}]]);
es('cantidades hasta 999', [999, 1000, 0].map(n => calcularPedido(publico(), { caja: [{ id: C, variante: 'unidad', cantidad: n }] }, hoy_()).errores.some(e => e.campo === 'caja')), [false, true, true]);
es('producto sin precio no se vende', (c => [c.errores.map(e => e.campo).filter(x => x !== 'fecha'), c.lineas.filter(l => l.grupo === 'productos').length])(calcularPedido(publico(), { productos: [{ id: SP, cantidad: 1 }] }, hoy_())), [['productos'], 0]);
api('eliminar', { entidad: 'productos', id: SP });
var F = '2030-01-10', coti = pedido => calcularPedido(publico(), pedido, hoy_());
var torta = x => Object.assign({ moldeId: A, tipoId: T, opciones: [S1, X1], disenoId: DU }, x);
var campos = c => c.errores.map(e => e.campo);
var c1 = coti({ torta: torta(), caja: [{ id: C, variante: 'docena', cantidad: 2 }, { id: C, variante: 'unidad', cantidad: 3 }], productos: [{ id: P, cantidad: 2 }], entrega: { modo: 'despacho', comuna: 'Macul' }, fecha: F });
es('total completo', [c1.total, c1.abono, c1.saldo, c1.errores, c1.lineas.length], [10000 + 300 + 5000 + 10000 + 1500 + 5000 + 3000, 17400, 17400, [], 8]);
var c2 = coti({ torta: torta({ moldeId: B, opciones: [S1], disenoId: DM }), entrega: { modo: 'retiro' }, fecha: F });
es('cambia el molde y recalcula', [c2.total, c2.errores], [18000 + 8000, []]);
es('opción sin precio en ese molde', campos(coti({ torta: torta({ moldeId: B }), fecha: F })), ['extra']);
es('tipo sin precio en ese molde', campos(coti({ torta: torta({ moldeId: B, tipoId: T2, opciones: [S1] }), fecha: F })), ['tipo']);
es('máximo de sabores', campos(coti({ torta: torta({ opciones: [S1, S2] }), fecha: F })), ['sabor']);
es('extra repetido se cobra una vez', coti({ torta: torta({ opciones: [S1, X1, X1] }), fecha: F }).total, 15300);
es('los sabores nunca suman, aunque manden un precio', [de('opciones', S2).precios[B].valor, ESTADO.hojas.Precios.some(f => [S1, S2].includes(f[0]))], [0, false]);
es('extra sin precio no se muestra', [guardar('opciones', { nombre: 'X0', grupo: 'extra' }).ok, publico().opciones.some(o => o.nombre === 'X0')], [true, false]);
es('sabor obligatorio', campos(coti({ torta: torta({ opciones: [] }), fecha: F })), ['sabor']);
es('torta incompleta', campos(coti({ torta: { tipoId: T }, fecha: F })), ['molde']);
es('precio enviado por el cliente se ignora', coti({ productos: [{ id: P, cantidad: 1, precio: 1, precios: { unico: 1 } }], total: 1, fecha: F }).total, 2500);
[0, -1, 1.5, 1000, '2', null].forEach(n => es('cantidad inválida ' + n, coti({ productos: [{ id: P, cantidad: n }], fecha: F }).errores.length > 0, true));
es('variante inventada', campos(coti({ caja: [{ id: C, variante: 'constructor', cantidad: 1 }], fecha: F })), ['caja']);
es('ids raros', coti({ productos: [null, { id: '__proto__', cantidad: 1 }], caja: 'x', torta: 5, fecha: F }).errores.length, 2);
es('vacío', [campos(coti({ fecha: F })), campos(coti(null))], [['pedido'], ['pedido', 'fecha']]);
var fuera = coti({ productos: [{ id: P, cantidad: 1 }], entrega: { modo: 'despacho', comuna: 'Valparaíso' }, fecha: F });
es('fuera de zona: a convenir y sin pago', [fuera.confirmar.length, fuera.abono, fuera.total, fuera.lineas[1].monto, fuera.errores], [1, null, 2500, null, []]);
es('despacho sin comuna', campos(coti({ productos: [{ id: P, cantidad: 1 }], entrega: { modo: 'despacho' }, fecha: F })), ['comuna']);
var fe = f => campos(coti({ productos: [{ id: P, cantidad: 1 }], fecha: f }));
var mas = n => new Date(new Date(hoy_() + 'T12:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);
es('fechas', [fe(mas(2)), fe(mas(3)), fe('2030-01-05'), fe('2030-13-01'), fe('x')], [['fecha'], [], ['fecha'], ['fecha'], ['fecha']]);
es('especial apagado', campos(coti({ torta: torta({ disenoId: 'especial' }), fecha: F })), ['diseno']);
api('guardarAjustes', { valores: { disenoEspecialActivo: true } });
var esp = coti({ torta: torta({ disenoId: 'especial' }), fecha: F }); es('especial: por confirmar y sin pago', [esp.confirmar.length, esp.abono, esp.errores], [1, null, []]);
api('marcar', { entidad: 'productos', id: P, campo: 'noDisponible', valor: true });
es('no disponible no se vende', campos(coti({ productos: [{ id: P, cantidad: 1 }], fecha: F })), ['productos']);
guardar('productos', { id: P, nombre: 'P', categoriaId: cat, precios: { unico: 2600 } });
es('cambio de precio inmediato', [coti({ productos: [{ id: P, cantidad: 1 }], fecha: F }).total, publico().productos.find(x => x.id === P).precios.unico], [2600, 2600]);
es('comunas a convenir', publico().comunasConvenir.includes('Las Condes') && !publico().comunasConvenir.includes('Macul'), true);
ESTADO.lecturas = 0; publico(); es('catálogo sin releer hojas', ESTADO.lecturas, 0);
onEdit(); publico(); es('edición manual renueva el catálogo', ESTADO.lecturas > 0, true);
ESTADO.lecturas = 0; guardar('moldes', { id: A, nombre: 'A2', personas: '10' }); es('guardar lee cada hoja una vez', ESTADO.lecturas <= 10, true);
var d1 = JSON.stringify(D); TABLAS = {}; api('estado'); es('lo devuelto al guardar es lo que quedó en la hoja', JSON.stringify(D), d1);

// ---------- Etapa 3 ----------
api('marcar', { entidad: 'productos', id: P, campo: 'noDisponible', valor: false });
var cliente = (accion, d) => { var t = token; token = null; var r = api(accion, d); token = t; return r; };
var PD; var adm = (accion, d) => { var r = api(accion, d); if (r.pedidos) PD = r.pedidos; return r; };
var num = 0, uno = { productos: [{ id: P, cantidad: 2 }], entrega: { modo: 'retiro' }, fecha: F };
var pedir = (pedido, x) => cliente('crearPedido', Object.assign({ pedido, totalVisto: coti(pedido).total, intento: 'intento-de-prueba-' + (++num), datos: { nombre: 'Ana', telefono: '9 1234 567' + (num % 10), mensaje: '=HOLA' } }, x));
['pedidos', 'cambiarEstado', 'ponerPrecios', 'guardarCotizacion', 'verArchivo'].forEach(a => es('sin sesión ' + a, cliente(a).codigo, 'SESION'));
api('guardarAjustes', { valores: { banco: 'B', numeroCuenta: '001', titular: 'T', rut: '1-9', condiciones: 'Cond' } });
var o1 = pedir(uno);
es('pedido creado', [o1.ok, o1.pedido.estado, o1.pedido.total, o1.pedido.abono, o1.pedido.saldo, o1.pedido.banco.numeroCuenta, o1.pedido.mensaje], [true, 'recibido', 5200, 2600, 2600, '001', '=HOLA']);
es('vista del cliente sin datos sensibles', ['telefono', 'direccion', 'clave', 'intento'].filter(k => k in o1.pedido), []);
es('reintento no duplica', pedir(uno, { intento: 'intento-de-prueba-1' }).id, o1.id);
var c0 = pedir(uno, { totalVisto: 1 }); es('total distinto no crea pedido', [c0.cambio, 'id' in c0], [true, false]);
es('con errores no crea pedido', pedir({ productos: [], fecha: F }).cambio, true);
es('sin nombre', pedir(uno, { datos: { telefono: '912345678' } }).ok, false);
es('teléfono malo', pedir(uno, { datos: { nombre: 'x', telefono: '123' } }).ok, false);
es('despacho sin dirección', pedir(Object.assign({}, uno, { entrega: { modo: 'despacho', comuna: 'Macul' } })).ok, false);
es('clave equivocada', [cliente('verPedido', { id: o1.id, clave: o1.clave.replace(/.$/, 'z') }).ok, cliente('verPedido', { id: o1.id }).ok, cliente('verPedido', { id: o1.id, clave: o1.clave }).ok], [false, false, true]);
guardar('productos', { id: P, nombre: 'P', categoriaId: cat, precios: { unico: 9999 } });
es('el pedido conserva su precio', cliente('verPedido', { id: o1.id, clave: o1.clave }).pedido.total, 5200);

var subir = (o, tipo, bytes) => cliente('subirArchivo', { id: o.id, clave: o.clave, tipo, base64: Utilities.base64Encode(bytes) });
var JPG = [255, 216, 255, 224, 1], PDF = [37, 80, 68, 70, 45], HTML = [60, 104, 116, 109];
es('comprobante html rechazado', subir(o1, 'comprobante', HTML).ok, false);
es('comprobante pdf', subir(o1, 'comprobante', PDF).pedido.comprobantes, 1);
es('referencia donde no va', subir(o1, 'referencia', JPG).ok, false);
adm('pedidos'); var p1 = PD.find(p => p.id === o1.id);
es('comprobante privado', ESTADO.archivos[p1.comprobantes[0]].publica, false);
es('carpetas distintas', ESTADO.archivos[p1.comprobantes[0]].carpeta !== ESTADO.props.CARPETA_FOTOS, true);
es('la dueña ve el comprobante', api('verArchivo', { id: o1.id, archivoId: p1.comprobantes[0] }).mime, 'application/pdf');
es('no abre otros archivos', [api('verArchivo', { id: o1.id, archivoId: fo2 }).ok, api('verArchivo', { id: o1.id, archivoId: '' }).ok], [false, false]);
subir(o1, 'comprobante', JPG); subir(o1, 'comprobante', JPG); es('máximo de comprobantes', subir(o1, 'comprobante', JPG).ok, false);
es('subir comprobante no confirma el pago', cliente('verPedido', { id: o1.id, clave: o1.clave }).pedido.estado, 'recibido');
adm('cambiarEstado', { id: o1.id, estado: 'abonado' }); es('la dueña confirma', PD.find(p => p.id === o1.id).estado, 'abonado');
es('estado inventado', adm('cambiarEstado', { id: o1.id, estado: 'x' }).ok, false);

var pe = { torta: torta({ disenoId: 'especial' }), entrega: { modo: 'despacho', comuna: 'Valparaíso' }, fecha: F };
var o2 = pedir(pe, { datos: { nombre: 'Eva', telefono: '+56987654321', direccion: 'Calle 1' } });
es('especial sin pago', [o2.pedido.estado, o2.pedido.abono, o2.pedido.banco, o2.pedido.especial, subir(o2, 'comprobante', JPG).ok], ['por_confirmar', null, null, true, false]);
es('foto de referencia', subir(o2, 'referencia', JPG).pedido.referencia, true);
es('no se abona sin precio', adm('cambiarEstado', { id: o2.id, estado: 'abonado' }).ok, false);
var nulas = o2.pedido.lineas.map((l, i) => l.monto === null ? i : -1).filter(i => i >= 0);
es('precio incompleto', adm('ponerPrecios', { id: o2.id, montos: { [nulas[0]]: 4000 } }).ok, false);
es('precio incompleto no guarda nada', cliente('verPedido', { id: o2.id, clave: o2.clave }).pedido.estado, 'por_confirmar');
adm('ponerPrecios', { id: o2.id, montos: { [nulas[0]]: 4000, [nulas[1]]: 6000 } });
var v2 = cliente('verPedido', { id: o2.id, clave: o2.clave }).pedido;
es('con precio ya se paga', [v2.estado, v2.total, v2.abono, !!v2.banco, v2.puedeSubir], ['recibido', o2.pedido.total + 10000, Math.round((o2.pedido.total + 10000) / 2), true, true]);

api('guardarAjustes', { valores: { vigenciaDias: 7 } });
var q = adm('guardarCotizacion', { cotizacion: { nombre: 'Luz', telefono: '', fecha: '', abonoPct: 40, lineas: [{ texto: 'Libre', monto: 10000 }, { grupo: 'entrega', texto: 'Despacho', monto: 2500 }] } }), q1 = PD.find(p => p.id === q.id);
es('cotización', [q1.total, q1.abono, q1.saldo, q1.vence, q1.estado, q1.condiciones], [12500, 5000, 7500, mas(7), 'cotizacion', 'Cond']);
es('cotización sin ítems', adm('guardarCotizacion', { cotizacion: { nombre: 'x', lineas: [] } }).ok, false);
adm('guardarCotizacion', { cotizacion: { id: q.id, nombre: 'Luz', abonoPct: 40, lineas: [{ texto: 'Libre', monto: 20000 }] } }); es('editar cotización', [PD.find(p => p.id === q.id).total, PD.length], [20000, 3]);
es('cotización no salta a abonado', adm('cambiarEstado', { id: q.id, estado: 'abonado' }).ok, false);
adm('cambiarEstado', { id: q.id, estado: 'recibido' }); es('pasa a pedido', [PD.find(p => p.id === q.id).tipo, adm('guardarCotizacion', { cotizacion: { id: q.id, nombre: 'L', lineas: [{ texto: 'a', monto: 1 }] } }).ok], ['pedido', false]);
es('números seguidos', PD.map(p => p.numero), [3, 2, 1]);

api('guardarAjustes', { valores: { maxPedidosDia: 2 } });
es('día lleno', [publico().fechasLlenas, pedir(uno).cambio], [[F], true]);
adm('cambiarEstado', { id: o2.id, estado: 'anulado' }); es('anular libera el cupo', publico().fechasLlenas, []);
api('guardarAjustes', { valores: { maxPedidosDia: '' } });
var fijo = { nombre: 'R', telefono: '955555555' }, rs = []; for (i = 0; i < 6; i++) rs.push(pedir(uno, { datos: fijo }).ok); es('límite por teléfono', rs, [true, true, true, true, true, false]);

// ---------- Dos equipos a la vez ----------
var pc = api('entrar', { usuario: 'fran', clave: clave + '1' }).token, cel = api('entrar', { usuario: 'fran', clave: clave + '1', recordar: true }).token;
var como = (t, accion, d) => { token = t; return api(accion, d); };
es('sin sesión version', cliente('version').codigo, 'SESION');
var v0 = como(cel, 'version'); como(cel, 'estado'); var visto = JSON.parse(JSON.stringify(de('tipos', T)));
es('nada cambió', como(cel, 'version').version, v0.version);
var pcItem = Object.assign({}, visto, { nombre: 'Desde el PC', precios: { [A]: 11000 } });
es('el PC guarda', como(pc, 'guardar', { entidad: 'tipos', item: pcItem }).ok, true);
es('el celular nota el cambio', como(cel, 'version').version > v0.version, true);
es('el celular no pisa al PC', como(cel, 'guardar', { entidad: 'tipos', item: Object.assign({}, visto, { nombre: 'Desde el celular', precios: { [A]: 1 } }) }).codigo, 'CHOQUE');
como(cel, 'estado'); es('queda lo del PC', [de('tipos', T).nombre, de('tipos', T).precios[A].valor], ['Desde el PC', 11000]);
es('con lo último sí guarda', como(cel, 'guardar', { entidad: 'tipos', item: Object.assign({}, de('tipos', T), { nombre: 'T', precios: { [A]: 11500 } }) }).ok, true);
es('otro dato no choca', como(pc, 'guardar', { entidad: 'moldes', item: Object.assign({}, de('moldes', B), { personas: '22' }) }).ok, true);
var aj = Object.assign({}, D.ajustes); como(pc, 'guardarAjustes', { valores: { banco: 'PC' }, antes: { banco: aj.banco } });
es('ajustes no se pisan', como(cel, 'guardarAjustes', { valores: { banco: 'Cel' }, antes: { banco: aj.banco } }).codigo, 'CHOQUE');
es('ajuste distinto no choca', como(cel, 'guardarAjustes', { valores: { titular: 'Cel' }, antes: { titular: aj.titular } }).ok, true);
var vp = como(cel, 'version').versionPedidos; token = null; var o9 = pedir(uno, { datos: { nombre: 'N', telefono: '944444444' } });
if (o9.cambio) o9 = pedir(uno, { totalVisto: o9.calculo.total, datos: { nombre: 'N', telefono: '944444444' } });
es('pedido nuevo sube la versión', como(cel, 'version').versionPedidos > vp, true);
es('pedido avanza', como(pc, 'cambiarEstado', { id: o9.id, estado: 'abonado', desde: 'recibido' }).ok, true);
es('estado viejo choca', como(cel, 'cambiarEstado', { id: o9.id, estado: 'anulado', desde: 'recibido' }).codigo, 'CHOQUE');
var dur = Object.values(JSON.parse(ESTADO.props.SESIONES)).map(x => Math.round((x - Date.now()) / 3600000)); es('sesión recordada 30 días', [dur.includes(720), dur.includes(12)], [true, true]);
es('salir cierra solo ese equipo', [como(pc, 'salir').ok, como(pc, 'estado').codigo, como(cel, 'estado').ok], [true, 'SESION', true]);

// ---------- Sabores por torta ----------
token = api('entrar', { usuario: 'fran', clave: clave + '1' }).token;
['T', 'T2'].forEach((n, k) => guardar('tipos', Object.assign({}, D.tipos.find(x => x.nombre === n), { precios: { [A]: 10000 + k } })));
var SB = guardar('opciones', { nombre: 'Solo T', grupo: 'sabor', tipos: [T, 'inventada'] }).id;
es('guarda solo tortas que existen', de('opciones', SB).tipos, [T]);
es('sabores anteriores valen en todas', de('opciones', S1).tipos, []);
var con = (tipoId, s) => campos(coti({ torta: { moldeId: A, tipoId, opciones: [s] }, fecha: F }));
es('sabor en su torta', con(T, SB), []);
es('sabor en otra torta', con(T2, SB), ['sabor', 'sabor']);
es('sabor de todas', [con(T, S1), con(T2, S1)], [[], []]);
es('cliente recibe las tortas del sabor', publico().opciones.find(o => o.id === SB).tipos, [T]);
var hs = ESTADO.hojas.SaboresRellenosExtras; es('columna nueva con título', hs[0].includes('tipos'), true);
// Hoja creada por la versión anterior, sin la columna
var cT = hs[0].indexOf('tipos'); ESTADO.hojas.SaboresRellenosExtras = hs.map(f => f.filter((x, k) => k !== cT)); onEdit();
api('estado'); es('hoja antigua se lee completa', [D.opciones.length, D.opciones.every(o => o.tipos.length === 0)], [hs.filter((f, k) => k && f[0]).length, true]);
guardar('opciones', Object.assign({}, de('opciones', SB), { tipos: [T2] })); es('hoja antigua se actualiza sin perder nada', [de('opciones', SB).tipos, D.opciones.map(o => o.nombre).includes('S2'), ESTADO.hojas.SaboresRellenosExtras[0].includes('tipos')], [[T2], true, true]);
api('eliminar', { entidad: 'tipos', id: T2 }); es('si se elimina su torta, no pasa a todas', [de('opciones', SB).tipos, de('opciones', SB).motivoOculto !== '', con(T, SB)], [[T2], true, ['opciones', 'sabor']]);

// ---------- Rellenos creados antes ----------
var hr = ESTADO.hojas.SaboresRellenosExtras, nr = hr.length;
hr.push(hr[0].map(c => ({ id: 'viejo1', nombre: 'Relleno viejo', orden: 99, oculto: false, noDisponible: false, grupo: 'relleno', tipos: T })[c])); onEdit(); api('estado');
es('relleno viejo pasa a extra, oculto y sin perderse', [de('opciones', 'viejo1').grupo, de('opciones', 'viejo1').motivoOculto, publico().opciones.some(o => o.id === 'viejo1')], ['extra', 'Sin precio', false]);
guardar('opciones', Object.assign({}, de('opciones', 'viejo1'), { precios: { [A]: 700 } }));
es('con precio se cobra', coti({ torta: { moldeId: A, tipoId: T, opciones: [S1, 'viejo1'] }, fecha: F }).lineas.map(l => l.monto), [10000, 0, 700, 0]);

// ---------- Foto por torta ----------
var ft = api('subirFoto', { base64: jpg }).fotoId; guardar('tipos', Object.assign({}, de('tipos', T), { fotoId: ft, precios: { [A]: 10000 } }));
es('la torta muestra su foto', [publico().tipos.find(x => x.id === T).fotoUrl.includes(ft), 'fotoId' in publico().tipos.find(x => x.id === T)], [true, false]);
var ht = ESTADO.hojas.TiposTorta, cF = ht[0].indexOf('fotoId'); ESTADO.hojas.TiposTorta = ht.map(f => f.filter((x, k) => k !== cF)); onEdit(); api('estado');
es('hoja anterior de tortas se lee igual', [de('tipos', T).nombre, de('tipos', T).fotoId, de('tipos', T).precios[A].valor], ['T', '', 10000]);

// ---------- Mezcla propia ----------
var ing = (n, x) => guardar('opciones', Object.assign({ nombre: n, grupo: 'ingrediente', familia: 'fruta' }, x)).id;
var I1 = ing('I1'), I2 = ing('I2'), I3 = ing('I3'), I4 = ing('I4'), I5 = ing('I5'), IT = ing('IT', { tipos: ['nada', de('tipos', T).id] });
var otraT = guardar('tipos', { nombre: 'Otra', precios: { [A]: 5000 } }).id;
var mz = (ops, x) => coti({ torta: Object.assign({ moldeId: A, tipoId: T, mezcla: true, opciones: ops }, x), fecha: F });
es('familia inválida', guardar('opciones', { nombre: 'Z', grupo: 'ingrediente', familia: 'x' }).ok, false);
es('dos incluidos', [mz([I1, I2]).total, mz([I1, I2]).errores, mz([I1, I2]).lineas[1].texto], [10000, [], 'Mezcla propia: I1 y I2, con Crema']);
es('sin valor de adicional no se permite el tercero', campos(mz([I1, I2, I3])), ['ingrediente']);
guardar('moldes', Object.assign({}, de('moldes', A), { precios: { adicional: 1500 } }));
es('tercero y cuarto se cobran', [mz([I1, I2, I3]).total, mz([I1, I2, I3, I4]).total, mz([I1, I2, I3, I4]).lineas.map(l => l.monto)], [11500, 13000, [10000, 0, 1500, 1500, 0]]);
es('máximo por defecto', campos(mz([I1, I2, I3, I4, I5])), ['ingrediente']);
es('repetir ingrediente no engaña', mz([I1, I1, I2]).total, 10000);
es('mezcla vacía', campos(mz([])), ['ingrediente']);
es('sabor y mezcla a la vez', campos(mz([I1, S1])), ['ingrediente']);
es('ingredientes sin elegir mezcla', campos(coti({ torta: { moldeId: A, tipoId: T, opciones: [I1, I2, I3] }, fecha: F })), ['ingrediente', 'sabor']);
es('sabor de la casa sigue igual', coti({ torta: { moldeId: A, tipoId: T, opciones: [S1] }, fecha: F }).total, 10000);
es('ingrediente solo en su torta', [campos(mz([IT])), campos(mz([IT], { tipoId: otraT }))], [[], ['ingrediente', 'ingrediente']]);
es('mezcla con extra', mz([I1, I2, X1]).lineas.map(l => l.monto), [10000, 0, 300, 0]);
api('guardarAjustes', { valores: { ingredientesIncluidos: 3, maxIngredientes: 3, mezclaSiempre: '' } });
es('reglas editables', [mz([I1, I2, I3]).total, campos(mz([I1, I2, I3, I4])), mz([I1]).lineas[1].texto], [10000, ['ingrediente'], 'Mezcla propia: I1']);
api('guardarAjustes', { valores: { ingredientesIncluidos: '', maxIngredientes: '', mezclaSiempre: 'Crema' } });
es('valor en 0 es gratis', [guardar('moldes', Object.assign({}, de('moldes', A), { precios: { adicional: 0 } })).ok, mz([I1, I2, I3]).total], [true, 10000]);

// ---------- Cuchuflí por unidad y pack de 3 ----------
var CU = guardar('caja', { nombre: 'Cu', tipo: 'cuchufli', precios: { unidad: 600, pack3: 1500, docena: 5000, ciento: 9 } }).id;
es('cuchuflí solo unidad y pack', publico().caja.find(x => x.id === CU).precios, { unidad: 600, pack3: 1500 });
var cc = coti({ caja: [{ id: CU, variante: 'pack3', cantidad: 2 }, { id: CU, variante: 'unidad', cantidad: 1 }], fecha: F });
es('pack de 3 se cobra', [cc.total, cc.errores, cc.lineas[0].texto], [3600, [], 'Cu, bolsita de 3 x 2']);
es('cuchuflí por docena no se vende', campos(coti({ caja: [{ id: CU, variante: 'docena', cantidad: 1 }], fecha: F })), ['caja']);
var GA = guardar('caja', { nombre: 'Ga', tipo: 'galleta', precios: { unidad: 1, pack3: 2, docena: 3 } }).id;
es('galleta sin pack', publico().caja.find(x => x.id === GA).precios, { unidad: 1, docena: 3 });
guardar('caja', Object.assign({}, de('caja', GA), { tipo: 'cuchufli', precios: { unidad: 1, pack3: 7 } }));
es('al cambiar de tipo se ajustan los precios', publico().caja.find(x => x.id === GA).precios, { unidad: 1, pack3: 7 });
es('página de inicio', (api('guardarAjustes', { valores: { nosotros: 'Somos\ndos', horarios: 'Lunes', inicioTitulo: 'T', inicioProducto: 'x1' } }), ['nosotros', 'horarios', 'inicioTitulo', 'inicioTexto', 'inicioProducto'].map(k => publico().ajustes[k])), ['Somos\ndos', 'Lunes', 'T', '', 'x1']);
var KC = guardar('caja', { nombre: 'Caja 12', tipo: 'caja_cuchufli', precios: { caja: 6000, unidad: 1 } }).id;
es('caja de cuchuflí', [publico().caja.find(x => x.id === KC).precios, (c => [c.errores.length, c.lineas[0].texto, c.lineas[0].monto])(coti({ caja: [{ id: KC, variante: 'caja', cantidad: 2 }], fecha: F }))], [{ caja: 6000 }, [0, 'Caja 12, caja x 2', 12000]]);
es('nombre de la sección', [publico().ajustes.seccionDulces, (api('guardarAjustes', { valores: { seccionDulces: 'Otro' } }), publico().ajustes.seccionDulces)], ['Cuchuflí y dulces', 'Otro']);
print(ok + ' pruebas bien, ' + mal + ' con falla');
