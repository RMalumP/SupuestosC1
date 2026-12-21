/* PESTAÑA 4 · PREGUNTAS, RESPUESTAS Y SOLUCIONES */
import { h, campo, grupo, entrada, casilla, desplegable, boton, confirmar, estado, resumen, vaciar } from './ui.js';
import { botones, dos } from './lista.js';
import { Caja, barra } from './texto.js';
import { imagenes } from './imagenes.js';
import * as py from './py.js';
import { doc, def, tocar, operar, avisar, preguntaActual, tipoDe, limpiar } from './documento.js';

let vista = 'ficha', varias = false, crear = { cuantas: 5, respuestas: 4 }, turno = 0, esperaLista, esperaBoe, alCargar = null;
let info = { filas: [], filtros: ['Todas'], filtro: 'Todas', total: 0, problemas: {} };        // lo último que ha dicho Python de la lista

export async function borrar() {
    const m = doc.sel.marcadas, d = doc.datos; if (!m.length || !d.preguntas.length) return;
    const texto = m.length === 1 ? '¿Borrar la pregunta ' + (m[0] + 1) + '?\n\n«' + resumen(d.preguntas[m[0]].q, 120) + '»' : '¿Borrar las ' + m.length + ' preguntas marcadas (' + m.map(i => i + 1).join(', ') + ')?';
    if (await confirmar('Borrar', texto + '\n\nSe puede deshacer.', 'Borrar', true)) operar('pregunta_borrar', () => ({ indices: doc.sel.marcadas }));
}
export const mover = paso => operar('pregunta_mover', () => ({ indices: doc.sel.marcadas, paso }));
export async function anadir(cuantas, respuestas) {
    vista = 'ficha'; alCargar = () => { const c = document.querySelector('.derecha .caja'); if (c) c.caja.enfocarTodo(); };
    await operar('pregunta_anadir', () => ({ i: doc.datos.preguntas.length ? doc.sel.pregunta : null, cuantas: cuantas || 1, respuestas: respuestas || null }));
}
export function irA(n) { doc.sel.pregunta = n; doc.sel.marcadas = [n]; vista = 'ficha'; }

