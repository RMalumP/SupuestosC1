/* CÓMO SE VE EL EDITOR EN ESTE NAVEGADOR · tema, tamaño de letra, espacio y «solo la pregunta» */
import { h, ventana, casilla, opciones, prefs } from './ui.js';

const TAMANOS = [[90, 'Pequeña'], [100, 'Normal'], [115, 'Grande'], [130, 'Muy grande']];
export const temaOscuro = () => document.documentElement.dataset.tema === 'oscuro';
export function aplicar() {
    const t = +prefs.leer('letra', 100); document.documentElement.style.fontSize = t === 100 ? '' : t + '%'; document.documentElement.classList.toggle('compacto', prefs.leer('compacto', false));
}
/* poner: cambia el tema (vive en principal.js, con lo que se pone nada más cargar) */
export function ventanaAspecto(ponerTema) {
    ventana({ titulo: 'Letra y espacio', cuerpo: [h('h3', 'Tamaño de la letra'), opciones('letra', TAMANOS, +prefs.leer('letra', 100), x => { prefs.poner('letra', +x); aplicar(); }), h('h3', 'Lo demás'),
        casilla('Menos espacio entre líneas: caben más cosas', prefs.leer('compacto', false), x => { prefs.poner('compacto', x); aplicar(); }), casilla('Tema oscuro', temaOscuro(), x => ponerTema(x ? 'oscuro' : 'claro')), h('p.menudo', 'Se queda así en este navegador. La web no cambia.')], botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });
}
/* Abierto desde la web para arreglar una pregunta (principal.js) */
export const rapido = () => document.body.classList.contains('rapido');
/* Solo la ficha, sin lista ni vista al lado. No se recuerda al cerrar */
let solo = false; export const concentrado = () => solo;
export function concentrar(si) { solo = si; document.documentElement.classList.toggle('concentrado', si); }
