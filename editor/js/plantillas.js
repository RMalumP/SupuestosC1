/* PLANTILLAS PROPIAS · un enunciado, un bloque o una pregunta guardados para otra vez (Py/piezas.py).
   Van en el servidor, así están en todos los aparatos y las ven los demás editores; en la web no salen. */
import { h, ventana, vaciar, boton, entrada, campo, casilla, confirmar, avisar, estado, resumen } from './ui.js';
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { terminar } from './texto.js';
import { doc, operar } from './documento.js';

const ROTULO = { enunciado: 'Enunciados', bloque: 'Bloques', pregunta: 'Preguntas' }, UN = { enunciado: 'este enunciado', bloque: 'este bloque', pregunta: 'esta pregunta' };
const porque = e => e.codigo === 'ruta' ? 'El servidor del editor es de antes y no sabe guardar plantillas: hay que ponerlo al día (servidor/LEEME-EDITOR.md).' : e.message;

export async function guardarPlantilla(que, i) {
    await terminar(); let x; try { x = await py.llamar('pieza', { datos: doc.datos, que, i }); } catch (e) { return avisar('Guardar como plantilla', e.message); }
    const titulo = entrada(x.titulo, () => { mal.hidden = true; }, { maxlength: 120, autofocus: true }), mal = h('p.error', { role: 'alert', hidden: true });
    const guardar = async v => {
        const t = titulo.value.trim(); if (!t) { mal.textContent = 'Ponle un nombre.'; mal.hidden = false; return titulo.focus(); } bGuardar.disabled = true;
        try { await api.ponerPlantilla({ id: api.idNuevo(), que, titulo: t, detalle: x.detalle, datos: x.datos }); v.cerrar(true); estado('Plantilla guardada. Está en «Plantillas propias».'); } catch (e) { mal.textContent = porque(e); mal.hidden = false; bGuardar.disabled = false; }
    }, bGuardar = boton('Guardar', () => guardar(v), { clase: 'principal' });
    const v = ventana({ titulo: 'Guardar como plantilla', cuerpo: [h('p.menudo', 'Se guarda una copia de ' + UN[que] + (que === 'pregunta' ? '' : ' (' + x.detalle + ')') + '. Lo que cambies después no la toca.'), campo({ titulo: 'Nombre', control: titulo }), x.sinImagenes > 0 && h('p.menudo', 'Las imágenes que aún no has guardado no van en la plantilla.'), mal], botones: [{ texto: 'Cancelar', valor: null }, bGuardar] });
    titulo.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); guardar(v); } }); titulo.select();
}

/* que: solo las de ese tipo, o todas. Con un supuesto abierto, se ponen en él; «ir» se llama al poner una pregunta */
export async function plantillas(que, ir) {
    const sitio = h('div.plantillas', h('p.menudo', { role: 'status' }, 'Buscando las plantillas…')), con = casilla('Traer también sus preguntas', true, () => {}), mal = h('p.error', { role: 'alert', hidden: true }); let l = [], ocupada = false; con.hidden = true;
    const v = ventana({ titulo: que ? 'Plantillas propias: ' + ROTULO[que].toLowerCase() : 'Plantillas propias', ancho: 'ancha', cuerpo: [sitio, con, mal], botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });
    async function poner(x) {
        if (ocupada) return; ocupada = true; mal.hidden = true; const falla = t => { mal.textContent = t; mal.hidden = false; };
        try { const pieza = await api.plantilla(x.id); await proyecto.imagenesDeDatos(pieza); if (await operar('poner_pieza', () => ({ que: x.que, pieza, i: x.que === 'pregunta' && doc.datos.preguntas.length ? doc.sel.pregunta : null, con_preguntas: con.firstChild.checked }), falla)) { v.cerrar(true); if (ir) ir(); } } catch (e) { falla(porque(e)); } finally { ocupada = false; }
    }
    async function quitar(x) { if (!await confirmar('Quitar la plantilla', '«' + x.titulo + '» se borra para todos. Los supuestos donde ya se ha puesto no cambian.', 'Quitar', true)) return; try { await api.quitarPlantilla(x.id); l = l.filter(y => y !== x); pintar(); } catch (e) { mal.textContent = porque(e); mal.hidden = false; } }
    function pintar() {
        const hay = Object.keys(ROTULO).filter(k => l.some(x => x.que === k)); con.hidden = !doc.datos || !l.some(x => x.que !== 'pregunta');
        vaciar(sitio, hay.map(k => h('section', !que && h('h3', ROTULO[k]), h('div.lista.resultados', l.filter(x => x.que === k).map(x => h('div.fila-lista', h('span.dos-renglones', h('span', resumen(x.titulo, 160)), h('small', [x.detalle, x.nombre, new Date(x.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })].filter(Boolean).join('  ·  '))),
            h('span.botones', x.mia && boton('Quitar', () => quitar(x), { clase: 'enlace' }), doc.datos && boton('Poner', () => poner(x), { clase: 'accion', 'aria-label': 'Poner «' + x.titulo + '» en este supuesto' }))))))),
        !hay.length && h('p.vacio', 'Todavía no hay ninguna. Para guardar una, abre ' + (que ? UN[que].replace(/^est[ea]/, que === 'pregunta' ? 'una' : 'un') : 'un enunciado, un bloque o una pregunta') + ' y pulsa «Opciones» → «Guardar como plantilla».'));
    }
    try { l = (await api.plantillas()).plantillas.filter(x => !que || x.que === que); pintar(); } catch (e) { vaciar(sitio, h('p.error', porque(e))); }
}
