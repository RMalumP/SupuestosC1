/* QUÉ HA TOCADO CADA UNO · solo la cuenta maestra. Junta lo publicado (el historial de GitHub), lo que está mandado o en
   una rama sin pasar a la web, las notas y las impugnaciones contestadas; «Qué cambió» compara cómo estaba y cómo quedó. */
import { h, ventana, vaciar, boton, resumen, ocupado, prefs } from './ui.js';
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { nombreDe } from './archivo.js';
import { nombre as nombreArchivo } from './publicar.js';

const TU = 'Tú', DIAS_NOTAS = 90, diaDe = t => { const s = new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); }, horaDe = t => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const PASO = /^Paso a la web lo de (.+)$/, AUTOMATICO = /^(Merge |Pruebas: referencias)/;
const enTexto = async (ruta, commit) => new TextDecoder().decode(await api.contenido(ruta, commit));
/* La lista de lo que cambia en un supuesto: [{texto, detalle: [[qué, antes, ahora]]}] */
export const queCambia = l => h('ul.que-cambia', l.slice(0, 80).map(c => h('li', c.texto, c.detalle.map(([que, antes, ahora]) => h('div', que && h('small', que), antes && h('del', antes), ahora && h('ins', ahora))))), l.length > 80 && h('li', '…'));

