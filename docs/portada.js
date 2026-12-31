"use strict";
// Bienvenida: logo al centro y ondas de agua. El menú aparece detrás de la onda, cuando el catálogo ya cargó.
window.PORTADA = (() => {
  const raiz = document.documentElement, portada = document.getElementById("portada"), agua = document.getElementById("agua"), app = document.getElementById("app");
  const nada = { abrir() {} };
  let saltar = /^#p=/.test(location.hash); // el link de un pedido va directo al pedido
  try { if (sessionStorage.getItem("sinPortada")) { saltar = true; sessionStorage.removeItem("sinPortada"); } } catch (e) { /* sin almacenamiento */ }
  if (saltar) { portada.remove(); agua.remove(); return nada; }

  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const logo = portada.querySelector("button"), foto = logo.querySelector("img");
  let inicio = 0; // momento en que el logo ya se ve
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
  let lista = false, apuro = false, abriendo = false, reloj = 0;
  const onda = () => { gota(15, 165); setTimeout(() => gota(10, 85), 190); };
  function abrirYa() {
    if (abriendo) return;
    abriendo = true;
    clearInterval(reloj);
    onda();
    setTimeout(() => portada.classList.add("se-va"), quieto ? 0 : 650);
    setTimeout(() => {
      app.style.setProperty("--centro", scrollY + innerHeight / 2 + "px");
      app.inert = false;
      raiz.classList.add("abre");
    }, quieto ? 100 : 950);
    setTimeout(() => agua.classList.add("se-va"), 3000);
    setTimeout(() => {
      viva = false;
      removeEventListener("resize", medir);
      raiz.classList.remove("con-portada", "abre");
      portada.remove(); agua.remove();
    }, 3700);
  }
  function intentar() {
    if (lista && inicio) setTimeout(abrirYa, apuro || quieto ? 0 : Math.max(0, 1500 - (performance.now() - inicio)));
  }
  // Todo parte cuando el logo está en pantalla: con internet lento no se pierde el comienzo.
  function empezar(t) {
    inicio = performance.now();
    portada.classList.add("llega");
    intentar();
    if (quieto) return;
    medir();
    addEventListener("resize", medir);
    previo = t; cuadro(t);
    setTimeout(() => { if (!abriendo) gota(12, 90); }, 250);
    reloj = setInterval(onda, 2800); // mientras carga el catálogo, el agua sigue
  }
  const logoListo = () => requestAnimationFrame(() => requestAnimationFrame(empezar));
  if (foto.complete) logoListo(); else { foto.onload = foto.onerror = logoListo; }
  logo.addEventListener("click", () => { if (abriendo || !inicio) return; apuro = true; if (lista) abrirYa(); else onda(); });

  return { /** El menú ya está dibujado: se puede mostrar. */ abrir() { lista = true; intentar(); } };
})();
