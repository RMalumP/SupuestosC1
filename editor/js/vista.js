/* VISTA PREVIA · el supuesto tal como saldrá en la web, sin guardar y sin enviar resultados
   En pantallas anchas está siempre a la derecha y se pone al día sola; en las demás se abre en una ventana. */
import { h, ventana, ocupado, boton, avisar, prefs, vaciar, campo, desplegable, estado, resumen } from './ui.js';
import * as py from './py.js';
import { terminar } from './texto.js';
import { doc, avisar as avisarDoc } from './documento.js';
import { concentrado, rapido, temaOscuro } from './aspecto.js';
import * as senales from './senales.js';

/* No hacen falta para verlo y guardan datos o avisan fuera (sincronización, telemetría, impugnaciones, app) */
const SIN = '(?:pwa|app-sync|sync-config|app-uso|app-telemetria|telemetria-config|app-impugnar|impugnaciones-config)\\.js', FUERA = new RegExp('<script\\b[^>]*\\bsrc="[^"]*/' + SIN + '[^"]*"[^>]*>\\s*</script>', 'gi');      // los demás los pone js/pagina-supuesto.js, que mira SUPC1_SIN
/* Dentro del marco no hay almacén del navegador: se le da uno que se olvida al cerrar.
   Las preguntas y las respuestas salen en el orden en que están escritas (en el examen se barajan), para que la A de
   aquí sea la A de la ficha y no cambien de sitio cada vez que se pone al día. Después, el azar vuelve a ser azar.
   Se le puede pedir que vaya a otro sitio o que cambie de tema, y avisa cuando ya está pintado.
   donde: {que, n, id}, con lo que se edita (ver «dondeVa», en principal.js) y la pregunta que lo enseña (-1, ninguna);
   sin él, como lo hace un alumno, con todo barajado y desde el principio. */
function preparar(donde, tema) {
    const almacen = () => { const m = new Map(); return { getItem: k => m.has(String(k)) ? m.get(String(k)) : null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: k => { m.delete(String(k)); }, clear: () => m.clear(), key: i => [...m.keys()][i] || null, get length() { return m.size; } }; };
    ['localStorage', 'sessionStorage'].forEach(k => Object.defineProperty(window, k, { value: almacen(), configurable: true })); localStorage.setItem('supc1:tema', JSON.stringify(tema));
    const azar = Math.random; if (donde) Math.random = () => 0.999999;
    let otraVez; const ir = d => {
        clearTimeout(otraVez); const hay = typeof window.jump === 'function' && typeof questions !== 'undefined' && !!questions[d.n]; if (typeof window.closeSettings === 'function') window.closeSettings();
        if (d.que === 'pregunta') { if (hay) window.jump(d.n); return; }                                                       // recién añadida, esta página aún no la tiene
        if (hay) window.jump(d.n, true); if (d.que === 'opciones' && typeof window.toggleSettings === 'function') window.toggleSettings();
        let el = !hay ? null : d.que === 'bloque' ? document.querySelector('.block-header.visible') : d.que === 'enunciado' ? [...document.querySelectorAll('.stmt-panel.visible')].find(x => x.dataset.stmt === d.id) : d.que === 'botones' ? document.getElementById('btn-zone') : null, cab = document.getElementById('nav-header'); if (el && getComputedStyle(el).position === 'fixed') el = null;      // en el móvil, los botones de abajo se ven siempre
        const pon = () => window.scrollTo({ top: el ? Math.max(0, el.getBoundingClientRect().top + window.scrollY - (cab ? cab.offsetHeight : 0) - 12) : 0, behavior: 'instant' }); pon(); otraVez = setTimeout(pon, 150);      // la segunda, por si la página todavía se estaba deslizando
    };
    window.addEventListener('message', e => { if (e.source === window.parent && e.data && e.data.ir) ir(e.data.ir);
        if (e.source === window.parent && e.data && e.data.tema && window.SupC1) { window.SupC1.setTema(e.data.tema === 'oscuro'); const c = document.getElementById('tema-oscuro-toggle'); if (c) c.checked = e.data.tema === 'oscuro'; }
        /* ¿Qué pregunta tiene delante? (su número en el editor, no en este intento) */
        if (e.source === window.parent && e.data === 'cual') { const q = typeof questions !== 'undefined' && typeof current !== 'undefined' && questions[current]; window.parent.postMessage({ cual: q && typeof q.__ord === 'number' ? q.__ord : 0 }, '*'); } });
    window.addEventListener('load', () => setTimeout(() => { Math.random = azar; if (donde) ir(donde); setTimeout(() => window.parent.postMessage('vista-pintada', '*'), 60); }, 60));
}
export function conArreglos(html, base, donde) {
    const cabeza = '<base href="' + base + '"><script>(' + preparar + ')(' + JSON.stringify(donde || null).replace(/</g, '\\u003c') + ',"' + temaVista() + '");window.SUPC1_SIN=/' + SIN + '$/</' + 'script>';
    return html.replace(FUERA, '').replace(/<head[^>]*>/i, m => m + cabeza);
}
const BASE = new URL('../supuestos/', location.href).href;
/* El examen en claro o en oscuro, aquí y solo aquí. Mientras no se elija otra cosa, como el editor */
let elegido = prefs.leer('vistaTema', null); const temaVista = () => elegido || (temaOscuro() ? 'oscuro' : 'claro'), marcos = new Set();
export function alCambiarTema() { marcos.forEach(m => m.contentWindow && m.contentWindow.postMessage({ tema: temaVista() }, '*')); document.querySelectorAll('.b-sol').forEach(rotularSol); }
const rotularSol = b => { const o = temaVista() === 'oscuro', t = 'Ver el examen en ' + (o ? 'claro' : 'oscuro'); b.textContent = o ? '☀\ufe0e' : '☾\ufe0e'; b.title = t; b.setAttribute('aria-label', t); };
const botonSol = () => { const b = boton('', () => { const t = temaVista() === 'oscuro' ? 'claro' : 'oscuro'; elegido = t === (temaOscuro() ? 'oscuro' : 'claro') ? null : t; prefs.poner('vistaTema', elegido); alCambiarTema(); }, { clase: 'b-sol' }); rotularSol(b); return b; };
/* Un marco cerrado con esa página dentro. alPintar(): ya se ve */
function marcoCon(html, alPintar, alDecirCual) {
    const marco = h('iframe', { title: 'Vista previa del supuesto', sandbox: 'allow-scripts allow-modals allow-forms allow-popups', referrerpolicy: 'no-referrer' });
    const escuchar = e => { if (e.source !== marco.contentWindow) return; if (e.data === 'vista-lista') marco.contentWindow.postMessage({ html }, '*'); if (e.data === 'vista-pintada') { marco.contentWindow.postMessage({ tema: temaVista() }, '*'); if (alPintar) alPintar(); } if (e.data && typeof e.data.cual === 'number' && alDecirCual) alDecirCual(e.data.cual); };
    addEventListener('message', escuchar); marcos.add(marco); marco.src = 'vista.html'; marco.soltar = () => { marcos.delete(marco); removeEventListener('message', escuchar); marco.remove(); }; return marco;
}

