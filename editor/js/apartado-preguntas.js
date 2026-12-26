/* APARTADO «PREGUNTAS» · la lista, agrupada por enunciado, y la ficha de la pregunta que se edita */
import { h, prefs, campo, entrada, casilla, desplegable, boton, confirmar, pedir, estado, resumen, vaciar, menu, ventana } from './ui.js';
import { filaDe } from './lista.js';
import { arrastrable } from './arrastrar.js';
import { Caja, barra } from './texto.js';
import { imagenes } from './imagenes.js';
import * as py from './py.js';
import { repaso, ya, deprisa } from './repaso.js';
import * as senales from './senales.js';
import * as papelera from './papelera.js';
import { guardarPlantilla } from './plantillas.js';
import { historia } from './historia.js';
import { fichaArticulo } from './boe.js';
import { doc, nombreEnunciado, def, tocar, operar, avisar, preguntaActual, tipoDe, limpiar } from './documento.js';
import { sePuede, cajaRespuesta } from './respuestas.js';
import { opcionesDeTema, numeroDeTema } from './temas.js';
import { botonesDe } from './citas.js';

let ley = null;      // el artículo que se está leyendo: {k: su pregunta, cita}
let varias = false, verEntero = false, verDatos = prefs.leer('verDatos', false), verHechos = false, esperaBoe, esperaBuscar, alCargar = null, ganchos = {};      // ganchos: lo que se pinta fuera de aquí (principal.js)
export const conectar = g => { ganchos = g; };
const total = () => doc.datos.preguntas.length;

/* ───────── acciones ───────── */
export async function borrar() {
    const m = doc.sel.marcadas, d = doc.datos; if (!m.length || !total()) return;
    const texto = m.length === 1 ? '¿Borrar la pregunta ' + (m[0] + 1) + '?\n\n«' + resumen(d.preguntas[m[0]].q, 120) + '»' : '¿Borrar las ' + m.length + ' preguntas marcadas (' + m.map(i => i + 1).join(', ') + ')?';
    if (!await confirmar('Borrar', texto + '\n\nSe puede deshacer, y se queda ' + papelera.DIAS + ' días en la papelera.', 'Borrar', true)) return;
    const l = m.map(i => ({ n: i, q: structuredClone(d.preguntas[i]) })); if (await operar('pregunta_borrar', () => ({ indices: doc.sel.marcadas }))) papelera.tirarPreguntas(l);
}
export const mover = paso => operar('pregunta_mover', () => ({ indices: doc.sel.marcadas, paso }));
export const duplicar = () => operar('pregunta_duplicar', () => ({ indices: doc.sel.marcadas }));
export async function anadir(cuantas, respuestas) {
    ganchos.aFicha();
    alCargar = () => { const c = document.querySelector('.derecha .caja'); if (c) c.caja.enfocarTodo(); };
    if (await operar('pregunta_anadir', () => ({ i: total() ? doc.sel.pregunta : null, cuantas: cuantas || 1, respuestas: respuestas || null }))) doc.sel.recien = doc.sel.pregunta;
}
export function irA(n) { doc.sel.pregunta = n; doc.sel.recien = null; doc.sel.marcadas = [n]; varias = false; }
export function paso(p) { const n = doc.sel.pregunta + p; if (n >= 0 && n < total()) { irA(n); avisar('todo'); return true; } return false; }
/* Alt+1…7 */
export function marcarCorrecta(k) { const x = document.querySelectorAll('.derecha .respuesta .letra input')[k]; if (x) x.click(); }
async function crearVarias() {
    const n = entrada(5, () => {}, { type: 'number', min: 1, max: def.maxCrear, clase: 'corto', autofocus: true }), r = entrada(4, () => {}, { type: 'number', min: def.minOpciones, max: def.maxOpciones, clase: 'corto' }), mal = h('p.error', { role: 'alert', hidden: true });
    ventana({ titulo: 'Crear varias preguntas', cuerpo: [h('p.menudo', 'Vacías, detrás de la que tienes abierta y con su mismo bloque y enunciado.'), h('div.rejilla', campo({ titulo: 'Cuántas', control: n }), campo({ titulo: 'Respuestas en cada una', control: r })), mal], botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Crear', clase: 'principal', al: v => {
        const a = parseInt(n.value, 10), b = parseInt(r.value, 10), falla = t => { mal.textContent = t; mal.hidden = false; };
        if (!(a >= 1 && a <= def.maxCrear)) return falla('Se pueden crear de 1 a ' + def.maxCrear + ' preguntas de una vez.'); if (!(b >= def.minOpciones && b <= def.maxOpciones)) return falla('Una pregunta lleva de ' + def.minOpciones + ' a ' + def.maxOpciones + ' respuestas.'); v.cerrar(true); anadir(a, b);
    } }] });
}
const menuAnadir = b => menu(b, [{ texto: 'Pregunta vacía', tecla: 'Alt+P', al: () => anadir() }, { texto: 'Varias de una vez…', al: crearVarias }, { texto: 'Desde una plantilla…', al: ganchos.plantilla }, '-', { texto: 'Importar (pegar, Word, CSV)…', al: ganchos.importar }, { texto: 'Copiar de otro supuesto…', al: ganchos.copiar }, { texto: 'Del banco de preguntas…', al: ganchos.banco }]);
export const movil = () => ({ texto: total() ? (doc.sel.pregunta + 1) + ' de ' + total() : 'Preguntas', antes: doc.sel.pregunta > 0 && (() => paso(-1)), despues: doc.sel.pregunta < total() - 1 && (() => paso(1)), mas: menuAnadir });

