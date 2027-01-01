"use strict";
// Una sola dirección: la antigua (GitHub) y la que lleva "www" pasan a deliciasfran.cl.
// Conserva el panel (/admin/) y los links de pedidos (#p=...).
if (["contactoleoning.github.io", "www.deliciasfran.cl"].includes(location.hostname)) {
  location.replace("https://deliciasfran.cl" + location.pathname.replace(/^\/delicias-fran(?=\/|$)/, "") + location.search + location.hash);
}
