/* SUGERENCIAS · lo que manda la gente desde la página «Sugerencias y fallos» (sugerencias.html) (pestaña «Sugerencias» de la hoja de resultados).
   Se leen directamente de la hoja; el estado (nueva, vista, hecha, descartada) y la nota se guardan solo en este navegador. */
import { h, ventana, vaciar, boton, desplegable, pedir, avisar, ocupado, resumen, prefs } from './ui.js';
import { lista } from './lista.js';

const HOJA = { id: '19HZy6JZlljrvuEWdryuxWFqGHMf15qjsCVFe6OvLtLo', nombre: 'Sugerencias' };      // la hoja de resultados
const ESTADOS = ['nueva', 'vista', 'hecha', 'descartada'], MARCA = { nueva: '●', vista: '○', hecha: '✔', descartada: '✗' };
let filas = null, filtro = 'pendientes', elegida = null;
const estados = () => prefs.leer('sugerencias', {}), de = x => (estados()[x.clave] || {}).estado || 'nueva';
const huella = t => { let n = 0; for (const c of t) n = (n * 31 + c.codePointAt(0)) >>> 0; return n.toString(36); };

function leerHoja() {        // gviz por JSONP: la hoja es pública para lectura
    return new Promise((bien, mal) => {
        const cb = 'supc1Suger' + Date.now(), s = document.createElement('script'), fin = () => { delete window[cb]; s.remove(); };
        const t = setTimeout(() => { fin(); mal(new Error('La hoja no contesta.')); }, 20000);
        window[cb] = r => { clearTimeout(t); fin(); if (!r || r.status !== 'ok') return mal(new Error('No se puede leer la pestaña «' + HOJA.nombre + '».'));
            const c = r.table.cols.map(x => (x.label || '').toLowerCase()), i = k => c.findIndex(x => x.includes(k)), v = (f, j) => j < 0 || !f.c || !f.c[j] ? '' : String(f.c[j].f || f.c[j].v || '');
            const [fe, no, te, ide] = [i('marca'), i('nombre'), i('sugerencia'), i('numero')];
            bien(r.table.rows.map(f => { const x = { fecha: v(f, fe), nombre: v(f, no) || 'Anónimo', texto: v(f, te), id: v(f, ide) }; x.clave = huella(x.fecha + '|' + x.texto); return x; }).filter(x => x.texto).reverse()); };
        s.onerror = () => { clearTimeout(t); fin(); mal(new Error('Sin conexión con Google.')); };
        s.src = 'https://docs.google.com/spreadsheets/d/' + HOJA.id + '/gviz/tq?sheet=' + encodeURIComponent(HOJA.nombre) + '&headers=1&tqx=responseHandler:' + cb;
        document.head.appendChild(s);
    });
}
export const pendientes = l => l.filter(x => ['nueva', 'vista'].includes(de(x))).length;

export async function sugerencias() {
    try { filas = await ocupado('Bajando las sugerencias…', leerHoja); } catch (e) { if (!filas) return avisar('Sugerencias', 'No se han podido bajar:\n\n' + e.message); }
    const arriba = h('div.fila.impug-arriba'), izq = h('div'), der = h('div.impug-ficha');
    const pasa = x => filtro === 'todas' || (filtro === 'pendientes' ? ['nueva', 'vista'].includes(de(x)) : de(x) === filtro), visibles = () => filas.filter(pasa);
    function pintar() {
        const n = e => filas.filter(x => de(x) === e).length, ver = visibles(); if (!ver.includes(elegida)) elegida = ver[0] || null;
        vaciar(arriba, desplegable([['pendientes', 'Por mirar (' + pendientes(filas) + ')'], ['todas', 'Todas (' + filas.length + ')']].concat(ESTADOS.map(e => [e, e[0].toUpperCase() + e.slice(1) + 's (' + n(e) + ')'])), filtro, x => { filtro = x; pintar(); }, { 'aria-label': 'Ver' }),
            boton('Volver a bajar', async () => { const k = elegida && elegida.clave; try { filas = await ocupado('Bajando las sugerencias…', leerHoja); elegida = filas.find(x => x.clave === k) || null; pintar(); } catch (e) { avisar('Sugerencias', e.message); } }));
        vaciar(izq, lista({ etiqueta: 'Sugerencias', elegida: ver.indexOf(elegida), vacio: filas.length ? 'Ninguna con ese estado.' : 'Todavía no ha llegado ninguna.', alElegir: (i, teclas) => { elegida = ver[i]; if (de(elegida) === 'nueva') poner({ estado: 'vista' }, true); pintar(); if (teclas) izq.firstChild.focus(); else if (matchMedia('(max-width: 859px)').matches) der.scrollIntoView({ block: 'start' }); },
            filas: ver.map(x => ({ clase: 'impug ' + de(x), hijos: [h('b', { title: de(x) }, MARCA[de(x)]), h('span.dos-renglones', h('small', x.fecha.split(' ')[0] + '  ·  ' + resumen(x.nombre, 30)), h('span', resumen(x.texto, 90)))] })) }));
        ficha();
    }
    function ficha() {
        const x = elegida; if (!x) return vaciar(der, h('p.vacio', 'Nada que enseñar.')); const e = de(x), nota = (estados()[x.clave] || {}).nota;
        vaciar(der, h('div.fila', h('span.chip', { clase: e === 'hecha' ? 'subido' : e === 'nueva' ? 'pendiente' : '' }, e), h('span.menudo', x.fecha + '  ·  ' + x.nombre + (x.id ? '  ·  n.º ' + x.id : ''))),
            h('p', { style: 'white-space: pre-wrap' }, x.texto), nota && h('div', h('span.titulo-campo.menudo', 'Nota'), h('p', nota)),
            h('div.botones', ESTADOS.map(k => boton(MARCA[k] + ' ' + k[0].toUpperCase() + k.slice(1), () => poner({ estado: k }), { clase: k === e ? 'puesto' : '', 'aria-pressed': String(k === e) })),
                boton(nota ? 'Cambiar nota…' : 'Poner nota…', async () => { const t = await pedir('Nota', 'Solo se guarda en este navegador.', nota || ''); if (t !== null) poner({ nota: t }); })));
    }
    function poner(que, callado) { const t = estados(); t[elegida.clave] = Object.assign({ estado: 'nueva', nota: '' }, t[elegida.clave], que); prefs.poner('sugerencias', t); if (!callado) pintar(); }
    ventana({ titulo: 'Sugerencias y fallos recibidos', ancho: 'grande', clase: 'impugnaciones', cuerpo: [arriba, h('div.normas-partes', h('div.normas-lista', izq), der), h('p.menudo', 'El estado y la nota se guardan solo en este navegador. ', h('a', { href: 'https://docs.google.com/spreadsheets/d/' + HOJA.id + '/edit', target: '_blank', rel: 'noopener' }, 'Abrir la hoja'))], botones: [{ texto: 'Cerrar', valor: null }] }); pintar();
}
