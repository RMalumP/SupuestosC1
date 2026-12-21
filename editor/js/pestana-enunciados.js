/* PESTAÑA 3 · ENUNCIADOS, HECHOS Y LÍNEA DE TIEMPO */
import { h, campo, grupo, entrada, casilla, boton, confirmar, pedir, resumen } from './ui.js';
import { lista, botones, dos } from './lista.js';
import { Caja, barra } from './texto.js';
import { imagenes } from './imagenes.js';
import * as py from './py.js';
import { doc, def, tocar, operar, avisar, enunciadoActual, limpiar } from './documento.js';

let vista = 'ficha', parte = 'hechos';
const enCuantas = (e, h1) => doc.datos.preguntas.filter(q => q.statementId === e.id && (q.factIds || []).includes(h1.id)).length;

/* Salta a un bloque de hechos o a un hito (viene de «Buscar») */
export function irA(i, lista, k) { vista = 'ficha'; doc.sel.enunciado = i; doc.sel.hecho = doc.sel.hito = 0; if (lista === 'factBlocks') { parte = 'hechos'; doc.sel.hecho = k; } if (lista === 'timeline') { parte = 'hitos'; doc.sel.hito = k; } }

export function pintar() {
    const d = doc.datos, i = doc.sel.enunciado, e = enunciadoActual();
    const ir = (j, seguir) => { doc.sel.enunciado = j; doc.sel.hecho = doc.sel.hito = 0; vista = seguir ? vista : 'ficha'; avisar('todo'); };
    const filas = lista({ etiqueta: 'Enunciados', elegida: i, alElegir: ir, vacio: 'Sin enunciados. Si el supuesto no tiene caso práctico, déjalo así.', filas: d.enunciados.map(x => ({ hijos: [h('b', x.id), h('span.crece', resumen(x.title, 60))] })) });
    const izquierda = [
        h('h2', 'Enunciados'), h('p.menudo', 'Cada enunciado son los hechos comunes a un grupo de preguntas.'), filas,
        botones(['＋ Añadir', () => { vista = 'ficha'; operar('enunciado_anadir'); }, 'accion'], ['Duplicar', () => operar('enunciado_duplicar', { i }), '', !e], ['Borrar', borrar, 'rojo', !e]),
        botones(['▲ Subir', () => operar('enunciado_mover', { i, paso: -1 }), '', !e || i === 0], ['▼ Bajar', () => operar('enunciado_mover', { i, paso: 1 }), '', !e || i === d.enunciados.length - 1])
    ];
    async function borrar() {
        const n = d.preguntas.map((q, k) => q.statementId === e.id ? k + 1 : 0).filter(Boolean);
        if (await confirmar('Borrar enunciado', '¿Borrar «' + resumen(e.title, 60) + '»?' + (n.length ? '\n\nLas preguntas ' + n.join(', ') + ' se quedarán sueltas, sin hechos.' : ''), 'Borrar', true)) operar('enunciado_borrar', { i });
    }
    if (!e) { const el = dos(izquierda, h('p.vacio.grande', 'Añade un enunciado para escribir los hechos del caso.'), 'lista', 'Enunciados'); return el; }

    const nombre = h('h2.titulo-ficha', e.id + ' · ' + resumen(e.title, 60));
    const datos = grupo('Datos del enunciado', h('div.rejilla', def.camposEnunciado.map(([clave, titulo, tecnico, html, ayuda]) => {
        if (clave !== 'id') return campo({ titulo, tecnico, html, ayuda, clase: clave === 'number' ? 'medio' : '', control: entrada(e[clave], v => { e[clave] = v.trim(); if (clave === 'title') { filas.children[i].lastChild.textContent = resumen(v, 60); nombre.textContent = e.id + ' · ' + resumen(v, 60); } tocar(); }) });
        return campo({ titulo, tecnico, html, ayuda, clase: 'medio', sinRotulo: true, control: h('div.fila', h('code.fijo', e.id), boton('Renombrar…', async () => {
            const nuevo = await pedir('Renombrar enunciado', 'Nuevo identificador para «' + e.id + '»: letras sin tilde, números, guion y guion bajo. Sus preguntas se actualizan solas.', e.id, 'Renombrar');
            if (nuevo !== null && nuevo.trim() !== e.id) operar('enunciado_renombrar', { i, nuevo });
        })) });
    })));
    const pestanas = h('div.partes', { role: 'tablist' }, [['hechos', 'Bloques de hechos (' + e.factBlocks.length + ')'], ['hitos', 'Línea de tiempo (' + e.timeline.length + ')']].map(([k, t]) => boton(t, () => { parte = k; avisar('todo'); }, { role: 'tab', 'aria-selected': String(parte === k), clase: parte === k ? 'puesta' : '' })));
    const el = dos(izquierda, [barra(), nombre, datos, pestanas, parte === 'hechos' ? hechos(e, i) : hitos(e, i)], vista, 'Enunciados');
    el.addEventListener('vista', ev => { vista = ev.detail; }); return el;
}

