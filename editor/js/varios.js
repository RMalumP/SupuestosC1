/* UN CAMBIO EN VARIOS SUPUESTOS DE UNA VEZ, sin abrirlos
   El que está abierto se cambia donde se edita, con lo que lleve sin guardar; los demás, en lo guardado. Se deshace todo junto. */
import { boton, estado, noticia, ocupado } from './ui.js';
import * as almacen from './almacen.js';
import * as proyecto from './proyecto.js';
import { doc, operar, deshacer, avisar } from './documento.js';

export const cuantos = n => n === 1 ? 'un supuesto' : n + ' supuestos';
/* de: {ruta: argumentos de la operación} · haciendo: lo que se lee mientras · dicho(rutas): lo que se dice al acabar · alVolver(): tras deshacerlo → las rutas cambiadas */
export async function enVarios({ operacion, de, haciendo, dicho, alVolver }) {
    const conBorrador = new Set((await almacen.todos('borradores').catch(() => [])).map(b => b.ruta)), abierta = doc.datos ? doc.ruta : null, todas = Object.keys(de);
    const saltados = todas.filter(r => r !== abierta && conBorrador.has(r)), suya = abierta && de[abierta], demas = todas.filter(r => r !== abierta && !saltados.includes(r));
    if (suya && !await operar(operacion, suya)) return []; if (demas.length) estado(''); const vuelta = doc.vuelta, rutas = (suya ? [abierta] : []).concat(demas);
    if (demas.length) {
        let r; try { r = await ocupado(haciendo, () => proyecto.enVarios('operar_en_varios', { operacion, de: Object.fromEntries(demas.map(x => [x, de[x]])) })); } catch (e) { estado('No se ha podido cambiar: ' + e.message, 'mal'); return suya ? [abierta] : []; }
        const pintar = () => avisar(doc.datos ? 'estado' : 'todo'); pintar();
        noticia(dicho(rutas) + ' ' + proyecto.comoSale(), [boton('Deshacer', async e => {
            e.currentTarget.disabled = true; let queda = (await r.volver()).length > 0; if (suya) { if (doc.ruta === abierta && doc.vuelta === vuelta) await deshacer(); else queda = true; }
            noticia(queda ? 'Deshecho, menos en lo que has cambiado o cerrado después.' : 'Deshecho.', []); pintar(); if (alVolver) alVolver();
        })]);
    }
    if (saltados.length) estado('Con cambios a medias no se tocan: ' + saltados.map(x => x.slice(19, -5)).join(', ') + '. Ábrelos y guárdalos.', 'mal'); return rutas;
}
