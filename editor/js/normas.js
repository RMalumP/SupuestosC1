/* NORMAS QUE SE ENLAZAN AL BOE (son de toda la web, no de un supuesto) */
import { h, campo, desplegable, entrada, boton, confirmar, estado, ventana, vaciar } from './ui.js';
import { lista, botones } from './lista.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { avisar } from './documento.js';

let parte = '';                                                      // '' todas; o solo las de una parte del temario
let i = null;                                                        // la norma elegida; null = se está escribiendo una nueva
/* Las que citan las preguntas por su número y no están en la lista. anadir(filas) · escribir(fila): la que no tiene código conocido, a la ficha */
function citadas(l, anadir, escribir) {
    const con = l.filter(x => x.boe), veces = n => n === 1 ? 'una pregunta' : n + ' preguntas';
    return [h('div.cab-parte', h('h3', 'Citadas en las preguntas y sin poner aquí (' + l.length + ')'), con.length > 1 && boton('Añadir todas', () => anadir(con), { clase: 'accion' })),
        h('p.menudo', con.length ? 'Ya se sabe su código del BOE: basta con añadirlas para que sus artículos se enlacen.' : 'No se ha encontrado su código en el BOE: hay que buscarlo y escribirlo.'),
        h('ul', l.map(x => h('li', h('b', x.cita), h('span.crece', 'La citan ' + veces(x.preguntas) + (x.boe ? '' : ' · sin código conocido')), x.boe && h('a.enlace', { href: 'https://www.boe.es/buscar/act.php?id=' + encodeURIComponent(x.boe), target: '_blank', rel: 'noopener' }, 'Ver en el BOE'), boton(x.boe ? 'Añadir' : 'Escribirla…', () => x.boe ? anadir([x]) : escribir(x), { 'aria-label': (x.boe ? 'Añadir ' : 'Escribir el código de ') + x.cita }))))];
}
/* cita: la que no lleva ninguna norma conocida, para añadirla */
function pintar(cita) {
    if (cita) i = null;
    let normas = [], filtro = '', faltan = []; const n = () => i === null ? { siglas: [], boe: '', nota: '', general: parte === 'general' } : normas[i], suParte = x => x.general ? 'general' : 'especifica';
    const sitio = h('div.normas-lista'), sinPoner = h('section.normas-citadas', { hidden: true }), ficha = h('div'), mal = h('p.error', { role: 'alert', hidden: true });
    const siglas = entrada('', () => {}, { placeholder: 'RIA, RD 84/1996, Reglamento de inscripción…' }), boe = entrada('', () => {}, { clase: 'codigo', placeholder: 'https://www.boe.es/buscar/act.php?id=BOE-A-…', spellcheck: 'false' }), nota = entrada('', () => {}), temario = desplegable([['especifica', 'Parte específica'], ['general', 'Parte general']], 'especifica', () => {});
    const filtroParte = h('div.filtros', { role: 'group', 'aria-label': 'Parte del temario' }); const pintarPartes = () => vaciar(filtroParte, [['', 'Todas'], ['especifica', 'Específica'], ['general', 'General']].map(([k, t]) => boton(t + ' (' + normas.filter(x => !k || suParte(x) === k).length + ')', () => { parte = k; if (i !== null && k && suParte(normas[i]) !== k) i = null; pintarTodo(); }, { clase: 'filtro-chip', 'aria-pressed': String(parte === k) })));
    const buscador = entrada('', v => { filtro = v; pintarLista(); }, { type: 'search', placeholder: 'Buscar norma…', 'aria-label': 'Buscar norma' });
    const pintarLista = () => {
        const t = filtro.trim().toLowerCase(), ver = normas.map((x, k) => [x, k]).filter(([x]) => (!parte || suParte(x) === parte) && (!t || (x.siglas.join(' ') + ' ' + x.boe + ' ' + x.nota).toLowerCase().includes(t)));
        vaciar(sitio, lista({ etiqueta: 'Normas', elegida: ver.findIndex(([, k]) => k === i), vacio: normas.length ? 'Ninguna coincide.' : 'Todavía no hay ninguna.', alElegir: (j, conTeclas) => { i = ver[j][1]; pintarTodo(); if (conTeclas) sitio.firstChild.focus(); else if (matchMedia('(max-width: 859px)').matches) ficha.scrollIntoView({ block: 'start' }); }, filas: ver.map(([x]) => ({ hijos: [h('span.crece', x.siglas.join(', ')), h('span.donde', x.boe)] })) }));
    };
    const mirarCitadas = async () => {
        faltan = await py.llamar('normas_citadas').catch(() => faltan); sinPoner.hidden = !faltan.length;
        vaciar(sinPoner, faltan.length > 0 && citadas(faltan, l => hacer('normas_anadir', { nuevas: l.map(x => ({ siglas: x.siglas, boe: x.boe })) }, l.length === 1 ? 'Norma añadida.' : 'Añadidas ' + l.length + ' normas.'),
            x => { i = null; pintarTodo(); siglas.value = x.siglas.join(', '); boe.focus(); }));
    };
    const pintarTodo = () => {
        pintarPartes(); pintarLista(); const x = n(); temario.value = suParte(x); siglas.value = x.siglas.join(', '); boe.value = x.boe; nota.value = x.nota; mal.hidden = true;
        vaciar(ficha, h('h2.titulo-ficha', i === null ? 'Norma nueva' : x.siglas[0]),
            h('div.grupo', campo({ titulo: 'Apodos con que la citas, separados por comas', control: siglas }), campo({ titulo: 'Dirección en el BOE, o su código «BOE-A-…»', control: boe }), campo({ titulo: 'Parte del temario', control: temario }), campo({ titulo: 'Nota (solo para reconocerla)', control: nota }), mal,
                h('div.fila', boton(i === null ? 'Añadir' : 'Guardar cambios', guardar, { clase: 'principal' }), i !== null && boton('Quitar', quitar, { clase: 'rojo' }), i !== null && h('a', { href: 'https://www.boe.es/buscar/act.php?id=' + encodeURIComponent(x.boe), target: '_blank', rel: 'noopener' }, 'Abrir en el BOE'))));
    };
    const hacer = async (nombre, args, texto) => {
        try { const r = await py.llamar(nombre, args); await proyecto.recoger(r.cambios); normas = r.normas; i = r.i; pintarTodo(); avisar('estado'); estado(texto + ' ' + proyecto.comoSale()); await mirarCitadas(); } catch (e) { mal.textContent = e.message; mal.hidden = false; }
    };
    const guardar = () => hacer('norma_poner', { i, siglas: siglas.value, boe: boe.value, nota: nota.value, general: temario.value === 'general' }, i === null ? 'Norma añadida.' : 'Norma cambiada.');
    const quitar = async () => { if (await confirmar('Quitar la norma', '¿Quito «' + n().siglas.join(', ') + '» de la lista? Sus citas dejarán de enlazarse al BOE.', 'Quitar', true)) hacer('norma_quitar', { i }, 'Norma quitada.'); };
    [siglas, boe, nota].forEach(e => e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); guardar(); } }));
    py.llamar('normas_leer').then(l => { normas = l; if (i !== null && i >= l.length) i = null; pintarTodo(); return mirarCitadas(); }, e => vaciar(ficha, h('p.error', e.message)));
    return h('div.normas', cita && h('p.problemas', 'Pon con qué nombre sale la norma en «' + cita + '…» y su dirección en el BOE.'), h('p.menudo', 'Cuando la motivación de una respuesta dice «artículo 15.1 … RD 84/1996», la página lo convierte en un enlace al BOE. Hace falta «art.» o «artículo», un número y, a menos de 45 caracteres, uno de los apodos de esta lista. Es la misma para todos los supuestos.'),
        h('div.normas-partes', h('div', filtroParte, buscador, sitio, botones(['＋ Nueva', () => { i = null; pintarTodo(); siglas.focus(); }, 'accion'])), ficha), sinPoner);
}
/* leyes: abre «Ha cambiado una ley» */
export const enVentana = (cita, leyes) => ventana({ titulo: 'Normas que se enlazan al BOE', ancho: 'grande', clase: 'con-normas', cuerpo: pintar(cita), botones: [leyes && { texto: 'Ha cambiado una ley…', al: v => { v.cerrar(null); leyes(); } }, { texto: 'Cerrar', valor: null }].filter(Boolean) });
