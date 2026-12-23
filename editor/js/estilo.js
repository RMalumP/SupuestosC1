/* REPASO DE ESTILO · lo que encuentra Py/estilo.py, con lo de antes y lo de después. Lo marcado se corrige de una vez, y se puede deshacer */
import { h, ventana, vaciar, boton, casilla, avisar, estado } from './ui.js';
import * as py from './py.js';
import { terminar } from './texto.js';
import { doc, operar } from './documento.js';

export async function repasoDeEstilo(irASitio) {
    await terminar(); let r, quitados = new Set(); const mirar = async () => { r = await py.llamar('repaso_estilo', { datos: doc.datos }); }; try { await mirar(); } catch (e) { return avisar('Repaso de estilo', e.message); }
    /* pasar un título a minúsculas puede llevarse un nombre propio: solo si se marca */
    const sitio = h('div.estilo'), clave = x => x.regla + JSON.stringify(x.ruta), solas = () => r.hallazgos.filter(x => x.despues !== null), marcadas = () => solas().filter(x => !quitados.has(clave(x)));
    solas().filter(x => x.regla === 'mayusculas').forEach(x => quitados.add(clave(x)));
    const bCorregir = boton('', async () => {
        const l = marcadas(), ok = await operar('corregir_estilo', { solo: l.map(x => [x.ruta, x.regla]) }, t => estado(t, 'mal')); if (!ok) return; await mirar(); quitados = new Set(solas().map(clave)); pintar();
    }, { clase: 'principal' });
    const pie = () => { const n = marcadas().length; bCorregir.textContent = n ? 'Corregir ' + (n === 1 ? 'lo marcado' : 'los ' + n + ' marcados') : 'Nada marcado'; bCorregir.disabled = !n; };
    const ir = x => { v.cerrar(null); irASitio(x.ruta); };
    /* Solo lo que cambia va resaltado */
    function cambio(a, b) {
        let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
        const parte = (t, que) => [t.slice(0, i), t.length - j > i && h(que, t.slice(i, t.length - j).replace(/ (?= )|^ | $/g, '\u00a0')), t.slice(t.length - j)]; return [h('span', parte(a, 'del')), h('span', parte(b, 'ins'))];
    }
    function pintar() {
        const reglas = r.reglas.map(([k, t, sola]) => [k, t, sola, r.hallazgos.filter(x => x.regla === k)]).filter(x => x[3].length);
        vaciar(sitio, !reglas.length && h('p.bien', '✔ Nada que corregir.'), reglas.map(([, t, sola, l]) => {
            const poner = si => { l.forEach(x => { if (si) quitados.delete(clave(x)); else quitados.add(clave(x)); }); pintar(); }, todas = l.every(x => !quitados.has(clave(x)));
            return h('section', h('div.cab-parte', h('h3', t + ' (' + l.length + ')'), sola ? l.length > 1 && boton(todas ? 'Quitar todos' : 'Marcar todos', () => poner(!todas), { clase: 'enlace' }) : h('span.menudo', 'Se arregla a mano')),
                l[0].regla === 'mayusculas' && h('p.menudo', 'Marca los que quieras pasar a letra normal. Mira antes que los nombres propios lleven su mayúscula.'),
                h('div.lista.resultados', l.map(x => h('div.fila-lista', sola && h('input', { type: 'checkbox', checked: !quitados.has(clave(x)), 'aria-label': 'Corregir ' + x.donde, onchange: e => { if (e.target.checked) quitados.delete(clave(x)); else quitados.add(clave(x)); pie(); } }),
                    h('span.dos-renglones.entero', h('small', x.donde), sola ? cambio(x.antes, x.despues) : h('span', x.antes)), boton('Ir', () => ir(x), { clase: 'enlace' })))));
        })); pie();
    }
    const v = ventana({ titulo: 'Repaso de estilo', ancho: 'ancha', cuerpo: [h('p.menudo', 'Comillas, espacios, tildes, puntos finales y títulos en mayúsculas de todo el supuesto. Desmarca lo que esté bien como está.'), sitio], botones: [{ texto: 'Cerrar', valor: null }, bCorregir] }); pintar();
}
