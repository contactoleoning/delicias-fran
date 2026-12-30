// Genera un PDF de muestra: jsc dev/prueba-pdf.js -- <raíz> <salida> [ítems extra] [logo.jpg de 282x74]
var window = this; var pesos = n => '$' + String(n).replace(/\B(?=(\d{3})+$)/g, '.'); window.DF = { pesos, montoLinea: l => l.monto === null ? 'A convenir' : pesos(l.monto) };
load(arguments[0] + '/docs/pdf.js');
var l = [{ grupo: 'torta', texto: 'Torta Bizcocho, Molde ejemplo (10 personas)', monto: 10000 }, { grupo: 'libre', texto: 'Ítem con (paréntesis) \\ y ñandú “comillas” 🎂 ' + 'muy largo '.repeat(20), monto: 1234567 }];
for (var i = 0; i < Number(arguments[2] || 0); i++) l.push({ grupo: 'libre', texto: 'Ítem ' + i, monto: 1000 });
l.push({ grupo: 'entrega', texto: 'Despacho a Ñuñoa', monto: 3000 });
var p = { tipo: 'cotizacion', numero: 12, creado: '2026-12-31T01:00:00Z', fecha: '2027-01-15', nombre: 'María Muñoz', mensaje: '¡Feliz cumpleaños!', lineas: l, confirmar: [], abonoPct: 50, total: 1247567, abono: 623784, saldo: 623783, vence: '2027-01-07', condiciones: 'Condición de ejemplo uno.\nCondición dos: ' + 'texto largo de ejemplo '.repeat(12) };
var b = DF.pdfBytes(DF.documento(p, { negocioNombre: 'Delicias Fran', negocioBajada: 'Pastelería y Repostería', negocioUbicacion: 'Peñalolén, Santiago' }, { banco: 'Banco Ejemplo', tipoCuenta: 'Vista', numeroCuenta: '000123', rut: '1-9', titular: 'Titular Ejemplo', correo: 'a@b.cl' }), arguments[3] ? { bytes: readFile(arguments[3], 'binary'), w: 282, h: 74 } : null);
writeFile(arguments[1], b); print(b.length + ' bytes');
