/* REPASO CONTINUO · lo que Python dice del supuesto cada vez que se para de escribir
   La lista de preguntas, el contador de avisos de la cabecera y los avisos de cada pregunta salen de aquí. */
import * as py from './py.js';
import { apartados, estado } from './ui.js';
import { doc } from './documento.js';
import * as senales from './senales.js';

const VACIO = () => ({ filas: [], filtros: ['Todas'], filtro: 'Todas', total: 0, problemas: {}, hallazgos: [], listo: false });
export let repaso = VACIO();
const oyentes = new Set(); let turno = 0, espera;
export const alRepasar = fn => { oyentes.add(fn); };
export const errores = () => repaso.hallazgos.filter(x => x.nivel === 'error').length, avisos = () => repaso.hallazgos.length - errores();
export function olvidar() { turno++; clearTimeout(espera); repaso = VACIO(); }
export function pronto(ms) { clearTimeout(espera); espera = setTimeout(ya, ms === undefined ? 600 : ms); }
/* Mientras contesta Python, la lista sale con lo que hay en los datos */
export function deprisa() {
    if (repaso.total === doc.datos.preguntas.length) return;
    repaso = Object.assign(repaso, { filas: doc.datos.preguntas.map((q, n) => ({ n, num: n + 1, bloque: q.bloqueId, enunciado: q.statementId || '—', texto: q.q, nivel: '', motivo: '' })), total: doc.datos.preguntas.length, problemas: {} });
}
export async function ya() {
    clearTimeout(espera); if (!doc.datos) return; const yo = ++turno, d = doc.datos, elegido = doc.sel.filtro, propio = senales.filtro(elegido);
    try {
        const r = await py.llamar('lista_preguntas', { datos: d, filtro: propio ? 'Todas' : elegido, texto: doc.sel.buscar }); if (yo !== turno || doc.datos !== d) return;
        /* «original» conserva a qué apartado manda el aviso; «texto» es lo que se lee */
        r.hallazgos.forEach(x => { x.original = x.texto; x.texto = apartados(x.texto); }); Object.values(r.problemas).flat().forEach(x => { x.original = x.texto; x.texto = apartados(x.texto); });
        /* la recién añadida está vacía porque se va a escribir ahora: no es un error hasta que se pasa a otra */
        const i = doc.sel.pregunta, p = d.preguntas[i]; if (doc.sel.recien !== i) doc.sel.recien = null; else if (p && ![p.q, p.law, ...p.a].some(t => String(t || '').trim())) { r.hallazgos = r.hallazgos.filter(x => x.pregunta !== i); delete r.problemas[String(i)]; r.filas.forEach(f => { if (f.n === i) f.nivel = f.motivo = ''; }); }
        if (propio) { r.filtro = elegido; r.filas = r.filas.filter(f => propio(d.preguntas[f.n])); }
        repaso = Object.assign(r, { listo: true }); doc.sel.filtro = r.filtro; oyentes.forEach(f => f());
    } catch (e) { estado(e.message, 'mal'); }
}
