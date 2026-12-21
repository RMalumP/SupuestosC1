/* Lista lateral con sus botones, y el reparto lista / ficha (en el móvil se ve una de las dos) */
import { h, boton } from './ui.js';

export function lista({ filas, elegida, alElegir, vacio, etiqueta }) {
    const el = h('div.lista', { role: 'listbox', 'aria-label': etiqueta, tabindex: '0' }, filas.length ? filas.map((f, i) => h('div.fila-lista', {
        role: 'option', 'aria-selected': String(i === elegida), clase: (i === elegida ? 'elegida ' : '') + (f.clase || ''), onclick: () => alElegir(i)
    }, f.hijos)) : h('p.vacio', vacio));
    el.addEventListener('keydown', e => {
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey) { const j = elegida + (e.key === 'ArrowDown' ? 1 : -1); e.preventDefault(); if (j >= 0 && j < filas.length) alElegir(j, true); }
        if (e.key === 'Enter' && filas.length) { e.preventDefault(); alElegir(elegida); }
    });
    return el;
}
export const botones = (...bs) => h('div.botones', bs.map(([texto, al, clase, apagado, titulo]) => boton(texto, al, { clase: clase || '', disabled: !!apagado, title: titulo || null })));

/* vista: «lista» o «ficha»; solo se nota en pantallas estrechas */
export function dos(izquierda, derecha, vista, volver) {
    const el = h('div.dos', { dataset: { vista: vista || 'ficha' } }, h('aside.izquierda', izquierda), h('div.derecha', boton('‹ ' + volver, () => { el.dataset.vista = 'lista'; el.dispatchEvent(new CustomEvent('vista', { detail: 'lista' })); }, { clase: 'volver' }), derecha));
    return el;
}
