/* SEÑALES DE LAS PREGUNTAS · notas de revisión e impugnaciones del supuesto abierto
   ─────────────────────────────────────────────────────────────────────────────────
   Las notas son para quien edita: no van en el supuesto, que es público, sino en el servidor del editor, y
   las ven todos los que tienen cuenta. Si el servidor aún no sabe guardarlas (o no tiene almacén), se quedan
   en este navegador. Cada nota sigue a su pregunta por la clave «_k» de documento.js.
   Las impugnaciones salen de la hoja de Google; aquí solo se enseñan las que están pendientes. */
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { prefs, resumen, estado } from './ui.js';
import { doc, avisar } from './documento.js';
import { nombreDe } from './archivo.js';

let notas = new Map(), perdidas = [], impugnadas = new Map(), ruta = null, enServidor = true, hoja = null;      // notas: _k → {id, nota, quien, fecha}
export const notaDe = q => q && notas.get(q._k);
export const impugnacionesDe = q => (q && impugnadas.get(q._k)) || [];
export const notasPerdidas = () => perdidas;                         // de preguntas que ya no están
export const cuantasNotas = () => notas.size;
export const soloAqui = () => !enServidor;
const nombre = () => nombreDe(ruta), idNuevo = () => (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).slice(0, 16);

export async function cargar() {
    const mia = ruta = doc.ruta; notas = new Map(); perdidas = []; impugnadas = new Map(); if (!mia) return;
    await Promise.all([cargarNotas(mia), cargarImpugnaciones(mia)]);
}
async function cargarNotas(mia) {
    let l; try { l = (await api.notas(nombreDe(mia))).notas; enServidor = true; } catch (e) { l = prefs.leer('notas:' + nombreDe(mia), {}); enServidor = false; }
    if (!Object.keys(l).length || doc.ruta !== mia) return;
    try {
        const donde = await py.llamar('notas_situar', { datos: doc.datos, notas: l }); if (doc.ruta !== mia) return;
        Object.entries(l).forEach(([id, x]) => { const q = donde[id] === null ? null : doc.datos.preguntas[donde[id]], y = Object.assign({ id }, x); if (q && !notas.has(q._k)) notas.set(q._k, y); else perdidas.push(y); }); avisar('señales');
    } catch (e) { /* sin notas: no estorba para editar */ }
}
async function cargarImpugnaciones(mia) {
    try {
        if (!hoja) hoja = await api.impugnaciones(); if (doc.ruta !== mia) return;
        const l = await py.llamar('impugnaciones_de', { csv: hoja.csv, datos: doc.datos, ruta: mia }), estados = hoja.estados || prefs.leer('impugnaciones', {}); if (doc.ruta !== mia) return;
        l.filter(x => ((estados[x.clave] || {}).estado || 'pendiente') === 'pendiente').forEach(x => { const q = doc.datos.preguntas[x.n]; if (q) impugnadas.set(q._k, (impugnadas.get(q._k) || []).concat(x)); }); if (impugnadas.size) avisar('señales');
    } catch (e) { /* la hoja no se puede leer: ya lo dice la ventana de impugnaciones */ }
}
/* Se ha contestado una en la ventana de impugnaciones */
export function impugnacionesCambiadas(estados) { if (hoja) hoja.estados = estados; if (doc.ruta && doc.ruta === ruta) { impugnadas = new Map(); cargarImpugnaciones(ruta).then(() => avisar('señales')); } }

/* Las que cambian al editar la pregunta se vuelven a mandar con su texto de ahora (así se la reconoce luego) */
async function mandar(poner, quitar) {
    const n = nombre();
    if (enServidor) { await api.ponerNotas({ supuesto: n, poner, quitar }); return; }
    const l = prefs.leer('notas:' + n, {}); poner.forEach(x => { l[x.id] = { q: x.q, n: x.n, nota: x.nota, quien: '', fecha: new Date().toISOString() }; }); quitar.forEach(id => { delete l[id]; }); prefs.poner('notas:' + n, l);
}
export async function anotarPregunta(q, texto) {
    if (!doc.ruta) return estado('Guarda antes el supuesto: las notas se guardan con su nombre.', 'mal'); ruta = doc.ruta;
    const antes = notas.get(q._k), nota = texto.trim();
    try {
        if (!nota) { if (!antes) return; await mandar([], [antes.id]); notas.delete(q._k); }
        else { const x = { id: antes ? antes.id : idNuevo(), q: resumen(q.q, 150).replace(/…$/, ''), n: doc.datos.preguntas.indexOf(q), nota }; await mandar([x], []); notas.set(q._k, Object.assign({}, x, { quien: api.quien().nombre || '', fecha: new Date().toISOString() })); }
        avisar('señales'); estado(nota ? 'Nota guardada. ' + (enServidor ? 'La ven los demás editores; en la web no sale.' : 'Solo en este navegador: al servidor del editor le falta ponerlo al día.') : 'Nota quitada.');
    } catch (e) { estado('No se ha podido guardar la nota: ' + e.message, 'mal'); }
}
export async function quitarPerdida(x) { await mandar([], [x.id]); perdidas = perdidas.filter(y => y !== x); avisar('señales'); }
/* Al publicar: el texto con el que se reconoce cada pregunta, puesto al día */
export async function ponerAlDia() {
    if (!notas.size || !doc.datos || doc.ruta !== ruta) return; const l = [];
    doc.datos.preguntas.forEach((q, n) => { const x = notas.get(q._k), t = resumen(q.q, 150).replace(/…$/, ''); if (x && (x.q !== t || x.n !== n)) { Object.assign(x, { q: t, n }); l.push({ id: x.id, q: t, n, nota: x.nota }); } });
    try { for (let i = 0; i < l.length; i += 50) await mandar(l.slice(i, i + 50), []); } catch (e) { /* se reconocerán por parecido */ }
}
