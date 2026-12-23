/* NOVEDADES LEGISLATIVAS · lo que sale en novedades.html. Lo busca en el BOE un trabajo de GitHub (Py/novedades_boe.py), cada día
   y al publicar «Normas»; aquí se añade una norma con su dirección, se comenta o se oculta, y se dice
   de qué leyes solo interesa lo que citan las preguntas (Py/novedades_datos.py). */
import { h, ventana, vaciar, boton, campo, casilla, desplegable, entrada, confirmar, estado, resumen } from './ui.js';
import { lista } from './lista.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { avisar as avisarDoc } from './documento.js';
import { enFecha } from './boe.js';

export async function novedades() {
    const izq = h('div'), der = h('div.nov-ficha'), mal = h('p.error', { role: 'alert', hidden: true }), mirado = h('span'), leyes = h('div.nov-leyes'), rotulo = h('summary'); let d, elegida = null, epoca = '';      // '' las recientes; '2025', las de ese año
    const partes = desplegable([['especifica', 'Solo la parte específica'], ['general', 'Solo la parte general'], ['todas', 'Las dos partes']], 'especifica', v => salen(v), { 'aria-label': 'Leyes que salen, aquí y en la web' });
    const que = h('select', { 'aria-label': 'De cuándo', onchange: () => { epoca = que.value; elegida = null; pintar(); } }), deEpoca = x => !x.fecha || x.fecha >= d.recientes ? '' : x.fecha.slice(0, 4), enLista = () => d.lista.filter(x => deEpoca(x) === epoca);
    const referencia = entrada('', () => {}, { clase: 'crece codigo', placeholder: 'Pega una dirección de boe.es o un código BOE-A-…', 'aria-label': 'Dirección o código del BOE', spellcheck: 'false' });
    const v = ventana({ titulo: 'Novedades legislativas', ancho: 'grande', clase: 'novedades', botones: [{ texto: 'Cerrar', valor: null }], cuerpo: [
        h('div.fila', referencia, boton('Añadir', () => anadir(), { clase: 'principal' })), mal, h('div.normas-partes', h('div.normas-lista', h('label.nov-partes', h('span', 'Leyes que salen'), partes), que, izq), der),
        h('details.nov-menos', rotulo, h('p.menudo', 'De las leyes marcadas solo se avisa si cambia un artículo que citan las preguntas.'), leyes),
        h('p.menudo', mirado, ' ', h('a', { href: '../novedades.html', target: '_blank', rel: 'noopener' }, 'Ver la página'))] });
    async function salen(partes) { mal.hidden = true; try { const r = await py.llamar('novedades_de_partes', { partes }); await proyecto.recoger(r.cambios); d = r; if (!d.lista.some(y => y.codigo === elegida)) elegida = null; pintar(); avisarDoc('estado'); estado('Aquí y en la web, ' + { especifica: 'solo las leyes de la parte específica', general: 'solo las leyes de la parte general', todas: 'las leyes de las dos partes' }[partes] + '. ' + proyecto.comoSale()); } catch (e) { pintar(); fallar(e); } }
    const fallar = e => { mal.textContent = e.message; mal.hidden = false; };
    const resumenDe = x => x.cambia.map(c => c.sigla + (c.nueva ? ' (nueva)' : c.arts.length ? ' (' + c.arts.length + ')' : '')).join(', ');
    async function cambiar(args, texto) {
        mal.hidden = true;
        try { const r = await py.llamar('novedad_cambiar', args); await proyecto.recoger(r.cambios); d = r; const x = d.lista.find(y => y.codigo === r.codigo); elegida = x ? r.codigo : null; if (x) epoca = deEpoca(x); pintar(); avisarDoc('estado'); estado(texto + ' ' + proyecto.comoSale()); return true; } catch (e) { fallar(e); return false; }
    }
    async function deLey(x, solo) {
        mal.hidden = true;
        try { const r = await py.llamar('novedades_de_ley', { norma: x.boe, solo }); await proyecto.recoger(r.cambios); d = r; if (!d.lista.some(y => y.codigo === elegida)) elegida = null; pintar(); avisarDoc('estado'); estado((solo ? 'De ' + x.sigla + ', solo lo que citan las preguntas.' : 'De ' + x.sigla + ', todo.') + ' ' + proyecto.comoSale()); } catch (e) { pintarLeyes(); fallar(e); }
    }
    async function anadir() { if (await cambiar({ codigo: referencia.value, puesta: true }, 'Novedad añadida.')) referencia.value = ''; }
    function pintar() {
        const arriba = izq.firstChild ? izq.firstChild.scrollTop : 0;
        partes.value = d.partes; const l = enLista(), epocas = [...new Set(d.lista.map(deEpoca))].filter(Boolean).sort().reverse(); vaciar(que, h('option', { value: '' }, 'Desde ' + enFecha(d.recientes).replace(/^\S+ de /, '')), epocas.map(a => h('option', { value: a }, a === d.recientes.slice(0, 4) ? 'Antes, en ' + a : a))); que.value = epoca; que.hidden = !epocas.length;
        vaciar(izq, lista({ etiqueta: 'Novedades', elegida: l.findIndex(x => x.codigo === elegida), vacio: 'Todavía no hay ninguna.', alElegir: (i, teclas) => { elegida = l[i].codigo; mal.hidden = true; pintar(); if (teclas) izq.firstChild.focus(); else if (matchMedia('(max-width: 859px)').matches) der.scrollIntoView({ block: 'start' }); },
            filas: l.map(x => ({ clase: x.oculta ? 'oculta' : '', hijos: [h('span.dos-renglones', h('span', resumen(x.titulo, 140)), h('small', x.buscada ? [enFecha(x.fecha), resumenDe(x)].filter(Boolean).join('  ·  ') : 'Se busca en el BOE al publicar')), x.oculta ? h('span.chip', 'oculta') : x.puesta ? h('span.chip.subido', 'añadida') : x.texto ? h('span.chip', 'comentada') : null] })) })); izq.firstChild.scrollTop = arriba;
        const n = d.leyes.filter(x => x.solo && (d.partes === 'todas' || x.general === (d.partes === 'general'))).length; rotulo.textContent = 'Avisar menos de algunas leyes' + (n ? ' (' + n + ')' : ''); if (!leyes.contains(document.activeElement)) pintarLeyes();
        mirado.textContent = d.mirado ? 'El BOE se mira solo una vez al día. Última anotación: ' + enFecha(d.mirado.replace(/-/g, '')) + '.' : 'El BOE se mirará solo una vez al día; todavía no se ha hecho ninguna vez.'; ficha();
    }
    /* Se ordenan al abrir: que no se muevan al marcarlas */
    function pintarLeyes() { vaciar(leyes, d.leyes.filter(x => d.partes === 'todas' || x.general === (d.partes === 'general')).map(x => casilla(h('span.dos-renglones', h('span', x.sigla), h('small', !x.veces ? 'Sin cambios desde 2024' : x.veces + (x.veces === 1 ? ' novedad' : ' novedades') + ', ' + (x.citada ? x.citada + ' con algo que citan las preguntas' : 'ninguna con algo que citen las preguntas'))), x.solo, v => deLey(x, v), { 'aria-label': 'De ' + x.sigla + ', solo si cambia un artículo que citan las preguntas' }))); }
    function ficha() {
        const x = d.lista.find(y => y.codigo === elegida); if (!x) return vaciar(der, h('p.vacio', enLista().length ? 'Elige una para comentarla u ocultarla.' : 'Aquí saldrán las normas que cambien las leyes de «Normas». También puedes añadir una con su dirección del BOE.'));
        const texto = h('textarea', { rows: 5, maxlength: 1500, placeholder: 'Qué cambia para la oposición, en una o dos frases' }, x.texto);
        vaciar(der, h('h2.titulo-ficha', x.titulo), h('p.menudo', x.codigo + '  ·  ', h('a', { href: 'https://www.boe.es/buscar/doc.php?id=' + x.codigo, target: '_blank', rel: 'noopener' }, 'Abrir en el BOE')),
            !x.buscada && h('p.menudo', 'El título, la fecha y a qué leyes cambia se rellenan solos unos minutos después de publicar.'),
            x.cambia.length > 0 && h('ul.nov-cambia', x.cambia.map(k => h('li', h('b', k.sigla), k.pendiente ? ': ' + (k.dice ? k.dice + '. ' : '') + 'Pendiente de consolidar: el BOE aún no ha puesto al día esa ley.' : k.nueva ? ': norma nueva' : k.dice ? ': ' + k.dice + '.' : k.arts.length ? ': ' + k.arts.map(a => a[1]).join(', ') : ''))),
            h('div.grupo', campo({ titulo: 'Comentario (sale en la web)', control: texto }),
                h('div.fila', boton('Guardar comentario', () => cambiar({ codigo: x.codigo, texto: texto.value }, 'Comentario guardado.'), { clase: 'principal' }), boton(x.oculta ? 'Mostrar en la web' : 'Ocultar en la web', () => cambiar({ codigo: x.codigo, oculta: !x.oculta, texto: texto.value }, x.oculta ? 'Volverá a verse.' : 'Dejará de verse.')),
                    x.puesta && boton('Quitar', async () => { if (await confirmar('Quitar la novedad', '¿Quito «' + x.titulo + '»? Si el BOE la relaciona con alguna de tus leyes, seguirá saliendo como automática.', 'Quitar', true)) cambiar({ codigo: x.codigo, puesta: false, texto: '', oculta: false }, 'Novedad quitada.'); }, { clase: 'rojo' }))));
    }
    referencia.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); anadir(); } });
    try { d = await py.llamar('novedades_leer'); } catch (e) { return fallar(e); }
    pintar();
}
