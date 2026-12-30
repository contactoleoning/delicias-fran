// Datos inventados SOLO para la copia local (python3 dev/servidor.py). Nunca se cargan en Google.
function cargarEjemplo(fotos) {
  const token = JSON.parse(doPost({ postData: { contents: JSON.stringify({ accion: 'entrar', usuario: s.usuario, clave: s.clave }) } }).getContent()).token;
  let n = 0;
  const api = (accion, d) => { const r = JSON.parse(doPost({ postData: { contents: JSON.stringify({ accion, token, ...d }) } }).getContent()); if (!r.ok) throw new Error(accion + ': ' + r.error); return r; };
  const g = (entidad, item) => api('guardar', { entidad, item }).id;
  const foto = () => api('subirFoto', { base64: fotos[n++ % fotos.length] }).fotoId;
  let D = api('estado').datos;
  const A = g('moldes', { nombre: 'Molde ejemplo chico', personas: '10' }), B = g('moldes', { nombre: 'Molde ejemplo grande', personas: '20-25' });
  D.tipos.slice(0, 3).forEach((t, i) => g('tipos', { ...t, precios: i === 2 ? { [A]: 15000 } : { [A]: 10000 + i * 2000, [B]: 20000 + i * 2000 } }));
  [['Sabor uno', 'sabor', 0, 0], ['Sabor dos', 'sabor'], ['Relleno uno', 'relleno'], ['Relleno dos', 'relleno'], ['Extra chico', 'extra', 1000, null], ['Extra doble', 'extra', 2000, 3000]]
    .forEach(([nombre, grupo, a, b]) => g('opciones', { nombre, grupo, precios: { [A]: a, [B]: b } }));
  ['basico', 'basico', 'medio', 'premium'].forEach((nivel, i) => g('disenos', { nombre: 'Diseño ejemplo ' + (i + 1), nivel, modoPrecio: 'unico', fotoId: foto(), precios: { unico: 3000 * (i + 1) } }));
  Object.entries({ galleta: 'Galleta ejemplo', alfajor: 'Alfajor ejemplo', cuchufli: 'Cuchuflí ejemplo' }).forEach(([tipo, nombre], i) => g('caja', { tipo, nombre, fotoId: i ? foto() : '', precios: { unidad: 500, docena: 5500, ciento: i ? 40000 : null } }));
  D.categorias.slice(0, 2).forEach((c, i) => { g('productos', { nombre: 'Producto ejemplo ' + (i * 2 + 1), categoriaId: c.id, fotoId: foto(), precios: { unico: 12000 } }); g('productos', { nombre: 'Producto ejemplo ' + (i * 2 + 2), categoriaId: c.id, noDisponible: i === 1, precios: { unico: 9000 } }); });
  D.zonas.slice(0, 3).forEach((z, i) => g('zonas', { ...z, precios: { valor: 2000 + i * 1500 } }));
  api('guardarAjustes', { valores: { abonoPct: 50, diasMinimos: 3, maxSabores: 1, disenoEspecialActivo: true, vigenciaDias: 7, whatsapp: '900000000', banco: 'Banco Ejemplo', tipoCuenta: 'Cuenta vista', numeroCuenta: '000000', rut: '1-9', titular: 'Titular Ejemplo', condiciones: 'Condición de ejemplo.' } });
}
