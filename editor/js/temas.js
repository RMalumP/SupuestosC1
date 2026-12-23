/* TEMAS DE LAS PREGUNTAS · poner el tema del programa a muchas preguntas de una vez, en todos los supuestos,
   ver cuántas faltan y, cuando estén, enseñar en la web «Cómo vas por temas» y «Simulacro a medida».
   La lista de temas y el interruptor están en datos/temas-datos.js (Py/temas_datos.py). */
import { h, ventana, vaciar, boton, entrada, desplegable, avisar, estado, confirmar, ocupado, resumen } from './ui.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { terminar } from './texto.js';
import { doc, def, operar, avisar as avisarDoc } from './documento.js';

const TANDA = 60, llano = t => String(t || '').replace(/<[^<>]*>/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* «Tema 4», y «General 4» si es de la parte general: cada parte del programa empieza en el 1 */
export const numeroDeTema = id => (id[0] === 'G' ? 'General ' : 'Tema ') + id.slice(1);
/* Para un desplegable: [[id, «Tema 4 · Cotización»]] */
export const opcionesDeTema = () => (def.temas || []).map(t => [t.id, numeroDeTema(t.id) + ' · ' + t.nombre]);

export async function temasDePreguntas() {
    if (doc.datos) await terminar(); let t; const abierto = () => doc.ruta && doc.datos ? { ruta: doc.ruta, datos: doc.datos } : null;
    try { t = await ocupado('Leyendo todos los supuestos…', () => py.llamar('temas_todos', { abierto: abierto() })); } catch (e) { return avisar('Temas de las preguntas', e.message); }
    let l = t.preguntas, q = '', de = doc.ruta || null, ver = null, elegido = '', tope = TANDA, ocupada = false; const marcadas = new Set(), clave = x => x.ruta + ':' + x.n;
    const sitio = h('div.lista.resultados.banco', { 'aria-label': 'Preguntas' }), cuenta = h('p.temas-cuenta', { role: 'status' }), pista = h('span.g-pista'), chips = h('div.filtros', { role: 'group', 'aria-label': 'Ver solo' }), web = h('div.grupo.temas-web'), mal = h('p.error', { role: 'alert', hidden: true });
    const suyas = () => { const ps = llano(q).split(/\s+/).filter(Boolean); return l.filter(x => (!de || x.ruta === de) && (ver === null || (ver === 'sin' ? !x.tema : x.tema === ver)) && ps.every(p => llano(x.texto + ' ' + x.ley).includes(p))); };
    const chip = (texto, si, al) => boton(texto, () => { al(); tope = TANDA; pintar(); }, { clase: 'filtro-chip', 'aria-pressed': String(si) });

    function contar() {
        const con = l.filter(x => x.tema).length, n = marcadas.size, barra = h('span.g-barra'); barra.style.width = 100 * con / Math.max(1, l.length) + '%';
        cuenta.textContent = con === l.length ? 'Las ' + l.length + ' preguntas tienen tema. ✔' : con + ' de ' + l.length + ' preguntas tienen tema.'; vaciar(pista, barra);
        bPoner.disabled = ocupada || !n || !elegido; bQuitar.disabled = ocupada || ![...marcadas].some(k => (l.find(x => clave(x) === k) || {}).tema); bPoner.textContent = n ? 'Poner a ' + n : 'Poner'; mal.hidden = true;
        const v = suyas(), todas = v.length > 0 && v.every(x => marcadas.has(clave(x)));
        vaciar(chips, chip('Todas', ver === null, () => { ver = null; }), chip('Sin tema (' + l.filter(x => !x.tema && (!de || x.ruta === de)).length + ')', ver === 'sin', () => { ver = 'sin'; }),
            ver !== null && ver !== 'sin' && chip(numeroDeTema(ver), true, () => { ver = null; }),
            v.length > 0 && boton(todas ? 'Desmarcar estas' : 'Marcar estas ' + v.length, () => { v.forEach(x => todas ? marcadas.delete(clave(x)) : marcadas.add(clave(x))); pintar(); }, { clase: 'enlace' }), n > 0 && !todas && boton('Desmarcar todo', () => { marcadas.clear(); pintar(); }, { clase: 'enlace' }));
    }
    function fila(x) {
        const m = h('input', { type: 'checkbox', checked: marcadas.has(clave(x)), 'aria-label': 'Marcar: ' + resumen(x.texto, 80), onchange: e => { if (e.target.checked) marcadas.add(clave(x)); else marcadas.delete(clave(x)); contar(); } });
        return h('div.fila-lista', { onclick: e => { if (!e.target.closest('button, input')) m.click(); } }, m, h('span.dos-renglones', h('span', resumen(x.texto, 260)), h('small', x.titulo + '  ·  pregunta ' + (x.n + 1) + (x.nivel ? '  ·  nivel ' + x.nivel : '') + (x.ley ? '  ·  ' + resumen(x.ley, 90) : ''))), x.tema ? boton(numeroDeTema(x.tema), () => { ver = x.tema; tope = TANDA; pintar(); }, { clase: 'chip', title: 'Ver solo las de «' + (t.temas.find(y => y.id === x.tema) || { nombre: x.tema }).nombre + '»' }) : h('span.chip.pendiente', 'sin tema'));
    }
    /* A las que no tienen tema, el propuesto por Python si está claro */
    function conPropuesta(x, f) {
        const o = !x.tema && x.propuesto && opcionesDeTema().find(y => y[0] === x.propuesto.tema);
        if (o) f.querySelector('.chip').replaceWith(boton('Poner ' + o[1], async () => { const antes = [...marcadas].filter(k => k !== clave(x)); marcadas.clear(); marcadas.add(clave(x)); await poner(x.propuesto.tema); const hecho = !marcadas.size; antes.forEach(k => marcadas.add(k)); if (hecho) pintar(); }, { clase: 'enlace propuesto', title: 'Propuesto: ' + x.propuesto.por, disabled: ocupada })); return f;
    }
    function pintar() {
        contar(); const v = suyas(), y = sitio.scrollTop;
        vaciar(sitio, v.length ? v.slice(0, tope).map(x => conPropuesta(x, fila(x))) : h('p.vacio', ver === 'sin' ? 'Aquí ya tienen tema todas. ✔' : 'Ninguna coincide.'), v.length > tope && boton('Ver más (' + (v.length - tope) + ')', () => { tope += TANDA * 2; pintar(); }, { clase: 'ver-mas' })); sitio.scrollTop = y;
    }
    /* Las del supuesto abierto se cambian en el editor (se pueden deshacer); las demás, en su archivo */
    async function poner(tema) {
        const suya = new Map(); marcadas.forEach(k => { const i = k.lastIndexOf(':'), r = k.slice(0, i); if (!suya.has(r)) suya.set(r, []); suya.get(r).push(+k.slice(i + 1)); });
        const aqui = suya.get(doc.ruta), n = marcadas.size; suya.delete(doc.ruta); ocupada = true; contar();
        try {
            if (suya.size) await proyecto.recoger((await py.llamar('temas_poner', { cuales: Object.fromEntries(suya), tema })).cambios);
            if (aqui && !await operar('preguntas_cambiar', { indices: aqui, tema }, m => { throw new Error(m); })) throw new Error('No se ha podido cambiar el supuesto abierto.');
            l = (await py.llamar('temas_todos', { abierto: abierto() })).preguntas; marcadas.clear(); ocupada = false; pintar(); avisarDoc('estado');
            estado((tema ? numeroDeTema(tema) + ' puesto a ' : 'Sin tema: ') + n + (n === 1 ? ' pregunta. ' : ' preguntas. ') + proyecto.comoSale());
        } catch (e) { ocupada = false; contar(); mal.textContent = e.message; mal.hidden = false; }
    }
    function pintarWeb() {
        const sabe = proyecto.p.sabe.includes('temas'), faltan = () => l.filter(x => !x.tema).length;
        vaciar(web, h('b', t.activo ? 'En la web se ven «Cómo vas por temas» y «Simulacro a medida».' : '«Cómo vas por temas» y «Simulacro a medida» están hechos, pero en la web no los ve nadie todavía.'),
            h('div.fila', h('a.enlace', { href: '../mi-estudio.html?temas=ver#temas', target: '_blank', rel: 'noopener', title: 'Solo en este navegador. Cuenta con lo que ya está publicado' }, 'Ver cómo quedan'),
                sabe && boton(t.activo ? 'Dejar de enseñarlos' : 'Enseñarlos a todos', async () => {
                    if (!t.activo && faltan() && !await confirmar('Enseñar los temas', 'Todavía hay ' + faltan() + ' preguntas sin tema: no saldrán en los simulacros a medida ni contarán en «Cómo vas por temas».', 'Enseñarlos igual')) return;
                    try { await proyecto.recoger((await py.llamar('temas_activar', { activo: !t.activo })).cambios); t.activo = !t.activo; pintarWeb(); avisarDoc('estado'); estado((t.activo ? 'Los temas se verán en la web. ' : 'Los temas dejarán de verse en la web. ') + proyecto.comoSale()); } catch (e) { avisar('Temas de las preguntas', e.message); }
                })),
            sabe && h('label.fila', h('span', 'El simulacro a medida lleva'), desplegable([['especifica', 'solo la parte específica'], ['general', 'solo la parte general'], ['todas', 'las dos partes']], t.simulacro, async v => {
                try { await proyecto.recoger((await py.llamar('temas_simulacro', { parte: v })).cambios); t.simulacro = v; avisarDoc('estado'); estado('Simulacro a medida cambiado. ' + proyecto.comoSale()); } catch (e) { avisar('Temas de las preguntas', e.message); }
                pintarWeb();
            }, { clase: 'medio' })),
            !sabe && h('p.menudo', 'Para enseñarlos desde aquí hay que poner al día el servidor del editor (servidor/LEEME-EDITOR.md).'));
    }
    const titulos = [...new Map(l.map(x => [x.ruta, x.titulo]))];
    const bPoner = boton('Poner', () => poner(elegido), { clase: 'principal' }), bQuitar = boton('Quitar el tema', () => poner(''));
    ventana({ titulo: 'Temas de las preguntas', ancho: 'ancha', clase: 'temas', cuerpo: [cuenta, pista,
        h('div.fila', entrada('', v => { q = v; tope = TANDA; pintar(); }, { type: 'search', clase: 'crece', placeholder: 'Buscar en la pregunta o en la motivación…', 'aria-label': 'Buscar en las preguntas' }), desplegable([[null, 'Todos los supuestos']].concat(titulos.map(([r, x]) => [r, resumen(x, 70)])), de, v => { de = v; tope = TANDA; pintar(); }, { clase: 'medio', 'aria-label': 'De qué supuesto' })),
        chips, sitio, h('div.fila.temas-poner', desplegable([['', 'Elige un tema…']].concat(opcionesDeTema()), '', v => { elegido = v; contar(); }, { clase: 'crece', 'aria-label': 'Tema para las marcadas' }), bPoner, bQuitar), mal, web], botones: [{ texto: 'Cerrar', valor: null }] });
    pintarWeb(); pintar();
}
