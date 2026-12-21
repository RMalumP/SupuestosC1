/* EDITORES · solo la cuenta maestra: quién puede entrar y pasar a la web lo que publican en sus ramas.
   También «Cambiar mi contraseña», para los demás. */
import { h, ventana, boton, entrada, casilla, campo, confirmar, vaciar, estado, ocupado, avisar } from './ui.js';
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { traer, cambiarA, nombreDe } from './archivo.js';
import { nombre as nombreArchivo } from './publicar.js';

const MINIMO = 10, dia = t => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/* Fácil de dictar y con más de 60 bits: ocho sílabas y cuatro cifras */
function inventar() {
    const n = crypto.getRandomValues(new Uint32Array(20)), de = (s, i) => s[n[i] % s.length]; let t = '';
    for (let i = 0; i < 16; i += 2) t += (i && i % 4 === 0 ? '-' : '') + de('bcdfgjklmnprstv', i) + de('aeiou', i + 1);
    return t + '-' + [16, 17, 18, 19].map(i => de('0123456789', i)).join('');
}
const cajaClave = valor => { const e = entrada(valor, () => {}, { clase: 'codigo', spellcheck: 'false', autocapitalize: 'off', maxlength: 200 }); return { e, caja: h('div.fila.sin-corte', { dataset: { foco: 'input' } }, e, boton('Inventar otra', () => { e.value = inventar(); })) }; };
async function copiar(texto, b) { try { await navigator.clipboard.writeText(texto); b.textContent = 'Copiado'; } catch (e) { b.textContent = 'No se ha podido copiar'; } }
function datosDeAcceso(c, clave) {
    const texto = 'Editor de supuestos: ' + location.origin + location.pathname + '\nCorreo: ' + c.correo + '\nContraseña: ' + clave + (c.google ? '\nAl entrar te pedirá además tu cuenta de Google con ese mismo correo.' : ''), b = boton('Copiar', () => copiar(texto, b));
    return ventana({ titulo: 'Datos para ' + c.nombre, cuerpo: [h('p', 'Mándaselos tú: el editor no envía correos. La contraseña no se vuelve a enseñar. Quien la reciba puede cambiarla por otra en «Más».'), h('pre.informe.grupo', texto), h('div', b)], botones: [{ texto: 'Hecho', valor: true, clase: 'principal' }] }).cerrada;
}
const DIRECTO = 'Puede publicar directo en la web (si no, publica en su rama y lo pasas tú)', GOOGLE = 'Exigir también su cuenta de Google, con este mismo correo';
const NOTA_GOOGLE = 'Solo si ese correo es de una cuenta de Google. Además de la contraseña tendrá que entrar en Google con ella.';
/* Un servidor de antes no conoce la casilla y la ignoraría sin decir nada */
const guardaGoogle = (c, pedido) => pedido === (c.google === true) || avisar('Falta poner al día tu servidor', 'Lo demás está guardado, pero lo de Google no: el servidor de Cloudflare tiene un código anterior.\n\nPega en él el de «servidor/editor-worker.mjs» (paso 2.2 de la guía, no hay que cambiar nada más) y vuelve a marcar la casilla.');

