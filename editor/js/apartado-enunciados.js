/* APARTADO «ENUNCIADOS» · los hechos del caso, seguidos y en su orden, la línea de tiempo y los datos del expediente */
import { guardarPlantilla, plantillas } from './plantillas.js';
import { h, campo, grupo, entrada, casilla, boton, confirmar, pedir, resumen, menu, vaciar, prefs } from './ui.js';
import { lista, botones } from './lista.js';
import { arrastrable, puesto } from './arrastrar.js';
import { Caja, barra } from './texto.js';
import { imagenes } from './imagenes.js';
import * as py from './py.js';
import { doc, nombreEnunciado, def, tocar, operar, avisar, alCambiar, enunciadoActual, limpiar } from './documento.js';

const suyas = e => doc.datos.preguntas.map((q, k) => q.statementId === e.id ? k + 1 : 0).filter(Boolean);
const enCuales = (e, x) => doc.datos.preguntas.map((q, k) => q.statementId === e.id && (q.factIds || []).includes(x.id) ? k + 1 : 0).filter(Boolean);
let alCargar = null;                                                  // a dónde hay que llevar la vista después de dibujar

/* Salta a un bloque de hechos o a un hito (viene de «Buscar») */
export function irA(i, parte, k) { doc.sel.enunciado = i; if (parte === 'factBlocks' || parte === 'timeline') ensenar(parte === 'timeline' ? 'hito' : 'hecho', k); }
function ensenar(que, k, escribir) {
    doc.sel[que] = k; alCargar = () => {
        const el = document.querySelectorAll('.derecha .' + (que === 'hito' ? 'hito' : 'hecho'))[k]; if (!el) return; el.scrollIntoView({ block: 'nearest' });
        if (escribir) (el.querySelector(que === 'hito' ? 'input' : '.escribir') || el).focus(); else { el.classList.add('senalado'); setTimeout(() => el.classList.remove('senalado'), 1600); }
    };
}
const anadir = () => operar('enunciado_anadir');
export const mover = paso => { if (doc.datos.enunciados.length) operar('enunciado_mover', { i: doc.sel.enunciado, paso }); };
const ir = j => { doc.sel.enunciado = j; doc.sel.hecho = doc.sel.hito = 0; avisar('todo'); };
export function movil() {
    const n = doc.datos.enunciados.length, i = doc.sel.enunciado;
    return { texto: n ? 'Enunciado ' + (i + 1) + ' de ' + n : 'Enunciados', antes: i > 0 && (() => ir(i - 1)), despues: i < n - 1 && (() => ir(i + 1)), mas: b => menu(b, [n && { texto: '＋ Hecho en este enunciado', al: () => nuevoHecho(i) }, n && { texto: '＋ Fecha en la línea de tiempo', al: () => nuevoHito(i) }, { texto: '＋ Enunciado', al: anadir }, { texto: 'Desde una plantilla propia…', al: () => plantillas('enunciado') }]) };
}
const nuevoHecho = i => { ensenar('hecho', doc.datos.enunciados[i].factBlocks.length, true); return operar('hecho_anadir', { i }); };
const nuevoHito = i => { ensenar('hito', doc.datos.enunciados[i].timeline.length, true); return operar('hito_anadir', { i }); };

