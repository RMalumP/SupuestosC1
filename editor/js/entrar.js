/* ENTRAR · correo y contraseña (y Google, a quien se le pide), sesión caducada y una sola pestaña editando */
import { h, boton, vaciar, casilla, campo, ventana } from './ui.js';
import * as api from './api.js';
import * as google from './google.js';
import { terminar } from './texto.js';
import { doc, borrador } from './documento.js';

const app = document.getElementById('app');
export function formularioEntrada(alEntrar, vuelta, suyo) {
    const correo = h('input', { type: 'email', name: 'username', autocomplete: 'username', autofocus: !vuelta && !suyo, autocapitalize: 'off', required: true, value: suyo || (vuelta ? vuelta.correo : '') });
    const clave = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', autofocus: !!(vuelta || suyo), required: true });
    const paso = h('div.paso-google', { role: 'status', hidden: true }), decir = (...x) => { vaciar(paso, ...x); paso.hidden = false; };
    /* La contraseña es buena, pero falta la cuenta de Google (la maestra y a quien ella se lo exige): hay que ir a Google y volver */
    const pedirGoogle = err => {
        decir(h('p', err.datos.motivo === 'falta' ? 'La contraseña es correcta. Falta entrar en Google con ese mismo correo.' : err.message + ' Entra en Google con el mismo correo que pones aquí.'),
            boton('Entrar con Google', async () => { try { await terminar(); await borrador(); google.ir(correo.value.trim(), recordar.firstChild.checked); doc.sucio = false; } catch (e) { mal.textContent = e.message; mal.hidden = false; } }, { clase: 'principal' }),
            h('p.menudo', 'Al volver tendrás que escribir otra vez la contraseña.' + (doc.datos && doc.sucio ? ' Lo que tienes sin guardar queda en un borrador.' : '')));
        paso.querySelector('button').focus();
    };
    if (vuelta) decir(vuelta.fallo ? h('p.error', vuelta.fallo) : h('p', '✔ Google conectado. Escribe otra vez la contraseña para terminar.'));
    const recordar = casilla('Recordar en este dispositivo durante 30 días', !!vuelta && vuelta.recordar, () => {}), mal = h('p.error', { role: 'alert', hidden: true }), b = h('button.principal', { type: 'submit' }, 'Entrar');
    return h('form.entrar', { onsubmit: async e => {
        e.preventDefault(); if (!clave.value) return; b.disabled = true; mal.hidden = true; paso.hidden = true; b.textContent = 'Comprobando…';
        try { await api.entrar(correo.value, clave.value, recordar.firstChild.checked); clave.value = ''; alEntrar(); } catch (err) { if (err.codigo === 'google') return pedirGoogle(err); const q = err.datos && err.datos.quedan; mal.textContent = err.message + (q > 0 && q < 4 ? (q === 1 ? ' Queda 1 intento.' : ' Quedan ' + q + ' intentos.') : ''); mal.hidden = false; clave.select(); } finally { b.disabled = false; b.textContent = 'Entrar'; }
    } }, campo({ titulo: 'Correo', control: correo }), campo({ titulo: 'Contraseña', control: clave }), recordar, mal, b, paso);
}
export const portada = (...x) => { vaciar(app, h('main.portada', h('div.portada-caja', h('p.portada-marca', 'Supuestos C1'), h('h1', 'Editor de supuestos'), ...x, h('p.menudo', h('a', { href: '../' }, 'Volver a la web'))))); const f = app.querySelector('[autofocus]'); if (f) f.focus(); };
api.siCaduca(era => new Promise(ok => { const v = ventana({ titulo: 'La sesión ha caducado', cuerpo: [h('p', 'Vuelve a escribir la contraseña para seguir. No se pierde nada de lo que tienes abierto.'), formularioEntrada(() => v.cerrar(true), null, era.correo)] }); v.cerrada.then(si => { if (si && api.quien().alias !== era.alias) { doc.sucio = false; location.reload(); } else ok(); }); }));

/* Dos pestañas a la vez se pisarían lo guardado: solo una edita */
export let soltarTurno = null; let alPerderlo = () => {};
export const siSePierde = fn => { alPerderlo = fn; };
export function pedirTurno(quitar) {
    if (!navigator.locks) return Promise.resolve(true);
    return new Promise(ok => {
        navigator.locks.request('editor-supuestos', quitar ? { steal: true } : { ifAvailable: true }, turno => { if (!turno) { ok(false); return undefined; } ok(true); return new Promise(fin => { soltarTurno = fin; }); })
            .catch(() => { alPerderlo(); doc.sucio = false; portada(h('p', 'El editor se ha abierto en otra pestaña. Para seguir aquí, recarga la página.'), boton('Recargar', () => location.reload(), { clase: 'principal' })); });
    });
}
