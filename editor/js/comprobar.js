/* AVISOS · todo lo que hay que mirar en el supuesto abierto, con un botón que lleva a cada cosa
   El contador de la cabecera sale del repaso continuo (repaso.js); al abrir esta ventana se hace además
   la revisión entera, que busca también preguntas casi iguales. */
import { h, boton, grupo, ventana, vaciar, apartados } from './ui.js';
import * as py from './py.js';
import { terminar } from './texto.js';
import { repaso } from './repaso.js';
import { doc } from './documento.js';

/* sitio(aviso) → dónde se arregla: {texto, al, otra: {texto, al}} o null. Tocar el aviso lleva allí. */
export async function comprobar(sitio) {
    await terminar(); const salida = h('div.salida', { role: 'status' }); let texto = '';
    const fila = x => { const s = sitio(x) || {}, ir = o => () => { v.cerrar(null); o.al(); }; return h('li.' + x.nivel, s.al ? boton([h('span', x.texto), h('b', s.texto + ' ›')], ir(s), { clase: 'hallazgo' }) : h('span', x.texto), s.otra && boton(s.otra.texto, ir(s.otra), { clase: 'enlace' })); };
    const pintar = (l, entero) => {
        const errores = l.filter(x => x.nivel === 'error'), avisos = l.filter(x => x.nivel !== 'error');
        vaciar(salida, h('p.veredicto', { clase: errores.length ? 'mal' : 'bien' }, errores.length ? '✗ ' + errores.length + (errores.length === 1 ? ' error que hay' : ' errores que hay') + ' que corregir' : '✔ Sin errores', avisos.length ? ' y ' + avisos.length + (avisos.length === 1 ? ' aviso' : ' avisos') : errores.length ? '' : ' ni avisos', '.'),
            errores.length > 0 && grupo('Errores: con ellos no se puede publicar', h('ul.hallazgos', errores.map(fila))), avisos.length > 0 && grupo('Avisos: revisa si están bien', h('ul.hallazgos', avisos.map(fila))),
            entero ? h('details', h('summary', 'Informe completo'), h('pre.informe', { tabindex: '0' }, texto)) : h('p.menudo', 'Buscando también preguntas casi iguales…'));
    };
    const v = ventana({ titulo: 'Avisos', ancho: 'ancha', clase: 'avisos', cuerpo: salida, botones: [{ texto: 'Ver los datos que se guardarán', al: async () => { try { vaciar(salida, h('pre.informe', { tabindex: '0' }, await py.llamar('ver_datos', { datos: doc.datos }))); } catch (e) { vaciar(salida, h('p.error', e.message)); } } }, { texto: 'Cerrar', valor: null, clase: 'principal' }] });
    if (repaso.listo) pintar(repaso.hallazgos, false);
    try { const r = await py.llamar('comprobar', { datos: doc.datos }); texto = apartados(r.texto); r.hallazgos.forEach(x => { x.original = x.texto; x.texto = apartados(x.texto); }); if (v.caja.isConnected) pintar(r.hallazgos, true); } catch (e) { vaciar(salida, h('p.error', e.message)); }
}
