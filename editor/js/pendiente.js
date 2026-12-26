/* LO QUE QUEDA POR MIRAR, EN TODOS LOS SUPUESTOS
   Errores, notas de revisión, impugnaciones sin contestar, preguntas dudosas (casi todos fallan y marcan la misma) y preguntas
   que citan un artículo que ha cambiado (lo dice datos/boe-datos.js: aquí no se pregunta nada al BOE).
   Se mira al llegar a la portada, sin esperar a nadie: mientras tanto se ve lo de la última vez. Cada parte que no se
   pueda leer (la hoja de Google, un servidor sin poner al día) simplemente no sale. */
import { h, ventana, vaciar, boton, resumen, sinGritar, prefs, estado } from './ui.js';
import * as api from './api.js';
import * as py from './py.js';
import { nombreDe } from './archivo.js';
import * as cadena from './cadena.js';
import { verCambio, siguenBien, deEsteNavegador } from './leyes.js';
import { enFecha, hoy } from './boe.js';
import { ponerFechas } from './fechas.js';

/* icono, en singular, en plural, clase de la etiqueta, cómo se dice en la barra */
const TIPOS = { errores: ['✗', 'error', 'errores', 'sucio'], impugnaciones: ['⚑', 'impugnación', 'impugnaciones', 'sucio'], leyes: ['§', 'con la ley cambiada', 'con la ley cambiada', 'pendiente', 'Ha cambiado la ley'], dudosas: ['?', 'pregunta dudosa', 'preguntas dudosas', 'pendiente'], notas: ['✎', 'nota', 'notas', 'subido'], sinFecha: ['◷', 'sin fecha de legislación', 'sin fecha de legislación', ''], sinLeer: ['↔', 'se aprueba sin leer', 'se aprueban sin leer', ''] };
/* Un aviso para tenerlo en cuenta, no una tarea: no suma en el número de «Pendiente» y se mira aparte, en su filtro */
const TAREAS = Object.keys(TIPOS).filter(k => k !== 'sinLeer');
const cuantos = (k, n) => (k === 'sinLeer' || k === 'sinFecha') && n === 1 ? TIPOS[k][1] : n + ' ' + TIPOS[k][n === 1 ? 1 : 2];
let todo = null, turno = 0, faltan = [];
const oyentes = new Set();
let dePortada = null; export const alMirar = fn => { oyentes.delete(dePortada); oyentes.add(dePortada = fn); };          // solo hay una portada
export const de = ruta => (todo && todo[ruta]) || null;
export const cuantosDe = ruta => { const x = de(ruta); return x ? TAREAS.reduce((s, k) => s + x[k].length, 0) : 0; };
export const total = () => todo ? Object.keys(todo).reduce((s, r) => s + cuantosDe(r), 0) : 0;
/* Las etiquetas de su fila en la portada. En color, solo lo que hay que mirar; la fecha que falta, en gris, y «se aprueba sin leer» sale aquí, en su filtro */
export const etiquetas = ruta => { const x = de(ruta); return x ? TAREAS.filter(k => x[k].length).map(k => k === 'sinFecha' ? h('span.chip.quieto', { title: 'No dice a qué fecha está la legislación' }, 'sin fecha') : h('span.chip', { clase: TIPOS[k][3] }, cuantos(k, x[k].length))) : []; };

async function todasLasNotas(nombres) {
    try { const r = await api.todasLasNotas(); if (r.supuestos) return r.supuestos; } catch (e) { /* un servidor de antes: solo las de este navegador */ }
    faltan.push('las notas de los demás editores'); return Object.fromEntries(nombres.map(n => [n, prefs.leer('notas:' + n, {})]).filter(x => Object.keys(x[1]).length));
}
/* «El art. 169 LGSS cambió el 1 de diciembre de 2026» */
const queCambia = x => x.cambios.map((c, i) => (i ? 'el ' : 'El ') + c.cita + (c.desde > hoy() ? ' cambia el ' : ' cambió el ') + enFecha(c.desde)).join('; ');
document.addEventListener('revisadas', e => {
    const ya = new Set(e.detail.map(m => [m.clave, m.norma, m.bloque].join())); if (!todo) return;
    Object.values(todo).forEach(x => { x.leyes = x.leyes.map(y => Object.assign({}, y, { cambios: y.cambios.filter(c => !ya.has([y.clave, c.norma, c.bloque].join())) })).filter(y => y.cambios.length); }); oyentes.forEach(f => f());
});
export async function mirar(rutas) {
    const yo = ++turno; faltan = []; const falta = t => () => { faltan.push(t); return null; };
    const [imp, ex, notas] = await Promise.all([api.hojaImpugnaciones().catch(falta('las impugnaciones')), api.hojaExamenes().catch(falta('los exámenes hechos')), todasLasNotas(rutas.map(nombreDe))]); if (yo !== turno) return;
    try {
        const r = await py.llamar('pendientes', { impugnadas: imp ? imp.csv : '', estados: Object.assign(deEsteNavegador(), (imp && imp.estados) || prefs.leer('impugnaciones', {})), examenes: ex ? ex.csv : '', notas });
        if (yo === turno) { todo = r; oyentes.forEach(f => f()); }
    } catch (e) { estado('No se ha podido mirar lo pendiente: ' + e.message, 'mal'); }
}

