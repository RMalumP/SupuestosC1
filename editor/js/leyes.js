/* HA CAMBIADO UNA LEY · qué preguntas citan un artículo, y cuáles han cambiado en el BOE después de la fecha de su supuesto.
   «Siguen bien» se guarda con las normas (Py/novedades_datos.py), que es donde lo lee la web: la misma marca vale aquí, en
   «Pendiente» y para que quien estudia deje de ver el aviso. */
import { h, ventana, vaciar, boton, campo, desplegable, entrada, estado, prefs, resumen } from './ui.js';
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { avisar as avisarDoc } from './documento.js';
import * as cadena from './cadena.js';
import { indice, buscarArticulo, hoy, enFecha, fichaArticulo } from './boe.js';

const haceMedioAno = () => { const d = new Date(Date.now() - 182 * 86400000); return String(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()); };
export const verCambio = cita => ventana({ titulo: 'Art. ' + cita.n + ' ' + cita.sigla, ancho: 'ancha', cuerpo: fichaArticulo(cita, { suelta: true, cambios: true }), botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });
/* Lo que se dio por mirado cuando se guardaba en el servidor del editor o solo en este navegador: se sigue respetando */
export const deEsteNavegador = () => Object.fromEntries(Object.keys(prefs.leer('leyesVistas', {})).map(k => [k, { estado: 'rechazada' }]));
/* marcas: [{norma, bloque, fecha, clave}] → false si no se ha podido. «Pendiente» se entera por el aviso «revisadas» y las quita de su lista */
export async function siguenBien(marcas) {
    try { await proyecto.recoger((await py.llamar('preguntas_revisadas', { marcas })).cambios); avisarDoc('estado'); document.dispatchEvent(new CustomEvent('revisadas', { detail: marcas })); estado('Anotado: no se vuelve a avisar de ese cambio. ' + proyecto.comoSale()); return true; } catch (e) { estado('No se ha podido anotar: ' + e.message, 'mal'); return false; }
}
/* ir(ruta, sitio) */
export async function leyes(ir) {
    const cambiados = h('div', h('p.menudo', { role: 'status' }, 'Mirando qué artículos se citan…')), citan = h('div'), v = ventana({ titulo: 'Ha cambiado una ley', ancho: 'ancha', clase: 'leyes', cuerpo: [cambiados, h('section', h('h3', 'Buscar quién cita un artículo'), citan)], botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });
    let t; try { t = await py.llamar('citas_de_todos'); } catch (e) { return vaciar(cambiados, h('p.error', e.message)); }
    const nombre = new Map(t.normas.map(n => [n.boe, n.nombre])), filas = (l, todas = l, k = 0, accion) => h('div.lista.resultados', l.map((x, i) => boton(h('span.dos-renglones.entero', h('span', resumen(x.texto, 190) || '(sin texto)'), h('small', 'Pregunta ' + (x.n + 1) + ' de «' + x.titulo + '»' + (x.fecha ? '  ·  a ' + enFecha(x.fecha) : ''))), () => { v.cerrar(null); cadena.empezar(todas.map(y => ({ ruta: y.ruta, sitio: ['preguntas', y.n], texto: 'Pregunta ' + (y.n + 1) + ' de ' + y.titulo, accion: accion && accion(y) })), k + i, ir); }, { clase: 'fila-lista' })));
    const leer = cita => ventana({ titulo: 'Art. ' + cita.n + ' ' + cita.sigla, ancho: 'ancha', cuerpo: fichaArticulo(cita, { suelta: true }), botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });

    /* ── buscar: no necesita el BOE ── */
    const usadas = t.normas.filter(n => t.preguntas.some(p => p.citas.some(c => c.norma === n.boe))); let norma = usadas.length ? usadas[0].boe : null; const cual = entrada('', () => buscar(), { clase: 'corto', placeholder: '305', 'aria-label': 'Artículo', maxlength: 14 }), dan = h('div', { role: 'status' });
    function buscar() {
        const n = cual.value.trim().toLowerCase().replace(/\s+/g, ' ').replace(/(\d)(bis|ter|qu)/, '$1 $2'), l = t.preguntas.filter(p => p.citas.some(c => c.norma === norma && (!n || c.n === n)));
        const cita = { norma, sigla: nombre.get(norma), n, apartado: '' }; vaciar(dan, h('div.fila', h('p.menudo', !l.length ? 'Ninguna pregunta lo cita.' : l.length === 1 ? 'Una pregunta.' : l.length + ' preguntas.'), /^\d/.test(n) && boton('Leer el artículo', () => leer(cita), { clase: 'enlace' })), n && l.length > 0 && filas(l));
    }
    vaciar(citan, usadas.length ? [h('div.rejilla', campo({ titulo: 'Norma', control: desplegable(usadas.map(n => [n.boe, n.nombre + (n.nota ? ' · ' + n.nota.slice(0, 60) : '')]), norma, x => { norma = x; buscar(); }) }), campo({ titulo: 'Artículo', control: cual })), dan] : h('p.menudo', 'Ninguna pregunta cita un artículo de «Normas».')); if (usadas.length) buscar();

    /* ── lo que ha cambiado ── */
    const antes = Object.assign(deEsteNavegador(), await api.hojaImpugnaciones().then(x => x.estados).catch(() => null)), marca = (x, g) => ({ norma: g.cita.norma, bloque: g.b.id, fecha: g.b.fecha, clave: x.huellas[0] }), deAntes = (x, g) => (antes['ley:' + g.cita.norma + ':' + g.b.id + ':' + g.b.fecha + ':' + x.clave] || {}).estado === 'rechazada';
    const enLaWeb = (x, g) => x.huellas.some(k => (((t.revisadas[g.cita.norma] || {})[g.b.id] || {})[k] || '') >= g.b.fecha), vista = (x, g) => enLaWeb(x, g) || deAntes(x, g);
    const grupos = [], fallos = []; let hechas = 0; const decir = h('p.menudo', { role: 'status' }); vaciar(cambiados, decir);
    await Promise.all(usadas.map(async nm => {
        try {
            const l = await indice(nm.boe), porArticulo = new Map(); t.preguntas.forEach(p => p.citas.filter(c => c.norma === nm.boe).forEach(c => { if (!porArticulo.has(c.n)) porArticulo.set(c.n, []); const y = porArticulo.get(c.n); if (!y.includes(p)) y.push(p); }));
            porArticulo.forEach((ps, n) => { const b = buscarArticulo(l, n); if (!b) return; b.desde = t.desde[nm.boe + '/' + b.id + '/' + b.fecha] || b.fecha; grupos.push({ cita: { norma: nm.boe, sigla: nm.nombre, n, apartado: '' }, b, ps: ps.filter(p => b.desde > (p.fecha || haceMedioAno())) }); });
        } catch (e) { fallos.push([nm.nombre, e.message]); }
        decir.textContent = 'Mirando en el BOE… ' + (++hechas) + ' de ' + usadas.length;
    })); if (!v.caja.isConnected) return;
    async function mirado(pares) {
        const ms = pares.map(([x, g]) => marca(x, g)); if (!await siguenBien(ms)) return false;
        ms.forEach(m => { const n = t.revisadas[m.norma] = t.revisadas[m.norma] || {}; (n[m.bloque] = n[m.bloque] || {})[m.clave] = m.fecha; }); pintar(); return true;
    }
    function pintar() {
        const l = grupos.map(g => [g, g.ps.filter(p => !vista(p, g))]).filter(x => x[1].length).sort((a, b) => b[0].b.desde.localeCompare(a[0].b.desde)), sinPasar = grupos.flatMap(g => g.ps.filter(p => deAntes(p, g) && !enLaWeb(p, g)).map(p => [p, g])), todos = fallos.length === usadas.length, seguidas = l.flatMap(([g, ps]) => ps.map(p => Object.assign({ g }, p))); let van = 0;
        vaciar(cambiados, l.map(([g, ps]) => h('section', h('div.cab-parte', h('h3', 'Art. ' + g.cita.n + ' ' + g.cita.sigla), h('span.menudo', (g.b.desde > hoy() ? 'cambia el ' : 'cambió el ') + enFecha(g.b.desde)), boton('Ver qué cambió', () => verCambio(g.cita), { clase: 'enlace' }), boton('Mirado: siguen bien', () => mirado(ps.map(p => [p, g])), { clase: 'enlace' })), filas(ps, seguidas, (van += ps.length) - ps.length, y => ({ texto: 'Sigue bien', hecho: '✔ Revisada', al: () => mirado([[y, y.g]]) })))),
            !todos && !l.length && h('p.bien', '✔ Ningún artículo de los que se citan ha cambiado después de la fecha de su supuesto.'), !todos && h('p.menudo', 'Se compara con la fecha que dice cada supuesto en «Ámbito» («Legislación a 5 de septiembre»). Si no la dice, se avisa de lo cambiado en los últimos seis meses.'),
            sinPasar.length > 0 && h('div.fila', h('p.menudo', (sinPasar.length === 1 ? 'Una pregunta se dio por buena' : sinPasar.length + ' preguntas se dieron por buenas') + ' antes de que la web avisara de los cambios: a quien estudia todavía le sale el aviso.'), boton('Quitárselo', () => mirado(sinPasar), { clase: 'enlace' })),
            fallos.length > 0 && h('p.error', todos ? fallos[0][1] : 'No se han podido mirar: ' + fallos.map(x => x[0]).join(', ') + '.'));
    }
    pintar();
}
