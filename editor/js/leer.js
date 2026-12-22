/* LEER ENTERO E IMPRIMIR · el supuesto seguido, como un documento, con las soluciones a la vista, al final o sin ellas
   Lo que se imprime (o se guarda en PDF desde la ventana de imprimir del navegador) es esta misma hoja. */
import { h, ventana, vaciar, boton, casilla, prefs, resumen } from './ui.js';
import { terminar, dibujado } from './texto.js';
import { direccion } from './imagenes.js';
import { doc, def, nombreEnunciado } from './documento.js';

const MODOS = [['con', 'Con soluciones'], ['final', 'Soluciones al final'], ['sin', 'Sin soluciones']];
const texto = (t, clase) => h('div.d-texto', { clase: clase || '' }, dibujado(t));
function fotos(lista) {
    return (lista || []).map(im => { const img = h('img', { alt: im.pie || '', hidden: true }); direccion(im).then(u => { if (u) { img.src = u; img.hidden = false; } }); return h('figure', img, im.pie && h('figcaption', im.pie)); });
}

export async function leer(irASitio) {
    if (!doc.datos) return; await terminar(); const d = doc.datos; let modo = prefs.leer('leerModo', 'con'), motivos = prefs.leer('leerMotivos', true); const hoja = h('article.documento');
    const ir = sitio => { v.cerrar(null); irASitio(sitio); };
    const buenas = q => q.correctas.map(k => def.letras[k]).join(', ');
    const solucion = q => [q.law && q.law.trim() && [texto(q.law), fotos(q.imgsLaw)], q.tip && q.tip.trim() && h('div.d-consejo', texto(q.tip))];
    function enunciado(e, i) {
        return h('section.d-caso', h('h2', boton(e.title || e.id, () => ir(['enunciados', i]), { clase: 'd-ir', title: 'Ir al enunciado' })), e.factBlocks.filter(x => !x.hidden).map(x => [x.title && h('h3', x.title), x.paragraphs.map(t => texto(t)), fotos(x.imgs)]),
            e.timeline.some(t => !t.hidden) && h('ul', e.timeline.filter(t => !t.hidden).map(t => h('li', h('b', t.date + '. '), resumen(t.text, 9999)))));
    }
    function pregunta(q, n) {
        const ver = modo === 'con';
        return h('section.d-pregunta', h('div.d-numero', boton((n + 1) + '.', () => ir(['preguntas', n]), { clase: 'd-ir', title: 'Ir a la pregunta ' + (n + 1), 'aria-label': 'Ir a la pregunta ' + (n + 1) })), h('div', texto(q.q, 'd-q'), fotos(q.imgs),
            h('ol.d-respuestas', q.a.map((t, k) => { const si = ver && q.correctas.includes(k); return h('li', { clase: si ? 'buena' : '' }, h('b', def.letras[k] + ')'), texto(t), si && h('span.d-marca', '✔')); })), ver && motivos && h('div.d-motivo', solucion(q))));
    }
    function pintar() {
        const partes = []; let bloque = null, caso = null;
        d.preguntas.forEach((q, n) => {
            const b = d.bloques.find(x => x.id === q.bloqueId), i = d.enunciados.findIndex(x => x.id === q.statementId);
            if (d.bloques.length > 1 && q.bloqueId !== bloque) partes.push(h('h2.d-bloque', b ? b.titulo : 'Sin bloque')); bloque = q.bloqueId;
            if (i >= 0 && q.statementId !== caso) partes.push(enunciado(d.enunciados[i], i)); caso = q.statementId; partes.push(pregunta(q, n));
        });
        vaciar(hoja, h('header', h('h1', d.config.titulo || 'Supuesto sin título'), h('p', d.preguntas.length + ' preguntas  ·  ' + d.config.minutos + ' minutos')), partes, modo === 'final' && d.preguntas.length > 0 && h('section.d-soluciones', h('h2', 'Soluciones'), h('ol', d.preguntas.map(q => h('li', h('b', buenas(q)), motivos && solucion(q))))));
        bs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === modo))); cMotivos.hidden = modo === 'sin';
    }
    const bs = MODOS.map(([m, t]) => boton(t, () => { modo = m; prefs.poner('leerModo', m); pintar(); }, { 'data-m': m })), cMotivos = casilla('Con las motivaciones', motivos, x => { motivos = x; prefs.poner('leerMotivos', x); pintar(); });
    /* Se imprime una copia suelta: una ventana no se reparte en varias páginas. Vale también para Ctrl+P */
    let copia = null; const antesDe = () => { if (!copia) document.body.append(copia = h('div.impresion', hoja.cloneNode(true))); }, despues = () => { if (copia) copia.remove(); copia = null; }; addEventListener('beforeprint', antesDe); addEventListener('afterprint', despues);
    const imprimir = () => { const antes = document.title; document.title = (d.config.titulo || 'Supuesto').replace(/[\\/:*?"<>|]/g, ' ').trim(); print(); document.title = antes; };
    const v = ventana({ titulo: 'Leer entero', ancho: 'grande', clase: 'hoja-leer', cuerpo: [h('div.fila.no-imprime', h('span.seg', bs), cMotivos), hoja], botones: [{ texto: 'Cerrar', valor: null }, { texto: 'Imprimir o guardar en PDF', al: imprimir, clase: 'principal' }], alCerrar: () => { despues(); removeEventListener('beforeprint', antesDe); removeEventListener('afterprint', despues); } }); pintar(); v.cuerpo.scrollTop = 0;
}