/* ───────── en una ventana ───────── */
/* Móvil u ordenador: los dos botones y el hueco que cambian */
function conAncho(marco) {
    const hueco = h('div.hueco', marco), ancho = movil => { hueco.classList.toggle('movil', movil); bMovil.setAttribute('aria-pressed', String(movil)); bAncho.setAttribute('aria-pressed', String(!movil)); prefs.poner('vistaMovil', movil); };
    const bAncho = boton('Ordenador', () => ancho(false)), bMovil = boton('Móvil', () => ancho(true)); ancho(prefs.leer('vistaMovil', matchMedia('(max-width: 859px)').matches)); return { hueco, botones: h('span.par', bAncho, bMovil, botonSol()) };
}
/* Hacer el examen de principio a fin, como en la web, y apuntar los fallos sin salir: van a la nota de su pregunta */
export async function comoAlumno(irAPregunta) {
    if (!doc.datos) return; await terminar(); let r; const d = doc.datos, apuntados = [];
    try { r = await ocupado('Preparando el examen…', () => py.llamar('vista_previa', { datos: d })); } catch (e) { return avisar('Hacerlo como un alumno', e.message); }
    const marco = marcoCon(conArreglos(r.html, BASE), null, n => apuntar(Math.min(n, d.preguntas.length - 1))), { hueco, botones } = conAncho(marco), cuenta = h('span.menudo', { role: 'status' }, 'No se envían resultados.');
    const b = boton('⚑ Apuntar un fallo', () => { espera = setTimeout(() => apuntar(doc.sel.pregunta), 600); marco.contentWindow.postMessage('cual', '*'); }, { clase: 'principal', disabled: !doc.ruta, title: doc.ruta ? 'En la pregunta que tienes delante' : 'Guarda antes el supuesto: las notas van con su nombre' }); let espera, abierta = false;
    async function apuntar(n) {
        clearTimeout(espera); if (abierta) return; abierta = true; const t = h('textarea', { rows: 4, autofocus: true, 'aria-label': 'Qué está mal' }), q = () => d.preguntas[n], cual = h('p.menudo'), decir = () => { cual.textContent = '«' + resumen(q().q, 130) + '»'; }; decir();
        const ok = await ventana({ titulo: 'Apuntar un fallo', cuerpo: [campo({ titulo: 'En la pregunta', control: desplegable(d.preguntas.map((_, k) => [k, String(k + 1)]), n, v => { n = +v; decir(); }) }), cual, campo({ titulo: 'Qué está mal', control: t })], botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Apuntar', valor: true, clase: 'principal' }] }).cerrada; abierta = false;
        if (!ok || !t.value.trim()) return; const x = senales.notaDe(q()); await senales.anotarPregunta(q(), (x ? x.nota + '\n' : '') + t.value.trim()); if (!apuntados.includes(n)) apuntados.push(n); cuenta.textContent = apuntados.length === 1 ? 'Un fallo apuntado, en la ' + (n + 1) + '.' : 'Con fallos: ' + apuntados.map(k => k + 1).sort((a, c) => a - c).join(', ') + '.';
    }
    ventana({ titulo: 'Hacerlo como un alumno', ancho: 'entera', clase: 'vista', cuerpo: [h('div.fila.vista-barra', botones, cuenta, b), hueco], alCerrar: () => { marco.soltar(); if (!apuntados.length) return; const n = Math.min(...apuntados); doc.sel.filtro = 'Con nota'; irAPregunta(n); avisarDoc('señales'); estado('Tienes delante las que llevan nota. Quítala cuando esté arreglada.'); } });
}
export async function ver() {
    if (!doc.datos) return; await terminar(); let r;
    try { r = await ocupado('Preparando la vista previa…', () => py.llamar('vista_previa', { datos: doc.datos })); } catch (e) { return avisar('Vista previa', 'No he podido preparar la vista previa:\n\n' + e.message); }
    const marco = marcoCon(conArreglos(r.html, BASE, cual())), { hueco, botones } = conAncho(marco);
    ventana({ titulo: 'Vista previa', ancho: 'entera', clase: 'vista', cuerpo: [h('div.fila.vista-barra', botones, h('span.menudo', noSale(cual()) + (doc.sucio ? 'Con los cambios sin guardar. ' : '') + 'Aquí no se envían resultados.' + (r.faltan.length ? ' Faltan imágenes: ' + r.faltan.join('; ') : ''))), hueco], alCerrar: () => { marco.soltar(); } });
}

/* ───────── al lado, siempre puesta al día ─────────
   La página nueva se prepara en otro marco escondido y se cambia cuando ya está pintada: así no parpadea. */
const CABE = matchMedia('(min-width: 1200px)'), ANCHO = 1180;
let lado = null, hueco = null, marco = null, nuevo = null, nota = null, espera, turno = 0, puesta = '', modo = prefs.leer('vistaLado', 'movil'), alCambiarModo = () => {};
let cual = () => ({ que: 'pregunta', n: doc.sel.pregunta }); export const seguir = fn => { cual = fn; };      // qué se enseña
export const seVeAlLado = () => CABE.matches && modo !== 'no' && !!doc.datos && !concentrado() && !rapido();
CABE.addEventListener('change', () => alCambiarModo());
export const recolocar = () => alCambiarModo();
export function ponerModo(m) { modo = m; prefs.poner('vistaLado', m); alCambiarModo(); }
export function alLado(alCambiar) {
    alCambiarModo = () => { colocar(); alCambiar(); };
    const b = (m, t) => boton(t, () => ponerModo(m), { 'data-m': m, 'aria-pressed': String(m === modo) });
    hueco = h('div.hueco'); nota = h('p.menudo', { role: 'status', hidden: true }); lado = h('aside.asi', { 'aria-label': 'Así se ve' }, h('div.asi-cab', h('span', 'Así se ve'), h('span.seg', b('movil', 'Móvil'), b('ordenador', 'Ordenador'), b('no', 'Ocultar')), botonSol()), nota, hueco);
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
export function olvidar() { turno++; clearTimeout(espera); [marco, nuevo].forEach(m => m && m.soltar()); marco = nuevo = null; puesta = ''; if (hueco) vaciar(hueco); colocar(); }
export function refrescar(ms) {
    if (!seVeAlLado()) { if (marco) { marco.soltar(); marco = null; } return; }
    clearTimeout(espera); espera = setTimeout(async () => {
        const yo = ++turno, n = cual(); let r; try { r = await py.llamar('vista_previa', { datos: doc.datos }); } catch (e) { return; } if (yo !== turno || !seVeAlLado()) return;
        if (nuevo) nuevo.soltar(); const mio = nuevo = marcoCon(conArreglos(r.html, BASE, n), () => { if (nuevo !== mio) return; if (marco) marco.soltar(); marco = mio; nuevo = null; mio.classList.remove('preparando'); puesta = JSON.stringify(n); ir(); });
        mio.classList.add('preparando'); hueco.append(mio); encajar();
    }, ms === undefined ? 800 : ms);
}
/* ¿Lo que se ve es de estos mismos datos? (solo ha cambiado la pregunta elegida: no hay que rehacerla) */
let vuelta = -1; export function alDia(v) { const si = v === vuelta && !!(marco || nuevo); vuelta = v; return si; }
/* Ha cambiado lo que se edita. Lo que todavía no sale en el examen se dice, en vez de enseñar otra cosa sin más */
const noSale = d => d.n >= 0 ? '' : d.que === 'enunciado' ? 'Ninguna pregunta usa este enunciado: todavía no sale en el examen. ' : d.que === 'bloque' ? 'Este bloque no tiene preguntas: todavía no sale en el examen. ' : '';
export function ir() {
    if (!marco || !doc.datos) return; const d = cual(), clave = JSON.stringify(d); nota.textContent = noSale(d); nota.hidden = !nota.textContent;
    if (puesta === clave) return; puesta = clave; marco.contentWindow.postMessage({ ir: d }, '*');
}
