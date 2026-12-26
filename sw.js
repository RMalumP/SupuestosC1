// La lista de supuestos se lee de supuestos-datos.js (el mismo archivo que pinta el menú):
// dar de alta un supuesto ahí basta para que funcione sin conexión. Si ese archivo cambia,
// el navegador detecta una versión nueva de este service worker por sí solo.
importScripts("datos/supuestos-datos.js", "config/version.js");
const VERSION = self.SUPC1_VERSION;
const CACHE = "supuestos-c1-" + VERSION;
const PRECACHE_BASE = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/tema-menu.css",
  "css/tema-resultados.css",
  "css/base-supuesto.css",
  "css/tema-supuesto.css",
  "css/pagina-supuesto.css",
  "css/pagina-estudio.css",
  "js/prefs.js",
  "config/telemetria-config.js",
  "js/app-telemetria.js",
  "js/app-impugnar.js",
  "js/app-impugnaciones.js",
  "js/impug-hoja.js",
  "config/impugnaciones-config.js",
  "config/sugerencias-config.js",
  "sugerencias.html",
  "impugnaciones/impugnaciones.html",
  "css/pagina-impugnaciones.css",
  "js/app-uso.js",
  "js/app-subrayado.js",
  "css/subrayado.css",
  "js/app-comparar.js",
  "js/app-cambios.js",
  "js/app-estudio.js",
  "js/practica-datos.js",
  "js/pagina-supuesto.js",
  "js/app-repaso.js",
  "js/app-practicar.js",
  "js/app-sync.js",
  "config/sync-config.js",
  "config/version.js",
  "datos/normas-datos.js",
  "datos/impugnaciones-datos.js",
  "datos/temas-datos.js",
  "datos/comparar-datos.js",
  "datos/titulos-datos.js",
  "datos/boe-datos.js",
  "novedades.html",
  "css/pagina-novedades.css",
  "js/app-novedades.js",
  "js/htmldiff.js",
  "mi-estudio.html",
  "practicar.html",
  "repaso.html",
  "privacidad.html",
  "condiciones.html",
  "js/pwa.js",
  "js/migracion.js",
  "js/app-menu.js",
  "js/apartados.js",
  "js/app-supuesto.js",
  "js/motor-supuesto.js",
  "datos/supuestos-datos.js",
  // Solo las fuentes que usan las páginas; las demás (cursivas, Caveat, Source Serif…)
  // se guardan la primera vez que un texto las pide.
  "fuentes/fuentes.css",
  "fuentes/jetbrains-mono-normal-400-latin.woff2",
  "fuentes/playfair-display-normal-400-latin.woff2",
  "fuentes/public-sans-latin-1.woff2",
  "fuentes/public-sans-latin-3.woff2",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/logo.svg",
  "icons/logo-claro.svg",
  "resultados/resultados.html"
];
const LISTA = self.SUPUESTOS_DATOS && self.SUPUESTOS_DATOS.lista || [];
const PRECACHE = PRECACHE_BASE.concat(LISTA.map(it => "supuestos/" + it.archivo + ".html"));
// Imágenes de los supuestos (las anota el editor en «imagenes» al guardar): se guardan
// también para verlas sin conexión, pero una que falte no impide instalar el resto.
const IMAGENES = LISTA.reduce((todas, it) => todas.concat(Array.isArray(it.imagenes) ? it.imagenes : []), []);

// Igual con la calculadora de plazos: sin conexión se abre aunque no se haya visitado antes.
const OPCIONALES = IMAGENES.concat("calculadora/plazos/");

self.addEventListener("install", e => {
  // Primera instalación: se activa ya. Si había una versión anterior, espera a
  // que la persona pulse «Actualizar» (ver pwa.js) para no cambiar nada a mitad de un examen.
  // Cada archivo se pide a la red saltándose la caché HTTP del navegador
  // (cache: "reload"): GitHub Pages deja copias de hasta 10 minutos y, justo
  // después de publicar, la versión nueva podía guardar archivos de la vieja.
  const fresco = u => new Request(u, { cache: "reload" });
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE.map(fresco))
    .then(() => Promise.all(OPCIONALES.map(u => c.add(fresco(u)).catch(() => {}))))).then(() => {
    if (!self.registration.active) self.skipWaiting();
  }));
});

