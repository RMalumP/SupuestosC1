/* A QUÉ FECHA ESTÁ LA LEGISLACIÓN · se pone en varios supuestos a la vez, sin abrirlos
   Va en su «Ámbito»: «Legislación a 5 de septiembre de 2026». Con ella se sabe si a sus preguntas les afecta un cambio de ley. */
import { h, boton, sinGritar, vaciar, estado, noticia, ocupado, entrada } from './ui.js';
import * as almacen from './almacen.js';
import * as proyecto from './proyecto.js';
import { doc, operar, avisar } from './documento.js';
import { enFecha } from './boe.js';

const dicha = f => enFecha(f.replace(/-/g, '')), cuantos = n => n === 1 ? 'un supuesto' : n + ' supuestos';
/* {ruta: AAAA-MM-DD} → las rutas en las que se ha puesto. alVolver(): después de deshacerlo */
async function poner(fechas, alVolver) {
    const conBorrador = new Set((await almacen.todos('borradores').catch(() => [])).map(b => b.ruta)), saltados = Object.keys(fechas).filter(r => r !== doc.ruta && conBorrador.has(r)), rutas = Object.keys(fechas).filter(r => !saltados.includes(r));
    const suya = doc.datos && rutas.includes(doc.ruta) ? fechas[doc.ruta] : null, demas = rutas.filter(r => !suya || r !== doc.ruta);
    if (suya && !await operar('poner_fecha', { fecha: suya })) return [];
    let r = null; if (demas.length) try { r = await ocupado('Poniendo la fecha…', () => proyecto.enVarios('fechas_poner', { fechas: Object.fromEntries(demas.map(x => [x, fechas[x]])) })); } catch (e) { estado('No se ha podido poner la fecha: ' + e.message, 'mal'); return suya ? [doc.ruta] : []; }
    if (r) { avisar(doc.datos ? 'estado' : 'todo'); noticia('Fecha puesta en ' + cuantos(rutas.length) + '. ' + proyecto.comoSale(), [boton('Deshacer', async e => { e.currentTarget.disabled = true; const no = await r.volver(); noticia(no.length ? 'Deshecho, menos en lo que has cambiado después.' : 'Deshecho.', []); avisar(doc.datos ? 'estado' : 'todo'); alVolver([]); })]); }
    if (saltados.length) estado('Con cambios a medias no se tocan: ' + saltados.map(x => x.slice(19, -5)).join(', ') + '. Ábrelos y guárdalos.', 'mal'); return rutas;
}

/* l: [{ruta, titulo, propuesta}] · escritas: lo que se va poniendo, que se conserva al volver a pintar · ir(ruta) · alCambiar(rutas) */
export function ponerFechas(l, escritas, ir, alCambiar) {
    l.forEach(x => { if (!escritas.has(x.ruta)) escritas.set(x.ruta, x.propuesta || ''); }); let ultima = '';
    const bPoner = boton('', async () => { bPoner.disabled = true; const f = Object.fromEntries(l.map(x => [x.ruta, escritas.get(x.ruta)]).filter(x => x[1])); const puestas = await poner(f, alCambiar); if (puestas.length) alCambiar(puestas); else pie(); }, { clase: 'accion' });
    const bRepetir = boton('', () => { l.forEach(x => { if (!escritas.get(x.ruta)) escritas.set(x.ruta, ultima); }); pintar(); }, { clase: 'enlace' }), sitio = h('div.lista.resultados.fechas');
    function pie() {
        const con = l.filter(x => escritas.get(x.ruta)).length, sin = l.length - con; bPoner.disabled = !con; bPoner.textContent = !con ? 'Poner la fecha' : 'Poner la fecha en ' + cuantos(con);
        bRepetir.hidden = !ultima || !sin; bRepetir.textContent = 'Repetir el ' + dicha(ultima) + ' en ' + (sin === 1 ? 'el que falta' : 'los ' + sin + ' que faltan');
    }
    function pintar() {
        vaciar(sitio, l.map(x => h('div.fila-lista', h('span.dos-renglones', h('span', sinGritar(x.titulo)), x.propuesta && x.propuesta === escritas.get(x.ruta) && h('small', 'La del examen, por su título')), entrada(escritas.get(x.ruta), v => { escritas.set(x.ruta, v); if (v) ultima = v; pie(); }, { type: 'date', 'aria-label': 'Fecha de la legislación de ' + x.titulo }), boton('Abrir', () => ir(x.ruta), { clase: 'enlace' })))); pie();
    }
    pintar(); return h('section', h('h3', l.length === 1 ? 'Sin fecha de legislación' : 'Sin fecha de legislación (' + l.length + ')'), h('p.menudo', 'Sin ella no se sabe si les afecta un cambio de ley. Se añade a su «Ámbito», que es lo que se lee bajo el título: «Legislación a 5 de septiembre de 2026».'), sitio, h('div.fila', bPoner, bRepetir));
}
