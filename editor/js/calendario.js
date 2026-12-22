/* CALENDARIO · lo que se ha publicado (el historial de GitHub) y lo que saldrá solo a su hora (lo saca el servidor) */
import { h, ventana, vaciar, boton, entrada, campo, confirmar, estado, avisar } from './ui.js';
import * as api from './api.js';
import * as proyecto from './proyecto.js';
import { avisar as avisarDoc } from './documento.js';
import { cuandoSale } from './archivo.js';
import { nombre, paraCampo } from './publicar.js';

const dia = t => { const d = new Date(t); return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); }, hora = t => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const largo = t => { const s = new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };
const deQue = f => { const l = f.archivos.filter(r => /^supuestos\/[^/]+\.html$/.test(r)).map(nombre), x = l.length ? l : f.archivos.map(nombre); return x.slice(0, 3).join(', ') + (x.length > 3 ? ' y ' + (x.length - 3) + ' más' : ''); };
export const proxima = () => { const [f] = proyecto.esperan(); return f ? 'Próximo: ' + cuandoSale(f.cuando) : ''; };

/* En la portada: lo que tenía que salir y no ha salido */
export function avisoProgramadas(alCambiar) {
    const l = (proyecto.p.programadas ? proyecto.p.programadas.programadas : []).filter(f => f.estado === 'fallo' && f.mia); if (!l.length) return null;
    return l.map(f => h('div.aviso-envios.mal', { role: 'status' }, h('p', h('b', 'No se ha publicado lo programado para el ' + cuandoSale(f.cuando)), ' (' + deQue(f) + '). ' + f.motivo + ' Ábrelo, míralo y publícalo otra vez.'), boton('Entendido', async () => { try { await proyecto.quitarProgramadas([f]); alCambiar(); } catch (e) { estado(e.message, 'mal'); } })));
}
async function otraHora(f) {
    const e = entrada(paraCampo(new Date(Math.max(f.cuando, Date.now() + 600000))), () => { mal.hidden = true; }, { type: 'datetime-local', min: paraCampo(new Date()), step: 600 }), mal = h('p.error', { role: 'alert', hidden: true });
    const poner = async (v, t) => { try { await api.cambiarHora(f.id, t); await proyecto.mirarProgramadas(); v.cerrar(true); } catch (x) { mal.textContent = x.message; mal.hidden = false; } };
    return ventana({ titulo: 'Cambiar la hora', cuerpo: [h('p.menudo', deQue(f)), campo({ titulo: 'Día y hora', control: e }), mal], botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Que salga ya', al: v => poner(v, Date.now()) }, { texto: 'Cambiar', clase: 'principal', al: v => { const t = new Date(e.value).getTime(); if (t > Date.now()) return poner(v, t); mal.textContent = 'Pon un día y una hora que no hayan pasado.'; mal.hidden = false; } }] }).cerrada;
}

export async function calendario() {
    const hoy = new Date(), cual = h('h3', { 'aria-live': 'polite' }), rejilla = h('div.cal'), abajo = h('div.cal-dia'), previstas = h('div'), nota = h('p.menudo', { role: 'status' }); let mes = new Date(hoy.getFullYear(), hoy.getMonth(), 1), elegido = dia(hoy), hechas = [], pagina = 0, quedan = true, de = 'supuestos', turno = 0;
    const programadas = () => (proyecto.p.programadas ? proyecto.p.programadas.programadas : []).filter(f => f.estado !== 'hecha');
    const todo = () => hechas.map(x => ({ que: 'hecha', t: +new Date(x.fecha), texto: x.mensaje, x })).concat(programadas().map(f => ({ que: f.estado, t: f.cuando, texto: deQue(f), f }))).sort((a, b) => a.t - b.t);
    /* Se va leyendo hacia atrás hasta llegar al mes que se mira */
    async function traer() {
        const yo = ++turno, hasta = +mes; if (!quedan || (hechas.length && +new Date(hechas[hechas.length - 1].fecha) < hasta)) { nota.textContent = ''; return; } nota.textContent = 'Mirando lo publicado…';
        try {
            while (quedan && !(hechas.length && +new Date(hechas[hechas.length - 1].fecha) < hasta)) {
                let l; try { l = await api.historial(de, proyecto.p.principal, pagina + 1); } catch (e) { if (e.codigo !== 'ruta' || de !== 'supuestos') throw e; de = 'config/version.js'; continue; }      // un servidor de antes: las subidas de versión, que es casi lo mismo
                if (yo !== turno) return; pagina++; quedan = l.length === 20 && pagina < 50; const vistos = new Set(hechas.map(x => x.commit)); hechas = hechas.concat(l.filter(x => !vistos.has(x.commit) && !/^Merge /.test(x.mensaje))); pintar();
            } nota.textContent = '';
        } catch (e) { if (yo === turno) nota.textContent = 'No se ha podido mirar lo publicado: ' + e.message; }
    }
    const trasCambiar = () => { avisarDoc('estado'); pintar(); };
    const quitar = async f => { if (!await confirmar('Quitar lo programado', deQue(f) + ' ya no saldrá el ' + cuandoSale(f.cuando) + '.\n\nLo que has escrito no se pierde: sigue guardado, sin publicar.', 'Quitarlo', true)) return; try { await proyecto.quitarProgramadas([f]); trasCambiar(); } catch (e) { avisar('Quitar lo programado', e.message); } };
    const una = (y, conDia) => h('div.cal-una.' + y.que, h('span.cal-hora', conDia ? cuandoSale(y.t) : hora(y.t)), h('span.crece', h('span', y.texto), h('small', y.que === 'hecha' ? h('a', { href: 'https://github.com/' + proyecto.p.repo + '/commit/' + y.x.commit, target: '_blank', rel: 'noopener' }, 'Ver el cambio') : y.que === 'fallo' ? 'No salió: ' + y.f.motivo : 'Saldrá solo' + (y.f.nombre ? ' · ' + y.f.nombre : ''))),
        y.f && y.f.mia && h('span.botones', y.que === 'espera' && boton('Cambiar la hora', async () => { if (await otraHora(y.f)) trasCambiar(); }, { clase: 'enlace' }), boton('Quitar', () => y.que === 'espera' ? quitar(y.f) : proyecto.quitarProgramadas([y.f]).then(trasCambiar, e => estado(e.message, 'mal')), { clase: 'enlace' })));
    function pintar() {
        const l = todo(), por = new Map(); l.forEach(y => { const k = dia(y.t); if (!por.has(k)) por.set(k, []); por.get(k).push(y); }); const espera = l.filter(y => y.que === 'espera');
        cual.textContent = mes.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase()).replace(' de ', ' ');
        const vacios = (mes.getDay() + 6) % 7, dias = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
        vaciar(rejilla, ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => h('span.cal-cab', { 'aria-hidden': 'true' }, x)), Array.from({ length: vacios }, () => h('span')), Array.from({ length: dias }, (_, i) => {
            const d = new Date(mes.getFullYear(), mes.getMonth(), i + 1), k = dia(d), ys = por.get(k) || [], n = c => ys.filter(y => y.que === c).length;
            return boton([h('b', i + 1), ys.slice(0, 2).map(y => h('span.cal-marca.' + y.que, y.texto)), ys.length > 2 && h('small', '+' + (ys.length - 2))], () => { elegido = k; pintar(); rejilla.querySelector('[aria-pressed=true]').focus(); }, { clase: 'cal-casilla' + (k === dia(hoy) ? ' hoy' : ''), 'aria-pressed': String(k === elegido), 'aria-label': largo(d) + (n('hecha') ? ', ' + n('hecha') + ' publicado' : '') + (n('espera') ? ', ' + n('espera') + ' previsto' : '') + (n('fallo') ? ', ' + n('fallo') + ' sin salir' : '') });
        }));
        const deHoy = por.get(elegido) || [], f = new Date(Math.floor(elegido / 10000), Math.floor(elegido / 100) % 100, elegido % 100);
        vaciar(abajo, h('h3', largo(f)), deHoy.length ? deHoy.map(y => una(y)) : h('p.menudo', 'Nada este día.'));
        vaciar(previstas, espera.length > 0 && [h('h3', 'Lo que viene'), espera.map(y => una(y, true))], !proyecto.p.quien.propone && !espera.length && h('p.menudo', proyecto.hayReloj() ? 'No hay nada programado. Para programar algo, pulsa «Publicar» y elige «Que salga solo a una hora».' : !proyecto.p.quien.maestra ? '' : 'Para que algo salga solo a su hora, hay que poner el reloj en Cloudflare: está en la guía servidor/LEEME-EDITOR.md, «Publicar a una hora».'));
    }
    const mover = n => { mes = new Date(mes.getFullYear(), mes.getMonth() + n, 1); pintar(); traer(); };
    ventana({ titulo: 'Calendario', ancho: 'ancha', clase: 'calendario', cuerpo: [previstas, h('div.cal-mes', boton('‹', () => mover(-1), { clase: 'b-icono', 'aria-label': 'Mes anterior' }), cual, boton('›', () => mover(1), { clase: 'b-icono', 'aria-label': 'Mes siguiente' })), rejilla, h('p.cal-leyenda.menudo', h('span.cal-punto.hecha'), 'Publicado', h('span.cal-punto.espera'), 'Previsto', h('span.cal-punto.fallo'), 'No salió'), nota, abajo], botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });
    pintar(); proyecto.mirarProgramadas().then(trasCambiar).catch(() => { /* se ve lo de antes */ }); traer();
}