/* La ventana, con todo junto. ir(ruta, sitio) */
export function ventanaPendiente(ir, impugnaciones) {
    let ver = null; const escritas = new Map(), DE_ETIQUETA = ['#', 'etiqueta'], etiquetas = () => [...new Set(Object.values(todo || {}).flatMap(x => x.etiquetas.map(y => y.texto)))].sort(); const chips = h('div.filtros'), sitio = h('div.pendiente');
    const filas = k => Object.entries(todo || {}).flatMap(([ruta, x]) => x[k].map(y => Object.assign({ ruta, k }, y)));
    const revisada = x => siguenBien(x.cambios.map(c => ({ norma: c.norma, bloque: c.bloque, fecha: c.fecha, clave: x.clave })));
    const texto = x => x.k === 'leyes' ? resumen(x.texto, 170) || '(sin texto)' : x.k === 'sinLeer' ? 'Marcando siempre la respuesta más larga se saca un ' + x.pct + ' %: es la correcta en ' + x.cuantas + ' de ' + todo[x.ruta].preguntas + ' preguntas.' : x.k === 'dudosas' ? 'Fallan ' + x.fallos + ' de ' + (x.fallos + x.aciertos) + ', y ' + x.veces + ' marcan «' + resumen(x.texto, 90) + '»' : resumen(x.texto.replace(/^Pregunta \d+: /, ''), 170) || '(sin texto)';
    function pintar() {
        if (ver && ver[0] !== '#' && !filas(ver).length) ver = null;
        const l = ver && ver[0] === '#' ? filas('etiquetas').filter(x => '#' + x.texto === ver) : (ver ? [ver] : TAREAS).filter(k => k !== 'sinFecha').flatMap(filas), fechas = ver && ver !== 'sinFecha' ? [] : filas('sinFecha').map(x => Object.assign({ titulo: todo[x.ruta].titulo }, x)), n = k => filas(k).length, de_ = new Map(); l.forEach(x => { if (!de_.has(x.ruta)) de_.set(x.ruta, []); de_.get(x.ruta).push(x); });
        const orden = [...de_.values()].flat(), sitioDe = x => x.n === null || x.n === undefined ? ['config'] : ['preguntas', x.n], paraCadena = x => ({ ruta: x.ruta, sitio: sitioDe(x), texto: (TIPOS[x.k] ? TIPOS[x.k][4] || TIPOS[x.k][1][0].toUpperCase() + TIPOS[x.k][1].slice(1) : '#' + x.texto) + (x.n === null || x.n === undefined ? '' : ', pregunta ' + (x.n + 1)) + ' de ' + todo[x.ruta].titulo, accion: x.k === 'leyes' && { texto: 'Revisada, sigue bien', hecho: '✔ Revisada', al: () => revisada(x) } });
        const chip = (k, t) => boton(t, () => { ver = k; pintar(); }, { clase: 'filtro-chip', 'aria-pressed': String(ver === k) });
        vaciar(chips, chip(null, 'Todo (' + total() + ')'), Object.keys(TIPOS).filter(n).map(k => chip(k, cuantos(k, n(k))[0].toUpperCase() + cuantos(k, n(k)).slice(1))), etiquetas().map(t => chip('#' + t, '#' + t)));
        vaciar(sitio, !todo ? h('p.vacio', 'Mirando todos los supuestos…') : !l.length && !fechas.length && h('p.vacio', 'Nada pendiente. ✔'), [...de_].map(([ruta, xs]) => h('section', h('h3', sinGritar(todo[ruta].titulo)), xs.map(x => {
            const [icono, uno] = TIPOS[x.k] || DE_ETIQUETA;
            const fila = boton([h('b.p-icono', { clase: 'p-' + x.k, title: uno }, icono), h('span', h('b', x.n === null || x.n === undefined ? 'En el supuesto' : 'Pregunta ' + (x.n + 1)), h('span', texto(x)), x.k === 'leyes' && h('small', queCambia(x) + '.'), x.quien && h('small', x.quien))], () => { v.cerrar(null); cadena.empezar(orden.map(paraCadena), orden.indexOf(x), ir); }, { clase: 'p-fila' });
            return x.k !== 'leyes' ? fila : h('div.p-ley', fila, h('div.fila', x.cambios.map(c => boton(x.cambios.length > 1 ? 'Ver qué cambió: ' + c.cita : 'Ver qué cambió', () => verCambio(c), { clase: 'enlace' })), boton('Revisada, sigue bien', () => revisada(x), { clase: 'enlace' })));
        }))), fechas.length > 0 && ponerFechas(fechas, escritas, ruta => { v.cerrar(null); ir(ruta, ['config']); }, rutas => { rutas.forEach(r => { todo[r].sinFecha = []; }); pintar(); mirar(Object.keys(todo)); }), faltan.length > 0 && h('p.menudo', 'No se han podido mirar ' + faltan.join(' ni ') + '.'));
    }
    const v = ventana({ titulo: 'Pendiente', ancho: 'ancha', cuerpo: [chips, sitio], botones: [{ texto: 'Todas las impugnaciones…', al: w => { w.cerrar(null); impugnaciones(); } }, { texto: 'Cerrar', valor: null, clase: 'principal' }], alCerrar: () => oyentes.delete(pintar) }); pintar(); oyentes.add(pintar);      // lo que se ve puede ser de antes: al terminar de mirar, se repinta
}
