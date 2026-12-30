// Imita lo mínimo de los servicios de Google para probar Code.gs en este computador.
// ESTADO guarda todo y se puede pasar a JSON entre solicitudes.
var ESTADO = { hojas: {}, props: {}, cache: {}, archivos: {}, carpetas: {}, n: 0 };

function sha256Bytes(m) {
  var K = [], H = [], n = 2, r = x => ((x - Math.floor(x)) * 4294967296) | 0;
  while (K.length < 64) {
    var primo = true; for (var i = 2; i * i <= n; i++) if (n % i === 0) { primo = false; break; }
    if (primo) { if (H.length < 8) H.push(r(Math.pow(n, 1 / 2))); K.push(r(Math.pow(n, 1 / 3))); } n++;
  }
  var l = m.length, a = m.slice(); a.push(128); while (a.length % 64 !== 56) a.push(0);
  var bits = l * 8; for (var s = 56; s >= 0; s -= 8) a.push(Math.floor(bits / Math.pow(2, s)) & 255);
  var R = (x, c) => (x >>> c) | (x << (32 - c));
  for (var o = 0; o < a.length; o += 64) {
    var w = []; for (var t = 0; t < 64; t++) {
      if (t < 16) w[t] = (a[o + t * 4] << 24) | (a[o + t * 4 + 1] << 16) | (a[o + t * 4 + 2] << 8) | a[o + t * 4 + 3];
      else { var x = w[t - 15], y = w[t - 2];
        w[t] = (w[t - 16] + (R(x, 7) ^ R(x, 18) ^ (x >>> 3)) + w[t - 7] + (R(y, 17) ^ R(y, 19) ^ (y >>> 10))) | 0; } }
    var h = H.slice(); for (t = 0; t < 64; t++) {
      var T1 = (h[7] + (R(h[4], 6) ^ R(h[4], 11) ^ R(h[4], 25)) + ((h[4] & h[5]) ^ (~h[4] & h[6])) + K[t] + w[t]) | 0;
      var T2 = ((R(h[0], 2) ^ R(h[0], 13) ^ R(h[0], 22)) + ((h[0] & h[1]) ^ (h[0] & h[2]) ^ (h[1] & h[2]))) | 0;
      h = [(T1 + T2) | 0, h[0], h[1], h[2], (h[3] + T1) | 0, h[4], h[5], h[6]]; }
    for (t = 0; t < 8; t++) H[t] = (H[t] + h[t]) | 0;
  }
  return [].concat(...H.map(v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]));
}
var utf8 = t => Array.from(unescape(encodeURIComponent(t))).map(c => c.charCodeAt(0));
var conSigno = b => b.map(x => x > 127 ? x - 256 : x);
var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

var Utilities = {
  Charset: { UTF_8: 1 }, DigestAlgorithm: { SHA_256: 1 },
  getUuid: () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)),
  computeDigest: (a, t) => conSigno(sha256Bytes(utf8(t))),
  computeHmacSha256Signature: (v, k) => {
    k = utf8(k); if (k.length > 64) k = sha256Bytes(k); while (k.length < 64) k.push(0);
    return conSigno(sha256Bytes(k.map(x => x ^ 92).concat(sha256Bytes(k.map(x => x ^ 54).concat(utf8(v))))));
  },
  base64Encode: b => { var r = ''; b = b.map(x => x & 255); for (var i = 0; i < b.length; i += 3) {
    var n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
    r += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '='); } return r; },
  base64Decode: s => { if (!/^[A-Za-z0-9+/]+=*$/.test(s)) throw new Error('base64'); var r = [], n = 0, k = 0;
    for (var c of s.replace(/=/g, '')) { n = (n << 6) | B64.indexOf(c); k += 6; if (k >= 8) { k -= 8; r.push((n >> k) & 255); n &= (1 << k) - 1; } } return conSigno(r); },
  formatDate: (d, zona) => { var x = new Date(d.getTime() - 3 * 3600000); return x.toISOString().slice(0, 10); }, // horario de verano, basta para probar
  newBlob: (bytes, mime, nombre) => ({ bytes, mime, nombre })
};

