// Ejecuta una solicitud contra Code.gs con el estado guardado. Lo usa servidor.py.
const [raiz, estado, solicitud] = arguments;
load(raiz + '/dev/google-simulado.js'); load(raiz + '/apps-script/Code.gs');
const previo = readFile(estado); if (previo) ESTADO = JSON.parse(previo);
const s = JSON.parse(readFile(solicitud));
let r;
if (s.preparar) { prepararHojas(); guardarCredenciales_(s.usuario, s.clave); if (s.fotos) { load(raiz + '/dev/ejemplo.js'); cargarEjemplo(s.fotos); } r = '{}'; }
else r = (s.metodo === 'GET' ? doGet() : doPost({ postData: { contents: s.cuerpo } })).getContent();
print(JSON.stringify({ r, estado: JSON.stringify(ESTADO) }));
