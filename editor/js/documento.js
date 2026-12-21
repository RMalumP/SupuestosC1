/* EL SUPUESTO ABIERTO · sus datos, qué está seleccionado, deshacer y borradores
   «doc.datos» es lo que manda: los campos escriben ahí directamente. Los cambios de estructura
   (añadir, borrar, mover…) los hace Python (estructura.py) y devuelven los datos ya cambiados. */
import * as py from './py.js';
import * as almacen from './almacen.js';
import { terminar } from './texto.js';
import { estado } from './ui.js';

/* base: la huella del archivo cuando se abrió o se guardó (para saber si ha cambiado por otro lado) */
export const doc = { datos: null, ruta: null, modo: 'json', atrasado: false, sucio: false, base: null, sel: null };
export const def = {};                                              // textos y valores de serie (definiciones() de Python)
const oyentes = new Set(), NUEVO = '(nuevo)', TOPE = 80;
export const alCambiar = fn => { oyentes.add(fn); };
/* que: 'campo' (se ha escrito algo) · 'todo' (hay que volver a dibujar la pestaña) · 'estado' (solo la cabecera) */
export const avisar = que => oyentes.forEach(f => f(que));

let ultima = '', pasos = [], rehechos = [], esperaPaso, esperaBorrador;
export const puede = () => ({ deshacer: pasos.length > 0 || (doc.datos && JSON.stringify(doc.datos) !== ultima), rehacer: rehechos.length > 0 });

export function poner(d, sucio) {
    doc.datos = d.datos; doc.ruta = d.ruta; doc.modo = d.modo; doc.atrasado = d.atrasado; doc.sucio = !!sucio;
    doc.sel = { bloque: 0, enunciado: 0, hecho: 0, hito: 0, pregunta: 0, marcadas: [0], filtro: 'Todas', buscar: '' };
    ultima = JSON.stringify(doc.datos); pasos = []; rehechos = []; clearTimeout(esperaPaso); clearTimeout(esperaBorrador);
    avisar('todo');
}
/* Tras guardar: mismos datos, ya ordenados y con sus imágenes repartidas. Se sigue donde se estaba. */
export function guardado(r) {
    doc.datos = r.datos; doc.ruta = r.ruta; doc.modo = r.modo; doc.atrasado = r.atrasado; doc.sucio = false; acotar(); anotar(); avisar('todo');
}
export function cerrar() { clearTimeout(esperaPaso); clearTimeout(esperaBorrador); doc.datos = null; doc.ruta = null; doc.sucio = false; pasos = []; rehechos = []; ultima = ''; avisar('todo'); }
/* Se ha escrito en un campo */
export function tocar() {
    if (!doc.sucio) { doc.sucio = true; avisar('estado'); }
    clearTimeout(esperaPaso); esperaPaso = setTimeout(anotar, 700);
    clearTimeout(esperaBorrador); esperaBorrador = setTimeout(borrador, 2500);
    avisar('campo');
}
/* Guarda un punto al que se puede volver con «deshacer» */
export function anotar() {
    clearTimeout(esperaPaso); if (!doc.datos) return;
    const s = JSON.stringify(doc.datos); if (s === ultima) return;
    pasos.push(ultima); if (pasos.length > TOPE) pasos.shift(); ultima = s; rehechos = [];
}
let enCurso = Promise.resolve();
const enCola = una => { enCurso = enCurso.then(una, una); return enCurso; };        // de uno en uno, aunque se pulse deprisa
export const deshacer = rehacer => enCola(async () => {
    await terminar(); anotar(); const de = rehacer ? rehechos : pasos, a = rehacer ? pasos : rehechos;
    if (!de.length) { estado(rehacer ? 'No hay nada que rehacer.' : 'No hay nada que deshacer.'); return; }
    a.push(ultima); ultima = de.pop(); doc.datos = JSON.parse(ultima); doc.sucio = true; acotar(); esperaBorrador = setTimeout(borrador, 2500);
    avisar('todo'); estado(rehacer ? 'Rehecho.' : 'Deshecho.');
});
/* La selección no puede apuntar a algo que ya no existe */
export function acotar() {
    const d = doc.datos, s = doc.sel, en = (i, n) => Math.max(0, Math.min(i, n - 1));
    s.bloque = en(s.bloque, d.bloques.length); s.enunciado = en(s.enunciado, d.enunciados.length); s.pregunta = en(s.pregunta, d.preguntas.length);
    const e = d.enunciados[s.enunciado]; s.hecho = en(s.hecho, e ? e.factBlocks.length : 0); s.hito = en(s.hito, e ? e.timeline.length : 0);
    s.marcadas = s.marcadas.filter(i => i < d.preguntas.length); if (!s.marcadas.includes(s.pregunta) && d.preguntas.length) s.marcadas = [s.pregunta];
}
/* Pide a Python un cambio de estructura. alFallar(texto): dónde se dice que no se ha podido (si no, abajo) */
export function operar(operacion, args, alFallar) {
    const una = async () => {
        await terminar(); anotar();
        try {
            const r = await py.llamar('operar', Object.assign({ datos: doc.datos, operacion }, typeof args === 'function' ? args() : args));
            doc.datos = r.datos; doc.sucio = true;
            const ir = r.ir || {}; ['bloque', 'enunciado', 'hecho', 'hito', 'pregunta'].forEach(k => { if (ir[k] !== undefined) doc.sel[k] = ir[k]; });
            if (ir.marcadas && ir.marcadas.length) doc.sel.marcadas = ir.marcadas; else if (ir.pregunta !== undefined) doc.sel.marcadas = [ir.pregunta];
            acotar(); anotar(); clearTimeout(esperaBorrador); esperaBorrador = setTimeout(borrador, 2500); avisar('todo'); if (ir.mensaje) estado(ir.mensaje);
            return ir;
        } catch (e) { if (alFallar) alFallar(e.message); else estado(e.message, e.tipo === 'aviso' ? '' : 'mal'); return null; }
    };
    return enCola(una);
}

/* ───────── borradores: si se cierra sin guardar, no se pierde ───────── */
let acompanan = () => []; export const conImagenes = fn => { acompanan = fn; };      // las imágenes aún sin guardar van con él
export const clave = ruta => ruta || NUEVO;
export async function borrador() {
    clearTimeout(esperaBorrador); if (!doc.datos || !doc.sucio) return;
    try { await almacen.poner('borradores', { clave: clave(doc.ruta), ruta: doc.ruta, base: doc.base, datos: JSON.parse(JSON.stringify(doc.datos)), imagenes: acompanan(doc.datos), t: Date.now() }); } catch (e) { estado('No se puede guardar el borrador en este navegador: ' + e.message, 'mal'); }
}
export async function sinBorrador(ruta) { clearTimeout(esperaBorrador); try { await almacen.quitar('borradores', clave(ruta)); } catch (e) { /* no había */ } }
document.addEventListener('visibilitychange', () => { if (document.hidden) borrador(); });

/* ───────── atajos para las pestañas ───────── */
export const tipoDe = bid => (doc.datos.bloques.find(b => b.id === bid) || {}).tipo || 'supuesto';
export const preguntaActual = () => doc.datos.preguntas[doc.sel.pregunta] || null;
export const enunciadoActual = () => doc.datos.enunciados[doc.sel.enunciado] || null;
export const limpiar = t => py.llamar('limpiar', { texto: t });