export function pintar() {
    const d = doc.datos, s = doc.sel;
    /* ───────── lista ───────── */
    const caja = h('div.lista', { clase: varias ? 'varias' : '', role: 'listbox', 'aria-label': 'Preguntas', 'aria-multiselectable': 'true', tabindex: '0' });
    const cuenta = h('p.menudo'), filtro = h('select', { 'aria-label': 'Filtrar la lista', onchange: () => { s.filtro = filtro.value; cargar(); } });
    const buscar = entrada(s.buscar, v => { s.buscar = v; clearTimeout(esperaLista); esperaLista = setTimeout(cargar, 200); }, { type: 'search', placeholder: 'Buscar o nº', 'aria-label': 'Buscar en las preguntas' });

    function elegir(n, e) {
        const m = new Set(s.marcadas);
        if (e && e.shiftKey) { const v = info.filas.map(f => f.n), a = v.indexOf(s.pregunta), b = v.indexOf(n); s.marcadas = a < 0 ? [n] : v.slice(Math.min(a, b), Math.max(a, b) + 1); if (e.preventDefault) e.preventDefault(); getSelection().removeAllRanges(); return pintarFilas(); }
        if ((e && (e.ctrlKey || e.metaKey)) || varias) {
            if (m.has(n) && m.size > 1) m.delete(n); else m.add(n);
            s.marcadas = [...m].sort((a, b) => a - b); if (!m.has(s.pregunta)) { s.pregunta = s.marcadas[0]; return avisar('todo'); }
            return pintarFilas();
        }
        s.pregunta = n; s.marcadas = [n]; vista = 'ficha'; avisar('todo');
    }
    function pintarFilas() {
        filtro.replaceChildren(...info.filtros.map(f => h('option', { value: f, selected: f === s.filtro }, f)));
        vaciar(caja, !d.preguntas.length ? h('p.vacio', 'Todavía no hay preguntas. Pulsa «＋ Añadir».') : !info.filas.length ? h('p.vacio', 'Ninguna pregunta coincide.') : info.filas.map(f => h('div.fila-lista', {
            role: 'option', 'aria-selected': String(s.marcadas.includes(f.n)), clase: (s.marcadas.includes(f.n) ? 'elegida ' : '') + (f.n === s.pregunta ? 'actual ' : '') + f.nivel, title: f.motivo || null, onclick: e => elegir(f.n, e)
        }, varias && h('span.marca', s.marcadas.includes(f.n) ? '☑' : '☐'), h('b', String(f.num).padStart(2, '0')), h('span.donde', f.bloque, f.enunciado !== '—' && ' · ' + f.enunciado), h('span.crece', resumen(f.texto, 90) || h('i', 'sin texto')), (f.marcas || f.nivel) && h('span.marcas', f.marcas, f.nivel && h('span.' + f.nivel, f.nivel === 'error' ? '✗' : '!')))));
        cuenta.textContent = s.marcadas.length > 1 ? s.marcadas.length + ' preguntas marcadas.' : info.filas.length === info.total ? info.total + ' preguntas.' : 'Se ven ' + info.filas.length + ' de ' + info.total + '.';
    }
    clearTimeout(esperaLista);                                       // un repaso pendiente de la lista anterior anularía el de esta
    async function cargar() {
        if (!caja.isConnected) return; const yo = ++turno;
        try {
            const r = await py.llamar('lista_preguntas', { datos: doc.datos, filtro: s.filtro, texto: s.buscar });
            if (yo !== turno || !caja.isConnected || doc.datos !== d) return; info = r; s.filtro = r.filtro; const y = caja.scrollTop; pintarFilas(); caja.scrollTop = y; pintarProblemas();
            const a = caja.querySelector('.actual'); if (a && !a.dataset.visto && (a.offsetTop < caja.scrollTop || a.offsetTop + a.offsetHeight > caja.scrollTop + caja.clientHeight)) caja.scrollTop = a.offsetTop - caja.clientHeight / 3;
        } catch (e) { estado(e.message, 'mal'); }
    }
    caja.addEventListener('keydown', e => {
        const v = info.filas.map(f => f.n), i = v.indexOf(s.pregunta);
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey) { const n = v[i + (e.key === 'ArrowDown' ? 1 : -1)]; e.preventDefault(); if (n !== undefined) elegir(n, e.shiftKey ? { shiftKey: true } : null); }
        if (e.key === 'Delete') { e.preventDefault(); borrar(); }
    });
    refrescar = () => { clearTimeout(esperaLista); esperaLista = setTimeout(cargar, 500); };

    const nCuantas = entrada(crear.cuantas, v => { crear.cuantas = parseInt(v, 10); }, { type: 'number', min: 1, max: def.maxCrear, clase: 'corto', 'aria-label': 'Cuántas preguntas' }), nResp = entrada(crear.respuestas, v => { crear.respuestas = parseInt(v, 10); }, { type: 'number', min: def.minOpciones, max: def.maxOpciones, clase: 'corto', 'aria-label': 'Respuestas de cada una' });
    const izquierda = [
        h('h2', 'Preguntas del examen'), h('p.menudo', 'Este es el orden por defecto. Las preguntas de un mismo enunciado deben ir seguidas.'),
        h('div.fila.filtro', filtro, buscar), caja, cuenta,
        botones(['＋ Añadir', () => anadir(), 'accion'], ['Duplicar', () => operar('pregunta_duplicar', () => ({ indices: s.marcadas })), '', !d.preguntas.length], ['Borrar', borrar, 'rojo', !d.preguntas.length]),
        botones(['▲ Subir', () => mover(-1), '', !d.preguntas.length, 'Alt+↑'], ['▼ Bajar', () => mover(1), '', !d.preguntas.length, 'Alt+↓'], [varias ? 'Terminar' : 'Marcar varias', () => { varias = !varias; if (!varias) s.marcadas = [s.pregunta]; avisar('todo'); }, varias ? 'puesto' : '', d.preguntas.length < 2, 'Para borrar, duplicar o mover varias a la vez']),
        h('div.fila.crear', 'Crear', nCuantas, 'preguntas con', nResp, 'respuestas', boton('＋ Crear', () => {
            const { cuantas, respuestas } = crear;
            if (!(cuantas >= 1 && cuantas <= def.maxCrear)) return estado('Se pueden crear de 1 a ' + def.maxCrear + ' preguntas de una vez.', 'mal');
            if (!(respuestas >= def.minOpciones && respuestas <= def.maxOpciones)) return estado('Una pregunta lleva de ' + def.minOpciones + ' a ' + def.maxOpciones + ' respuestas.', 'mal');
            anadir(cuantas, respuestas);
        }, { clase: 'accion' }))
    ];
    if (info.total !== d.preguntas.length) info = { filas: d.preguntas.map((q, n) => ({ n, num: n + 1, bloque: q.bloqueId, enunciado: q.statementId || '—', texto: q.q, marcas: '', nivel: '', motivo: '' })), filtros: ['Todas'], filtro: 'Todas', total: d.preguntas.length, problemas: {} };
    pintarFilas(); queueMicrotask(cargar);

    const p = preguntaActual();
    if (!p) return dos(izquierda, h('p.vacio.grande', 'Añade una pregunta para empezar.'), 'lista', 'Preguntas');

    /* ───────── problemas de esta pregunta ───────── */
    const problemas = h('div.problemas', { role: 'status' });
    function pintarProblemas() { const l = info.problemas[String(s.pregunta)] || []; vaciar(problemas, l.map(x => h('p.' + x.nivel, (x.nivel === 'error' ? '✗ ' : '! ') + x.texto))); problemas.hidden = !l.length; }
    pintarProblemas();
    const texto = (clave, etiqueta, vacio, luego) => new Caja({ valor: p[clave], etiqueta, vacio, limpiar, alCambiar: v => { p[clave] = v; tocar(); if (luego) luego(); } }).nodo;

    /* ───────── dónde va ───────── */
    const i = s.pregunta, esTeoria = tipoDe(p.bloqueId) === 'test', enun = d.enunciados.find(e => e.id === p.statementId), hechos = enun ? enun.factBlocks : [];
    const donde = grupo('Dónde va', h('div.rejilla.tres',
        campo({ titulo: 'Bloque', tecnico: 'preguntas[].bloqueId', ayuda: 'Decide en qué sección sale (supuesto o teoría), de qué color es su casilla y con qué baremo se corrige. Los bloques se crean en la pestaña 2.', control: desplegable(d.bloques.map(b => [b.id, b.id + ' · ' + resumen(b.titulo, 34) + (b.tipo === 'test' ? '  (teoría)' : '  (supuesto)')]), p.bloqueId, v => operar('pregunta_bloque', { i, bloque_id: v })) }),
        campo({ titulo: 'Enunciado (hechos)', tecnico: 'preguntas[].statementId', ayuda: 'Al llegar a esta pregunta, la página muestra arriba los hechos de ese enunciado. En los bloques de teoría está desactivado.', control: desplegable([[null, '(pregunta suelta, sin hechos)']].concat(d.enunciados.map(e => [e.id, e.id + ' · ' + resumen(e.title, 40)])), p.statementId || null, v => operar('pregunta_enunciado', { i, statement_id: v }), { disabled: esTeoria }) }),
        campo({ titulo: 'Etiqueta de materia', tecnico: 'preguntas[].tag', html: '<span class="q-tag">', ayuda: 'Línea pequeña en mayúsculas encima de la pregunta (p. ej. «LPACAP · Art. 21»). Déjala vacía si el documento de origen no la pide.', control: entrada(p.tag, v => { p.tag = v.trim(); tocar(); }) })),
        hechos.length ? foco() : enun && h('p.menudo', 'El enunciado ' + enun.id + ' todavía no tiene bloques de hechos (pestaña 3).'));
    function foco() {
        const nota = h('p.menudo'), pintarNota = () => { nota.textContent = p.factIds.length ? 'En modo foco se mostrarán solo: ' + p.factIds.join(', ') + '.' : 'Sin marcar: en modo foco esta pregunta muestra el enunciado entero.'; };
        const casillas = h('div.hechos', hechos.map(x => casilla([h('b', x.id + ' '), (x.hidden ? '👁 ' : x.red ? '⚠ ' : '') + resumen(x.title, 60)], p.factIds.includes(x.id), v => { p.factIds = hechos.map(y => y.id).filter(id => id === x.id ? v : p.factIds.includes(id)); pintarNota(); tocar(); })));
        const poner = ids => { p.factIds = hechos.map(x => x.id).filter(id => ids.includes(id)); hechos.forEach((x, k) => { casillas.children[k].firstChild.checked = p.factIds.includes(x.id); }); pintarNota(); tocar(); };
        pintarNota();
        return campo({ titulo: 'Hechos de los que depende (modo foco)', sinRotulo: true, tecnico: 'preguntas[].factIds', html: '<div class="fact-block"> que se muestran', ayuda: 'Con el modo foco encendido en el panel ⚙ y las preguntas de una en una, esta pregunta mostrará solo los hechos marcados, con un botón para desplegar el enunciado completo. Si no marcas ninguno, enseña siempre el enunciado entero.', control: h('div', casillas, h('div.fila', boton('Sugerir', async () => {
            const l = await py.llamar('sugerir_hechos', { datos: doc.datos, i }).catch(e => { estado(e.message, 'mal'); return null; }); if (!l) return;
            if (!l.length) return estado('No veo ningún hecho claramente relacionado con esta pregunta.');
            poner(l.map(x => x.id)); estado('Sugeridos: ' + l.map(x => x.id + ' (por «' + x.por.join(', ') + '»)').join('; ') + '. Revísalo.');
        }, { title: 'Marca los hechos que más palabras raras (nombres, cifras, fechas…) comparten con la pregunta' }), boton('Ninguno', () => poner([])), nota)) });
    }

    /* ───────── respuestas ───────── */
    const correcta = h('p.dato'), aviso = h('p.menudo'), filas = h('div.respuestas'), nombre = 'ok-' + i;
    function pintarCorrectas() {
        const n = p.a.length, c = p.correctas; correcta.textContent = !c.length ? '⚠ Sin respuesta correcta' : (c.length === 1 ? 'Correcta: ' : 'Correctas: ') + c.map(k => def.letras[k]).join(', ');
        const general = d.config.respuestas || 0, salen = Math.min(n, Math.max(p.respuestas || general || n, c.length + (n > c.length ? 1 : 0)));
        aviso.textContent = salen >= n ? 'Salen las ' + n + ' respuestas escritas.' : 'De las ' + n + ' escritas saldrán ' + salen + ': la(s) correcta(s) y ' + (salen - c.length) + ' distractor(es) sorteados en cada intento.';
    }
    const ponerCorrectas = l => { p.correctas = l.length ? l : [0]; p.c = p.correctas[0]; pintarCorrectas(); };
    function pintarRespuestas() {
        filas.replaceChildren(...p.a.map((t, k) => {
            const c = new Caja({ valor: t, etiqueta: 'Respuesta ' + def.letras[k], limpiar, alCambiar: v => { p.a[k] = v; tocar(); } });
            const marca = h('input', { type: p.multiple ? 'checkbox' : 'radio', name: nombre, checked: p.correctas.includes(k), 'aria-label': 'La ' + def.letras[k] + ' es correcta', onchange: e => {
                if (!p.multiple) ponerCorrectas([k]); else { const l = p.a.map((_, j) => j).filter(j => j === k ? e.target.checked : p.correctas.includes(j)); ponerCorrectas(l.length ? l : [k]); if (!l.length) { e.target.checked = true; estado('Tiene que haber al menos una correcta.'); } }
                [...filas.children].forEach((f, j) => f.classList.toggle('buena', p.correctas.includes(j))); tocar();
            } });
            return h('div.respuesta', { clase: p.correctas.includes(k) ? 'buena' : '' }, h('label.letra', { title: 'Marcar como correcta' }, marca, h('b', def.letras[k])), c.nodo, boton('✕', () => quitar(k), { clase: 'b-icono', disabled: p.a.length <= def.minOpciones, 'aria-label': 'Quitar la respuesta ' + def.letras[k], title: 'Quitar esta respuesta' }));
        })); mas.disabled = p.a.length >= def.maxOpciones; pintarCorrectas();
    }
    async function quitar(k) {
        if (resumen(p.a[k], 9) && !await confirmar('Quitar respuesta', 'La respuesta ' + def.letras[k] + ' tiene texto escrito:\n\n«' + resumen(p.a[k], 140) + '»', 'Quitarla', true)) return;
        p.a.splice(k, 1); ponerCorrectas(p.correctas.filter(j => j !== k).map(j => j > k ? j - 1 : j)); pintarRespuestas(); tocar();
    }
    const mas = boton('＋ Añadir respuesta', () => { p.a.push(''); pintarRespuestas(); tocar(); filas.lastChild.querySelector('.caja').caja.enfocar(); }, { clase: 'accion' });
    pintarRespuestas();

    /* ───────── citas de la motivación en el BOE ───────── */
    const boe = h('div.boe'), mirarBoe = async () => {
        const l = await py.llamar('citas_boe', { texto: p.law }).catch(() => []); if (!boe.isConnected) return;
        vaciar(boe, l.length > 0 && [h('span.menudo', '⚖ Abrir en el BOE:'), l.slice(0, 8).map(x => h('a', { href: x.url, target: '_blank', rel: 'noopener', title: x.url }, x.cita))]);
    };
    queueMicrotask(mirarBoe);

    const ficha = [
        barra(),
        h('div.cab-ficha', h('h2.titulo-ficha', 'Pregunta ' + (i + 1), h('small', ' de ' + d.preguntas.length)), h('div.botones', boton('‹ Anterior', () => { irA(i - 1); avisar('todo'); }, { disabled: i === 0 }), boton('Siguiente ›', () => { irA(i + 1); avisar('todo'); }, { disabled: i === d.preguntas.length - 1 }))),
        problemas, donde,
        grupo('Pregunta', campo({ titulo: 'Texto de la pregunta', tecnico: 'preguntas[].q', html: '<div class="q-text">', ayuda: 'Lo que se lee en negrita dentro de la tarjeta de la pregunta.', control: texto('q', 'Texto de la pregunta', 'Escribe la pregunta') }),
            imagenes({ titulo: 'Imágenes de la pregunta', tecnico: 'preguntas[].imgs[]  →  <figure class="sup-img">', ayuda: 'Hasta 3 imágenes entre el texto de la pregunta y las respuestas.', lista: () => p.imgs, poner: l => { p.imgs = l; tocar(); } })),
        grupo('Respuestas',
            campo({ titulo: 'Marca la correcta en la letra', sinRotulo: true, tecnico: 'preguntas[].a[]', html: '<div class="option"> → <span class="opt-letter">A…G</span>', ayuda: 'De 2 a 7 respuestas; lo normal son cuatro. La página las baraja en cada intento, así que la correcta no saldrá siempre en la letra que ocupa aquí.', control: filas }),
            h('div.fila', mas, correcta),
            casilla('Respuesta múltiple: hay que marcar todas las que procedan (solo cuenta si se aciertan todas)', p.multiple, v => { p.multiple = v; if (!v) ponerCorrectas(p.correctas.slice(0, 1)); pintarRespuestas(); tocar(); }),
            campo({ titulo: 'Cuántas de estas respuestas salen en el examen', tecnico: 'preguntas[].respuestas', html: 'nº de <div class="option"> de esta pregunta', ayuda: 'Normalmente, lo que hayas puesto en la pestaña 1 para todo el examen. Aquí se le puede dar un número propio: por ejemplo, escribir siete respuestas y que salgan solo cuatro. Nunca se recorta por debajo de las correctas.', control: h('div', desplegable([[0, 'Las que diga la pestaña 1 (todo el examen)']].concat(Array.from({ length: def.maxOpciones - def.minOpciones + 1 }, (_, k) => [k + def.minOpciones, (k + def.minOpciones) + ' respuestas'])), p.respuestas || 0, v => { p.respuestas = v; pintarCorrectas(); tocar(); }, { 'aria-label': 'Cuántas respuestas salen' }), aviso), sinRotulo: true })),
        grupo('Solución y motivación',
            campo({ titulo: 'Motivación legal (normativa aplicable)', tecnico: 'preguntas[].law', html: '<div class="feedback-body">', ayuda: 'Aparece tras corregir, bajo el rótulo «⚖️ MOTIVACIÓN LEGAL Y NORMATIVA APLICABLE», y también en la corrección completa y en el PDF.', control: h('div', texto('law', 'Motivación legal', 'Artículo y motivo por el que es la correcta', () => { clearTimeout(esperaBoe); esperaBoe = setTimeout(mirarBoe, 700); }), boe) }),
            imagenes({ titulo: 'Imágenes de la motivación', tecnico: 'preguntas[].imgsLaw[]  →  <figure class="sup-img">', ayuda: 'Hasta 3 imágenes debajo de la motivación: solo se ven al corregir.', lista: () => p.imgsLaw, poner: l => { p.imgsLaw = l; tocar(); } }),
            campo({ titulo: 'Consejo o matiz práctico', tecnico: 'preguntas[].tip', html: '<div class="tip">', ayuda: 'Recuadro verde con 💡 debajo de la motivación. Déjalo vacío si no procede.', control: texto('tip', 'Consejo o matiz práctico', '') }))
    ];
    if (alCargar) { const f = alCargar; alCargar = null; requestAnimationFrame(() => requestAnimationFrame(f)); }
    const el = dos(izquierda, ficha, vista, 'Preguntas'); el.addEventListener('vista', e => { vista = e.detail; }); return el;
}
let refrescar = () => {};
export const alEscribir = () => refrescar();
