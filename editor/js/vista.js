/* VISTA PREVIA · el supuesto tal como saldrá en la web, sin guardar y sin enviar resultados
   En pantallas anchas está siempre a la derecha y se pone al día sola; en las demás se abre en una ventana. */
import { h, ventana, ocupado, boton, avisar, prefs, vaciar } from './ui.js';
import * as py from './py.js';
import { terminar } from './texto.js';
import { doc } from './documento.js';
import { concentrado } from './aspecto.js';

/* No hacen falta para verlo y guardan datos o avisan fuera (sincronización, telemetría, impugnaciones, app) */
const FUERA = /<script\b[^>]*\bsrc="[^"]*\/(?:pwa|app-sync|sync-config|app-uso|app-telemetria|telemetria-config|app-impugnar|impugnaciones-config)\.js[^"]*"[^>]*>\s*<\/script>/gi;
/* Dentro del marco no hay almacén del navegador: se le da uno que se olvida al cerrar.
   Las preguntas y las respuestas salen en el orden en que están escritas (en el examen se barajan), para que la A de
   aquí sea la A de la ficha y no cambien de sitio cada vez que se pone al día. Después, el azar vuelve a ser azar.
   Se le puede pedir que vaya a otra pregunta y avisa cuando ya está pintado. */
function preparar(n) {
    const almacen = () => { const m = new Map(); return { getItem: k => m.has(String(k)) ? m.get(String(k)) : null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: k => { m.delete(String(k)); }, clear: () => m.clear(), key: i => [...m.keys()][i] || null, get length() { return m.size; } }; };
    ['localStorage', 'sessionStorage'].forEach(k => Object.defineProperty(window, k, { value: almacen(), configurable: true }));
    const azar = Math.random; Math.random = () => 0.999999;
    const ir = i => { if (typeof window.jump === 'function' && typeof questions !== 'undefined' && questions[i]) window.jump(i); };      // recién añadida, esta página aún no la tiene
    window.addEventListener('message', e => { if (e.source === window.parent && e.data && typeof e.data.ir === 'number') ir(e.data.ir); });
    window.addEventListener('load', () => setTimeout(() => { Math.random = azar; ir(n); setTimeout(() => window.parent.postMessage('vista-pintada', '*'), 60); }, 60));
}
export function conArreglos(html, base, n) {
    const cabeza = '<base href="' + base + '"><script>(' + preparar + ')(' + (n | 0) + ')</' + 'script>';
    return html.replace(FUERA, '').replace(/<head[^>]*>/i, m => m + cabeza);
}
const BASE = new URL('../supuestos/', location.href).href;
/* Un marco cerrado con esa página dentro. alPintar(): ya se ve */
function marcoCon(html, alPintar) {
    const marco = h('iframe', { title: 'Vista previa del supuesto', sandbox: 'allow-scripts allow-modals allow-forms allow-popups', referrerpolicy: 'no-referrer' });
    const escuchar = e => { if (e.source !== marco.contentWindow) return; if (e.data === 'vista-lista') marco.contentWindow.postMessage({ html }, '*'); if (e.data === 'vista-pintada' && alPintar) alPintar(); };
    addEventListener('message', escuchar); marco.src = 'vista.html'; marco.soltar = () => { removeEventListener('message', escuchar); marco.remove(); }; return marco;
}

/* ───────── en una ventana ───────── */
export async function ver() {
    if (!doc.datos) return; await terminar(); let r;
    try { r = await ocupado('Preparando la vista previa…', () => py.llamar('vista_previa', { datos: doc.datos })); } catch (e) { return avisar('Vista previa', 'No he podido preparar la vista previa:\n\n' + e.message); }
    const marco = marcoCon(conArreglos(r.html, BASE, cual())), hueco = h('div.hueco', marco);
    const ancho = movil => { hueco.classList.toggle('movil', movil); bMovil.setAttribute('aria-pressed', String(movil)); bAncho.setAttribute('aria-pressed', String(!movil)); prefs.poner('vistaMovil', movil); };
    const bAncho = boton('Ordenador', () => ancho(false)), bMovil = boton('Móvil', () => ancho(true));
    ventana({ titulo: 'Vista previa', ancho: 'entera', clase: 'vista', cuerpo: [h('div.fila.vista-barra', h('span.par', bAncho, bMovil), h('span.menudo', (doc.sucio ? 'Con los cambios sin guardar. ' : '') + 'Aquí no se envían resultados.' + (r.faltan.length ? ' Faltan imágenes: ' + r.faltan.join('; ') : ''))), hueco], alCerrar: () => { marco.soltar(); } });
    ancho(prefs.leer('vistaMovil', matchMedia('(max-width: 859px)').matches));
}

/* ───────── al lado, siempre puesta al día ─────────
   La página nueva se prepara en otro marco escondido y se cambia cuando ya está pintada: así no parpadea. */
const CABE = matchMedia('(min-width: 1200px)'), ANCHO = 1180;
let lado = null, hueco = null, marco = null, nuevo = null, espera, turno = 0, puesta = -1, modo = prefs.leer('vistaLado', 'movil'), alCambiarModo = () => {};
let cual = () => doc.sel.pregunta; export const seguir = fn => { cual = fn; };      // qué pregunta se enseña
export const seVeAlLado = () => CABE.matches && modo !== 'no' && !!doc.datos && !concentrado();
CABE.addEventListener('change', () => alCambiarModo());
export const recolocar = () => alCambiarModo();
export function ponerModo(m) { modo = m; prefs.poner('vistaLado', m); alCambiarModo(); }
export function alLado(alCambiar) {
    alCambiarModo = () => { colocar(); alCambiar(); };
    const b = (m, t) => boton(t, () => ponerModo(m), { 'data-m': m, 'aria-pressed': String(m === modo) });
    hueco = h('div.hueco'); lado = h('aside.asi', { 'aria-label': 'Así se ve' }, h('div.asi-cab', h('span', 'Así se ve'), h('span.seg', b('movil', 'Móvil'), b('ordenador', 'Ordenador'), b('no', 'Ocultar'))), hueco);
    new ResizeObserver(encajar).observe(hueco); return lado;
}
function colocar() {
    if (!lado) return; lado.hidden = !seVeAlLado(); hueco.classList.toggle('movil', modo === 'movil');
    lado.querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.m === modo))); if (seVeAlLado()) { encajar(); if (!marco) refrescar(0); }
}
/* En «Ordenador» la página se dibuja a su ancho de verdad y se encoge para que quepa */
function encajar() {
    if (!hueco || !hueco.clientWidth) return; const k = modo === 'ordenador' ? hueco.clientWidth / ANCHO : 1;
    hueco.querySelectorAll('iframe').forEach(m => { m.style.width = modo === 'ordenador' ? ANCHO + 'px' : '100%'; m.style.height = (hueco.clientHeight / k) + 'px'; m.style.transform = k === 1 ? '' : 'scale(' + k + ')'; });
}
export function olvidar() { turno++; clearTimeout(espera); [marco, nuevo].forEach(m => m && m.soltar()); marco = nuevo = null; puesta = -1; if (hueco) vaciar(hueco); colocar(); }
export function refrescar(ms) {
    if (!seVeAlLado()) { if (marco) { marco.soltar(); marco = null; } return; }
    clearTimeout(espera); espera = setTimeout(async () => {
        const yo = ++turno, n = cual(); let r; try { r = await py.llamar('vista_previa', { datos: doc.datos }); } catch (e) { return; } if (yo !== turno || !seVeAlLado()) return;
        if (nuevo) nuevo.soltar(); const mio = nuevo = marcoCon(conArreglos(r.html, BASE, n), () => { if (nuevo !== mio) return; if (marco) marco.soltar(); marco = mio; nuevo = null; mio.classList.remove('preparando'); puesta = n; ir(); });
        mio.classList.add('preparando'); hueco.append(mio); encajar();
    }, ms === undefined ? 800 : ms);
}
/* ¿Lo que se ve es de estos mismos datos? (solo ha cambiado la pregunta elegida: no hay que rehacerla) */
let vuelta = -1; export function alDia(v) { const si = v === vuelta && !!(marco || nuevo); vuelta = v; return si; }
/* Ha cambiado la pregunta que se edita */
export function ir() { if (!marco || !doc.datos || puesta === cual()) return; puesta = cual(); marco.contentWindow.postMessage({ ir: puesta }, '*'); }