async function ponerNota(p) { const x = senales.notaDe(p), t = await pedir('Nota de revisión', 'La ven quienes entran en el editor; en la web no sale. Vacía, se quita.', x ? x.nota : '', 'Guardar nota'); if (t !== null) senales.anotarPregunta(p, t); }

async function ponerEtiquetas(p) {
    const usadas = senales.etiquetasUsadas(), e = entrada(senales.etiquetasDe(p).join(', '), () => {}, { autofocus: true, placeholder: 'difícil, revisar con Ana', 'aria-label': 'Etiquetas propias' }), partes = () => e.value.split(',').map(t => t.trim()).filter(Boolean);
    const pon = t => { const l = partes(); e.value = (l.includes(t) ? l.filter(x => x !== t) : l.concat(t)).join(', '); e.focus(); };
    const ok = await ventana({ titulo: 'Etiquetas propias', cuerpo: [h('p.menudo', 'Para ti y los demás editores: en la web no salen. Separadas por comas. Después puedes ver solo las de una etiqueta, en la lista o en «Pendiente».'), e, usadas.length > 0 && h('div.filtros', usadas.map(t => boton('#' + t, () => pon(t), { clase: 'filtro-chip' })))], botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Guardar', valor: true, clase: 'principal' }] }).cerrada; if (ok) senales.etiquetar(p, partes());
}

/* ───────── la lista ───────── */
let pintarFilas = () => {}, pintarSenales = () => {};
function lista() {
    const d = doc.datos, s = doc.sel;
    const caja = h('div.lista.sin-marco', { clase: varias ? 'varias' : '', role: 'listbox', 'aria-label': 'Preguntas', 'aria-multiselectable': 'true', tabindex: '0' }), cuenta = h('p.menudo.cuenta-lista', { role: 'status' });
    const filtro = h('select', { 'aria-label': 'Filtrar la lista', onchange: () => { s.filtro = filtro.value; ya(); } });
    const buscar = entrada(s.buscar, v => {
        s.buscar = v; clearTimeout(esperaBuscar); esperaBuscar = setTimeout(ya, 200);
    }, { type: 'search', placeholder: 'Buscar o ir al nº…', 'aria-label': 'Buscar en las preguntas', 'data-foco': 'buscar', onkeydown: e => {
        if (e.key !== 'Enter') return; e.preventDefault(); const n = +s.buscar; if (Number.isInteger(n) && n >= 1 && n <= total()) { s.buscar = ''; irA(n - 1); ganchos.aFicha(); ya(); avisar('todo'); } else if (repaso.filas.length) { irA(repaso.filas[0].n); ganchos.aFicha(); avisar('todo'); }
    } });

    function elegir(n, e) {
        const m = new Set(s.marcadas);
        if (e && e.shiftKey) { const v = repaso.filas.map(f => f.n), a = v.indexOf(s.pregunta), b = v.indexOf(n); s.marcadas = a < 0 ? [n] : v.slice(Math.min(a, b), Math.max(a, b) + 1); if (e.preventDefault) e.preventDefault(); getSelection().removeAllRanges(); return avisar('todo'); }
        if ((e && (e.ctrlKey || e.metaKey)) || varias) {
            if (m.has(n) && m.size > 1) m.delete(n); else m.add(n);
            s.marcadas = [...m].sort((a, b) => a - b); if (!m.has(s.pregunta)) s.pregunta = s.marcadas[0]; return avisar('todo');
        }
        s.pregunta = n; s.marcadas = [n]; ganchos.aFicha(); avisar('todo');
    }
    /* El rótulo de cada grupo: el enunciado o, si no lo hay, el bloque */
    const variosBloques = d.bloques.length > 1;
    function rotulo(q) {
        const b = d.bloques.findIndex(x => x.id === q.bloqueId), e = d.enunciados.findIndex(x => x.id === q.statementId), bl = d.bloques[b];
        return e >= 0 ? boton([variosBloques && pintura(bl), h('span', d.enunciados[e].id + ' · ' + resumen(nombreEnunciado(d.enunciados[e].title), 70))], () => ganchos.aEnunciado(e), { clase: 'grupo-lista', title: 'Editar este enunciado' }) : boton([pintura(bl), h('span', bl ? resumen(bl.titulo, 70) : 'Sin bloque')], () => ganchos.aBloque(b), { clase: 'grupo-lista', title: 'Editar este bloque' });
    }
    const pintura = b => { const x = h('span.pinta'); if (b) x.style.background = b.color; return x; };
    pintarFilas = () => {
        if ((!caja.isConnected && caja.childNodes.length) || document.documentElement.classList.contains('arrastrando')) return; const y = caja.scrollTop, nodos = []; let grupo = null;
        filtro.replaceChildren(...repaso.filtros.concat(senales.filtros()).map(f => h('option', { value: f, selected: f === s.filtro }, f))); filtro.classList.toggle('puesto', s.filtro !== 'Todas');
        repaso.filas.forEach(f => {
            const q = d.preguntas[f.n]; if (!q) return; const g = q.bloqueId + '|' + (q.statementId || ''); if (g !== grupo) { grupo = g; nodos.push(rotulo(q)); }
            const nota = senales.notaDe(q), imp = senales.impugnacionesDe(q).length, ac = senales.aciertosDe(q);
            nodos.push(h('div.fila-lista', { role: 'option', 'data-n': f.n, 'aria-selected': String(s.marcadas.includes(f.n)), clase: (s.marcadas.includes(f.n) ? 'elegida ' : '') + (f.n === s.pregunta ? 'actual ' : '') + f.nivel, title: f.motivo || null, onclick: e => elegir(f.n, e) },
                varias && h('span.marca', s.marcadas.includes(f.n) ? '☑' : '☐'), h('b.asa', { title: 'Arrastra para cambiar el orden' }, String(f.n + 1).padStart(2, '0')), h('span.crece', resumen(q.q, 110) || h('i', 'sin texto')),
                h('span.marcas', nota && h('span.s-nota', { title: 'Nota: ' + nota.nota }, '✎'), imp > 0 && h('span.s-impug', { title: imp === 1 ? 'Una impugnación pendiente' : imp + ' impugnaciones pendientes' }, '⚑'), ac && ac.dudosa && h('span.s-dudosa', { title: 'Casi todos fallan y marcan la misma: mira si la correcta está bien puesta' }, '?'), f.nivel && h('span.' + f.nivel, f.nivel === 'error' ? '✗' : '!'), ac && h('span.acierto.' + ac.nivel, { title: 'La aciertan ' + ac.pc + ' de cada 100 (' + ac.n + ' exámenes)' }, ac.pc + ' %'))));
        });
        vaciar(caja, nodos.length ? nodos : h('p.vacio', !total() ? 'Todavía no hay preguntas.' : 'Ninguna pregunta coincide.')); caja.scrollTop = y;
        cuenta.hidden = s.marcadas.length < 2 && repaso.filas.length === total(); cuenta.textContent = s.marcadas.length > 1 ? s.marcadas.length + ' preguntas marcadas.' : 'Se ven ' + repaso.filas.length + ' de ' + total() + '.';
    };
    caja.addEventListener('keydown', e => {
        const v = repaso.filas.map(f => f.n), i = v.indexOf(s.pregunta);
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey) { const n = v[i + (e.key === 'ArrowDown' ? 1 : -1)]; e.preventDefault(); if (n !== undefined) elegir(n, e.shiftKey ? { shiftKey: true } : null); }
        if (e.key === 'Delete') { e.preventDefault(); borrar(); }
    });
    arrastrable(caja, { fila: '.fila-lista', asa: '.asa', soltar: (de, junto, despues) => {
        const n = repaso.filas[de].n, m = repaso.filas[junto].n; operar('pregunta_llevar', { indices: s.marcadas.includes(n) ? s.marcadas : [n], junto: m, despues });
    } });
    deprisa(); pintarFilas();
    const mas = boton('▾', () => menuAnadir(mas), { clase: 'accion', 'aria-label': 'Otras formas de añadir', 'aria-haspopup': 'menu' });
    return [h('div.filtro', buscar, filtro), caja, cuenta, h('div.pie-lista', h('div.botones', h('span.partido', boton('＋ Pregunta', () => anadir(), { clase: 'accion', title: 'Alt+P' }), mas), boton('Importar', () => ganchos.importar()), total() > 1 && boton(varias ? 'Terminar' : 'Marcar', () => { varias = !varias; if (!varias) s.marcadas = [s.pregunta]; avisar('todo'); }, { clase: varias ? 'puesto' : '', title: 'Para cambiar, mover o borrar varias a la vez (también con Ctrl o Mayús y un clic)' })))];
}
/* Python ha vuelto a repasar el supuesto */
export function trasRepaso() { pintarFilas(); pintarProblemas(); }
export function trasSenales() { pintarFilas(); pintarSenales(); }

/* ───────── varias marcadas ───────── */
function deVarias() {
    const d = doc.datos, s = doc.sel, l = s.marcadas.map(i => d.preguntas[i]), igual = f => l.every(q => f(q) === f(l[0])) ? f(l[0]) : undefined, cambiar = x => operar('preguntas_cambiar', () => Object.assign({ indices: s.marcadas }, x));
    const bl = igual(q => q.bloqueId), en = igual(q => q.statementId || ''), te = igual(q => q.tema || ''), distinto = v => v === undefined ? [[null, '(distintos)']] : [];
    const etiqueta = entrada(igual(q => q.tag) || '', () => {}, { placeholder: igual(q => q.tag) === undefined ? '(distintas)' : '' });
    return [h('div.cab-ficha', h('h2.titulo-ficha', l.length + ' preguntas marcadas'), boton('Volver a una', () => { varias = false; s.marcadas = [s.pregunta]; avisar('todo'); })),
        h('p.menudo.bajo-titulo', 'Las ' + s.marcadas.map(i => i + 1).join(', ') + '. Lo que cambies aquí se cambia en todas, y se puede deshacer.'),
        h('section.grupo', campo({ titulo: 'Bloque', control: desplegable(distinto(bl).concat(d.bloques.map(b => [b.id, b.id + ' · ' + resumen(b.titulo, 50)])), bl === undefined ? null : bl, v => v && cambiar({ bloque_id: v })) }),
            campo({ titulo: 'Enunciado', control: desplegable(distinto(en).concat([['', '(sueltas, sin hechos)']], d.enunciados.map(e => [e.id, e.id + ' · ' + resumen(nombreEnunciado(e.title), 60)])), en === undefined ? null : en, v => v !== null && cambiar({ statement_id: v }), { disabled: l.every(q => tipoDe(q.bloqueId) === 'test') }) }),
            campo({ titulo: 'Etiqueta de materia', control: h('div.fila.sin-corte', { dataset: { foco: 'input' } }, etiqueta, boton('Ponerla en todas', () => cambiar({ tag: etiqueta.value }))) }),
            campo({ titulo: 'Tema del programa', control: desplegable(distinto(te).concat([['', '(sin tema)']], opcionesDeTema()), te === undefined ? null : te, v => v !== null && cambiar({ tema: v })) })),
        h('div.botones', boton('▲ Subir', () => mover(-1)), boton('▼ Bajar', () => mover(1)), boton('Duplicar', duplicar), boton('Exportar…', () => ganchos.exportar()), boton('Borrar', borrar, { clase: 'rojo' })), h('ul.marcadas', l.map((q, k) => h('li', h('b', s.marcadas[k] + 1), ' ', resumen(q.q, 140))))];
}

/* ───────── la ficha ───────── */
let pintarProblemas = () => {}, contestando = null;                 // la impugnación que se está contestando
export function pintar() {
    const izq = lista(), p = preguntaActual(); pintarProblemas = pintarSenales = () => {};
    if (!p) return { lista: izq, ficha: h('div.vacio.grande', h('p', 'Todavía no hay preguntas.'), h('div.fila.centro', boton('＋ Escribir la primera', () => anadir(), { clase: 'principal' }), boton('Importar de Word, CSV o texto', () => ganchos.importar()))) };
    if (doc.sel.marcadas.length > 1) return { lista: izq, ficha: deVarias() };
    const d = doc.datos, i = doc.sel.pregunta;

    /* ── avisos, impugnaciones y nota de esta pregunta ── */
    const problemas = h('div.problemas', { role: 'status' }), avisosDe = h('div'), aciertos = h('p.menudo.aciertos', { hidden: true });
    pintarProblemas = () => {
        const l = repaso.problemas[String(i)] || [], citas = l.filter(x => x.cita), bien = (xs, t) => boton(t || 'Está bien así', () => senales.darAvisos(xs.map(x => x.clave)), { clase: 'enlace', title: 'No vuelve a avisar de esto a ningún editor, mientras no cambie la pregunta' });
        vaciar(problemas, l.map(x => h('p.' + x.nivel, (x.nivel === 'error' ? '✗ ' : '! ') + x.texto.replace(/^Pregunta \d+: /, '').replace(/^./, c => c.toUpperCase()), ' ', x.cita && botonesDe(x.cita, () => ganchos.otraLey(x), () => ganchos.aNormas(x.original)), x.clave && !(x.cita && citas.length > 1) && bien([x]))), citas.length > 1 && h('p', bien(citas, 'Están bien así, sin enlace'))); problemas.hidden = !l.length;
    };
    pintarSenales = () => {
        const x = senales.notaDe(p), l = senales.impugnacionesDe(p), ac = senales.aciertosDe(p), mias = senales.etiquetasDe(p);
        vaciar(aciertos, ac && ['La acierta el ', h('b.acierto.' + ac.nivel, ac.pc + ' %'), ' de ' + ac.n + ' exámenes.']); aciertos.hidden = !ac;
        vaciar(avisosDe, ac && ac.dudosa && h('div.problemas.dudosa', h('p', h('b', '? ¿Está bien puesta la correcta? '), 'De ' + (ac.x.fallos + ac.x.aciertos) + ' que contestaron fallan ' + ac.x.fallos + ', y ' + ac.x.veces + ' marcan ' + (ac.letra >= 0 ? 'la ' + def.letras[ac.letra] : 'la misma') + ': «' + resumen(ac.x.marcada, 160) + '».'), boton('La he mirado: está bien', () => senales.darPorBuena(p), { clase: 'enlace' })),
            l.length > 0 && h('div.problemas.impugnada', l.map(y => h('p', '⚑ Impugnada: ', resumen(y.texto, 220) || '(sin texto)', y.marcada && h('span.menudo', '  ·  marcó «' + resumen(y.marcada, 60) + '»'))), sePuede() && contestando === l[0].clave && cajaRespuesta(l[0]), h('div.fila', sePuede() && contestando !== l[0].clave && boton('Contestar', () => { contestando = l[0].clave; pintarSenales(); }, { clase: 'accion' }), boton(sePuede() ? 'Ver más' : l.length === 1 ? 'Verla y contestar' : 'Verlas y contestar', () => ganchos.impugnaciones(l[0].clave), { clase: 'enlace' }))),
            mias.length > 0 && h('p.chips.mias', mias.map(t => boton('#' + t, () => ponerEtiquetas(p), { clase: 'chip', title: 'Etiqueta propia: no sale en la web' }))),
            x && h('div.problemas.nota', h('p', '✎ ' + x.nota), h('p.menudo', [x.quien, x.fecha && new Date(x.fecha).toLocaleDateString('es-ES')].filter(Boolean).join(', ')), h('span', boton('Cambiar', () => ponerNota(p), { clase: 'enlace' }), boton('Quitar', () => senales.anotarPregunta(p, ''), { clase: 'enlace' }))));
    };
    pintarProblemas(); pintarSenales();

    /* ── dónde va ── */
    const esTeoria = tipoDe(p.bloqueId) === 'test', ei = d.enunciados.findIndex(e => e.id === p.statementId), enun = d.enunciados[ei], hechos = enun ? enun.factBlocks : [];
    const ficha_ = (rotulo, control, titulo) => h('label.fichita', { title: titulo || null }, h('span', rotulo), control);
    const bHechos = boton('', () => { verHechos = !verHechos; pintarHechos(); }, { clase: 'fichita', 'aria-expanded': 'false', title: 'De qué hechos depende: en el modo foco, la página enseña solo esos' }), panel = h('div.grupo.panel-hechos');
    let eligeTema, propuesto = null; const ponerTema = v => { if (v) p.tema = v; else delete p.tema; pintarCaso(); tocar(); };
    const fichitas = h('div.fichitas',
        d.bloques.length > 1 || ei >= 0 || !d.enunciados.length ? ficha_('Bloque', desplegable(d.bloques.map(b => [b.id, resumen(b.titulo, 40)]), p.bloqueId, v => operar('pregunta_bloque', { i, bloque_id: v }), { 'data-foco': 'bloque', 'aria-label': 'Bloque' }), 'En qué sección sale y con qué baremo se corrige') : ficha_('Bloque', h('b', resumen(d.bloques[0].titulo, 40))),
        !esTeoria && ficha_('Enunciado', desplegable([[null, 'ninguno (suelta)']].concat(d.enunciados.map(e => [e.id, e.id + ' · ' + resumen(nombreEnunciado(e.title), 40)])), p.statementId || null, v => operar('pregunta_enunciado', { i, statement_id: v }), { 'data-foco': 'enunciado', 'aria-label': 'Enunciado (hechos)' }), 'Los hechos que se enseñan encima de la pregunta'),
        hechos.length > 0 && bHechos, ficha_('Etiqueta', entrada(p.tag, v => { p.tag = v.trim(); pintarCaso(); tocar(); }, { 'data-foco': 'etiqueta', placeholder: 'ninguna', 'aria-label': 'Etiqueta de materia' }), 'Línea pequeña en mayúsculas encima de la pregunta'),
        ficha_('Tema', eligeTema = desplegable([['', 'sin poner']].concat(opcionesDeTema()), p.tema || '', v => { ponerTema(v); mirarTema(); }, { 'data-foco': 'tema', 'aria-label': 'Tema del programa' }), 'Para «Cómo vas por temas» y los simulacros a medida de la web'));
    /* ── de qué caso es: una línea con lo que tiene puesto; «Cambiar» enseña las casillas, y «Leer» el enunciado ── */
    const caso = h('section.caso'); function pintarCaso() {
        const nombrePropuesto = propuesto && opcionesDeTema().find(t => t[0] === propuesto.tema), suyos = enun && p.factIds.length && !verEntero ? hechos.filter(x => p.factIds.includes(x.id)) : hechos, bl = d.bloques.find(b => b.id === p.bloqueId);
        vaciar(caso, h('div.caso-cab', h('b', enun ? enun.id + ' · ' + resumen(nombreEnunciado(enun.title), 90) : esTeoria ? 'Pregunta de teoría' : 'Sin enunciado'), enun && h('span', boton(verEntero ? 'Recoger' : 'Leer', () => { verEntero = !verEntero; pintarCaso(); }, { clase: 'enlace', 'aria-expanded': String(verEntero), 'data-foco': 'caso', 'aria-label': verEntero ? 'Recoger el enunciado' : 'Leer el enunciado' }), boton('Editar', () => ganchos.aEnunciado(ei), { clase: 'enlace', 'aria-label': 'Editar el enunciado' }))),
            h('div.caso-cab.caso-datos', h('span', [bl && resumen(bl.titulo, 40), enun && (p.factIds.length ? 'hechos ' + p.factIds.join(', ') : 'todos los hechos'), p.tag || 'sin etiqueta', p.tema && numeroDeTema(p.tema).toLowerCase()].filter(Boolean).join('  ·  ')), boton(verDatos ? 'Cerrar' : 'Cambiar', () => { verDatos = !verDatos; prefs.poner('verDatos', verDatos); fichitas.hidden = !verDatos; pintarHechos(); }, { clase: 'enlace', 'aria-expanded': String(verDatos), 'data-foco': 'datos', 'aria-label': 'Cambiar el bloque, el enunciado, los hechos, la etiqueta o el tema' })),
            !p.tema && nombrePropuesto && h('p.menudo.tema-propuesto', 'Sin tema. ', boton('Poner ' + nombrePropuesto[1], () => { ponerTema(propuesto.tema); eligeTema.value = propuesto.tema; }, { clase: 'enlace', 'data-foco': 'propuesto' }), ' (' + propuesto.por + ')'),
            enun && verEntero && h('div.caso-entero', suyos.map(x => [h('p', h('b', x.id + (x.title ? ' · ' + x.title : ''))), x.paragraphs.map(t => h('p', resumen(t, 99999)))]), enun.timeline.length > 0 && h('ul', enun.timeline.map(t => h('li', h('b', t.date + ' '), resumen(t.text, 999))))));
    }
    fichitas.hidden = !verDatos;
    /* Sin tema: el que llevan las preguntas que citan lo mismo, si está claro */
    const mirarTema = async () => { if (p.tema) return; propuesto = await py.llamar('tema_propuesto', { datos: d, i, ruta: doc.ruta || null }).catch(() => null); if (propuesto && !p.tema && caso.isConnected) pintarCaso(); };
    queueMicrotask(mirarTema);
    function pintarHechos() {
        bHechos.replaceChildren(h('span', 'Hechos'), h('b', p.factIds.length ? p.factIds.join(', ') : 'todos'), ' ▾'); bHechos.setAttribute('aria-expanded', String(verHechos)); panel.hidden = !verDatos || !verHechos || !hechos.length; pintarCaso(); if (panel.hidden) return;
        const poner = ids => { p.factIds = hechos.map(x => x.id).filter(id => ids.includes(id)); tocar(); pintarHechos(); };
        vaciar(panel, h('p.menudo', p.factIds.length ? 'En el modo foco, la página enseñará con esta pregunta solo los hechos marcados.' : 'Sin marcar ninguno, enseña siempre el enunciado entero.'), h('div.hechos', hechos.map(x => casilla([h('b', x.id + ' '), resumen(x.title || x.paragraphs.join(' '), 60)], p.factIds.includes(x.id), v => poner(v ? p.factIds.concat(x.id) : p.factIds.filter(id => id !== x.id))))),
            h('div.fila', boton('Sugerir', async () => {
                const l = await py.llamar('sugerir_hechos', { datos: doc.datos, i }).catch(e => { estado(e.message, 'mal'); return null; }); if (!l) return;
                if (!l.length) return estado('No veo ningún hecho claramente relacionado con esta pregunta.');
                poner(l.map(x => x.id)); estado('Sugeridos: ' + l.map(x => x.id + ' (por «' + x.por.join(', ') + '»)').join('; ') + '. Revísalo.');
            }, { title: 'Marca los hechos que más palabras raras (nombres, cifras, fechas…) comparten con la pregunta' }), boton('Ninguno', () => poner([])), boton('Cerrar', () => { verHechos = false; pintarHechos(); })));
    }
    pintarHechos();

    /* ── pregunta y respuestas ── */
    const fotosQ = imagenes({ titulo: 'Imágenes de la pregunta', tecnico: 'preguntas[].imgs[]  →  <figure class="sup-img">', ayuda: 'Hasta 3 imágenes entre el texto de la pregunta y las respuestas.', lista: () => p.imgs, poner: l => { p.imgs = l; tocar(); } });
    const fotosL = imagenes({ titulo: 'Imágenes de la motivación', tecnico: 'preguntas[].imgsLaw[]  →  <figure class="sup-img">', ayuda: 'Hasta 3 imágenes debajo de la motivación: solo se ven al corregir.', lista: () => p.imgsLaw, poner: l => { p.imgsLaw = l; tocar(); } });
    const entera = async t => { const r = await operar('pegar_pregunta', { i, texto: t }, () => {}); if (!r) { cajaQ.poner(t); cajaQ.avisar(t); } };
    const cajaQ = new Caja({ valor: p.q, etiqueta: 'Texto de la pregunta', vacio: 'Escribe la pregunta, o pega una entera con sus respuestas', campo: 'q', clase: 'texto-q', limpiar, imagen: fotosQ.anadir, entera, alCambiar: v => { p.q = v; tocar(); const f = document.querySelector('.fila-lista[data-n="' + i + '"] .crece'); if (f) f.textContent = resumen(v, 110) || 'sin texto'; } });

    const correcta = h('p.dato.falta'), aviso = h('span.menudo'), filas = h('div.respuestas'), nombre = 'ok-' + i;
    function pintarCorrectas() {
        const n = p.a.length, c = p.correctas; correcta.hidden = c.length > 0; correcta.textContent = '⚠ Sin respuesta correcta';
        const general = d.config.respuestas || 0, salen = Math.min(n, Math.max(p.respuestas || general || n, c.length + (n > c.length ? 1 : 0)));
        aviso.textContent = salen >= n ? '' : 'Saldrán ' + salen + ' de las ' + n + ': ' + (c.length === 1 ? 'la correcta' : 'las correctas') + ' y ' + (salen - c.length) + ' al azar.';
    }
    const ponerCorrectas = l => { p.correctas = l.length ? l : [0]; p.c = p.correctas[0]; pintarCorrectas(); };
    function pintarRespuestas() {
        filas.replaceChildren(...p.a.map((t, k) => {
            const c = new Caja({ valor: t, etiqueta: 'Respuesta ' + def.letras[k], campo: 'a' + k, limpiar, vacio: 'Respuesta ' + def.letras[k], imagen: fotosQ.anadir, alCambiar: v => { p.a[k] = v; tocar(); } });
            const marca = h('input', { type: p.multiple ? 'checkbox' : 'radio', name: nombre, checked: p.correctas.includes(k), 'aria-label': 'La ' + def.letras[k] + ' es correcta', onchange: e => {
                if (!p.multiple) ponerCorrectas([k]); else { const l = p.a.map((_, j) => j).filter(j => j === k ? e.target.checked : p.correctas.includes(j)); ponerCorrectas(l.length ? l : [k]); if (!l.length) { e.target.checked = true; estado('Tiene que haber al menos una correcta.'); } }
                [...filas.children].forEach((f, j) => f.classList.toggle('buena', p.correctas.includes(j))); tocar();
            } });
            return h('div.respuesta', { clase: p.correctas.includes(k) ? 'buena' : '' }, h('label.letra', { title: 'Pulsa para marcarla como correcta (Alt+' + (k + 1) + ') o arrástrala para cambiarla de sitio' }, marca, h('b', def.letras[k])), c.nodo, boton('✕', () => quitar(k), { clase: 'b-icono quitar', disabled: p.a.length <= def.minOpciones, 'aria-label': 'Quitar la respuesta ' + def.letras[k], title: 'Quitar esta respuesta', tabindex: '-1' }));
        })); mas.disabled = p.a.length >= def.maxOpciones; pintarCorrectas();
    }
    arrastrable(filas, { fila: '.respuesta', asa: '.letra', soltar: (de, junto, despues) => { const s = junto + (despues ? 1 : 0), a = de < s ? s - 1 : s; if (a !== de) operar('respuesta_llevar', { i, k: de, a }); } });
    async function quitar(k) {
        if (resumen(p.a[k], 9) && !await confirmar('Quitar respuesta', 'La respuesta ' + def.letras[k] + ' tiene texto escrito:\n\n«' + resumen(p.a[k], 140) + '»', 'Quitarla', true)) return;
        p.a.splice(k, 1); ponerCorrectas(p.correctas.filter(j => j !== k).map(j => j > k ? j - 1 : j)); pintarRespuestas(); tocar();
    }
    const mas = boton('＋ Respuesta', () => { p.a.push(''); pintarRespuestas(); tocar(); filas.lastChild.querySelector('.caja').caja.enfocar(); }, { clase: 'enlace' });
    pintarRespuestas();
    const cuantasSalen = h('label.fichita.suave', { title: 'Cuántas de estas respuestas salen en el examen. Nunca se quitan las correctas.' }, h('span', 'Respuestas que se muestran'), desplegable([[0, d.config.respuestas ? d.config.respuestas + ' (las del examen)' : 'todas']].concat(Array.from({ length: def.maxOpciones - def.minOpciones + 1 }, (_, k) => [k + def.minOpciones, String(k + def.minOpciones)])), p.respuestas || 0, v => { p.respuestas = v; pintarCorrectas(); tocar(); }, { 'aria-label': 'Cuántas respuestas salen' }));

    /* ── motivación, con sus citas en el BOE ── */
    const boe = h('div.boe'), panelBoe = h('div.panel-boe', { hidden: true }), cuantasBoe = h('span.menudo'); let alDia = '';
    const mirarBoe = async () => {
        const { citas: l, fecha } = await py.llamar('citas_de', { texto: p.law, ambito: d.config.ambito }).catch(() => ({ citas: [], fecha: '' })); if (!boe.isConnected) return; alDia = fecha; cuantasBoe.textContent = !l.length ? '' : l.length === 1 ? '1 artículo del BOE' : l.length + ' artículos del BOE';
        vaciar(boe, l.length > 0 && [h('span.menudo', '⚖ Leer:'), l.slice(0, 8).map(x => boton(x.cita, () => leerLey(x), { clase: 'enlace', 'data-cita': x.cita, 'aria-expanded': String(!!ley && ley.k === p._k && ley.cita.cita === x.cita) }))]);
        if (ley && ley.k === p._k && panelBoe.hidden) abrirLey();
    }; queueMicrotask(mirarBoe);
    /* El artículo, debajo de la motivación, para escribirla mirándolo */
    const leerLey = x => { ley = ley && ley.k === p._k && ley.cita.cita === x.cita ? null : { k: p._k, cita: x }; abrirLey(); };
    function abrirLey() {
        boe.querySelectorAll('[data-cita]').forEach(b => b.setAttribute('aria-expanded', String(!!ley && ley.cita.cita === b.dataset.cita))); panelBoe.hidden = !ley; if (!ley) return vaciar(panelBoe); const x = ley.cita;
        vaciar(panelBoe, fichaArticulo(x, { alDia, cerrar: () => { ley = null; abrirLey(); }, citar: (t, ap) => { p.law = (p.law.trim() ? p.law.trimEnd() + '\n' : '') + '«' + t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '» (art. ' + x.n + (ap ? '.' + ap : '') + ' ' + x.sigla + ')'; cajaL.poner(p.law); tocar(); estado('Puesto al final de la motivación.'); } }));
    }
    const cajaL = new Caja({ valor: p.law, etiqueta: 'Motivación legal', vacio: 'Artículo y motivo por el que es la correcta', campo: 'law', limpiar, imagen: fotosL.anadir, alCambiar: v => { p.law = v; tocar(); clearTimeout(esperaBoe); esperaBoe = setTimeout(mirarBoe, 700); } });
    const cajaT = new Caja({ valor: p.tip, etiqueta: 'Consejo o matiz práctico', vacio: 'Sale en un recuadro verde con 💡, debajo de la motivación', campo: 'tip', limpiar, imagen: fotosL.anadir, alCambiar: v => { p.tip = v; tocar(); } });
    const consejo = h('div.campo', { hidden: !p.tip.trim() }, h('span.titulo-campo', 'Consejo o matiz práctico'), cajaT.nodo), abrirConsejo = () => { consejo.hidden = false; bConsejo.hidden = true; }, bConsejo = boton('＋ Consejo', () => { abrirConsejo(); cajaT.enfocar(); }, { clase: 'enlace', hidden: !!p.tip.trim() });

    /* Siempre a la vista: lleva a cada parte y, en el ordenador, deja el cursor en su casilla (en el móvil saldría el teclado) */
    const aParte = (el, caja) => { if (el === consejo) abrirConsejo(); el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); if (!matchMedia('(max-width: 859px)').matches) (caja || el.querySelector('.caja').caja).enfocar(true); };
    const motivacion = h('section.grupo.hoja', h('div.cab-parte', h('span.titulo-campo', 'Motivación legal'), cuantasBoe), cajaL.nodo, boe, panelBoe, fotosL, consejo, h('div.fila', bConsejo, boton('＋ Imagen', () => fotosL.elegir(), { clase: 'enlace' })));
    const indice = h('nav.indice', { 'aria-label': 'Partes de la pregunta' }, [['Pregunta', cajaQ.nodo, cajaQ], ['Respuestas', filas], ['Motivación', motivacion, cajaL], ['Consejo', consejo, cajaT]].map(([t, el, caja]) => boton(t, () => aParte(el, caja))));
    const masDe = boton('Opciones', () => menu(masDe, [{ texto: senales.notaDe(p) ? 'Cambiar la nota…' : 'Poner nota de revisión…', al: () => ponerNota(p) }, { texto: 'Etiquetas propias…', al: () => ponerEtiquetas(p) }, { texto: 'Versiones de esta pregunta…', apagado: !doc.ruta, al: () => historia(i) }, { texto: 'Guardar como plantilla…', al: () => guardarPlantilla('pregunta', i) }, { texto: 'Duplicar', al: duplicar }, { texto: 'Subir', tecla: 'Alt+↑', apagado: i === 0, al: () => mover(-1) }, { texto: 'Bajar', tecla: 'Alt+↓', apagado: i === total() - 1, al: () => mover(1) }, '-', { texto: 'Borrar…', clase: 'rojo', al: borrar }]), { 'aria-label': 'Opciones de la pregunta', 'aria-haspopup': 'menu' });
    const ficha = [
        h('div.cab-ficha', h('h2.titulo-ficha', 'Pregunta ' + (i + 1), h('small', ' de ' + total())), barra(), h('div.botones', boton('‹', () => paso(-1), { clase: 'b-icono solo-ancho', disabled: i === 0, 'aria-label': 'Anterior', title: 'Anterior  ·  Alt+RePág', 'data-foco': 'anterior' }), boton('›', () => paso(1), { clase: 'b-icono solo-ancho', disabled: i === total() - 1, 'aria-label': 'Siguiente', title: 'Siguiente  ·  Ctrl+Intro', 'data-foco': 'siguiente' }), masDe)),
        indice, problemas, avisosDe, caso, fichitas, panel,
        h('section.grupo.hoja', cajaQ.nodo, fotosQ, filas, correcta, aciertos,
            h('div.fila.bajo-respuestas', mas, boton('＋ Imagen', () => fotosQ.elegir(), { clase: 'enlace' }), casilla('Varias correctas', p.multiple, v => { p.multiple = v; if (!v) ponerCorrectas(p.correctas.slice(0, 1)); pintarRespuestas(); tocar(); }, { title: 'Respuesta múltiple: hay que marcar todas las que procedan, y solo cuenta si se aciertan todas' }), cuantasSalen, aviso)),
        motivacion
    ];
    if (alCargar) { const f = alCargar; alCargar = null; requestAnimationFrame(() => requestAnimationFrame(f)); }
    return { lista: izq, ficha };
}
