/* ARRASTRAR PARA CAMBIAR EL ORDEN · con el ratón o con el dedo, desde el asa de cada fila
   caja: lo que contiene las filas; fila y asa: selectores; soltar(desde, junto, despues) con las posiciones
   de las filas (junto = al lado de cuál cae; despues = detrás de ella). */
import { h } from './ui.js';

const conScroll = el => { for (let x = el; x && x !== document.body; x = x.parentElement) if (x.scrollHeight > x.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(x).overflowY)) return x; return document.scrollingElement; };
export function arrastrable(caja, { fila, asa, soltar }) {
    caja.addEventListener('pointerdown', e => {
        const a = e.target.closest(asa); if (!a || !caja.contains(a) || (e.button && e.pointerType === 'mouse')) return;
        const el = a.closest(fila), filas = () => [...caja.querySelectorAll(fila)], x0 = e.clientX, y0 = e.clientY, linea = h('div.donde-cae', { 'aria-hidden': 'true' }), rueda = conScroll(el);
        let activo = false, destino = null, y = y0, cuadro = 0;
        const mirar = () => {
            const l = filas(); let j = l.findIndex(f => { const r = f.getBoundingClientRect(); return y < r.top + r.height / 2; }), despues = false; if (j < 0) { j = l.length - 1; despues = true; }
            /* entre dos filas con un rótulo en medio: cae en el grupo sobre el que está el dedo */
            if (!despues && j > 0) { const antes = l[j - 1].getBoundingClientRect(), hueco = l[j].getBoundingClientRect().top - antes.bottom; if (hueco > 12 && y < antes.bottom + hueco / 2) { j--; despues = true; } }
            destino = { junto: j, despues }; const r = l[j].getBoundingClientRect(); linea.style.left = r.left + 'px'; linea.style.width = r.width + 'px'; linea.style.top = (despues ? r.bottom : r.top) - 1 + 'px';
        };
        const rodar = () => {
            const r = rueda === document.scrollingElement ? { top: 0, bottom: innerHeight } : rueda.getBoundingClientRect(), v = y < r.top + 36 ? -9 : y > r.bottom - 36 ? 9 : 0;
            if (v) { rueda.scrollTop += v; mirar(); } cuadro = requestAnimationFrame(rodar);
        };
        const mover = ev => {
            y = ev.clientY; if (!activo && Math.hypot(ev.clientX - x0, y - y0) < 6) return;
            if (!activo) { activo = true; el.classList.add('arrastrada'); document.documentElement.classList.add('arrastrando'); document.body.append(linea); cuadro = requestAnimationFrame(rodar); }
            ev.preventDefault(); mirar();
        };
        const fin = ev => {
            removeEventListener('pointermove', mover); removeEventListener('pointerup', fin); removeEventListener('pointercancel', fin); removeEventListener('keydown', tecla, true); cancelAnimationFrame(cuadro);
            if (!activo) return; linea.remove(); el.classList.remove('arrastrada'); document.documentElement.classList.remove('arrastrando');
            const callar = c => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', callar, { capture: true, once: true }); setTimeout(() => removeEventListener('click', callar, true), 60);
            const desde = filas().indexOf(el); if (ev.type === 'pointerup' && destino && destino.junto !== desde) soltar(desde, destino.junto, destino.despues);
        };
        const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); destino = null; fin(ev); } };
        addEventListener('pointermove', mover, { passive: false }); addEventListener('pointerup', fin); addEventListener('pointercancel', fin); addEventListener('keydown', tecla, true);
    });
}
/* Puesto final, contando ya sin la fila que se mueve (lo que piden las operaciones «…_llevar» de Python) */
export const puesto = (desde, junto, despues) => { const p = junto + (despues ? 1 : 0); return desde < p ? p - 1 : p; };
