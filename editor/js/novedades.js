/* NOVEDADES LEGISLATIVAS · lo que sale en novedades.html. Lo busca en el BOE un trabajo de GitHub (Py/novedades_boe.py), cada día
   y al publicar «Normas»; aquí se añade una norma con su dirección, se comenta o se oculta (Py/novedades_datos.py). */
import { h, ventana, vaciar, boton, campo, entrada, confirmar, estado, resumen } from './ui.js';
import { lista } from './lista.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { avisar as avisarDoc } from './documento.js';
import { enFecha } from './boe.js';

export async function novedades() {
    const izq = h('div'), der = h('div.nov-ficha'), mal = h('p.error', { role: 'alert', hidden: true }), mirado = h('span'); let d, elegida = null;
    const referencia = entrada('', () => {}, { clase: 'crece codigo', placeholder: 'Pega una dirección de boe.es o un código BOE-A-…', 'aria-label': 'Dirección o código del BOE', spellcheck: 'false' });
    const v = ventana({ titulo: 'Novedades legislativas', ancho: 'grande', clase: 'novedades', botones: [{ texto: 'Cerrar', valor: null }], cuerpo: [
        h('div.fila', referencia, boton('Añadir', () => anadir(), { clase: 'principal' })), mal, h('div.normas-partes', h('div.normas-lista', izq), der),
        h('p.menudo', mirado, ' ', h('a', { href: '../novedades.html', target: '_blank', rel: 'noopener' }, 'Ver la página'))] });
    const fallar = e => { mal.textContent = e.message; mal.hidden = false; };
    const resumenDe = x => x.cambia.map(c => c.sigla + (c.nueva ? ' (nueva)' : c.arts.length ? ' (' + c.arts.length + ')' : '')).join(', ');
    async function cambiar(args, texto) {
        mal.hidden = true;
        try { const r = await py.llamar('novedad_cambiar', args); await proyecto.recoger(r.cambios); d = r; elegida = d.lista.some(x => x.codigo === r.codigo) ? r.codigo : null; pintar(); avisarDoc('estado'); estado(texto + ' ' + proyecto.comoSale()); return true; } catch (e) { fallar(e); return false; }
    }
    async function anadir() { if (await cambiar({ codigo: referencia.value, puesta: true }, 'Novedad añadida.')) referencia.value = ''; }
    function pintar() {
        const arriba = izq.firstChild ? izq.firstChild.scrollTop : 0;
        vaciar(izq, lista({ etiqueta: 'Novedades', elegida: d.lista.findIndex(x => x.codigo === elegida), vacio: 'Todavía no hay ninguna.', alElegir: (i, teclas) => { elegida = d.lista[i].codigo; mal.hidden = true; pintar(); if (teclas) izq.firstChild.focus(); else if (matchMedia('(max-width: 859px)').matches) der.scrollIntoView({ block: 'start' }); },
            filas: d.lista.map(x => ({ clase: x.oculta ? 'oculta' : '', hijos: [h('span.dos-renglones', h('span', resumen(x.titulo, 140)), h('small', x.buscada ? [enFecha(x.fecha), resumenDe(x)].filter(Boolean).join('  ·  ') : 'Se busca en el BOE al publicar')), x.oculta ? h('span.chip', 'oculta') : x.puesta ? h('span.chip.subido', 'añadida') : x.texto ? h('span.chip', 'comentada') : null] })) })); izq.firstChild.scrollTop = arriba;
        mirado.textContent = d.mirado ? 'El BOE se mira solo una vez al día. Última anotación: ' + enFecha(d.mirado.replace(/-/g, '')) + '.' : 'El BOE se mirará solo una vez al día; todavía no se ha hecho ninguna vez.'; ficha();
    }
    function ficha() {
        const x = d.lista.find(y => y.codigo === elegida); if (!x) return vaciar(der, h('p.vacio', d.lista.length ? 'Elige una para comentarla u ocultarla.' : 'Aquí saldrán las normas que cambien las leyes de «Normas». También puedes añadir una con su dirección del BOE.'));
        const texto = h('textarea', { rows: 5, maxlength: 1500, placeholder: 'Qué cambia para la oposición, en una o dos frases' }, x.texto);
        vaciar(der, h('h2.titulo-ficha', x.titulo), h('p.menudo', x.codigo + '  ·  ', h('a', { href: 'https://www.boe.es/buscar/doc.php?id=' + x.codigo, target: '_blank', rel: 'noopener' }, 'Abrir en el BOE')),
            !x.buscada && h('p.menudo', 'El título, la fecha y a qué leyes cambia se rellenan solos unos minutos después de publicar.'),
            x.cambia.length > 0 && h('ul.nov-cambia', x.cambia.map(k => h('li', h('b', k.sigla), k.nueva ? ': norma nueva' : k.dice ? ': ' + k.dice + '.' : k.arts.length ? ': ' + k.arts.map(a => a[1]).join(', ') : ''))),
            h('div.grupo', campo({ titulo: 'Comentario (sale en la web)', control: texto }),
                h('div.fila', boton('Guardar comentario', () => cambiar({ codigo: x.codigo, texto: texto.value }, 'Comentario guardado.'), { clase: 'principal' }), boton(x.oculta ? 'Mostrar en la web' : 'Ocultar en la web', () => cambiar({ codigo: x.codigo, oculta: !x.oculta, texto: texto.value }, x.oculta ? 'Volverá a verse.' : 'Dejará de verse.')),
                    x.puesta && boton('Quitar', async () => { if (await confirmar('Quitar la novedad', '¿Quito «' + x.titulo + '»? Si el BOE la relaciona con alguna de tus leyes, seguirá saliendo como automática.', 'Quitar', true)) cambiar({ codigo: x.codigo, puesta: false, texto: '', oculta: false }, 'Novedad quitada.'); }, { clase: 'rojo' }))));
    }
    referencia.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); anadir(); } });
    try { d = await py.llamar('novedades_leer'); } catch (e) { return fallar(e); }
    pintar();
}