self.addEventListener("message", e => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("supuestos-c1-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* ¿La web publicada sigue siendo la versión instalada? Si ya hay una nueva, no se guarda
   nada suyo en la caché de esta: se mezclaban archivos de las dos (un supuesto viejo con el
   motor nuevo) antes de pulsar «Actualizar». Lo que se publica SIN subir el número (textos
   de un supuesto, el menú…) se sigue refrescando solo. La consulta sale siempre DESPUÉS de
   recibir el archivo, y espera un momento para servir a todos los de la misma página. */
let consulta = null;
function mismaVersion() {
  if (!consulta) {
    consulta = new Promise(ok => setTimeout(ok, 400)).then(() => {
      consulta = null;      // lo que llegue a partir de ahora necesita otra consulta
      return fetch("config/version.js", { cache: "no-store" });
    }).then(r => r.ok ? r.text() : "")
      .then(t => (/SUPC1_VERSION\s*=\s*"([^"]+)"/.exec(t) || [])[1] === VERSION)
      .catch(() => false);
  }
  return consulta;
}
// Los archivos propios se guardan sin lo que va tras «?»: «?practicar=falladas» dejaba otra copia del mismo supuesto.
function claveCache(req) {
  const u = new URL(req.url);
  return u.origin === self.location.origin ? u.origin + u.pathname : req;
}

// Stale-while-revalidate: responde desde caché y actualiza en segundo plano.
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || !req.url.startsWith("http")) return;
  // Lo que se pide sin caché es para saber qué hay ahora en la web: así ve el editor si ya ha salido lo publicado.
  if (req.cache === "no-store") return;
  const propio = new URL(req.url).origin === self.location.origin;
  // El editor (y el Python que usa) no se guarda: va siempre con lo último publicado.
  if (propio && /^(editor|Py)(\/|$)/.test(req.url.slice(self.registration.scope.length))) return;
  // Datos en vivo de otros sitios (API de Google Drive, hoja de resultados…): siempre de la red,
  // nunca de la caché, para no servir copias antiguas. Solo se guardan las imágenes externas (logotipo).
  if (!propio && req.destination !== "image") return;
  const cache = caches.open(CACHE);
  // Las novedades legislativas cambian solas cada día, sin versión nueva: primero la red, y lo guardado si no hay conexión.
  if (propio && new URL(req.url).pathname.match(/\/datos\/boe-(datos|anteriores)\.js$/)) {
    e.respondWith(fetch(req, { cache: "no-cache" }).then(res => {
      if (res.ok) { const copia = res.clone(); e.waitUntil(cache.then(c => c.put(claveCache(req), copia))); return res; }
      throw new Error(res.status);
    }).catch(() => cache.then(c => c.match(req, { ignoreSearch: true })).then(r => r || Response.error())));
    return;
  }
  const guardado = cache.then(c => c.match(req, { ignoreSearch: true }));
  const red = fetch(req);
  e.respondWith(guardado.then(hit => hit || red.catch(err => {
    // Página sin guardar y sin conexión: se va al menú (por su dirección, para que cargue con su diseño)
    if (req.mode === "navigate") return Response.redirect(self.registration.scope);
    throw err;
  })));
  // Refresco en segundo plano: sigue aunque la página ya tenga su respuesta
  e.waitUntil(red.then(res => {
    if (!res || !(res.ok || res.type === "opaque")) return;
    const copia = res.clone();
    return (propio ? mismaVersion() : Promise.resolve(true))
      .then(si => si && cache.then(c => c.put(claveCache(req), copia)));
  }).catch(() => {}));
});
