/* CITAS QUE NO DICEN DE QUÉ LEY SON · «art. 13)», «artículo 205.1.a)»
   Python dice de cuál puede ser cada una (herr.citas_por_enlazar) y aquí se elige. Al enlazarla el texto no cambia: la ley va
   en una marca alrededor de la cita, y se puede deshacer. */
import { h, boton, ventana, vaciar, entrada, estado } from './ui.js';
import * as py from './py.js';
import { operar } from './documento.js';

export const enlazar = cuales => operar('enlazar_citas', { cuales: cuales.map(([c, boe]) => [c.n, c.en, boe]) });

/* Todas las que se proponen, por leyes, para quitar las que no sean → true si se ha enlazado alguna */
export function enlazarJuntas(citas, irAPregunta) {
    const quitadas = new Set(), leyes = new Map(); citas.forEach(c => { const [boe, sigla] = c.leyes[0]; if (!leyes.has(boe)) leyes.set(boe, { sigla, l: [] }); leyes.get(boe).l.push(c); });
    const quedan = () => citas.filter(c => !quitadas.has(c)), sitio = h('div.estilo.citas');
    const bEnlazar = boton('', async () => { if (await enlazar(quedan().map(c => [c, c.leyes[0][0]]))) v.cerrar(true); }, { clase: 'principal' });
    const pie = () => { const n = quedan().length; bEnlazar.textContent = !n ? 'Nada marcado' : n === 1 ? 'Enlazar la marcada' : 'Enlazar las ' + n; bEnlazar.disabled = !n; };
    const poner = (l, si) => { l.forEach(c => { if (si) quitadas.delete(c); else quitadas.add(c); }); pintar(); };
    function pintar() {
        vaciar(sitio, [...leyes.values()].sort((a, b) => b.l.length - a.l.length).map(({ sigla, l }) => {
            const todas = l.every(c => !quitadas.has(c));
            return h('section', h('div.cab-parte', h('h3', sigla + ' (' + l.length + ')'), l.length > 1 && boton(todas ? 'Quitar todas' : 'Marcar todas', () => poner(l, !todas), { clase: 'enlace' })),
                h('div.lista.resultados', l.map(c => h('div.fila-lista', h('input', { type: 'checkbox', checked: !quitadas.has(c), 'aria-label': 'Enlazar «' + c.entorno[1] + '», pregunta ' + (c.n + 1), onchange: e => { if (e.target.checked) quitadas.delete(c); else quitadas.add(c); pie(); } }),
                    h('span.dos-renglones.entero', h('small', 'Pregunta ' + (c.n + 1)), h('span', c.entorno[0], h('span.cita-enlazada', { title: 'Irá al artículo de ' + sigla }, c.entorno[1]), c.entorno[2])), boton('Ir', () => { v.cerrar(null); irAPregunta(c.n); }, { clase: 'enlace' })))));
        })); pie();
    }
    const v = ventana({ titulo: 'Citas que se pueden enlazar', ancho: 'ancha', cuerpo: [h('p.menudo', 'No dicen de qué ley son, y el editor lo saca de la única que nombra su motivación o su pregunta. Quita las que no sean de esa. El texto se queda igual.'), sitio], botones: [{ texto: 'Cancelar', valor: null }, bEnlazar] });
    pintar(); return v.cerrada.then(x => x === true);
}

/* De cualquiera de las que hay en Normas. Si no está, se añade allí */
export async function otraLey(cita, aNormas) {
    let normas; try { normas = await py.llamar('normas_leer'); } catch (e) { return estado(e.message, 'mal'); } let t = '';
    const sitio = h('div.lista.resultados'), pintar = () => {
        const l = normas.filter(n => (n.siglas.join(' ') + ' ' + n.nota).toLowerCase().includes(t.trim().toLowerCase()));
        vaciar(sitio, l.length ? l.map(n => h('button.fila-lista', { type: 'button', onclick: async () => { if (await enlazar([[cita, n.boe]])) v.cerrar(true); } }, h('strong', n.siglas[0]), h('span.crece', n.siglas.slice(1).join(', ')))) : h('p.vacio', 'Ninguna coincide.'));
    };
    const v = ventana({ titulo: '¿De qué ley es «' + cita.entorno[1] + '»?', cuerpo: [entrada('', x => { t = x; pintar(); }, { type: 'search', placeholder: 'Buscar por sus siglas o su nombre…', 'aria-label': 'Buscar la ley', autofocus: true, onkeydown: e => { const b = sitio.querySelector('button'); if (e.key === 'Enter' && t.trim() && b) { e.preventDefault(); b.click(); } } }), sitio], botones: [{ texto: 'No está: añadirla a Normas', al: w => { w.cerrar(null); aNormas(); } }, { texto: 'Cancelar', valor: null }] }); pintar();
}

/* Los botones de una cita en la ficha de su pregunta. La que ya dice su ley, o lleva letra especial por medio, no se marca: su ley, a Normas */
export const botonesDe = (cita, alElegirOtra, aNormas) => cita.grupo === 'ue' ? null : cita.grupo === 'fuera' || cita.hasta === null ? boton('Añadir su ley a Normas', aNormas, { clase: 'enlace' })
    : h('span.de-que-ley', cita.leyes.length ? 'Es de:' : null, cita.leyes.map(([boe, sigla]) => boton(sigla, () => enlazar([[cita, boe]]), { clase: 'filtro-chip', title: 'Enlazarla a ese artículo. El texto no cambia' })), boton(cita.leyes.length ? 'Otra…' : 'Decir de qué ley es…', alElegirOtra, { clase: 'enlace' }));
