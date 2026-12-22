/* LO QUE QUEDA POR MIRAR, EN TODOS LOS SUPUESTOS
   Errores, notas de revisión, impugnaciones sin contestar y preguntas dudosas (casi todos fallan y marcan la misma).
   Se mira al llegar a la portada, sin esperar a nadie: mientras tanto se ve lo de la última vez. Cada parte que no se
   pueda leer (la hoja de Google, un servidor sin poner al día) simplemente no sale. */
import { h, ventana, vaciar, boton, resumen, prefs, estado } from './ui.js';
import * as api from './api.js';
import * as py from './py.js';
import { nombreDe } from './archivo.js';
import * as cadena from './cadena.js';

/* icono, en singular, en plural, clase de la etiqueta */
const TIPOS = { errores: ['✗', 'error', 'errores', 'sucio'], impugnaciones: ['⚑', 'impugnación', 'impugnaciones', 'sucio'], dudosas: ['?', 'pregunta dudosa', 'preguntas dudosas', 'pendiente'], notas: ['✎', 'nota', 'notas', 'subido'], sinLeer: ['↔', 'se aprueba sin leer', 'se aprueban sin leer', ''] };
/* Un aviso para tenerlo en cuenta, no una tarea: no suma en el número de «Pendiente» y se mira aparte, en su filtro */
const TAREAS = Object.keys(TIPOS).filter(k => k !== 'sinLeer');
const cuantos = (k, n) => k === 'sinLeer' && n === 1 ? TIPOS[k][1] : n + ' ' + TIPOS[k][n === 1 ? 1 : 2];
let todo = null, turno = 0, faltan = [];
const oyentes = new Set();
export const alMirar = fn => { oyentes.clear(); oyentes.add(fn); };          // solo hay una portada
export const de = ruta => (todo && todo[ruta]) || null;
export const cuantosDe = ruta => { const x = de(ruta); return x ? TAREAS.reduce((s, k) => s + x[k].length, 0) : 0; };
export const total = () => todo ? Object.keys(todo).reduce((s, r) => s + cuantosDe(r), 0) : 0;
/* Las etiquetas de su tarjeta en la portada */
export const etiquetas = ruta => { const x = de(ruta); return x ? Object.keys(TIPOS).filter(k => x[k].length).map(k => h('span.chip', { clase: TIPOS[k][3] }, cuantos(k, x[k].length))) : []; };

async function todasLasNotas(nombres) {
    try { const r = await api.todasLasNotas(); if (r.supuestos) return r.supuestos; } catch (e) { /* un servidor de antes: solo las de este navegador */ }
    faltan.push('las notas de los demás editores'); return Object.fromEntries(nombres.map(n => [n, prefs.leer('notas:' + n, {})]).filter(x => Object.keys(x[1]).length));
}
export async function mirar(rutas) {
    const yo = ++turno; faltan = []; const falta = t => () => { faltan.push(t); return null; };
    const [imp, ex, notas] = await Promise.all([api.hojaImpugnaciones().catch(falta('las impugnaciones')), api.hojaExamenes().catch(falta('los exámenes hechos')), todasLasNotas(rutas.map(nombreDe))]); if (yo !== turno) return;
    try {
        const r = await py.llamar('pendientes', { impugnadas: imp ? imp.csv : '', estados: (imp && imp.estados) || prefs.leer('impugnaciones', {}), examenes: ex ? ex.csv : '', notas });
        if (yo === turno) { todo = r; oyentes.forEach(f => f()); }
    } catch (e) { estado('No se ha podido mirar lo pendiente: ' + e.message, 'mal'); }
}

/* La ventana, con todo junto. ir(ruta, sitio) */
export function ventanaPendiente(ir, impugnaciones) {
    let ver = null; const DE_ETIQUETA = ['#', 'etiqueta'], etiquetas = () => [...new Set(Object.values(todo || {}).flatMap(x => x.etiquetas.map(y => y.texto)))].sort(); const chips = h('div.filtros'), sitio = h('div.pendiente');
    const filas = k => Object.entries(todo || {}).flatMap(([ruta, x]) => x[k].map(y => Object.assign({ ruta, k }, y)));
    const texto = x => x.k === 'sinLeer' ? 'Marcando siempre la respuesta más larga se saca un ' + x.pct + ' %: es la correcta en ' + x.cuantas + ' de ' + todo[x.ruta].preguntas + ' preguntas.' : x.k === 'dudosas' ? 'Fallan ' + x.fallos + ' de ' + (x.fallos + x.aciertos) + ', y ' + x.veces + ' marcan «' + resumen(x.texto, 90) + '»' : resumen(x.texto.replace(/^Pregunta \d+: /, ''), 170) || '(sin texto)';
    function pintar() {
        const l = ver && ver[0] === '#' ? filas('etiquetas').filter(x => '#' + x.texto === ver) : (ver ? [ver] : TAREAS).flatMap(filas), n = k => filas(k).length, de_ = new Map(); l.forEach(x => { if (!de_.has(x.ruta)) de_.set(x.ruta, []); de_.get(x.ruta).push(x); });
        const orden = [...de_.values()].flat(), sitioDe = x => x.n === null || x.n === undefined ? ['config'] : ['preguntas', x.n], paraCadena = x => ({ ruta: x.ruta, sitio: sitioDe(x), texto: (TIPOS[x.k] ? TIPOS[x.k][1][0].toUpperCase() + TIPOS[x.k][1].slice(1) : '#' + x.texto) + (x.n === null || x.n === undefined ? '' : ', pregunta ' + (x.n + 1)) + ' de ' + todo[x.ruta].titulo });
        const chip = (k, t) => boton(t, () => { ver = k; pintar(); }, { clase: 'filtro-chip', 'aria-pressed': String(ver === k) });
        vaciar(chips, chip(null, 'Todo (' + total() + ')'), Object.keys(TIPOS).filter(n).map(k => chip(k, cuantos(k, n(k))[0].toUpperCase() + cuantos(k, n(k)).slice(1))), etiquetas().map(t => chip('#' + t, '#' + t)));
        vaciar(sitio, !todo ? h('p.vacio', 'Mirando todos los supuestos…') : !l.length && h('p.vacio', 'Nada pendiente. ✔'), [...de_].map(([ruta, xs]) => h('section', h('h3', todo[ruta].titulo), xs.map(x => {
            const [icono, uno] = TIPOS[x.k] || DE_ETIQUETA;
            return boton([h('b.p-icono', { clase: 'p-' + x.k, title: uno }, icono), h('span', h('b', x.n === null || x.n === undefined ? 'En el supuesto' : 'Pregunta ' + (x.n + 1)), h('span', texto(x)), x.quien && h('small', x.quien))], () => { v.cerrar(null); cadena.empezar(orden.map(paraCadena), orden.indexOf(x), ir); }, { clase: 'p-fila' });
        }))), faltan.length > 0 && h('p.menudo', 'No se han podido mirar ' + faltan.join(' ni ') + '.'));
    }
    const v = ventana({ titulo: 'Pendiente', ancho: 'ancha', cuerpo: [chips, sitio], botones: [{ texto: 'Todas las impugnaciones…', al: w => { w.cerrar(null); impugnaciones(); } }, { texto: 'Cerrar', valor: null, clase: 'principal' }], alCerrar: () => oyentes.delete(pintar) }); pintar(); oyentes.add(pintar);      // lo que se ve puede ser de antes: al terminar de mirar, se repinta
}
