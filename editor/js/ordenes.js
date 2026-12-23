/* BUSCAR UNA ORDEN (Ctrl+K) · todo lo del menú, con lo de sus grupos, y las ventanas de toda la web: se escribe y se elige */
import { h, ventana, vaciar, entrada } from './ui.js';
import { filaDe } from './lista.js';

const plano = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* filas: como las de menu() (ui.js), y además «que», una explicación que también se busca */
export function buscarOrden(filas) {
    const todas = filas.flatMap(f => f && f.grupo ? f.filas.map(x => x && Object.assign({ en: f.grupo }, x)) : [f]).filter(f => f && f.texto && !f.apagado), sitio = h('div.lista.ordenes', { role: 'listbox', id: 'ordenes', 'aria-label': 'Órdenes' }); let l = [], i = 0;
    const hacer = f => { v.cerrar(null); f.al(); }, mover = n => { if (l.length) { i = (n + l.length) % l.length; pintar(); } };
    const e = entrada('', () => { i = 0; pintar(); }, { placeholder: 'Escribe lo que quieres hacer', autofocus: true, role: 'combobox', 'aria-label': 'Buscar una orden', 'aria-expanded': 'true', 'aria-autocomplete': 'list', 'aria-controls': 'ordenes', onkeydown: x => {
        if (x.key === 'ArrowDown' || x.key === 'ArrowUp') { x.preventDefault(); mover(i + (x.key === 'ArrowDown' ? 1 : -1)); } if (x.key === 'Enter') { x.preventDefault(); if (l[i]) hacer(l[i]); }
    } });
    function pintar() {
        const t = plano(e.value).split(/\s+/).filter(Boolean), esta = donde => t.every(p => plano(donde).includes(p)), porNombre = todas.filter(f => esta(f.texto));
        l = porNombre.concat(todas.filter(f => !porNombre.includes(f) && esta([f.texto, f.en, f.que].join(' '))));
        vaciar(sitio, l.length ? l.map((f, k) => { const x = filaDe({ elegida: k === i, al: () => hacer(f), clase: f.clase, hijos: [h('span.dos-renglones', h('span', f.texto), f.que && h('small', f.que)), (f.en || f.marcada) && h('span.menudo', f.marcada ? 'Puesto' : f.en), f.tecla && h('kbd', f.tecla)] }); x.id = 'orden-' + k; return x; }) : h('p.vacio', 'Ninguna orden se llama así.'));
        if (l.length) { e.setAttribute('aria-activedescendant', 'orden-' + i); sitio.children[i].scrollIntoView({ block: 'nearest' }); } else e.removeAttribute('aria-activedescendant');
    }
    const v = ventana({ titulo: 'Buscar una orden', clase: 'de-ordenes', cuerpo: [e, sitio] }); pintar();
}