function hechos(e, i) {
    const k = doc.sel.hecho, b = e.factBlocks[k];
    const pinta = x => (x.hidden ? '👁 ' : x.red ? '⚠ ' : '📋 ') + resumen(x.title, 60);
    const filas = lista({ etiqueta: 'Bloques de hechos', elegida: k, alElegir: j => { doc.sel.hecho = j; avisar('todo'); }, vacio: 'Este enunciado aún no tiene hechos.', filas: e.factBlocks.map(x => ({ hijos: [h('b', x.id), h('span.crece', pinta(x)), h('span.menudo', enCuantas(e, x) ? enCuantas(e, x) + ' preg.' : '')] })) });
    const cab = h('section.grupo', h('p.menudo', 'Trozos de la narración, en el orden en que se leen. El código (H1, H2…) sirve para vincular una pregunta a ese hecho en la pestaña 4.'), filas,
        botones(['＋ Añadir', () => operar('hecho_anadir', { i }), 'accion'], ['▲ Subir', () => operar('hecho_mover', { i, k, paso: -1 }), '', !b || k === 0], ['▼ Bajar', () => operar('hecho_mover', { i, k, paso: 1 }), '', !b || k === e.factBlocks.length - 1], ['Borrar', borrar, 'rojo', !b]));
    async function borrar() {
        const n = enCuantas(e, b);
        if (await confirmar('Borrar bloque de hechos', '¿Borrar «' + resumen(b.title, 60) + '»?' + (n ? '\n\n' + n + ' pregunta(s) están vinculadas a este hecho: volverán a mostrar el enunciado entero.' : ''), 'Borrar', true)) operar('hecho_borrar', { i, k });
    }
    if (!b) return cab;
    const repinta = () => { filas.children[k].children[1].textContent = pinta(b); };
    const caja = new Caja({
        valor: b.paragraphs.join('\n'), etiqueta: 'Narración de los hechos', clase: 'parrafos', vacio: 'Escribe los hechos. Cada Intro empieza un párrafo.',
        alCambiar: v => { b.paragraphs = v.split('\n').filter(x => x.trim()); tocar(); },
        limpiar: async v => { const p = await py.llamar('parrafos', { texto: v }); b.paragraphs = p; return p.join('\n'); }
    });
    return [cab, grupo('Hecho ' + b.id,
        campo({ titulo: 'Título del bloque de hechos', tecnico: 'factBlocks[].title', html: '<div class="fact-title">', ayuda: 'Sale en negrita con el icono 📋, o ⚠ si es el hecho desencadenante.', control: entrada(b.title, v => { b.title = v.trim(); repinta(); tocar(); }) }),
        campo({ titulo: 'Narración de los hechos', tecnico: 'factBlocks[].paragraphs[]', html: '<div class="fact-block"> → <p>', ayuda: 'Cada Intro empieza un párrafo nuevo en la página; las líneas en blanco sobran. El texto sale justificado salvo que uses «Izq.». Con Tab metes el párrafo más hacia dentro, hasta tres niveles.', control: caja.nodo }),
        imagenes({ titulo: 'Imágenes de este hecho', lista: () => b.imgs, poner: l => { b.imgs = l; tocar(); }, ayuda: 'Hasta 3 imágenes, debajo de la narración.' }),
        casilla('Hecho desencadenante (borde rojo y ⚠)', b.red, v => { b.red = v; repinta(); tocar(); }),
        casilla('No mostrar este bloque (se guarda, pero la página no lo enseña)', b.hidden, v => { b.hidden = v; repinta(); tocar(); }))];
}

function hitos(e, i) {
    const k = doc.sel.hito, t = e.timeline[k], pinta = x => (x.hidden ? '👁 ' : x.red ? '🔴 ' : '') + resumen(x.text, 60);
    const filas = lista({ etiqueta: 'Hitos', elegida: k, alElegir: j => { doc.sel.hito = j; avisar('todo'); }, vacio: 'Sin cronología. Si el caso no la lleva, déjalo así.', filas: e.timeline.map(x => ({ hijos: [h('b', x.date), h('span.crece', pinta(x))] })) });
    const cab = h('section.grupo', h('p.menudo', 'Hitos con fecha que se pintan como cronología debajo de los hechos.'), filas,
        botones(['＋ Añadir', () => operar('hito_anadir', { i }), 'accion'], ['▲ Subir', () => operar('hito_mover', { i, k, paso: -1 }), '', !t || k === 0], ['▼ Bajar', () => operar('hito_mover', { i, k, paso: 1 }), '', !t || k === e.timeline.length - 1], ['Borrar', async () => { if (await confirmar('Borrar hito', '¿Borrar «' + resumen(t.text, 60) + '»?', 'Borrar', true)) operar('hito_borrar', { i, k }); }, 'rojo', !t]));
    if (!t) return cab;
    const caja = new Caja({ valor: t.text, etiqueta: 'Texto del hito', limpiar, alCambiar: v => { t.text = v; filas.children[k].lastChild.textContent = pinta(t); tocar(); } });
    return [cab, grupo('Hito',
        campo({ titulo: 'Fecha', tecnico: 'timeline[].date', html: '<span class="tl-date">', ayuda: 'Por ejemplo: 14/03/2025.', control: entrada(t.date, v => { t.date = v.trim(); filas.children[k].firstChild.textContent = t.date; tocar(); }, { clase: 'corto' }) }),
        campo({ titulo: 'Qué ocurrió', tecnico: 'timeline[].text', html: '<div class="tl-item">', control: caja.nodo }),
        casilla('Hito crítico (se resalta en rojo)', t.red, v => { t.red = v; filas.children[k].lastChild.textContent = pinta(t); tocar(); }),
        casilla('No mostrar este hito', t.hidden, v => { t.hidden = v; filas.children[k].lastChild.textContent = pinta(t); tocar(); }))];
}