// Igual que Sheets: el apóstrofo fuerza texto; sin él, "=..." es fórmula y "007" es número.
function entradaCelda(v) {
  if (typeof v !== 'string') return v;
  if (v[0] === "'") return v.slice(1);
  if (v[0] === '=') return '#FORMULA';
  if (v !== '' && !isNaN(Number(v))) return Number(v);
  return v;
}
function Hoja(n) { this.n = n; }
Hoja.prototype = {
  get d() { return ESTADO.hojas[this.n]; },
  getLastRow() { for (var i = this.d.length; i > 0; i--) if (this.d[i - 1].some(c => c !== '')) return i; return 0; },
  getMaxRows() { return Math.max(1000, this.d.length); }, insertRowsAfter() {}, setFrozenRows() {},
  getDataRange() { ESTADO.lecturas = (ESTADO.lecturas || 0) + 1; var f = this.getLastRow(); return { getValues: () => this.d.slice(0, f).map(x => x.slice()) }; },
  getRange(f, c, nf, nc) { var h = this; return {
    setValues(v) {
      if (v.length !== nf || v.some(x => x.length !== nc)) throw new Error('Tamaño de rango distinto');
      v.forEach((fila, i) => { while (h.d.length < f + i) h.d.push(Array(nc).fill('')); fila.forEach((x, j) => { h.d[f - 1 + i][c - 1 + j] = entradaCelda(x); }); });
      return this;
    }, setFontWeight() { return this; } }; }
};
var SpreadsheetApp = {
  getActiveSpreadsheet: () => ({ getSheetByName: n => ESTADO.hojas[n] ? new Hoja(n) : null,
    insertSheet: n => { ESTADO.hojas[n] = []; return new Hoja(n); }, toast() {} }), flush() {}
};
var PropertiesService = { getScriptProperties: () => ({ getProperty: k => k in ESTADO.props ? ESTADO.props[k] : null,
  setProperty: (k, v) => { if (v.length > 9000) throw new Error('Propiedad muy grande'); ESTADO.props[k] = v; }, deleteProperty: k => { delete ESTADO.props[k]; } }) };
var CacheService = { getScriptCache: () => ({ get: k => ESTADO.cache[k] && ESTADO.cache[k].hasta > Date.now() ? ESTADO.cache[k].v : null,
  put: (k, v, s) => { ESTADO.cache[k] = { v, hasta: Date.now() + s * 1000 }; }, remove: k => { delete ESTADO.cache[k]; } }) };
var bloqueado = false;
var LockService = { getScriptLock: () => ({ tryLock: () => { if (bloqueado) return false; return (bloqueado = true); }, releaseLock: () => { bloqueado = false; } }) };
var ContentService = { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; }, getContent: () => t }) };
var carpeta = id => ({ getId: () => id, isTrashed: () => false, createFile: b => {
  var f = 'foto' + (++ESTADO.n) + '_simulada'; ESTADO.archivos[f] = { carpeta: id, mime: b.mime, base64: Utilities.base64Encode(b.bytes), publica: false, papelera: false }; return archivo(f); } });
var archivo = id => { var a = ESTADO.archivos[id]; if (!a) throw new Error('No existe'); return { getId: () => id,
  getBlob: () => ({ getBytes: () => Utilities.base64Decode(a.base64), getContentType: () => a.mime }),
  setSharing: () => { a.publica = true; }, setTrashed: v => { a.papelera = v; },
  getParents: () => { var q = [carpeta(a.carpeta)]; return { hasNext: () => q.length > 0, next: () => q.shift() }; } }; };
var DriveApp = { Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 }, getFileById: archivo,
  getFolderById: id => { if (!ESTADO.carpetas[id]) throw new Error('No existe'); return carpeta(id); },
  createFolder: n => { var id = 'carpeta' + (++ESTADO.n); ESTADO.carpetas[id] = n; return carpeta(id); } };
var console = { error: x => { ESTADO.ultimoError = String(x); }, warn() {}, log: print };
