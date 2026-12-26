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
/* Las citas sin enlace que se arreglan igual cuentan como una sola cosa: salen juntas en «Avisos» */
export const cosas = l => l.filter(x => x.nivel !== 'error' && !x.cita).length + new Set(l.filter(x => x.cita).map(x => x.cita.grupo)).size;
export const errores = () => repaso.hallazgos.filter(x => x.nivel === 'error').length, avisos = () => cosas(repaso.hallazgos);
/* «original» conserva a qué apartado manda el aviso; «texto» es lo que se lee */
const deCita = x => 'Pregunta ' + (x.pregunta + 1) + ': «' + x.cita.entorno[1] + '» ' + (x.cita.grupo === 'ue' ? 'es de una norma europea' : x.cita.leyes.length > 1 ? 'puede ser de varias leyes' : 'no dice de qué ley es') + ': no tendrá enlace al BOE.';
export const aLeer = l => l.forEach(x => { x.original = x.texto; x.texto = x.cita && (x.cita.grupo === 'ue' || x.cita.grupo !== 'fuera' && x.cita.leyes.length) ? deCita(x) : apartados(x.texto); });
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
        const r = await py.llamar('lista_preguntas', { datos: d, filtro: propio ? 'Todas' : elegido, texto: doc.sel.buscar, buenas: senales.avisosBuenos() }); if (yo !== turno || doc.datos !== d) return;
        aLeer(r.hallazgos); aLeer(Object.values(r.problemas).flat());
        /* la recién añadida está vacía porque se va a escribir ahora: no es un error hasta que se pasa a otra */
        const i = doc.sel.pregunta, p = d.preguntas[i]; if (doc.sel.recien !== i) doc.sel.recien = null; else if (p && ![p.q, p.law, ...p.a].some(t => String(t || '').trim())) { r.hallazgos = r.hallazgos.filter(x => x.pregunta !== i); delete r.problemas[String(i)]; r.filas.forEach(f => { if (f.n === i) f.nivel = f.motivo = ''; }); }
        if (propio) { r.filtro = elegido; r.filas = r.filas.filter(f => propio(d.preguntas[f.n])); }
        repaso = Object.assign(r, { listo: true }); doc.sel.filtro = r.filtro; oyentes.forEach(f => f());
    } catch (e) { estado(e.message, 'mal'); }
}
