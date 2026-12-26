/* EDITORES · solo la cuenta maestra: quién puede entrar y pasar a la web lo que publican en sus ramas.
   También «Cambiar mi contraseña», para los demás. */
import { h, ventana, prefs, boton, entrada, casilla, opciones, campo, confirmar, vaciar, estado, ocupado, avisar } from './ui.js';
import * as api from './api.js';
import { doc, avisar as avisarDoc } from './documento.js';
import * as proyecto from './proyecto.js';
import { traer, cambiarA, nombreDe, soltar, abrir } from './archivo.js';
import { nombre as nombreArchivo } from './publicar.js';
import { avisarAlSalir } from './salida.js';
import { actividad, queCambia as listaDeCambios } from './actividad.js';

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
/* Qué puede hacer cada uno con lo que cambia */
const MODOS = [['propone', 'Te manda los cambios', 'No sube nada a GitHub: te llegan a esta ventana y decides tú.'], ['rama', 'Publica en su rama de GitHub', 'La web no cambia hasta que la pases tú, pero esa rama la puede ver cualquiera.'], ['directo', 'Publica directo en la web', 'Sus cambios salen sin pasar por ti.']];
const modoDe = c => c.propone ? 'propone' : c.directo ? 'directo' : 'rama', permisos = m => ({ propone: m === 'propone', directo: m === 'directo' }), elegirModo = (m, al) => opciones('modo', MODOS.map(([k, t, s]) => [k, [h('b', t), h('small', s)]]), m, al);
const GOOGLE = 'Exigir también su cuenta de Google, con este mismo correo';
const NOTA_GOOGLE = 'Solo si ese correo es de una cuenta de Google. Además de la contraseña tendrá que entrar en Google con ella.';
/* Un servidor de antes no conoce estas opciones y las ignoraría sin decir nada */
const guardado = (c, modo, google) => (google === (c.google === true) && modo === modoDe(c)) || avisar('Falta poner al día tu servidor', 'La cuenta está guardada, pero no todo lo que has elegido: el servidor de Cloudflare tiene un código anterior.' + (modo === 'propone' ? ' Ahora mismo ' + c.nombre + ' publicaría en su rama de GitHub.' : '') + '\n\nPega en él el de «servidor/editor-worker.mjs» (paso 2.2 de la guía, no hay que cambiar nada más) y vuelve a elegirlo.');

