/* CONTESTAR UNA IMPUGNACIÓN · la respuesta va en datos/impugnaciones-datos.js y sale en la web a la vez que el arreglo.
   Se usa junto a la pregunta impugnada y en la ventana «Impugnaciones». Un servidor sin poner al día no deja subir ese
   archivo: entonces no se ofrece, y se contesta en la hoja como antes. */
import { h, boton, estado, avisar as avisarVentana } from './ui.js';
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { doc, avisar } from './documento.js';
import { impugnacionesCambiadas } from './senales.js';
import { publicarSolo } from './publicar.js';

export const sePuede = () => proyecto.p.sabe.includes('respuestas');
const aMedias = new Map();                                            // clave → lo escrito sin mandar: la ficha se redibuja a menudo
async function escribir(x, respuesta, decision) {
    const r = await py.llamar('impugnacion_responder', { web: x.web, respuesta, fecha: proyecto.hoy() }); await proyecto.recoger(r.cambios);
    Object.assign(x, respuesta === null ? { aqui: false, resuelta: false, respuesta: '' } : { aqui: true, resuelta: true, respuesta: respuesta.trim() }); aMedias.delete(x.clave);
    /* si lleva razón o no, para los editores; quien manda sus cambios a revisión no lo decide */
    let estados = null; if (!proyecto.p.quien.propone) try { ({ estados } = await api.marcarImpugnaciones({ claves: [x.clave], estado: decision })); } catch (e) { estado('La respuesta está guardada, pero no si lleva razón: ' + e.message, 'mal'); }
    impugnacionesCambiadas(estados); avisar('estado'); return estados;
}
/* x: la impugnación. alTerminar(estados): tras contestar o quitar lo contestado */
export function cajaRespuesta(x, alTerminar) {
    const t = h('textarea', { rows: 3, maxlength: 3000, placeholder: 'Por ejemplo: «Tienes razón, la correcta es la B. Ya está cambiada.»', 'aria-label': 'Tu respuesta', oninput: () => aMedias.set(x.clave, t.value) }); t.value = aMedias.has(x.clave) ? aMedias.get(x.clave) : x.respuesta || '';
    const manda = proyecto.p.quien.propone, hacer = (decision, quitar) => async () => {
        let estados; try { estados = await escribir(x, quitar ? null : t.value, decision); } catch (e) { return avisarVentana('No se ha podido contestar', e.message); }
        if (alTerminar) alTerminar(estados); await publicarSolo([proyecto.RESPUESTAS, doc.ruta && doc.ruta === x.ruta ? doc.ruta : null]);
    };
    return h('div.contestar', h('span.titulo-campo', 'Tu respuesta'), t, h('p.menudo', manda ? 'Va con tus cambios a revisión.' : 'Sale en la web junto con lo que hayas arreglado en esta pregunta. La ve todo el mundo.'),
        h('div.botones', boton('✔ Tiene razón: ' + (manda ? 'contestar' : 'publicar'), hacer('aceptada'), { clase: 'principal' }), boton('✗ No la tiene: ' + (manda ? 'contestar' : 'publicar'), hacer('rechazada')), x.aqui && boton('Quitar la respuesta', hacer('pendiente', true), { clase: 'enlace' })));
}
