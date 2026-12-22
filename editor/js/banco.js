/* BANCO DE PREGUNTAS · las de todos los supuestos en una lista, sin repetidas (Py/piezas.py). Las marcadas se
   añaden al supuesto abierto o empiezan uno nuevo; las de un caso práctico se traen su enunciado. */
import { h, ventana, vaciar, boton, entrada, desplegable, casilla, avisar, ocupado, resumen } from './ui.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { terminar } from './texto.js';
import { doc, operar } from './documento.js';
import { nuevo, nombreDe } from './archivo.js';

const llano = t => String(t || '').replace(/<[^<>]*>/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), TANDA = 60;

export async function banco(irAPreguntas) {
    if (doc.datos) await terminar(); let l; try { l = await ocupado('Leyendo todos los supuestos…', () => py.llamar('banco')); } catch (e) { return avisar('Banco de preguntas', e.message); }
    l.forEach(x => { x.donde = llano([x.texto, x.opciones.join(' '), x.ley, x.caso, x.titulo].join(' ')); });
    let q = '', de = null, tipo = null, soloMarcadas = false, tope = TANDA; const marcadas = new Set(), abiertas = new Set();
    const sitio = h('div.lista.resultados.banco', { 'aria-label': 'Preguntas de todos los supuestos' }), nota = h('p.menudo', { role: 'status' }), chips = h('div.filtros', { role: 'group', 'aria-label': 'Ver solo' }), mal = h('p.error', { role: 'alert', hidden: true });
    const conCaso = casilla('Las de un caso práctico, con su enunciado', true, () => {}), titulos = [...new Map(l.flatMap(x => x.veces).map(v => [v.ruta, v.titulo]))].sort((a, b) => a[1].localeCompare(b[1], 'es', { numeric: true }));
    const vale = () => { const ps = llano(q).split(/\s+/).filter(Boolean); return l.filter(x => (!soloMarcadas || marcadas.has(x)) && (tipo === null || x.teoria === tipo) && (!de || x.veces.some(v => v.ruta === de)) && ps.every(p => x.donde.includes(p))); };
    const chip = (t, si, al) => boton(t, () => { al(); tope = TANDA; pintar(); }, { clase: 'filtro-chip', 'aria-pressed': String(si) });
    function contar() {
        const n = marcadas.size, casos = [...marcadas].some(x => !x.teoria); bNuevo.disabled = bAqui.disabled = !n; bAqui.textContent = n ? 'Añadir ' + n + ' a este' : 'Añadir a este'; conCaso.hidden = !casos; mal.hidden = true;
        vaciar(chips, chip('Todas', tipo === null && !soloMarcadas, () => { tipo = null; soloMarcadas = false; }), chip('De casos prácticos', tipo === false, () => { tipo = tipo === false ? null : false; }), chip('De teoría', tipo === true, () => { tipo = tipo === true ? null : true; }), (n > 0 || soloMarcadas) && chip('Marcadas (' + n + ')', soloMarcadas, () => { soloMarcadas = !soloMarcadas; }));
    }
    function fila(x) {
        const marca = h('input', { type: 'checkbox', checked: marcadas.has(x), 'aria-label': 'Marcar: ' + resumen(x.texto, 80), onchange: e => { if (e.target.checked) marcadas.add(x); else marcadas.delete(x); contar(); } });
        const mas = h('ol.banco-respuestas', { type: 'A', hidden: !abiertas.has(x) }, x.opciones.map((o, k) => h('li', { clase: x.bien.includes(k) ? 'buena' : '' }, resumen(o, 600), x.bien.includes(k) && h('span.menudo', '  ✔ correcta'))));
        const ver = boton(abiertas.has(x) ? 'Ocultar' : 'Respuestas', () => { const si = !abiertas.delete(x); if (si) abiertas.add(x); mas.hidden = !si; ver.textContent = si ? 'Ocultar' : 'Respuestas'; ver.setAttribute('aria-expanded', String(si)); }, { clase: 'enlace', 'aria-expanded': String(abiertas.has(x)) });
        return h('div.fila-lista', { onclick: e => { if (!e.target.closest('button, input, ol')) marca.click(); } }, marca, h('span.dos-renglones', h('span', resumen(x.texto, 320)), h('small', x.titulo + '  ·  pregunta ' + (x.n + 1) + (x.caso ? '  ·  ' + resumen(x.caso, 70) : '') + (x.veces.length > 1 ? '  ·  también en ' + [...new Set(x.veces.slice(1).map(v => nombreDe(v.ruta)))].join(', ') : '')), mas), ver);
    }
    function pintar() {
        const v = vale(); contar(); nota.textContent = v.length + (v.length === 1 ? ' pregunta' : ' preguntas') + (v.length < l.length ? ' de ' + l.length : '') + '.';
        vaciar(sitio, v.length ? v.slice(0, tope).map(fila) : h('p.vacio', 'Ninguna coincide.'), v.length > tope && boton('Ver más (' + (v.length - tope) + ')', () => { tope += TANDA * 2; const y = sitio.scrollTop; pintar(); sitio.scrollTop = y; }, { clase: 'ver-mas' }));
    }
    const falla = t => { mal.textContent = t; mal.hidden = false; }, elegidas = () => l.filter(x => marcadas.has(x)).map(x => [x.ruta, x.n]), con = () => conCaso.firstChild.checked;
    const suyas = async () => { for (const r of new Set(elegidas().map(x => x[0]))) await proyecto.imagenesDe(nombreDe(r)); };
    const bAqui = boton('', async () => { try { await suyas(); const args = { elegidas: elegidas(), con_caso: con() }; if (await operar('del_banco', args, falla)) { v.cerrar(true); irAPreguntas(); } } catch (e) { falla(e.message); } }, { clase: 'principal', hidden: !doc.datos });
    const bNuevo = boton('Supuesto nuevo con ellas', async () => {
        try { const n = marcadas.size, d = await py.llamar('banco_nuevo', { elegidas: elegidas(), con_caso: con() }); if (await nuevo(false, d, 'Supuesto nuevo con ' + n + (n === 1 ? ' pregunta' : ' preguntas') + '. Ponle título en «Examen» y guárdalo.')) v.cerrar(true); } catch (e) { falla(e.message); }
    }, { clase: doc.datos ? '' : 'principal' });
    const v = ventana({ titulo: 'Banco de preguntas', ancho: 'ancha', cuerpo: [
        h('div.fila', entrada('', t => { q = t; tope = TANDA; pintar(); }, { type: 'search', clase: 'crece', placeholder: 'Buscar en la pregunta, las respuestas o la motivación…', 'aria-label': 'Buscar en el banco' }), desplegable([[null, 'Todos los supuestos']].concat(titulos.map(([r, t]) => [r, resumen(t, 70)])), null, x => { de = x; tope = TANDA; pintar(); }, { clase: 'medio', 'aria-label': 'De qué supuesto' })),
        chips, nota, sitio, conCaso, mal], botones: [{ texto: 'Cerrar', valor: null }, bNuevo, bAqui] });
    pintar();
}