export function pintar() {
    const d = doc.datos, i = doc.sel.enunciado, e = enunciadoActual();
    const filas = lista({ etiqueta: 'Enunciados', elegida: i, alElegir: ir, vacio: 'Sin enunciados. Si el supuesto no tiene caso práctico, déjalo así.', filas: d.enunciados.map(x => { const n = suyas(x).length; return { hijos: [h('b', { title: 'Arrastra para cambiar el orden' }, x.id), h('span.crece', resumen(nombreEnunciado(x.title), 80)), h('span.menudo', n ? n + ' preg.' : 'sin preg.')] }; }) }); filas.classList.add('sin-marco');
    if (d.enunciados.length > 1) arrastrable(filas, { fila: '.fila-lista', asa: 'b', soltar: (de, junto, despues) => { const a = puesto(de, junto, despues); if (a !== de) operar('enunciado_llevar', { i: de, a }); } });
    const izquierda = [filas, h('div.pie-lista', botones(['＋ Enunciado', anadir, 'accion'], ['De plantilla…', () => plantillas('enunciado'), '', false, 'Un enunciado que guardaste como plantilla']))];
    if (!e) return { lista: izquierda, ficha: h('div.vacio.grande', h('p', 'Un enunciado son los hechos comunes a un grupo de preguntas.'), boton('＋ Añadir un enunciado', anadir, { clase: 'principal' })) };

    async function borrar() {
        const n = suyas(e);
        if (await confirmar('Borrar enunciado', '¿Borrar «' + resumen(e.title, 60) + '»?' + (n.length ? '\n\nLas preguntas ' + n.join(', ') + ' se quedarán sueltas, sin hechos.' : ''), 'Borrar', true)) operar('enunciado_borrar', { i });
    }
    const mas = boton('Opciones', () => menu(mas, [{ texto: 'Duplicar', al: () => operar('enunciado_duplicar', { i }) }, { texto: 'Guardar como plantilla…', al: () => guardarPlantilla('enunciado', i) }, { texto: 'Subir', tecla: 'Alt+↑', apagado: i === 0, al: () => mover(-1) }, { texto: 'Bajar', tecla: 'Alt+↓', apagado: i === d.enunciados.length - 1, al: () => mover(1) }, '-', { texto: 'Borrar…', clase: 'rojo', al: borrar }]), { 'aria-label': 'Opciones del enunciado', 'aria-haspopup': 'menu' });
    const nombre = h('span', resumen(nombreEnunciado(e.title), 70)), n = suyas(e);
    const campoDe = clave => {
        const [, titulo, tecnico, html, ayuda] = def.camposEnunciado.find(c => c[0] === clave);
        if (clave !== 'id') return campo({ titulo, tecnico, html, ayuda, clase: clave === 'number' ? 'medio' : '', control: entrada(e[clave], v => { e[clave] = v.trim(); if (clave === 'title') { filas.children[i].children[1].textContent = resumen(nombreEnunciado(v), 80); nombre.textContent = resumen(nombreEnunciado(v), 70); } tocar(); }, { 'data-foco': clave }) });
        return campo({ titulo, tecnico, html, ayuda, clase: 'medio', sinRotulo: true, control: h('div.fila', h('code.fijo', e.id), boton('Renombrar…', async () => {
            const nuevo = await pedir('Renombrar enunciado', 'Nuevo identificador para «' + e.id + '»: letras sin tilde, números, guion y guion bajo. Sus preguntas se actualizan solas.', e.id, 'Renombrar');
            if (nuevo !== null && nuevo.trim() !== e.id) operar('enunciado_renombrar', { i, nuevo });
        })) });
    };
    const ficha = [
        h('div.cab-ficha', h('h2.titulo-ficha', e.id + ' · ', nombre), barra(), h('div.botones', mas)),
        h('p.menudo.bajo-titulo', n.length ? (n.length === 1 ? 'Lo usa la pregunta ' : 'Lo usan las preguntas ') + n.join(', ') + '.' : 'Ninguna pregunta usa todavía este enunciado: se elige en cada pregunta.'),
        h('div.grupo', campoDe('title')),
        hechos(e, i), hitos(e, i),
        h('details.grupo', h('summary', 'Datos del expediente', h('span.menudo', '  ·  insignia ' + (e.number || '—') + (e.ref ? '  ·  ' + e.ref : ''))), h('div.rejilla', def.camposEnunciado.map(c => c[0]).filter(k => k !== 'title').map(campoDe)))
    ];
    if (alCargar) { const f = alCargar; alCargar = null; requestAnimationFrame(() => requestAnimationFrame(f)); }
    return { lista: izquierda, ficha };
}

