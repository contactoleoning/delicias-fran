"use strict";
// Bienvenida: saludo, logo y ondas de agua. Se entra con el botón, con el logo o esperando: a los pocos segundos se abre sola.
// El menú aparece lento, detrás de la onda.
window.PORTADA = (() => {
  const raiz = document.documentElement, portada = document.getElementById("portada"), agua = document.getElementById("agua"), app = document.getElementById("app");
  const nada = { abrir() {} };
  let saltar = /^#p=/.test(location.hash); // el link de un pedido va directo al pedido
  try { if (sessionStorage.getItem("sinPortada")) { saltar = true; sessionStorage.removeItem("sinPortada"); } } catch (e) { /* sin almacenamiento */ }
  if (saltar) { portada.remove(); agua.remove(); return nada; }

  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SEGUNDOS = 7; // tiempo para leer antes de entrar solo
  const logo = portada.querySelector(".logo"), pasar = portada.querySelector(".pasar"), foto = logo.querySelector("img");
  raiz.classList.add("con-portada");
  app.inert = true;

  /* ---------- Agua: cada punto se mueve según sus vecinos, como en un lago ---------- */
  const PUNTO = 4, PASO = 1000 / 60, ctx = agua.getContext("2d");
  let w = 0, alto = 0, antes, ahora, luego, img, ancho = 0, activa = false, viva = true, previo = 0, resto = 0;
  function medir() {
    if (innerWidth === ancho) return; // en celulares la barra del navegador cambia solo el alto
    ancho = innerWidth;
    w = agua.width = Math.max(64, Math.floor(innerWidth / PUNTO));
    alto = agua.height = Math.max(64, Math.floor(innerHeight / PUNTO));
    antes = new Float32Array(w * alto); ahora = new Float32Array(w * alto); luego = new Float32Array(w * alto);
    img = ctx.createImageData(w, alto);
  }
  function gota(radio, fuerza) {
    if (quieto || !viva) return;
    const c = logo.getBoundingClientRect(), caja = agua.getBoundingClientRect();
    const gx = Math.floor((c.left + c.width / 2) / caja.width * w), gy = Math.floor((c.top + c.height / 2) / caja.height * alto);
    for (let dy = -radio; dy <= radio; dy++) for (let dx = -radio; dx <= radio; dx++) {
      const x = gx + dx, y = gy + dy, d = Math.hypot(dx, dy);
      if (d < radio && x > 1 && y > 1 && x < w - 2 && y < alto - 2) ahora[y * w + x] -= fuerza * (0.5 + 0.5 * Math.cos(Math.PI * d / radio));
    }
    activa = true;
  }
  function mover() {
    let energia = 0;
    for (let y = 1; y < alto - 1; y++) for (let i = y * w + 1, fin = i + w - 2; i < fin; i++) {
      const v = ((ahora[i - 1] + ahora[i + 1] + ahora[i - w] + ahora[i + w]) * 0.5 - antes[i]) * 0.986;
      luego[i] = v;
      if (Math.abs(v) > energia) energia = Math.abs(v);
    }
    [antes, ahora, luego] = [ahora, luego, antes];
    if (energia < 0.04) activa = false;
  }
  function dibujar() {
    const d = img.data;
    for (let y = 1; y < alto - 1; y++) for (let i = y * w + 1, fin = i + w - 2; i < fin; i++) {
      const s = ahora[i - 1] - ahora[i + 1] + ahora[i - w] - ahora[i + w], p = i * 4;
      const luz = s > 0 ? Math.min(1, s * 0.03) : 0, sombra = s < 0 ? Math.min(1, -s * 0.035) : 0;
      d[p] = 246 + luz * 9 - sombra * 26;
      d[p + 1] = 216 + luz * 39 - sombra * 58;
      d[p + 2] = 222 + luz * 33 - sombra * 46;
      d[p + 3] = Math.min(235, Math.abs(s) * 2.6 + Math.abs(ahora[i]) * 1.15);
    }
    ctx.putImageData(img, 0, 0);
  }
  function cuadro(t) {
    if (!viva) return;
    // Misma velocidad en pantallas de 60 y de 120 cuadros por segundo.
    resto = Math.min(resto + t - previo, PASO * 4); previo = t;
    let hubo = false;
    while (resto >= PASO) { resto -= PASO; if (activa) { mover(); hubo = true; } }
    if (hubo) dibujar();
    requestAnimationFrame(cuadro);
  }

  /* ---------- Secuencia ---------- */
  let lista = false, tocado = false, abriendo = false, reloj = 0, segundero = 0, quedan = SEGUNDOS;
  const pista = portada.querySelector(".pista [role=status]"), cuenta = portada.querySelector(".cuenta");
  const onda = () => { if (document.hidden) return; gota(15, 165); setTimeout(() => gota(10, 85), 190); };
  function abrirYa() {
    if (abriendo) return;
    abriendo = true;
    clearInterval(reloj); clearInterval(segundero);
    onda();
    const espera = quieto ? 0 : 1300; // la onda sale primero; después asoma el menú
    setTimeout(() => portada.classList.add("se-va"), quieto ? 0 : 600);
    setTimeout(() => {
      const c = logo.getBoundingClientRect();
      app.style.setProperty("--centro", scrollY + c.top + c.height / 2 + "px");
      raiz.classList.add("abre");
    }, espera);
    setTimeout(() => { app.inert = false; }, espera + 1200); // un segundo toque no elige algo que aún no se ve
    setTimeout(() => agua.classList.add("se-va"), espera + 1800);
    setTimeout(() => {
      viva = false;
      removeEventListener("resize", medir);
      raiz.classList.remove("con-portada", "abre");
      portada.remove(); agua.remove();
    }, espera + 4800);
  }
  function entrar() {
    if (abriendo || tocado) return;
    tocado = true;
    clearInterval(segundero);
    cuenta.textContent = "";
    if (lista) { pista.textContent = ""; abrirYa(); } else { onda(); pista.textContent = "Cargando…"; }
  }
  function contar() {
    const ver = () => { cuenta.textContent = " en " + quedan + (quedan === 1 ? " segundo" : " segundos"); };
    ver();
    // Si la persona está mirando otra pestaña, la cuenta espera.
    segundero = setInterval(() => { if (document.hidden) return; quedan--; if (quedan > 0) ver(); else entrar(); }, 1000);
  }
  // Todo parte cuando el logo está en pantalla: con internet lento no se pierde el comienzo.
  function empezar(t) {
    portada.classList.add("llega");
    contar();
    if (quieto) return;
    medir();
    addEventListener("resize", medir);
    previo = t; cuadro(t);
    setTimeout(() => { if (!abriendo) gota(12, 90); }, 250);
    reloj = setInterval(onda, 2800); // el agua sigue hasta entrar
  }
  const logoListo = () => requestAnimationFrame(() => requestAnimationFrame(empezar));
  if (foto.complete) logoListo(); else { foto.onload = foto.onerror = logoListo; }
  logo.addEventListener("click", entrar);
  pasar.addEventListener("click", entrar);

  return { /** El menú ya está dibujado: se puede mostrar apenas entren. */ abrir() { lista = true; if (tocado) abrirYa(); } };
})();
