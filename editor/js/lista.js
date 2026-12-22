/* Listas laterales y sus botones */
import { h, boton } from './ui.js';

export function lista({ filas, elegida, alElegir, vacio, etiqueta }) {
    const el = h('div.lista', { role: 'listbox', 'aria-label': etiqueta, tabindex: '0' }, filas.length ? filas.map((f, i) => filaDe({ elegida: i === elegida, clase: f.clase, al: () => alElegir(i), hijos: f.hijos })) : h('p.vacio', vacio));
    el.addEventListener('keydown', e => {
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey) { const j = elegida + (e.key === 'ArrowDown' ? 1 : -1); e.preventDefault(); if (j >= 0 && j < filas.length) alElegir(j, true); }
        if (e.key === 'Enter' && filas.length) { e.preventDefault(); alElegir(elegida); }
    });
    return el;
}
export const filaDe = ({ elegida, clase, al, hijos }) => h('div.fila-lista', { role: 'option', 'aria-selected': String(!!elegida), clase: (elegida ? 'elegida ' : '') + (clase || ''), onclick: al }, hijos);
export const botones = (...bs) => h('div.botones', bs.map(([texto, al, clase, apagado, titulo]) => boton(texto, al, { clase: clase || '', disabled: !!apagado, title: titulo || null })));