/* Todos los hechos a la vista, uno debajo de otro, como se leen en la página */
function hechos(e, i) {
    const total = e.factBlocks.length;
    const uno = (b, k) => {
        const usan = enCuales(e, b), rotulo = h('b.asa', { title: 'Arrastra para cambiar el orden' }, b.id), marcas = h('span.menudo'), caja_ = h('section.grupo.hecho', { clase: (b.red ? 'rojo ' : '') + (b.hidden ? 'oculto' : '') });
        const pintaMarcas = () => { caja_.classList.toggle('rojo', !!b.red); caja_.classList.toggle('oculto', !!b.hidden); marcas.textContent = [b.red && '⚠ desencadenante', b.hidden && 'no se muestra', usan.length && 'preg. ' + usan.join(', ')].filter(Boolean).join('  ·  '); };
        const fotos = imagenes({ titulo: 'Imágenes de este hecho', lista: () => b.imgs, poner: l => { b.imgs = l; tocar(); }, ayuda: 'Hasta 3 imágenes, debajo de la narración.' });
        const texto = new Caja({
            valor: b.paragraphs.join('\n'), etiqueta: 'Narración de los hechos', clase: 'parrafos', vacio: 'Escribe los hechos. Cada Intro empieza un párrafo.', campo: 'hecho-' + k, imagen: fotos.anadir,
            alCambiar: v => { b.paragraphs = v.split('\n').filter(x => x.trim()); tocar(); },
            limpiar: async v => { const p = await py.llamar('parrafos', { texto: v }); b.paragraphs = p; return p.join('\n'); }
        });
        async function borrar() {
            if (await confirmar('Borrar bloque de hechos', '¿Borrar «' + (resumen(b.title, 60) || b.id) + '»?' + (usan.length ? '\n\n' + usan.length + ' pregunta(s) están vinculadas a este hecho: volverán a mostrar el enunciado entero.' : ''), 'Borrar', true)) operar('hecho_borrar', { i, k });
        }
        const mas = boton('⋯', () => menu(mas, [
            { texto: 'Hecho desencadenante (borde rojo y ⚠)', marcada: !!b.red, al: () => { b.red = !b.red; pintaMarcas(); tocar(); } }, { texto: 'No mostrarlo en la página', marcada: !!b.hidden, al: () => { b.hidden = !b.hidden; pintaMarcas(); tocar(); } }, { texto: '＋ Imagen…', al: () => fotos.elegir() }, '-',
            { texto: 'Subir', apagado: k === 0, al: () => operar('hecho_mover', { i, k, paso: -1 }) }, { texto: 'Bajar', apagado: k === total - 1, al: () => operar('hecho_mover', { i, k, paso: 1 }) }, '-', { texto: 'Borrar…', clase: 'rojo', al: borrar }]), { clase: 'b-icono', 'aria-label': 'Más acciones del hecho ' + b.id, 'aria-haspopup': 'menu' });
        pintaMarcas(); caja_.append(h('div.cab-hecho', rotulo, entrada(b.title, v => { b.title = v.trim(); tocar(); }, { clase: 'discreto', placeholder: 'Título del hecho', 'aria-label': 'Título del hecho ' + b.id, 'data-foco': 'hecho-t-' + k }), marcas, mas), texto.nodo, fotos); return caja_;
    };
    const caja = h('div.hechos-lista', e.factBlocks.map(uno));
    if (total > 1) arrastrable(caja, { fila: '.hecho', asa: '.asa', soltar: (de, junto, despues) => { const a = puesto(de, junto, despues); if (a !== de) operar('hecho_llevar', { i, k: de, a }); } });
    return h('section.parte', h('div.cab-parte', h('h3', 'Hechos'), h('span.menudo', 'En el orden en que se leen. Desde cada pregunta se elige de cuáles depende.')), caja, boton('＋ Hecho', () => nuevoHecho(i), { clase: 'accion' }));
}

