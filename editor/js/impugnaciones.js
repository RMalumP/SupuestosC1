/* IMPUGNACIONES · las de la hoja de Google, con su estado y una nota, y salto a la pregunta exacta.
   La hoja la baja el servidor y se contesta desde aquí (respuestas.js); el estado y la nota se guardan en él y los ve cualquiera con cuenta. */
import { h, ventana, vaciar, boton, desplegable, pedir, avisar, ocupado, estado, resumen, prefs } from './ui.js';
import { lista } from './lista.js';
import * as api from './api.js';
import * as py from './py.js';
import { doc } from './documento.js';
import { abrir, nombreDe } from './archivo.js';
import { impugnacionesCambiadas } from './senales.js';
import * as proyecto from './proyecto.js';
import { sePuede, cajaRespuesta } from './respuestas.js';

const ESTADOS = ['pendiente', 'resuelta', 'aceptada', 'rechazada'], MARCA = { pendiente: '…', resuelta: '✔', aceptada: '✔', rechazada: '✗' };
let filas = null, leido = '', estados = {}, enServidor = true, filtro = 'todas', elegida = null;                  // se conserva al cerrar la ventana
const de = x => { const e = (estados[x.clave] || {}).estado; return e && e !== 'pendiente' ? e : x.resuelta ? 'resuelta' : 'pendiente'; };   // «resuelta»: la casilla de la hoja