/* cuentas: las de los editores, para llamar a cada uno por su nombre. quien: a quién se mira al abrir; ir(ruta, sitio) */
export async function actividad(cuentas, quien, ir) {
    let ver = quien || null, pagina = 0, quedan = true, cosas = []; const chips = h('div.filtros', { role: 'group', 'aria-label': 'De quién' }), sitio = h('div.actividad'), nota = h('p.menudo', { role: 'status' }), bMas = boton('Ver más antiguo', () => traer(), { clase: 'accion' }), fallos = [];
    const deAlias = a => { const c = cuentas.find(x => x.alias === a); return a ? (c ? c.nombre : a) : TU; }, deRama = r => { const m = /^editor-(?:(.+)-)?\d{4}-\d\d-\d\d$/.exec(r); return m ? deAlias(m[1]) : r; };
    const yo = proyecto.p.repo.split('/')[0].toLowerCase();
    /* Lo que no firma un editor es de la maestra o de quien lo subiera a GitHub por su cuenta */
    const deQuien = x => { const m = PASO.exec(x.mensaje); return m ? deRama(m[1]) : x.editor || (!x.autor || x.autor.toLowerCase() === yo || !/claude|bot/i.test(x.autor) ? TU : x.autor); };
    async function traer() {
        bMas.disabled = true; nota.textContent = 'Mirando lo publicado…';
        try {
            const dos = await Promise.all((proyecto.p.sabe.includes('actividad') ? ['supuestos', 'datos'] : ['supuestos']).map(r => api.historial(r, proyecto.p.principal, pagina + 1))); pagina++; quedan = dos.some(l => l.length === 20); const vistos = new Set(cosas.map(x => x.commit).filter(Boolean));
            for (const x of dos.flat()) if (!vistos.has(x.commit) && !AUTOMATICO.test(x.mensaje)) { vistos.add(x.commit); cosas.push({ que: 'web', quien: deQuien(x), t: +new Date(x.fecha), texto: PASO.test(x.mensaje) ? 'Lo pasaste tú a la web' : x.mensaje, commit: x.commit }); }
            nota.textContent = fallos.length ? 'No se han podido mirar ' + fallos.join(' ni ') + '.' : '';
        } catch (e) { nota.textContent = 'No se ha podido mirar lo publicado: ' + e.message; } bMas.disabled = false; bMas.hidden = !quedan; pintar();
    }
    async function loDemas() {
        const falta = t => () => { fallos.push(t); return null; }, desde = Date.now() - DIAS_NOTAS * 86400000;
        const [envios, notas, hoja, ramas] = await Promise.all([api.envios().catch(falta('los envíos')), api.todasLasNotas().catch(falta('las notas')), api.hojaImpugnaciones().catch(falta('las impugnaciones')), Promise.all(proyecto.p.ramas.slice(0, 15).map(r => api.comparar(r.nombre).catch(() => null)))]);
        (envios || []).forEach(e => cosas.push({ que: 'envio', quien: e.nombre, t: +new Date(e.fecha), texto: e.cambios.map(c => c.mensaje.split('\n')[0]).slice(0, 3).join(' · ') || 'Cambios', envio: e }));
        ramas.filter(r => r && r.delante > 0).forEach(r => r.cambios.forEach(c => cosas.push({ que: 'rama', quien: deRama(r.rama), t: +new Date(c.fecha), texto: c.mensaje.split('\n')[0] })));
        Object.entries((notas || {}).supuestos || {}).forEach(([s, l]) => Object.values(l).forEach(x => { const t = +new Date(x.fecha); if (t > desde) cosas.push({ que: 'nota', quien: x.quien || TU, t, texto: 'Nota en la pregunta ' + (x.n + 1) + ' de ' + s + ': «' + resumen(x.nota, 120) + '»', ruta: 'supuestos/' + s + '.html', sitio: ['preguntas', x.n] }); }));
        const buenos = new Map(); Object.entries((hoja || {}).estados || {}).forEach(([k, x]) => { if (k.startsWith('aviso:') && x.estado === 'rechazada') { const de = x.quien + '|' + x.fecha, y = buenos.get(de) || { que: 'impug', quien: x.quien || TU, t: x.fecha, n: 0 }; y.n++; y.texto = y.n === 1 ? 'Dio por bueno un aviso' : 'Dio por buenos ' + y.n + ' avisos'; buenos.set(de, y); return; } if (k.startsWith('aviso:')) return; if (x.quien !== undefined && x.estado !== 'pendiente') cosas.push({ que: 'impug', quien: x.quien || TU, t: x.fecha, texto: /^(dudosa|ley):/.test(k) ? (k.startsWith('ley:') ? 'Miró una pregunta por un cambio de ley: sigue bien' : 'Dio por buena una pregunta dudosa') : 'Contestó una impugnación: ' + (x.estado === 'aceptada' ? 'tenía razón' : 'no tenía razón') }); }); cosas.push(...buenos.values());
        pintar();
    }
    const MARCA = { web: ['en la web', ''], envio: ['sin pasar a la web', 'pendiente'], rama: ['sin pasar a la web', 'pendiente'], nota: ['nota', 'subido'], impug: ['revisión', 'subido'] };
    /* Archivo por archivo, y dentro de cada supuesto, pregunta por pregunta */
    async function detalle(x, dentro) {
        vaciar(dentro, h('p.menudo', { role: 'status' }, 'Comparando…'));
        try {
            let l;
            if (x.envio) l = (await proyecto.revisarEnvio(x.envio)).filas;
            else {
                const c = await api.cambio(x.commit); l = c.archivos.filter(y => y.ruta !== 'config/version.js');
                for (const f of l.filter(y => /^supuestos\/[^/]+\.html$/.test(y.ruta) && y.tipo !== 'borrado')) { const [antes, ahora] = await Promise.all([f.tipo === 'nuevo' || !c.padre ? null : enTexto(f.ruta, c.padre), enTexto(f.ruta, x.commit)]); f.cambios = (await py.llamar('revisar_pagina', { html: ahora, web: antes, ajena: false })).cambios; }
            }
            vaciar(dentro, l.length ? l.map(f => h('div.act-archivo', h('b', nombreArchivo(f.ruta)), h('small', { nuevo: ' · nuevo', borrado: ' · borrado' }[f.tipo] || ''), f.cambios && (f.cambios.length ? queCambia(f.cambios) : h('p.menudo', 'Las preguntas y los enunciados no cambian: solo la página.')))) : h('p.menudo', 'No cambia ningún supuesto.'));
        } catch (e) { vaciar(dentro, h('p.error', e.message)); }
    }
    function una(x) {
        const dentro = h('div', { hidden: true }), [t, c] = MARCA[x.que], conDetalle = x.commit ? proyecto.p.sabe.includes('actividad') : !!x.envio;
        const b = conDetalle && boton('Qué cambió', () => { dentro.hidden = !dentro.hidden; b.setAttribute('aria-expanded', String(!dentro.hidden)); if (!dentro.firstChild) detalle(x, dentro); }, { clase: 'enlace', 'aria-expanded': 'false' });
        return h('div.act-una', h('span.cal-hora', horaDe(x.t)), h('div', h('p', h('b', x.quien), ' ', h('span.chip', { clase: c }, t)), h('p', x.texto), b, x.ruta && proyecto.huellaAqui(x.ruta) && boton('Ir a la pregunta', () => { v.cerrar(null); ir(x.ruta, x.sitio); }, { clase: 'enlace' }), dentro));
    }
    const pintadas = new Map();                                       // cada cosa se dibuja una vez: así no se cierra lo que se está leyendo
    function pintar() {
        if (!sitio.isConnected && pintadas.size) return; const personas = [...new Set([TU].concat(cuentas.map(c => c.nombre), cosas.map(x => x.quien)))], l = cosas.filter(x => !ver || x.quien === ver).sort((a, b) => b.t - a.t), dias = new Map(); l.forEach(x => { const d = diaDe(x.t); if (!dias.has(d)) dias.set(d, []); dias.get(d).push(x); });
        vaciar(chips, [null].concat(personas).map(p => boton(p || 'Todos', () => { ver = p; pintar(); }, { clase: 'filtro-chip', 'aria-pressed': String(ver === p) })));
        vaciar(sitio, [...dias].map(([d, xs]) => h('section', h('h3', d), xs.map(x => { if (!pintadas.has(x)) pintadas.set(x, una(x)); return pintadas.get(x); }))), !l.length && pagina > 0 && h('p.vacio', 'Nada en lo que se ha mirado hasta ahora.' + (quedan ? ' Prueba con «Ver más antiguo».' : '')));
    }
    const v = ventana({ titulo: 'Qué ha tocado cada uno', ancho: 'ancha', cuerpo: [chips, !proyecto.p.sabe.includes('actividad') && h('p.aviso', 'Para saber de quién es cada cambio publicado, pon al día el servidor de Cloudflare: está en la guía servidor/LEEME-EDITOR.md, «Poner al día el servidor».'), sitio, nota, h('div', bMas)], botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });
    pintar(); await Promise.all([traer(), loDemas()]);
}
