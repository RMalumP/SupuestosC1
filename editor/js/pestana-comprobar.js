/* PESTAÑA 6 · COMPROBAR */
import { h, boton, grupo, estado, vaciar } from './ui.js';
import * as py from './py.js';
import { terminar } from './texto.js';
import { doc } from './documento.js';

let ultimo = null, de = null;                                        // {tipo, r} del último informe y a qué datos pertenece
export function pintar({ irAPregunta }) {
    const salida = h('div.salida');
    function ensenar() {
        if (!ultimo || de !== doc.datos) { vaciar(salida, h('p.vacio.grande', 'Pulsa «Revisar el supuesto».')); return; }
        const { tipo, r } = ultimo;
        if (tipo === 'datos') { vaciar(salida, h('pre.informe', { tabindex: '0' }, r)); return; }
        const errores = r.hallazgos.filter(x => x.nivel === 'error'), avisos = r.hallazgos.filter(x => x.nivel !== 'error');
        const lista = l => h('ul.hallazgos', l.map(x => h('li.' + x.nivel, x.texto, x.pregunta !== null && boton('Ir a la pregunta ' + (x.pregunta + 1), () => irAPregunta(x.pregunta), { clase: 'enlace' }))));
        vaciar(salida,
            h('p.veredicto', { clase: errores.length ? 'mal' : 'bien', role: 'status' }, errores.length ? '✗ ' + errores.length + (errores.length === 1 ? ' error que hay' : ' errores que hay') + ' que corregir' : '✔ Sin errores', avisos.length ? ' y ' + avisos.length + (avisos.length === 1 ? ' aviso' : ' avisos') : errores.length ? '' : ' ni avisos', '.'),
            errores.length > 0 && grupo('Errores', lista(errores)), avisos.length > 0 && grupo('Avisos (revisa si son intencionados)', lista(avisos)), h('details.grupo', { open: !r.hallazgos.length }, h('summary', 'Informe completo'), h('pre.informe', { tabindex: '0' }, r.texto)));
    }
    revisar = async () => {
        await terminar();
        try { const r = await py.llamar('comprobar', { datos: doc.datos }); ultimo = { tipo: 'informe', r }; de = doc.datos; ensenar(); estado('Revisión: ' + r.errores + ' errores, ' + r.avisos + ' avisos.'); } catch (e) { estado(e.message, 'mal'); }
    };
    const verDatos = async () => { await terminar(); try { ultimo = { tipo: 'datos', r: await py.llamar('ver_datos', { datos: doc.datos }) }; de = doc.datos; ensenar(); } catch (e) { estado(e.message, 'mal'); } };
    ensenar();
    return h('div.una', h('div.fila', boton('✔ Revisar el supuesto', () => revisar(), { clase: 'principal' }), boton('Ver los datos que se guardarán', verDatos)), h('p.menudo', 'La revisión busca despistes típicos: preguntas sin texto, respuestas repetidas o vacías, preguntas del mismo enunciado separadas, fechas incoherentes, normas que no existen…'), salida);
}
export let revisar = async () => {};
