/* NORMAS QUE SE ENLAZAN AL BOE (son de toda la web, no de un supuesto) */
import { h, campo, entrada, boton, confirmar, estado, ventana, vaciar } from './ui.js';
import { lista, botones } from './lista.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { avisar } from './documento.js';

let i = null;                                                        // la norma elegida; null = se está escribiendo una nueva
/* cita: la que no lleva ninguna norma conocida, para añadirla */
function pintar(cita) {
    if (cita) i = null;
    let normas = [], filtro = ''; const n = () => i === null ? { siglas: [], boe: '', nota: '' } : normas[i];
    const sitio = h('div.normas-lista'), ficha = h('div'), mal = h('p.error', { role: 'alert', hidden: true });
    const siglas = entrada('', () => {}, { placeholder: 'RIA, RD 84/1996, Reglamento de inscripción…' }), boe = entrada('', () => {}, { clase: 'codigo', placeholder: 'https://www.boe.es/buscar/act.php?id=BOE-A-…', spellcheck: 'false' }), nota = entrada('', () => {});
    const buscador = entrada('', v => { filtro = v; pintarLista(); }, { type: 'search', placeholder: 'Buscar norma…', 'aria-label': 'Buscar norma' });
    const pintarLista = () => {
        const t = filtro.trim().toLowerCase(), ver = normas.map((x, k) => [x, k]).filter(([x]) => !t || (x.siglas.join(' ') + ' ' + x.boe + ' ' + x.nota).toLowerCase().includes(t));
        vaciar(sitio, lista({ etiqueta: 'Normas', elegida: ver.findIndex(([, k]) => k === i), vacio: normas.length ? 'Ninguna coincide.' : 'Todavía no hay ninguna.', alElegir: (j, conTeclas) => { i = ver[j][1]; pintarTodo(); if (conTeclas) sitio.firstChild.focus(); else if (matchMedia('(max-width: 859px)').matches) ficha.scrollIntoView({ block: 'start' }); }, filas: ver.map(([x]) => ({ hijos: [h('span.crece', x.siglas.join(', ')), h('span.donde', x.boe)] })) }));
    };
    const pintarTodo = () => {
        pintarLista(); const x = n(); siglas.value = x.siglas.join(', '); boe.value = x.boe; nota.value = x.nota; mal.hidden = true;
        vaciar(ficha, h('h2.titulo-ficha', i === null ? 'Norma nueva' : x.siglas[0]),
            h('div.grupo', campo({ titulo: 'Apodos con que la citas, separados por comas', control: siglas }), campo({ titulo: 'Dirección en el BOE, o su código «BOE-A-…»', control: boe }), campo({ titulo: 'Nota (solo para reconocerla)', control: nota }), mal,
                h('div.fila', boton(i === null ? 'Añadir' : 'Guardar cambios', guardar, { clase: 'principal' }), i !== null && boton('Quitar', quitar, { clase: 'rojo' }), i !== null && h('a', { href: 'https://www.boe.es/buscar/act.php?id=' + encodeURIComponent(x.boe), target: '_blank', rel: 'noopener' }, 'Abrir en el BOE'))));
    };
    const hacer = async (nombre, args, texto) => {
        try { const r = await py.llamar(nombre, args); await proyecto.recoger(r.cambios); normas = r.normas; i = r.i; pintarTodo(); avisar('estado'); estado(texto + ' ' + proyecto.comoSale()); } catch (e) { mal.textContent = e.message; mal.hidden = false; }
    };
    const guardar = () => hacer('norma_poner', { i, siglas: siglas.value, boe: boe.value, nota: nota.value }, i === null ? 'Norma añadida.' : 'Norma cambiada.');
    const quitar = async () => { if (await confirmar('Quitar la norma', '¿Quito «' + n().siglas.join(', ') + '» de la lista? Sus citas dejarán de enlazarse al BOE.', 'Quitar', true)) hacer('norma_quitar', { i }, 'Norma quitada.'); };
    [siglas, boe, nota].forEach(e => e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); guardar(); } }));
    py.llamar('normas_leer').then(l => { normas = l; if (i !== null && i >= l.length) i = null; pintarTodo(); }, e => vaciar(ficha, h('p.error', e.message)));
    return h('div.normas', cita && h('p.problemas', 'Pon con qué nombre sale la norma en «' + cita + '…» y su dirección en el BOE.'), h('p.menudo', 'Cuando la motivación de una respuesta dice «artículo 15.1 … RD 84/1996», la página lo convierte en un enlace al BOE. Hace falta «art.» o «artículo», un número y, a menos de 45 caracteres, uno de los apodos de esta lista. Es la misma para todos los supuestos.'),
        h('div.normas-partes', h('div', buscador, sitio, botones(['＋ Nueva', () => { i = null; pintarTodo(); siglas.focus(); }, 'accion'])), ficha));
}
/* leyes: abre «Ha cambiado una ley» */
export const enVentana = (cita, leyes) => ventana({ titulo: 'Normas que se enlazan al BOE', ancho: 'grande', clase: 'con-normas', cuerpo: pintar(cita), botones: [leyes && { texto: 'Ha cambiado una ley…', al: v => { v.cerrar(null); leyes(); } }, { texto: 'Cerrar', valor: null }].filter(Boolean) });
