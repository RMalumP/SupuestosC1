/* PAPELERA · las preguntas y los supuestos que se borran se quedan un tiempo en este navegador (almacen.js) */
import { h, ventana, vaciar, boton, confirmar, estado, resumen } from './ui.js';
import * as almacen from './almacen.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import * as fotos from './imagenes.js';
import { doc, operar } from './documento.js';
import { abrir, nuevo, nombreDe } from './archivo.js';
import { imagenesDeEntonces } from './versiones.js';

export const DIAS = 60; const TOPE = 300, DIA = 86400000;
let cuenta = 0; const idNuevo = () => Date.now().toString(36) + '-' + (++cuenta);
/* Lo que hace falta para que vuelva con sus imágenes: las que aún no se habían guardado, y de qué momento de GitHub son las demás */
const conLoSuyo = datos => ({ datos, imagenes: fotos.deBorrador(datos), commit: proyecto.p.commit, t: Date.now() });
async function meter(l) {
    try {
        for (const x of l) await almacen.poner('papelera', Object.assign({ id: idNuevo() }, x));
        const todo = (await almacen.todos('papelera')).sort((a, b) => b.t - a.t); for (const x of todo.filter((y, k) => k >= TOPE || Date.now() - y.t > DIAS * DIA)) await almacen.quitar('papelera', x.id);
    } catch (e) { estado('Borrado, pero no ha cabido en la papelera de este navegador.', 'mal'); }
}
const titulo = () => doc.datos.config.titulo || nombreDe(doc.ruta) || 'Supuesto nuevo';
export const tirarPreguntas = l => meter(l.map(({ n, q }) => Object.assign({ que: 'pregunta', ruta: doc.ruta, titulo: titulo(), n }, conLoSuyo(q))));
export const tirarSupuesto = () => meter([Object.assign({ que: 'supuesto', ruta: doc.ruta, titulo: titulo() }, conLoSuyo(structuredClone(doc.datos)))]);
/* Uno guardado sin publicar que se va a cambiar por el de otro aparato */
export async function tirarGuardado(ruta) { const { datos } = await py.llamar('abrir', { ruta }); await meter([Object.assign({ que: 'supuesto', ruta, titulo: datos.config.titulo || nombreDe(ruta) }, conLoSuyo(datos))]); }

const deHace = t => { const n = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DIA); return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : 'hace ' + n + ' días'; };
export async function papelera(irAPregunta) {
    const sitio = h('div.papelera'); let l = [];
    const leer = async () => { l = (await almacen.todos('papelera')).filter(x => Date.now() - x.t <= DIAS * DIA).sort((a, b) => b.t - a.t); pintar(); };
    async function supuesto(x) {
        const d = structuredClone(x.datos); await fotos.recuperar(x.imagenes); await imagenesDeEntonces(d, x.commit); v.cerrar(null);
        if (await nuevo(false, d, 'Recuperado. Guárdalo para que vuelva a su sitio.', nombreDe(x.ruta))) await almacen.quitar('papelera', x.id);
    }
    async function pregunta(x, aqui) {
        v.cerrar(null); if (!aqui && doc.ruta !== x.ruta && !await abrir(x.ruta)) return;
        const q = structuredClone(x.datos); await fotos.recuperar(x.imagenes); await imagenesDeEntonces({ enunciados: [], preguntas: [q] }, x.commit);
        const r = await operar('recuperar_pregunta', { pregunta: q, n: aqui ? doc.datos.preguntas.length : x.n }); if (r) { irAPregunta(r.pregunta); await almacen.quitar('papelera', x.id); }
    }
    function pintar() {
        const fila = x => {
            const esP = x.que === 'pregunta', suyo = esP && (x.ruta === doc.ruta && !!doc.datos || !!(x.ruta && proyecto.huellaAqui(x.ruta))), otro = esP && !!doc.datos && doc.ruta !== x.ruta;
            return h('div.fila-lista', h('span.dos-renglones.entero', h('span', esP ? resumen(x.datos.q, 170) || '(sin texto)' : h('b', x.titulo)), h('small', (esP ? 'Pregunta ' + (x.n + 1) + ' de «' + x.titulo + '»' : 'Supuesto entero, con ' + x.datos.preguntas.length + ' preguntas') + '  ·  ' + deHace(x.t))),
                h('span.botones', (suyo || !esP) && boton('Recuperar', () => esP ? pregunta(x) : supuesto(x), { clase: 'enlace' }), otro && boton('Traer a este', () => pregunta(x, true), { clase: 'enlace', title: 'La pone en el supuesto que tienes abierto' })));
        };
        vaciar(sitio, l.length ? h('div.lista.resultados', l.map(fila)) : h('p.vacio', 'La papelera está vacía.')); bVaciar.hidden = !l.length;
    }
    const bVaciar = boton('Vaciar', async () => { if (await confirmar('Vaciar la papelera', 'Lo que hay dentro (' + l.length + ') ya no se podrá recuperar.', 'Vaciar', true)) { for (const x of l) await almacen.quitar('papelera', x.id); leer(); } }, { clase: 'rojo' });
    const v = ventana({ titulo: 'Papelera', ancho: 'ancha', cuerpo: [h('p.menudo', 'Lo que se borra en este navegador se queda aquí ' + DIAS + ' días.'), sitio], botones: [bVaciar, { texto: 'Cerrar', valor: null, clase: 'principal' }] });
    try { await leer(); } catch (e) { vaciar(sitio, h('p.error', e.message)); }
}