function hitos(e, i) {
    const total = e.timeline.length;
    const uno = (t, k) => {
        const texto = new Caja({ valor: t.text, etiqueta: 'Qué ocurrió', vacio: 'Qué ocurrió', limpiar, campo: 'hito-' + k, alCambiar: v => { t.text = v; tocar(); } }), el = h('div.hito', { clase: (t.red ? 'rojo ' : '') + (t.hidden ? 'oculto' : '') });
        const mas = boton('⋯', () => menu(mas, [{ texto: 'Fecha crítica (en rojo)', marcada: !!t.red, al: () => { t.red = !t.red; el.classList.toggle('rojo', t.red); tocar(); } }, { texto: 'No mostrarla', marcada: !!t.hidden, al: () => { t.hidden = !t.hidden; el.classList.toggle('oculto', t.hidden); tocar(); } }, '-',
            { texto: 'Subir', apagado: k === 0, al: () => operar('hito_mover', { i, k, paso: -1 }) }, { texto: 'Bajar', apagado: k === total - 1, al: () => operar('hito_mover', { i, k, paso: 1 }) }, '-',
            { texto: 'Borrar…', clase: 'rojo', al: async () => { if (await confirmar('Borrar fecha', '¿Borrar «' + (resumen(t.text, 60) || t.date) + '»?', 'Borrar', true)) operar('hito_borrar', { i, k }); } }]), { clase: 'b-icono', 'aria-label': 'Más acciones de la fecha ' + (k + 1), 'aria-haspopup': 'menu' });
        el.append(h('span.asa', { title: 'Arrastra para cambiar el orden' }, '⠿'), entrada(t.date, v => { t.date = v.trim(); tocar(); }, { clase: 'corto', placeholder: '14/03/2025', 'aria-label': 'Fecha' }), texto.nodo, mas); return el;
    };
    const caja = h('div.hitos', e.timeline.map(uno));
    if (total > 1) arrastrable(caja, { fila: '.hito', asa: '.asa', soltar: (de, junto, despues) => { const a = puesto(de, junto, despues); if (a !== de) operar('hito_llevar', { i, k: de, a }); } });
    const dibujo = h('details.fechas', { open: prefs.leer('verFechas', false), ontoggle: ev => { prefs.poner('verFechas', ev.target.open); } }), pinta = () => pintarFechas(dibujo, i); alTocar = () => { if (dibujo.isConnected) { clearTimeout(esperaFechas); esperaFechas = setTimeout(pinta, 900); } }; pinta();
    return h('section.parte', h('div.cab-parte', h('h3', 'Línea de tiempo'), h('span.menudo', total ? 'Sale debajo de los hechos.' : 'Si el caso no lleva cronología, déjala vacía.')), total > 0 && h('div.grupo', caja), boton('＋ Fecha', () => nuevoHito(i), { clase: 'accion' }), dibujo);
}

/* Las fechas del caso en orden, las de la línea de tiempo y las que se nombran en los hechos, con lo que va de una a otra */
let esperaFechas, alTocar = () => {}; alCambiar(que => { if (que === 'campo') alTocar(); });
function entre(a, b) {
    const x = new Date(a.fecha), y = new Date(b.fecha), dias = Math.round((y - x) / 864e5); if (!dias) return 'el mismo día'; if (!a.dia || !b.dia || dias > 61) { const m = Math.round(dias / 30.44), n = Math.floor(m / 12), r = m % 12; return 'unos ' + [n && n + (n === 1 ? ' año' : ' años'), r && r + (r === 1 ? ' mes' : ' meses')].filter(Boolean).join(' y ') + (a.dia && b.dia ? ' (' + dias + ' días)' : ''); } return dias + (dias === 1 ? ' día' : ' días');
}
async function pintarFechas(sitio, i) {
    let r; try { r = await py.llamar('fechas_del_caso', { datos: doc.datos, i }); } catch (e) { return; } const l = r.fechas, nuevas = l.filter(x => x.hito === null).length; sitio.hidden = !l.length;
    vaciar(sitio, h('summary', 'Las fechas del caso, dibujadas (' + l.length + ')'), h('ol.eje', l.map((x, k) => [k > 0 && h('li.hueco-eje', entre(l[k - 1], x)), h('li', { clase: (x.rojo ? 'rojo ' : '') + (x.hito === null ? 'de-hecho' : '') }, boton([h('b', x.dia ? new Date(x.fecha + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : new Date(x.fecha + 'T12:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })), h('span', x.texto), x.hito === null && h('small', 'En los hechos')], () => { ensenar(x.hito === null ? 'hecho' : 'hito', x.hito === null ? x.hecho : x.hito); avisar('todo'); }, { clase: 'd-ir' }))])),
        r.sueltas > 0 && h('p.menudo', r.sueltas === 1 ? 'Una fecha de la línea de tiempo no se entiende: escríbela como 14/03/2026.' : r.sueltas + ' fechas de la línea de tiempo no se entienden: escríbelas como 14/03/2026.'),
        nuevas > 0 && h('div.fila', boton('Pasar las de los hechos a la línea de tiempo', () => operar('hitos_de_fechas', { i })), h('span.menudo', 'Entonces salen en la web, debajo de los hechos.')));
}
