/* VISTA PREVIA · el supuesto tal como saldrá en la web, sin guardar y sin enviar resultados */
import { h, ventana, ocupado, boton, avisar, prefs } from './ui.js';
import * as py from './py.js';
import { terminar } from './texto.js';
import { doc } from './documento.js';

/* No hacen falta para verlo y guardan datos o avisan fuera (sincronización, telemetría, impugnaciones, app) */
const FUERA = /<script\b[^>]*\bsrc="[^"]*\/(?:pwa|app-sync|sync-config|app-uso|app-telemetria|telemetria-config|app-impugnar|impugnaciones-config)\.js[^"]*"[^>]*>\s*<\/script>/gi;
/* Dentro del marco no hay almacén del navegador: se le da uno que se olvida al cerrar */
function preparar(n) {
    const almacen = () => { const m = new Map(); return { getItem: k => m.has(String(k)) ? m.get(String(k)) : null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: k => { m.delete(String(k)); }, clear: () => m.clear(), key: i => [...m.keys()][i] || null, get length() { return m.size; } }; };
    ['localStorage', 'sessionStorage'].forEach(k => Object.defineProperty(window, k, { value: almacen(), configurable: true }));
    window.addEventListener('load', () => setTimeout(() => { if (n > 0 && typeof window.jump === 'function') window.jump(n); }, 60));
}
export function conArreglos(html, base, n) {
    const cabeza = '<base href="' + base + '"><script>(' + preparar + ')(' + (n | 0) + ')</' + 'script>';
    return html.replace(FUERA, '').replace(/<head[^>]*>/i, m => m + cabeza);
}
export async function ver() {
    if (!doc.datos) return; await terminar(); let r;
    try { r = await ocupado('Preparando la vista previa…', () => py.llamar('vista_previa', { datos: doc.datos })); } catch (e) { return avisar('Vista previa', 'No he podido preparar la vista previa:\n\n' + e.message); }
    const html = conArreglos(r.html, new URL('../supuestos/', location.href).href, doc.sel.pregunta);
    const marco = h('iframe', { title: 'Vista previa del supuesto', sandbox: 'allow-scripts allow-modals allow-forms allow-popups', referrerpolicy: 'no-referrer' }), hueco = h('div.hueco', marco);
    const ancho = movil => { hueco.classList.toggle('movil', movil); bMovil.setAttribute('aria-pressed', String(movil)); bAncho.setAttribute('aria-pressed', String(!movil)); prefs.poner('vistaMovil', movil); };
    const bAncho = boton('Ordenador', () => ancho(false)), bMovil = boton('Móvil', () => ancho(true));
    const escuchar = e => { if (e.source === marco.contentWindow && e.data === 'vista-lista') marco.contentWindow.postMessage({ html }, '*'); };
    addEventListener('message', escuchar); marco.src = 'vista.html';
    ventana({ titulo: 'Vista previa', ancho: 'entera', clase: 'vista', cuerpo: [h('div.fila.vista-barra', h('span.par', bAncho, bMovil), h('span.menudo', (doc.sucio ? 'Con los cambios sin guardar. ' : '') + 'Aquí no se envían resultados.' + (r.faltan.length ? ' Faltan imágenes: ' + r.faltan.join('; ') : ''))), hueco], alCerrar: () => { removeEventListener('message', escuchar); } });
    ancho(prefs.leer('vistaMovil', false));
}
