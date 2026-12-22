/* EL BOE, DENTRO · un artículo de la legislación consolidada, con todas sus versiones
   Lo trae el servidor del editor (ruta «/boe»); aquí se lee su XML. Si el servidor aún no sabe, queda el enlace al BOE. */
import { h, vaciar, boton, casilla } from './ui.js';
import * as api from './api.js';
import { diferencia } from './historia.js';

const traidos = new Map();                                          // norma/bloque → promesa: no se piden dos veces
function traer(norma, bloque) {
    const k = norma + '/' + (bloque || ''); if (traidos.has(k)) return traidos.get(k);
    const p = api.boe(norma, bloque).then(t => { const x = new DOMParser().parseFromString(t, 'text/xml'); if (x.querySelector('parsererror')) throw new Error('No se entiende lo que ha contestado el BOE.'); return x; }).catch(e => { traidos.delete(k); throw e.codigo === 'ruta' ? new Error('Para leer las leyes aquí hay que poner al día el servidor del editor.') : e; });
    traidos.set(k, p); return p;
}
export const hoy = () => { const d = new Date(); return String(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()); };
export const enFecha = f => /^\d{8}$/.test(f || '') ? new Date(+f.slice(0, 4), f.slice(4, 6) - 1, +f.slice(6)).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const limpio = t => String(t || '').replace(/\s+/g, ' ').trim(), llano = t => limpio(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/* Los artículos de una norma y cuándo cambió cada uno: [{id, titulo, fecha: AAAAMMDD}] */
export async function indice(norma) {
    const x = await traer(norma), de = (b, k) => { const e = [...b.children].find(y => y.localName === k); return limpio(e ? e.textContent : b.getAttribute(k)); };
    return [...x.getElementsByTagName('bloque')].map(b => ({ id: de(b, 'id'), titulo: de(b, 'titulo'), fecha: de(b, 'fecha_actualizacion').slice(0, 8) })).filter(b => b.id);
}
/* n: «305» o «305 bis». Un decreto que aprueba un texto puede tener dos artículos 1: el del texto es el último */
export const buscarArticulo = (l, n) => l.filter(b => new RegExp('^(?:articulo|art\\.?) ' + llano(n) + '(?! ?(?:bis|ter|quater|quinquies|sexies|septies|octies)\\b)(?![\\w])').test(llano(b.titulo).replace(/^\W+/, ''))).pop() || null;
/* → {id, titulo, versiones: [{desde, norma, parrafos: [{texto, nota}]}]}, de la más nueva a la más antigua */
export async function articulo(norma, n) {
    let id = 'a' + n.replace(/\s+/g, ''); try { const b = buscarArticulo(await indice(norma), n); if (b) id = b.id; } catch (e) { if (/poner al día/.test(e.message)) throw e; }
    const x = await traer(norma, id), b = x.getElementsByTagName('bloque')[0]; if (!b) throw new Error('El BOE no tiene ese artículo.');
    const parrafos = v => [...v.children].flatMap(e => e.localName === 'table' ? [...e.getElementsByTagName('tr')].map(f => ({ texto: [...f.children].map(c => limpio(c.textContent)).join('  |  ') })) : e.localName === 'blockquote' ? [...(e.children.length ? e.children : [e])].map(y => ({ texto: limpio(y.textContent), nota: true })) : [{ texto: limpio(e.textContent), nota: /nota|pie/.test(e.getAttribute('class') || '') }]).filter(y => y.texto);
    const versiones = [...b.getElementsByTagName('version')].map(v => ({ desde: v.getAttribute('fecha_vigencia') || v.getAttribute('fecha_publicacion') || '', norma: v.getAttribute('id_norma') || '', parrafos: parrafos(v) })).sort((a, c) => c.desde.localeCompare(a.desde));
    if (!versiones.length) throw new Error('El BOE no tiene ese artículo.'); return { id, titulo: b.getAttribute('titulo') || 'Artículo ' + n, versiones };
}
export const enlace = (norma, id) => 'https://www.boe.es/buscar/act.php?id=' + norma + (id ? '#' + id : '');

/* cita: {norma, sigla, n, apartado} · o: {alDia: a qué fecha dice estar el supuesto, citar(texto, apartado), cerrar, cambios: enseñar de entrada qué ha cambiado, suelta: ya va en una ventana con su título} */
export function fichaArticulo(cita, o) {
    const caja = h('section.articulo', { clase: o.suelta ? 'suelta' : '', 'aria-label': 'Artículo ' + cita.n + ' ' + cita.sigla }), cab = titulo => o.suelta ? null : h('div.articulo-cab', h('b', titulo), o.cerrar && boton('✕', o.cerrar, { clase: 'b-icono', 'aria-label': 'Cerrar el artículo' })), fuera = id => h('a', { href: enlace(cita.norma, id || 'a' + cita.n.replace(/\s+/g, '')), target: '_blank', rel: 'noopener' }, 'Abrir en boe.es');
    vaciar(caja, cab('Art. ' + cita.n + ' ' + cita.sigla), h('p.menudo', { role: 'status' }, 'Trayendo el artículo del BOE…'));
    articulo(cita.norma, cita.n).then(a => {
        const ahora = hoy(), vs = a.versiones; let i = o.cambios ? 0 : Math.max(0, vs.findIndex(v => v.desde <= ahora)), cambios = !!o.cambios; const texto = h('div.articulo-texto', { tabindex: '0' }), datos = h('div'), pie = h('div.fila');
        function pintar() {
            const v = vs[i], antes = vs[i + 1], comparar = cambios && antes; let ap = '';
            const futura = i > 0 && vs[0].desde > ahora ? vs[0] : null, tras = o.alDia && vs[i].desde > o.alDia && vs[i].desde <= ahora;
            vaciar(datos, vs.length > 1 ? h('label.menudo', 'En vigor desde el ', h('select', { 'aria-label': 'Versión', onchange: e => { i = e.target.selectedIndex; pintar(); } }, vs.map((x, k) => h('option', { selected: k === i }, enFecha(x.desde) + (x.desde > ahora ? ' (todavía no)' : ''))))) : h('p.menudo', 'En vigor desde el ' + enFecha(v.desde) + ', sin cambios.'),
                tras && h('p.ha-cambiado', 'Cambió después del ' + enFecha(o.alDia) + ', la fecha de este supuesto. Mira si la pregunta sigue bien.'), futura && h('p.ha-cambiado', 'Hay otra redacción que empieza el ' + enFecha(futura.desde) + '.'));
            const filas = v.parrafos.map((p, k) => {
                const m = /^(\d+)\.\s/.exec(p.texto); if (m) ap = m[1]; const mio = ap, citado = !!cita.apartado && ap === cita.apartado && !p.nota;
                return h('div.parrafo', { clase: (p.nota ? 'nota ' : '') + (citado ? 'citado' : '') }, k === 0 ? h('span', h('b', p.texto)) : h('span', p.texto), o.citar && !p.nota && k > 0 && boton('Citar', () => o.citar(p.texto, mio), { clase: 'enlace', title: 'Ponerlo entre comillas al final de la motivación' }));
            });
            const unir = x => x.parrafos.filter(p => !p.nota).map(p => p.texto).join('\n\n');
            vaciar(texto, comparar ? h('div.parrafo', h('span.con-cambios', diferencia(unir(antes), unir(v)).map(([q, t]) => q ? h(q, t) : t))) : filas);
            vaciar(pie, antes && casilla('Ver qué cambió', cambios, x => { cambios = x; pintar(); }), fuera(a.id)); const c = texto.querySelector('.citado'); if (c) texto.scrollTop = c.offsetTop - texto.offsetTop - 30;
        }
        vaciar(caja, cab(a.titulo + ' · ' + cita.sigla), datos, texto, pie); pintar(); requestAnimationFrame(() => { const c = texto.querySelector('.citado'); if (c) texto.scrollTop = c.offsetTop - texto.offsetTop - 30; });
    }).catch(e => { vaciar(caja, cab('Art. ' + cita.n + ' ' + cita.sigla), h('p.error', e.message), h('div.fila', fuera())); });
    return caja;
}
