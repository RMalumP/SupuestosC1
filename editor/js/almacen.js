/* LO QUE SE GUARDA EN ESTE NAVEGADOR (IndexedDB)
     locales     archivos guardados aquí y aún sin publicar      { ruta, bytes | null, sha, base, subido, t }
     borradores  el supuesto abierto, con lo que no se ha guardado { clave, datos, t, … }
     blobs       copia de los archivos bajados de GitHub          { sha, bytes }
     papelera    preguntas y supuestos borrados                   { id, que, titulo, ruta, datos, t, … } (papelera.js)
   Aquí nunca va la sesión: vive en api.js. */
const CAJONES = { locales: 'ruta', borradores: 'clave', blobs: 'sha', papelera: 'id' };
let base = null; const memoria = { locales: new Map(), borradores: new Map(), blobs: new Map(), papelera: new Map() };
export let soloMemoria = false;

/* Cada cuenta tiene lo suyo, aunque compartan ordenador */
export async function abrir(alias) {
    try {
        base = await new Promise((ok, mal) => {
            const p = indexedDB.open('editor-supuestos' + (alias ? '-' + alias : ''), 2);
            p.onupgradeneeded = () => Object.entries(CAJONES).forEach(([n, k]) => { if (!p.result.objectStoreNames.contains(n)) p.result.createObjectStore(n, { keyPath: k }); });
            p.onsuccess = () => ok(p.result); p.onerror = () => mal(p.error); p.onblocked = () => mal(new Error('bloqueada'));
        });
        base.onversionchange = () => base.close();
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) { soloMemoria = true; }                             // navegación privada antigua: se trabaja, pero al cerrar se pierde
}
function hacer(cajon, modo, fn) {
    if (!base) return Promise.resolve(fn(null));
    return new Promise((ok, mal) => { const t = base.transaction(cajon, modo), p = fn(t.objectStore(cajon)); t.oncomplete = () => ok(p && p.result); t.onerror = t.onabort = () => mal(t.error || new Error('No queda sitio en este navegador.')); });
}
export const poner = (cajon, x) => hacer(cajon, 'readwrite', s => s ? s.put(x) : void memoria[cajon].set(x[CAJONES[cajon]], x));
export const leer = (cajon, k) => hacer(cajon, 'readonly', s => s ? s.get(k) : memoria[cajon].get(k));
export const quitar = (cajon, k) => hacer(cajon, 'readwrite', s => s ? s.delete(k) : void memoria[cajon].delete(k));
export const todos = cajon => hacer(cajon, 'readonly', s => s ? s.getAll() : [...memoria[cajon].values()]);
export const claves = cajon => hacer(cajon, 'readonly', s => s ? s.getAllKeys() : [...memoria[cajon].keys()]);