export async function editores() {
    let cuentas = null; const sCuentas = h('div'), sRamas = h('div'), nombreAlias = a => { const c = (cuentas || []).find(x => x.alias === a); return a ? (c ? c.nombre : a) : 'Tú'; };
    const cambiada = c => { cuentas = cuentas.filter(x => x.correo !== c.correo).concat(Object.assign({ ultimo: null }, cuentas.find(x => x.correo === c.correo), c)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')); pintarCuentas(); };

    function pintarCuentas() {
        vaciar(sCuentas, cuentas.length ? cuentas.map(c => h('div.cuenta', { clase: c.activa ? '' : 'apagada' },
            h('div', h('b', c.nombre), h('span.menudo', c.correo), h('span.chips', !c.activa && h('span.chip.sucio', 'desactivada'), h('span.chip', { clase: c.directo ? 'pendiente' : '' }, c.directo ? 'publica directo en la web' : 'publica en su rama'), c.google && h('span.chip', 'con Google'), h('span.menudo', c.ultimo ? 'Entró el ' + dia(c.ultimo) : 'No ha entrado todavía'))),
            boton('Cambiar…', () => ficha(c), { 'aria-label': 'Cambiar la cuenta de ' + c.nombre }))) : h('p.vacio', 'Todavía no hay otros editores.'), h('div.fila', boton('＋ Añadir editor', alta, { clase: 'accion' })));
    }
    const conErrores = (mal, fn) => async w => { mal.hidden = true; try { await fn(w); } catch (e) { mal.textContent = e.message; mal.hidden = false; } };
    function alta() {
        const nombre = entrada('', () => {}, { maxlength: 40, autofocus: true }), correo = h('input', { type: 'email', autocomplete: 'off', maxlength: 120 }), clave = cajaClave(inventar()), mal = h('p.error', { role: 'alert', hidden: true }); let directo = false, google = false;
        ventana({
            titulo: 'Añadir editor', cuerpo: [campo({ titulo: 'Nombre', control: nombre }), h('p.menudo', 'El nombre queda en el historial de GitHub, que es público. El correo no.'), campo({ titulo: 'Correo', control: correo }), campo({ titulo: 'Contraseña', control: clave.caja }), casilla(DIRECTO, false, v => { directo = v; }), casilla([GOOGLE, h('small', NOTA_GOOGLE)], false, v => { google = v; }), mal],
            botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Añadir', clase: 'principal', al: conErrores(mal, async w => { const c = await api.cuenta('crear', { nombre: nombre.value, correo: correo.value, clave: clave.e.value, directo, google }); w.cerrar(true); cambiada(c); await guardaGoogle(c, google); await datosDeAcceso(c, clave.e.value); }) }]
        });
    }
    function ficha(c) {
        const nombre = entrada(c.nombre, () => {}, { maxlength: 40 }), mal = h('p.error', { role: 'alert', hidden: true }); let { directo, activa } = c, google = c.google === true;
        const v = ventana({
            titulo: c.nombre, cuerpo: [h('p.menudo', c.correo), campo({ titulo: 'Nombre', control: nombre }), casilla('Puede entrar', activa, x => { activa = x; }), casilla(DIRECTO, directo, x => { directo = x; }), casilla([GOOGLE, h('small', NOTA_GOOGLE + ' Si la marcas ahora, se cierra su sesión.')], google, x => { google = x; }), mal, h('div.fila', boton('Poner otra contraseña…', otraClave), boton('Borrar la cuenta…', borrar, { clase: 'rojo' })), h('p.menudo', 'Los cambios pueden tardar un minuto en valer en todas partes.')],
            botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar', clase: 'principal', al: conErrores(mal, async w => { const n = await api.cuenta('cambiar', { correo: c.correo, nombre: nombre.value, directo, google, activa }); w.cerrar(true); cambiada(n); await guardaGoogle(n, google); }) }]
        });
        function otraClave() {
            const clave = cajaClave(inventar()), mal2 = h('p.error', { role: 'alert', hidden: true });
            ventana({ titulo: 'Otra contraseña para ' + c.nombre, cuerpo: [h('p', 'La de ahora deja de valer y se cierra su sesión.'), campo({ titulo: 'Contraseña nueva', control: clave.caja }), mal2], botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Cambiarla', clase: 'principal', al: conErrores(mal2, async w => { await api.cuenta('cambiar', { correo: c.correo, clave: clave.e.value }); w.cerrar(true); await datosDeAcceso(c, clave.e.value); }) }] });
        }
        async function borrar() {
            if (!await confirmar('Borrar la cuenta', c.nombre + ' no podrá volver a entrar. Lo que haya publicado en GitHub se queda; lo que tenga guardado en su navegador sin publicar, no lo verás.', 'Borrar', true)) return;
            try { await api.cuenta('borrar', { correo: c.correo }); cuentas = cuentas.filter(x => x.correo !== c.correo); v.cerrar(true); pintarCuentas(); } catch (e) { mal.textContent = e.message; mal.hidden = false; }
        }
    }

    /* ── lo publicado en ramas que todavía no está en la web ── */
    async function pintarRamas() {
        vaciar(sRamas, h('p.menudo', { role: 'status' }, 'Mirando las ramas…'));
        try {
            const e = await api.estado(), l = (await Promise.all(e.ramas.slice(0, 15).map(r => api.comparar(r.nombre).catch(() => null)))).filter(x => x && x.delante > 0);
            vaciar(sRamas, l.length ? l.map(x => { const m = /^editor-(?:(.+)-)?\d{4}-\d\d-\d\d$/.exec(x.rama); return h('div.cuenta',
                h('div', h('b', nombreAlias(m && m[1])), h('span.menudo', x.rama + '  ·  ' + dia(x.cambios[0].fecha)), h('ul.cambios', x.cambios.slice(0, 4).map(c => h('li', c.mensaje.split('\n')[0])), x.cambios.length > 4 && h('li', '…')), h('p.menudo', x.archivos.filter(r => !/^config\//.test(r)).slice(0, 8).map(nombreArchivo).join(', '))),
                h('div.fila', boton('Pasar a la web…', () => pasar(x.rama), { clase: 'principal' }), boton('Abrir en el editor', async () => { if (await cambiarA(x.rama)) v.cerrar(null); }), h('a', { href: x.enlace, target: '_blank', rel: 'noopener' }, 'Ver en GitHub'))); }) : h('p.vacio', 'Nada pendiente: todo lo publicado está en la web.'));
        } catch (e) { vaciar(sRamas, h('p.error', e.message)); }
    }
    async function pasar(rama) {
        let r; try { r = await ocupado('Comparando con la web…', () => proyecto.revisarRama(rama)); } catch (e) { return avisar('No se ha podido comparar', e.message); }
        const marcadas = new Set(r.filas.filter(f => !f.choca).map(f => f.ruta)), mal = h('p.error', { role: 'alert', hidden: true }), TIPO = { nuevo: 'nuevo', modificado: 'cambiado', borrado: 'borrado' };
        ventana({
            titulo: 'Pasar a la web', ancho: 'ancha',
            cuerpo: [h('p', r.filas.length ? 'Lo que marques de «' + rama + '» sale en la web en uno o dos minutos. Lo que dejes sin marcar no entra, y la rama ya no volverá a salir en la lista.' : 'Lo de esta rama ya está en la web. Al aceptar deja de salir en la lista.'),
                h('div.archivos', r.filas.map(f => h('div.archivo', { clase: f.choca ? 'choca' : '' }, casilla([h('b', nombreArchivo(f.ruta)), h('small', TIPO[f.tipo], f.junta && !f.choca && ' · se junta con lo que ha cambiado en la web', f.choca && (f.choques.length ? ' · cambiado en los dos sitios (' + f.choques.join('; ') + '): si lo marcas, en eso se queda lo de la rama' : ' · también ha cambiado en la web: si lo marcas, se queda lo de la rama'))], marcadas.has(f.ruta), x => { if (x) marcadas.add(f.ruta); else marcadas.delete(f.ruta); })))),
                r.fuera.length > 0 && h('p.menudo', 'Esa rama cambia además archivos que no son del editor y que no entran: ' + r.fuera.slice(0, 6).join(', ')), mal],
            botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Pasar a la web', clase: 'principal', al: conErrores(mal, async w => {
                const rutas = proyecto.conImagenes([...marcadas], r.filas), graves = [];
                await ocupado('Pasando a la web…', async () => {
                    for (const f of r.filas.filter(x => rutas.includes(x.ruta) && /\.html$/.test(x.ruta) && x.sha)) (await py.llamar('graves_de', { html: await proyecto.textoDe(f.sha) })).forEach(g => graves.push(nombreDe(f.ruta) + ': ' + g));
                    if (graves.length) throw new Error('Hay errores graves; ábrelo en el editor y arréglalos antes. ' + graves.slice(0, 5).join('  ·  '));
                    const x = await proyecto.pasarALaWeb(r, rutas); w.cerrar(true); estado('Pasado a la web' + (x.version ? ' (versión ' + x.version.despues + ')' : '') + '. Se ve en uno o dos minutos.');
                });
                if (proyecto.p.rama === proyecto.p.principal || proyecto.p.rama === rama) await traer(proyecto.p.principal); pintarRamas();
            }) }]
        });
    }

    const v = ventana({ titulo: 'Editores', ancho: 'ancha', cuerpo: [h('h3', 'Publicado en ramas, pendiente de pasar a la web'), sRamas, h('h3', 'Cuentas'), h('p.menudo', 'La tuya es la maestra: solo tú ves esta ventana. Cada editor entra con su correo y su contraseña (y, si quieres, con su cuenta de Google) y trabaja en su propia rama.'), sCuentas], botones: [{ texto: 'Cerrar', valor: null }] });
    vaciar(sCuentas, h('p.menudo', 'Cargando…'));
    api.cuentas().then(l => { cuentas = l; pintarCuentas(); }, e => { cuentas = []; vaciar(sCuentas, h('p.error', e.message)); }).then(pintarRamas);
}

export function miClave() {
    const c = (auto, foco) => h('input', { type: 'password', autocomplete: auto, maxlength: 200, autofocus: foco }), actual = c('current-password', true), nueva = c('new-password'), otra = c('new-password'), mal = h('p.error', { role: 'alert', hidden: true }), fallar = t => { mal.textContent = t; mal.hidden = false; };
    ventana({ titulo: 'Cambiar mi contraseña', cuerpo: [campo({ titulo: 'Contraseña de ahora', control: actual }), campo({ titulo: 'Contraseña nueva (' + MINIMO + ' caracteres o más)', control: nueva }), campo({ titulo: 'La nueva, otra vez', control: otra }), mal], botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Cambiarla', clase: 'principal', al: async w => {
        if (nueva.value !== otra.value) return fallar('Las dos contraseñas nuevas no son iguales.');
        try { await api.cambiarClave(actual.value, nueva.value); w.cerrar(true); estado('Contraseña cambiada.'); } catch (e) { fallar(e.codigo === 'clave' ? 'La contraseña de ahora no es correcta.' : e.message); }
    } }] });
}
