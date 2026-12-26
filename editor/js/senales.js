/* SEÑALES DE LAS PREGUNTAS · notas de revisión, impugnaciones y aciertos del supuesto abierto
   ─────────────────────────────────────────────────────────────────────────────────
   Las notas son para quien edita: no van en el supuesto, que es público, sino en el servidor del editor, y
   las ven todos los que tienen cuenta. Si el servidor aún no sabe guardarlas (o no tiene almacén), se quedan
   en este navegador. Cada nota sigue a su pregunta por la clave «_k» de documento.js.
   Las impugnaciones salen de la hoja de Google; aquí solo se enseñan las que están pendientes.
   Los aciertos salen de los exámenes hechos. Una pregunta es «dudosa» si casi todos la fallan y marcan la misma:
   puede que la correcta esté mal puesta. Darla por buena se guarda donde el estado de las impugnaciones. */
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { prefs, resumen, estado } from './ui.js';
import { doc, avisar } from './documento.js';
import { nombreDe } from './archivo.js';

let notas = new Map(), perdidas = [], impugnadas = new Map(), examenes = new Map(), estados = {}, ruta = null, enServidor = true;      // notas: _k → {id, nota, quien, fecha}
/* Las etiquetas propias («#difícil») van al final de la nota: así las ven los demás editores y en la web no salen */
const ETIQUETA = /(^|\s)#([\p{L}\p{N}_-]{2,30})/gu, sinEtiquetas = t => String(t || '').replace(ETIQUETA, '').trim();
export const etiquetasDe = q => { const x = q && notas.get(q._k); return x ? [...new Set([...x.nota.matchAll(ETIQUETA)].map(m => m[2].toLowerCase()))] : []; };
export const etiquetasUsadas = () => [...new Set((doc.datos ? doc.datos.preguntas.flatMap(etiquetasDe) : []).concat(prefs.leer('etiquetas', [])))].sort((a, b) => a.localeCompare(b, 'es'));
export const notaDe = q => { const x = q && notas.get(q._k), t = x && sinEtiquetas(x.nota); return t ? Object.assign({}, x, { nota: t }) : null; };
export const impugnacionesDe = q => (q && impugnadas.get(q._k)) || [];
const MINIMO = 5;                                                     // con menos exámenes, el tanto por ciento no dice nada
/* → {pc, n, nivel, dudosa} o null. Nivel: bien (65 % o más), regular o mal (menos del 40 %) */
export function aciertosDe(q) {
    const x = q && examenes.get(q._k), n = x ? x.aciertos + x.fallos + x.blancos : 0; if (n < MINIMO) return null; const pc = Math.round(100 * x.aciertos / n);
    const letra = x.dudosa ? q.a.findIndex(t => resumen(t, 9999) === resumen(x.marcada, 9999)) : -1, buena = q.correctas.includes(letra), vista = x.dudosa && (estados[x.clave] || {}).estado && estados[x.clave].estado !== 'pendiente';
    return { pc, n, x, letra, nivel: pc >= 65 ? 'bien' : pc >= 40 ? 'regular' : 'mal', dudosa: x.dudosa && !buena && !vista };
}
/* Lo que se puede elegir en la lista de preguntas además de lo que filtra Python */
const FILTROS = { 'Dudosas': q => (aciertosDe(q) || {}).dudosa, 'Casi nadie acierta': q => (aciertosDe(q) || {}).nivel === 'mal', 'Impugnadas': q => impugnacionesDe(q).length > 0, 'Con nota': q => !!notaDe(q) };
export const filtro = nombre => FILTROS[nombre] || (/^#/.test(nombre) ? q => etiquetasDe(q).includes(nombre.slice(1)) : undefined);
export const filtros = () => Object.keys(FILTROS).filter(k => doc.datos && (doc.sel.filtro === k || doc.datos.preguntas.some(FILTROS[k]))).concat(doc.datos ? [...new Set(doc.datos.preguntas.flatMap(etiquetasDe))].sort().map(t => '#' + t) : []);
export const notasPerdidas = () => perdidas;                         // de preguntas que ya no están
export const cuantasNotas = () => notas.size;
export const soloAqui = () => !enServidor;
const nombre = () => nombreDe(ruta), idNuevo = () => (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).slice(0, 16);

export async function cargar() {
    const mia = ruta = doc.ruta; notas = new Map(); perdidas = []; impugnadas = new Map(); examenes = new Map(); if (!mia) return;
    await Promise.all([cargarNotas(mia), cargarImpugnaciones(mia), cargarExamenes(mia)]);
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
    let hoja = null; try { hoja = await api.hojaImpugnaciones(); } catch (e) { /* no se puede leer: ya lo dice la ventana de impugnaciones */ } if (doc.ruta !== mia) return;
    estados = (hoja && hoja.estados) || prefs.leer('impugnaciones', {}); if (avisosBuenos().length) avisar('buenos'); if (!hoja) return;
    try {
        const l = await py.llamar('impugnaciones_de', { csv: hoja.csv, datos: doc.datos, ruta: mia }); if (doc.ruta !== mia) return;
        l.filter(x => !x.resuelta && ((estados[x.clave] || {}).estado || 'pendiente') === 'pendiente').forEach(x => { const q = doc.datos.preguntas[x.n]; if (q) impugnadas.set(q._k, (impugnadas.get(q._k) || []).concat(x)); }); if (impugnadas.size) avisar('señales');
    } catch (e) { /* no estorba para editar */ }
}
async function cargarExamenes(mia) {
    try {
        const { csv } = await api.hojaExamenes(); if (doc.ruta !== mia) return; const r = await py.llamar('falladas', { csv, datos: doc.datos, ruta: mia }); if (doc.ruta !== mia || !r.examenes) return;
        r.filas.forEach(x => { const q = doc.datos.preguntas[x.n]; if (q) examenes.set(q._k, x); }); avisar('señales');
    } catch (e) { /* sin exámenes no hay tantos por ciento */ }
}
/* Se guarda para todos los editores, donde el estado de las impugnaciones; «rechazada» quiere decir que ya no hay que mirarlo */
async function anotar(claves, como) {
    const hoja = await api.hojaImpugnaciones().catch(() => null);
    if (!hoja || !hoja.estados) { estados = Object.assign(prefs.leer('impugnaciones', {}), Object.fromEntries(claves.map(k => [k, { estado: como, nota: '' }]))); prefs.poner('impugnaciones', estados); return; }
    for (let i = 0; i < claves.length; i += 50) hoja.estados = Object.assign({}, hoja.estados, (await api.marcarImpugnaciones({ claves: claves.slice(i, i + 50), estado: como })).estados); estados = hoja.estados;
}
/* «La he mirado: está bien» */
export async function darPorBuena(q) {
    const x = examenes.get(q._k), clave = x && x.clave; if (!clave) return;
    try { await anotar([clave], 'rechazada'); avisar('señales'); estado('Anotado: no se vuelve a avisar de esta pregunta.'); } catch (e) { estado('No se ha podido anotar: ' + e.message, 'mal'); }
}
/* Los avisos que «Están bien así» (la clave la da Python: Py/puente_web.py, «_revisar») → true si se ha podido apuntar */
export const avisosBuenos = () => Object.keys(estados).filter(k => k.startsWith('aviso:') && estados[k].estado === 'rechazada');
export async function darAvisos(claves, bien = true) {
    const l = [...new Set(claves)]; try { await anotar(l, bien ? 'rechazada' : 'pendiente'); } catch (e) { estado('No se ha podido anotar: ' + e.message, 'mal'); return false; }
    avisar('buenos'); estado(bien ? 'Anotado: ' + (l.length === 1 ? 'ese aviso ya no sale.' : 'esos avisos ya no salen.') : 'Vuelven a salir.'); return true;
}
/* Se ha contestado una en la ventana de impugnaciones */
export function impugnacionesCambiadas(ahora) { api.hojaImpugnaciones().then(hoja => { if (hoja.estados) hoja.estados = Object.assign({}, hoja.estados, ahora); }).catch(() => {}); if (doc.ruta && doc.ruta === ruta) { impugnadas = new Map(); cargarImpugnaciones(ruta).then(() => avisar('señales')); } }

/* Las que cambian al editar la pregunta se vuelven a mandar con su texto de ahora (así se la reconoce luego) */
async function mandar(poner, quitar) {
    const n = nombre();
    if (enServidor) { await api.ponerNotas({ supuesto: n, poner, quitar }); return; }
    const l = prefs.leer('notas:' + n, {}); poner.forEach(x => { l[x.id] = { q: x.q, n: x.n, nota: x.nota, quien: '', fecha: new Date().toISOString() }; }); quitar.forEach(id => { delete l[id]; }); prefs.poner('notas:' + n, l);
}
export async function etiquetar(q, lista) {
    const l = [...new Set(lista.map(t => t.trim().toLowerCase().replace(/^#/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '')).filter(t => t.length > 1).map(t => t.slice(0, 30)))]; prefs.poner('etiquetas', [...new Set(l.concat(prefs.leer('etiquetas', [])))].slice(0, 30));
    await guardarNota(q, ((notaDe(q) || {}).nota || '') + (l.length ? '\n' + l.map(t => '#' + t).join(' ') : ''), l.length ? 'Etiquetada.' : 'Sin etiquetas propias.');
}
export const anotarPregunta = (q, texto) => { const e = etiquetasDe(q); return guardarNota(q, texto.trim() + (e.length ? '\n' + e.map(t => '#' + t).join(' ') : ''), texto.trim() ? 'Nota guardada.' : 'Nota quitada.'); };
async function guardarNota(q, texto, dicho) {
    if (!doc.ruta) return estado('Guarda antes el supuesto: las notas se guardan con su nombre.', 'mal'); ruta = doc.ruta;
    const antes = notas.get(q._k), nota = texto.trim();
    try {
        if (!nota) { if (!antes) return; await mandar([], [antes.id]); notas.delete(q._k); }
        else { const x = { id: antes ? antes.id : idNuevo(), q: resumen(q.q, 150).replace(/…$/, ''), n: doc.datos.preguntas.indexOf(q), nota }; await mandar([x], []); notas.set(q._k, Object.assign({}, x, { quien: api.quien().nombre || '', fecha: new Date().toISOString() })); }
        avisar('señales'); estado(dicho + (!nota ? '' : enServidor ? ' Lo ven los demás editores; en la web no sale.' : ' Solo en este navegador: al servidor del editor le falta ponerlo al día.'));
    } catch (e) { estado('No se ha podido guardar la nota: ' + e.message, 'mal'); }
}
export async function quitarPerdida(x) { await mandar([], [x.id]); perdidas = perdidas.filter(y => y !== x); avisar('señales'); }
/* Al publicar: el texto con el que se reconoce cada pregunta, puesto al día */
export async function ponerAlDia() {
    if (!notas.size || !doc.datos || doc.ruta !== ruta) return; const l = [];
    doc.datos.preguntas.forEach((q, n) => { const x = notas.get(q._k), t = resumen(q.q, 150).replace(/…$/, ''); if (x && (x.q !== t || x.n !== n)) { Object.assign(x, { q: t, n }); l.push({ id: x.id, q: t, n, nota: x.nota }); } });
    try { for (let i = 0; i < l.length; i += 50) await mandar(l.slice(i, i + 50), []); } catch (e) { /* se reconocerán por parecido */ }
}