async function bajar(deNuevo) {
    const r = await api.hojaImpugnaciones(deNuevo), ahora = proyecto.huellaAqui(proyecto.RESPUESTAS) + r.csv; enServidor = !!r.estados; estados = Object.assign({}, r.estados || prefs.leer('impugnaciones', {})); if (filas && !deNuevo && ahora === leido) return;
    filas = (await py.llamar('impugnaciones', { csv: r.csv })).reverse(); leido = ahora; elegida = elegida && filas.find(x => x.clave === elegida.clave);      // la más reciente, arriba
}
export async function impugnaciones(irAPregunta, clave) {      // clave: la que se enseña al abrir
    if (filas) await bajar().catch(() => {}); else { try { await ocupado('Bajando la hoja y buscando cada pregunta…', () => bajar(true)); } catch (e) { return avisar('Impugnaciones', 'No se han podido bajar:\n\n' + e.message); } }
    if (clave) { filtro = 'todas'; elegida = filas.find(x => x.clave === clave) || elegida; }
    const arriba = h('div.fila.impug-arriba'), izq = h('div'), der = h('div.impug-ficha'), mal = h('p.error', { role: 'alert', hidden: true });
    const visibles = () => filas.filter(x => filtro === 'todas' || de(x) === filtro);
    function pintar() {
        const n = e => filas.filter(x => de(x) === e).length, ver = visibles(); if (!ver.includes(elegida)) elegida = ver[0] || null;
        vaciar(arriba, desplegable([['todas', 'Todas (' + filas.length + ')']].concat(ESTADOS.map(e => [e, e[0].toUpperCase() + e.slice(1) + 's (' + n(e) + ')'])), filtro, v_ => { filtro = v_; pintar(); }, { 'aria-label': 'Ver' }), boton('Volver a bajar', async b => { mal.hidden = true; const k = elegida && elegida.clave; try { await ocupado('Bajando la hoja…', () => bajar(true)); elegida = filas.find(x => x.clave === k) || null; pintar(); } catch (e) { fallar(e); } }));
        vaciar(izq, lista({ etiqueta: 'Impugnaciones', elegida: ver.indexOf(elegida), vacio: filas.length ? 'Ninguna con ese estado.' : 'La hoja está vacía.', alElegir: (i, teclas) => { elegida = ver[i]; pintar(); if (teclas) izq.firstChild.focus(); else if (matchMedia('(max-width: 859px)').matches) der.scrollIntoView({ block: 'start' }); },
            filas: ver.map(x => ({ clase: 'impug ' + de(x), hijos: [h('b', { title: de(x) }, MARCA[de(x)]), h('span.dos-renglones', h('small', x.fecha.split(' ')[0] + '  ·  ' + (x.ruta ? nombreDe(x.ruta) + (x.n !== null ? ' · pregunta ' + (x.n + 1) : '') : resumen(x.supuesto, 24))), h('span', resumen(x.texto, 90) || '(sin texto)'))] })) }));
        ficha();
    }
    function ficha() {
        const x = elegida; if (!x) return vaciar(der, h('p.vacio', 'Nada que enseñar.')); const e = de(x), nota = (estados[x.clave] || {}).nota, dato = (t, v_) => v_ && h('div', h('span.titulo-campo.menudo', t), h('p', v_));
        vaciar(der, h('div.fila', h('span.chip', { clase: { aceptada: 'subido', pendiente: 'pendiente' }[e] || '' }, e), h('span.menudo', x.fecha)), dato('Impugnación', x.texto), dato('Pregunta', x.pregunta), dato('Marcó', x.marcada), dato('Correcta según la web', x.correcta), !sePuede() && dato('Respuesta publicada', x.respuesta), dato('Nota', nota),
            h('p.menudo', x.ruta ? (x.n !== null ? 'Es la pregunta ' + (x.n + 1) + ' de «' + nombreDe(x.ruta) + '»' + (x.parecido < 100 ? ' (se parece un ' + x.parecido + ' %)' : '') + '.' : 'Es de «' + nombreDe(x.ruta) + '», pero no encuentro la pregunta: puede haber cambiado mucho.') : 'No encuentro el supuesto «' + x.supuesto + '».'),
            h('div.botones', boton(x.n !== null ? 'Ir a la pregunta' : 'Abrir el supuesto', ir, { clase: 'accion', disabled: !x.ruta })),
            sePuede() && ['aceptada', 'rechazada'].includes(e) && !x.resuelta && h('p.aviso-corto', 'En la web sigue saliendo como pendiente: contéstala aquí.'),
            sePuede() ? cajaRespuesta(x, nuevos => { Object.assign(estados, nuevos); leido = ''; if (v.caja.isConnected) pintar(); }) : api.quien().maestra && h('p.menudo', 'Para contestarlas desde aquí, pon al día el servidor de Cloudflare: está en la guía servidor/LEEME-EDITOR.md.'),
            h('div.botones', (sePuede() ? [] : ESTADOS.slice(2).concat('pendiente')).map(k => boton(MARCA[k] + ' ' + k[0].toUpperCase() + k.slice(1), () => poner({ estado: k }), { clase: k === e ? 'puesto' : '', 'aria-pressed': String(k === e) })), boton(nota ? 'Cambiar nota…' : 'Poner nota…', async () => { const t = await pedir('Nota', 'Solo la ven quienes entran en el editor.', nota || ''); if (t !== null) poner({ nota: t }); })), mal);
    }
    const fallar = e => { mal.textContent = e.message; mal.hidden = false; };
    async function poner(que) {
        const x = elegida; mal.hidden = true;
        try {
            if (enServidor) Object.assign(estados, (await api.marcarImpugnaciones(Object.assign({ claves: [x.clave] }, que))).estados);
            else { estados[x.clave] = Object.assign({ estado: 'pendiente', nota: '' }, estados[x.clave], que); prefs.poner('impugnaciones', estados); }
            pintar(); impugnacionesCambiadas(estados);
        } catch (e) { fallar(e); }
    }
    async function ir() {
        const x = elegida; v.cerrar(null); if (doc.ruta !== x.ruta && !await abrir(x.ruta)) return;
        if (x.n !== null && x.n < doc.datos.preguntas.length) { irAPregunta(x.n); estado('Impugnación de la pregunta ' + (x.n + 1) + (x.parecido < 100 ? ' (se parece un ' + x.parecido + ' % al texto impugnado)' : '') + '.'); }
    }
    const v = ventana({ titulo: 'Impugnaciones recibidas', ancho: 'grande', clase: 'impugnaciones', cuerpo: [arriba, h('div.normas-partes', h('div.normas-lista', izq), der), h('p.menudo', enServidor ? 'El estado y la nota los ven los demás editores. ' : 'El estado y la nota se guardan solo en este navegador, porque al servidor le falta el almacén. ', h('a', { href: '../impugnaciones/impugnaciones.html', target: '_blank', rel: 'noopener' }, 'Abrir la página de impugnaciones'))], botones: [{ texto: 'Cerrar', valor: null }] }); pintar();
}
