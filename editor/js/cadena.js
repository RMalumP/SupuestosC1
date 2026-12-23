/* PENDIENTES EN CADENA · al ir a algo desde «Pendiente» o «Ha cambiado una ley», una barra dice por dónde se va y lleva
   al siguiente sin volver a la lista. Lo que se puede dar por hecho («Revisada, sigue bien») se da ahí mismo. */
import { h, boton, vaciar } from './ui.js';

let lista = [], k = 0, ir = null;      // lista: [{ruta, sitio, texto, accion: {texto, hecho, al}}]
const barra = () => document.getElementById('cadena');
export function cerrar() { lista = []; pintar(); }
export function pintar() {
    const el = barra(); if (!el) return; const x = lista[k]; el.hidden = !x; el.classList.toggle('con-accion', !!(x && x.accion)); if (!x) return vaciar(el);
    const uno = lista.length === 1, a_ = x.accion, hacer = a_ && boton(a_.hecha ? a_.hecho : a_.texto, async () => { hacer.disabled = true; a_.hecha = await a_.al() !== false; pintar(); }, { disabled: !!a_.hecha });
    vaciar(el, h('span.crece', !uno && h('b', (k + 1) + ' de ' + lista.length), (uno ? '' : '  ·  ') + x.texto), hacer, !uno && boton('‹', () => a(k - 1), { disabled: k === 0, 'aria-label': 'El anterior de la lista' }),
        k + 1 < lista.length ? boton('Siguiente ›', () => a(k + 1), { clase: 'principal' }) : boton('Terminar', cerrar, { clase: 'principal' }), boton('✕', cerrar, { clase: 'b-icono', 'aria-label': 'Dejar la lista' }));
}
async function a(n) { const x = lista[n], antes = k; if (!x) return; k = n; if (await ir(x.ruta, x.sitio) === false) k = antes; pintar(); }
/* Empieza por el elegido. irA(ruta, sitio) → false si no se ha podido ir */
export function empezar(todos, n, irA) { lista = todos.length > 1 || todos[n].accion ? todos : []; ir = irA; k = n; if (lista.length) return a(n); pintar(); return irA(todos[n].ruta, todos[n].sitio); }