/* ir(ruta, sitio): a una pregunta de otro supuesto */
export async function editores(ir) {
    let cuentas = null; const sCuentas = h('div'), sRamas = h('div'), nombreAlias = a => { const c = (cuentas || []).find(x => x.alias === a); return a ? (c ? c.nombre : a) : 'Tú'; };
    const cambiada = c => { cuentas = cuentas.filter(x => x.correo !== c.correo).concat(Object.assign({ ultimo: null }, cuentas.find(x => x.correo === c.correo), c)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')); pintarCuentas(); };

    function pintarCuentas() {
        vaciar(sCuentas, cuentas.length ? cuentas.map(c => h('div.cuenta', { clase: c.activa ? '' : 'apagada' },
            h('div', h('b', c.nombre), h('span.menudo', c.correo), h('span.chips', !c.activa && h('span.chip.sucio', 'desactivada'), h('span.chip', { clase: c.directo ? 'pendiente' : '' }, { propone: 'te manda los cambios', rama: 'publica en su rama', directo: 'publica directo en la web' }[modoDe(c)]), c.google && h('span.chip', 'con Google'), h('span.menudo', c.ultimo ? 'Entró el ' + dia(c.ultimo) : 'No ha entrado todavía'))),
            h('div.fila', boton('Qué ha tocado', () => deQuien(c.nombre), { 'aria-label': 'Qué ha tocado ' + c.nombre }), boton('Cambiar…', () => ficha(c), { 'aria-label': 'Cambiar la cuenta de ' + c.nombre })))) : h('p.vacio', 'Todavía no hay otros editores.'), h('div.fila', boton('＋ Añadir editor', alta, { clase: 'accion' }), boton('Qué ha tocado cada uno…', () => deQuien(null))));
    }
    const deQuien = quien => actividad(cuentas, quien, (ruta, sitio) => { v.cerrar(null); ir(ruta, sitio); });
    const conErrores = (mal, fn) => async w => { mal.hidden = true; try { await fn(w); } catch (e) { mal.textContent = e.message; mal.hidden = false; } };
    function alta() {
        const nombre = entrada('', () => {}, { maxlength: 40, autofocus: true }), correo = h('input', { type: 'email', autocomplete: 'off', maxlength: 120 }), clave = cajaClave(inventar()), mal = h('p.error', { role: 'alert', hidden: true }); let modo = 'propone', google = false;
        ventana({
            titulo: 'Añadir editor', cuerpo: [campo({ titulo: 'Nombre', control: nombre }), h('p.menudo', 'El nombre queda en el historial de GitHub, que es público. El correo no.'), campo({ titulo: 'Correo', control: correo }), campo({ titulo: 'Contraseña', control: clave.caja }), h('h3', 'Lo que cambie'), elegirModo(modo, v => { modo = v; }), h('h3', 'Al entrar'), casilla([GOOGLE, h('small', NOTA_GOOGLE)], false, v => { google = v; }), mal],
            botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Añadir', clase: 'principal', al: conErrores(mal, async w => { const c = await api.cuenta('crear', { nombre: nombre.value, correo: correo.value, clave: clave.e.value, google, ...permisos(modo) }); w.cerrar(true); cambiada(c); await guardado(c, modo, google); await datosDeAcceso(c, clave.e.value); }) }]
        });
    }
    function ficha(c) {
        const nombre = entrada(c.nombre, () => {}, { maxlength: 40 }), mal = h('p.error', { role: 'alert', hidden: true }); let { activa } = c, modo = modoDe(c), google = c.google === true;
        const v = ventana({
            titulo: c.nombre, cuerpo: [h('p.menudo', c.correo), campo({ titulo: 'Nombre', control: nombre }), casilla('Puede entrar', activa, x => { activa = x; }), h('h3', 'Lo que cambie'), elegirModo(modo, x => { modo = x; }), h('h3', 'Al entrar'), casilla([GOOGLE, h('small', NOTA_GOOGLE + ' Si la marcas ahora, se cierra su sesión.')], google, x => { google = x; }), mal, h('div.fila', boton('Poner otra contraseña…', otraClave), boton('Borrar la cuenta…', borrar, { clase: 'rojo' })), h('p.menudo', 'Los cambios pueden tardar un minuto en valer en todas partes.')],
            botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar', clase: 'principal', al: conErrores(mal, async w => { const n = await api.cuenta('cambiar', { correo: c.correo, nombre: nombre.value, google, activa, ...permisos(modo) }); w.cerrar(true); cambiada(n); await guardado(n, modo, google); }) }]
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
            const envios = await api.envios().catch(() => []), e = await api.estado(), l = (proyecto.p.envios = e.envios || [], await Promise.all(e.ramas.slice(0, 15).map(r => api.comparar(r.nombre).catch(() => null)))).filter(x => x && x.delante > 0);
            vaciar(sRamas, envios.map(deEnvio), l.length ? l.map(x => { const m = /^editor-(?:(.+)-)?\d{4}-\d\d-\d\d$/.exec(x.rama); return h('div.cuenta',
                h('div', h('b', nombreAlias(m && m[1])), h('span.menudo', x.rama + '  ·  ' + dia(x.cambios[0].fecha)), h('ul.cambios', x.cambios.slice(0, 4).map(c => h('li', c.mensaje.split('\n')[0])), x.cambios.length > 4 && h('li', '…')), h('p.menudo', x.archivos.filter(r => !/^config\//.test(r)).slice(0, 8).map(nombreArchivo).join(', '))),
                h('div.fila', boton('Pasar a la web…', () => pasar(() => proyecto.revisarRama(x.rama)), { clase: 'principal' }), boton('Abrir en el editor', async () => { if (await cambiarA(x.rama)) v.cerrar(null); }), h('a', { href: x.enlace, target: '_blank', rel: 'noopener' }, 'Ver en GitHub'))); }) : !envios.length && h('p.vacio', 'Nada pendiente: todo está en la web.'));
        } catch (e) { vaciar(sRamas, h('p.error', e.message)); }
    }
    /* lo que ha mandado un editor que no sube a GitHub */
    const deEnvio = e => { const rutas = Object.keys(e.archivos); return h('div.cuenta', h('div', h('b', e.nombre), h('span.menudo', 'te lo ha mandado  ·  ' + dia(e.fecha)), h('ul.cambios', e.cambios.slice(0, 4).map(c => h('li', c.mensaje.split('\n')[0])), e.cambios.length > 4 && h('li', '…')), h('p.menudo', rutas.slice(0, 8).map(nombreArchivo).join(', '), rutas.length > 8 && '…')),
        h('div.fila', boton('Pasar a la web…', () => pasar(() => proyecto.revisarEnvio(e)), { clase: 'principal' }), boton('Abrir en el editor', () => tomar(e)), boton('Descartar…', () => tirar(e), { clase: 'rojo' }))); };
    async function tirar(e) {
        if (!await confirmar('Descartar lo que ha mandado ' + e.nombre, 'No entra en la web y deja de salir aquí. ' + e.nombre + ' lo seguirá teniendo en su navegador, como cambios sin enviar.', 'Descartar', true)) return;
        try { await proyecto.cerrarEnvio(e); } catch (x) { await avisar('No se ha quitado', x.message); } pintarRamas(); avisarDoc(doc.datos ? 'estado' : 'todo');
    }
    async function tomar(e) {
        if (!await soltar()) return; if (proyecto.p.rama !== proyecto.p.principal && !await cambiarA(proyecto.p.principal)) return;
        try {
            const r = await ocupado('Trayendo lo de ' + e.nombre + '…', () => proyecto.revisarEnvio(e)), pisa = proyecto.pisaria(r); if (!r.filas.length) return avisar('Abrir en el editor', 'Lo que mandó ya está en la web. Con «Pasar a la web…» deja de salir en la lista.');
            if (pisa.length && !await confirmar('Tienes cambios tuyos ahí', 'Esto lo has cambiado tú en este navegador y no está publicado. Si sigues, se sustituye por lo de ' + e.nombre + ':\n\n' + pisa.map(x => '· ' + nombreArchivo(x)).join('\n'), 'Sustituir lo mío', true)) return;
            await proyecto.tomarEnvio(r); prefs.poner('tomados', prefs.leer('tomados', []).filter(x => x.correo !== e.correo).concat({ correo: e.correo, fecha: e.fecha, alias: e.alias, nombre: e.nombre, faltan: r.filas.map(f => f.ruta) })); v.cerrar(null); const paginas = r.filas.filter(f => f.sha && /\.html$/.test(f.ruta)); if (paginas.length) await abrir(paginas[0].ruta, true); else avisarDoc('todo');
            await avisar('Lo de ' + e.nombre + ', en tu editor', 'Está como cambios tuyos sin publicar' + (paginas.length > 1 ? ' (' + paginas.map(f => nombreDe(f.ruta)).join(', ') + ')' : '') + '. Míralo, retócalo y publícalo tú: cuando salga en la web, se quita solo de «Editores».');
        } catch (x) { avisar('No se ha podido abrir', x.message); }
    }
    const queCambia = f => f.cambios && f.cambios.length > 0 && h('details', { open: f.cambios.length <= 5 }, h('summary', 'Qué cambia (' + f.cambios.length + ')'), listaDeCambios(f.cambios));
    async function pasar(mirar) {
        let r; try { r = await ocupado('Comparando con la web…', mirar); } catch (e) { return avisar('No se ha podido comparar', e.message); }
        const rama = r.rama, suyo = !!r.envio, DE = suyo ? r.rama : 'la rama';
        const marcadas = new Set(r.filas.filter(f => !f.choca).map(f => f.ruta)), mal = h('p.error', { role: 'alert', hidden: true }), TIPO = { nuevo: 'nuevo', modificado: 'cambiado', borrado: 'borrado' };
        ventana({
            titulo: 'Pasar a la web', ancho: 'ancha',
            cuerpo: [h('p', r.filas.length ? (suyo ? 'Lo que marques de lo de ' + rama : 'Lo que marques de «' + rama + '»') + ' sale en la web en uno o dos minutos. Lo que dejes sin marcar no entra, y ' + (suyo ? 'este envío' : 'la rama') + ' ya no volverá a salir en la lista.' : 'Esto ya está en la web. Al aceptar deja de salir en la lista.'),
                h('div.archivos', r.filas.map(f => h('div.archivo', { clase: f.choca ? 'choca' : '' }, casilla([h('b', nombreArchivo(f.ruta)), h('small', TIPO[f.tipo], f.junta && !f.choca && ' · se junta con lo que ha cambiado en la web', f.choca && (f.choques.length ? ' · cambiado en los dos sitios (' + f.choques.join('; ') + '): si lo marcas, en eso se queda lo de ' + DE : ' · también ha cambiado en la web: si lo marcas, se queda lo de ' + DE))], marcadas.has(f.ruta), x => { if (x) marcadas.add(f.ruta); else marcadas.delete(f.ruta); }), queCambia(f)))),
                r.fuera.length > 0 && h('p.menudo', 'Esa rama cambia además archivos que no son del editor y que no entran: ' + r.fuera.slice(0, 6).join(', ')), mal],
            botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Pasar a la web', clase: 'principal', al: conErrores(mal, async w => {
                const rutas = proyecto.conImagenes([...marcadas], r.filas), graves = [];
                await ocupado('Pasando a la web…', async () => {
                    for (const f of r.filas.filter(x => rutas.includes(x.ruta))) (f.graves || []).forEach(g => graves.push(nombreDe(f.ruta) + ': ' + g));
                    if (graves.length) throw new Error('Hay errores graves; ábrelo en el editor y arréglalos antes. ' + graves.slice(0, 5).join('  ·  '));
                    const x = await proyecto.pasarALaWeb(r, rutas); w.cerrar(true); estado('Pasado a la web' + (x.version ? ' (versión ' + x.version.despues + ')' : '') + '. Se ve en uno o dos minutos.'); avisarAlSalir(x.version && x.version.despues, 'Ya se ve en la web.');
                });
                if (proyecto.p.rama === proyecto.p.principal || proyecto.p.rama === rama) await traer(proyecto.p.principal); pintarRamas(); if (!doc.datos) avisarDoc('todo');
            }) }]
        });
    }

    const v = ventana({ titulo: 'Editores', ancho: 'ancha', cuerpo: [h('h3', 'Pendiente de pasar a la web'), sRamas, h('h3', 'Cuentas'), h('p.menudo', 'La tuya es la maestra: solo tú ves esta ventana. Cada editor entra con su correo y su contraseña, y tú decides qué pasa con lo que cambia.'), sCuentas], botones: [{ texto: 'Cerrar', valor: null }] });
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
