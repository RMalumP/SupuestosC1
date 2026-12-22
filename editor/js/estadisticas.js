/* CÓMO ESTÁ EL SUPUESTO, EN DIBUJO · reparto de las correctas, lo que falta y qué preguntas se fallan más */
import { h, ventana, vaciar, boton, avisar, estado, ocupado, resumen } from './ui.js';
import * as api from './api.js';
import * as py from './py.js';
import { terminar } from './texto.js';
import { doc, operar } from './documento.js';

const veces = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios), pc = (a, b) => b ? Math.round(100 * a / b) : 0;
/* Barras tumbadas de un solo color, con su cifra al lado: [{rotulo, valor, texto, detalle, al}] */
function barras(filas, tope) {
    const max = tope || Math.max(1, ...filas.map(f => f.valor));
    return h('div.grafico', filas.map(f => { const barra = h('span.g-barra'); barra.style.width = (100 * f.valor / max) + '%'; return h(f.al ? 'button.g-fila' : 'div.g-fila', { type: f.al ? 'button' : null, title: f.detalle || null, onclick: f.al || null }, h('span.g-rotulo', f.rotulo), h('span.g-pista', f.valor > 0 && barra), h('span.g-valor', f.texto)); }));
}
const dato = (n, texto, clase) => h('div.cifra', { clase: clase || '' }, h('b', n), h('span', texto));

export async function estadisticas(irAPregunta) {
    await terminar(); let r, texto; try { r = await py.llamar('estadisticas_numeros', { datos: doc.datos }); texto = await py.llamar('estadisticas', { datos: doc.datos }); } catch (e) { return avisar('Estadísticas', e.message); }
    const total = r.letras.reduce((s, x) => s + x[1], 0), ideal = total / Math.max(1, r.letras.length), mal = r.letras.some(x => Math.abs(pc(x[1], total) - 100 / r.letras.length) > 15);
    const ir = n => { v.cerrar(null); irAPregunta(n); }, enlaces = (l, tope) => h('span.saltos', l.slice(0, tope || 40).map(n => boton(String(n + 1), () => ir(n), { clase: 'enlace', 'aria-label': 'Ir a la pregunta ' + (n + 1) })));
    const lista = (titulo, l, nota) => h('div.que-falta', h('b', titulo + ': ' + l.length), nota && h('span.menudo', ' ' + nota), l.length > 0 && enlaces(l));
    const v = ventana({ titulo: 'Estadísticas del supuesto', ancho: 'ancha', cuerpo: [
        h('div.cifras', dato(r.preguntas, 'preguntas'), dato(doc.datos.config.minutos, 'minutos'), dato((doc.datos.config.minutos * 60 / Math.max(1, r.preguntas) / 60).toFixed(1).replace('.', ','), 'minutos por pregunta'), dato(r.media, 'letras por respuesta, de media')),
        h('section', h('h3', 'En qué letra está la correcta'), barras(r.letras.map(([l, n]) => ({ rotulo: l, valor: n, texto: n + ' (' + pc(n, total) + ' %)', detalle: 'La ' + l + ' es la correcta en ' + veces(n, 'pregunta', 'preguntas') + '. Repartidas por igual serían ' + Math.round(ideal) + '.' }))),
            h('div.fila', boton('Repartirlas mejor', async () => { if (await operar('repartir_correctas', {}, t => estado(t, 'mal'))) { v.cerrar(null); estadisticas(irAPregunta); } }, { title: 'Cambia de sitio las respuestas de las menos preguntas posibles. Se puede deshacer' })),
            h('p.menudo', mal ? 'Reparto desigual, pero no importa: al hacer el examen se barajan. Solo se nota aquí y al imprimir.' : 'Reparto razonable.')),
        (r.bloques.length > 1 || r.enunciados.length > 1) && h('section', h('h3', 'Preguntas de cada parte'), barras((r.enunciados.length > 1 ? r.enunciados : r.bloques).map(x => ({ rotulo: x.id, valor: x.preguntas, texto: veces(x.preguntas, 'pregunta', 'preguntas'), detalle: resumen(x.titulo, 90) })))),
        h('section.faltas', h('h3', 'Lo que conviene mirar'), lista('La correcta es la más larga', r.correctaMasLarga, r.sinLeer.apto ? '⚠ Se aprueba sin leer: marcando siempre la más larga se saca un ' + r.sinLeer.pct + ' %.' : r.preguntas ? 'Marcando siempre la más larga se saca un ' + r.sinLeer.pct + ' %.' : ''), lista('Sin motivación', r.sinMotivacion), lista('Sin consejo', r.sinConsejo), lista('De respuesta múltiple', r.multiples)),
        h('details', h('summary', 'Ver en texto'), h('pre.informe', { tabindex: '0' }, texto))], botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });
}

/* ───────── qué preguntas se fallan más ─────────
   Sale del detalle que manda la web al corregir cada examen (Ajustes → Envío de resultados). */
export async function falladas(irAPregunta) {
    await terminar(); let r;
    try { r = await ocupado('Bajando los exámenes hechos…', async () => py.llamar('falladas', { csv: (await api.hojaExamenes(true)).csv, datos: doc.datos, ruta: doc.ruta })); } catch (e) {
        return avisar('Qué preguntas se fallan más', e.codigo === 'no_existe' || e.estado === 404 ? 'El servidor del editor es de una versión anterior y todavía no sabe bajar los exámenes hechos. Hay que ponerlo al día (servidor/LEEME-EDITOR.md).' : e.message);
    }
    const con = r.filas.map(x => Object.assign(x, { n1: x.aciertos + x.fallos + x.blancos })).filter(x => x.n1); if (!con.length) return avisar('Qué preguntas se fallan más', 'Todavía no hay ningún examen corregido de este supuesto.');
    let orden = 'fallos'; const sitio = h('div'), porFallo = x => pc(x.fallos + x.blancos, x.n1);
    const pintar = () => vaciar(sitio, barras(con.slice().sort((a, b) => orden === 'fallos' ? porFallo(b) - porFallo(a) || a.n - b.n : a.n - b.n).map(x => ({
        rotulo: String(x.n + 1), valor: porFallo(x), texto: porFallo(x) + ' %  ·  ' + resumen((doc.datos.preguntas[x.n] || {}).q, 70), al: () => { v.cerrar(null); irAPregunta(x.n); },
        detalle: x.aciertos + ' bien, ' + x.fallos + ' mal, ' + x.blancos + ' en blanco' + (x.marcada ? '. Al fallar, lo que más se marca: «' + resumen(x.marcada, 120) + '»' : '') })), 100));
    const b = (k, t) => boton(t, () => { orden = k; bs.forEach(x => x.setAttribute('aria-pressed', String(x.dataset.k === k))); pintar(); }, { 'data-k': k, 'aria-pressed': String(k === orden) }), bs = [b('fallos', 'De más a menos falladas'), b('numero', 'Por número')];
    const v = ventana({ titulo: 'Qué preguntas se fallan más', ancho: 'ancha', clase: 'falladas', cuerpo: [h('p', 'De ' + veces(r.examenes, 'examen corregido', 'exámenes corregidos') + ': cuántas veces de cada cien se falla o se deja en blanco. Pulsa una para ir a ella.'), h('span.seg', bs), sitio, h('p.menudo', 'Se reconoce cada pregunta por la respuesta que marcaron: si después has cambiado el orden o la correcta, los exámenes de antes cuentan con lo de ahora.')], botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] }); pintar();
}
