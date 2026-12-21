/* EDITOR DE SUPUESTOS EN LA WEB · entrada, cabecera, pestañas y atajos */
import { h, boton, menu, estado, vaciar, prefs, casilla, campo, entrada, ventana, avisar as avisarVentana } from './ui.js';
import * as api from './api.js';
import * as almacen from './almacen.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import * as texto from './texto.js';
import { doc, def, alCambiar, avisar, deshacer, puede, operar, borrador } from './documento.js';
import * as archivo from './archivo.js';
import { publicar, cuantos } from './publicar.js';
import { ver } from './vista.js';
import * as general from './pestana-general.js';
import * as bloques from './pestana-bloques.js';
import * as enunciados from './pestana-enunciados.js';
import * as preguntas from './pestana-preguntas.js';
import * as envio from './pestana-envio.js';
import * as comprobar from './pestana-comprobar.js';
import * as normas from './pestana-normas.js';
import { menuInicio } from './menu-inicio.js';
import * as util from './herramientas.js';
import { versiones } from './versiones.js';
import { simulacro } from './simulacro.js';
import { impugnaciones } from './impugnaciones.js';
import { editores, miClave } from './cuentas.js';
import * as google from './google.js';

const app = document.getElementById('app');
const PESTANAS = [['general', '1', 'Datos generales', general], ['bloques', '2', 'Bloques', bloques], ['enunciados', '3', 'Enunciados', enunciados], ['preguntas', '4', 'Preguntas', preguntas], ['envio', '5', 'Botones y envío', envio], ['comprobar', '6', 'Comprobar', comprobar], ['normas', '7', 'Normas', normas]];
let pestana = 'general', cuerpo = null, cab = null, clavePintada = '';

/* ───────── entrar ───────── */
function formularioEntrada(alEntrar, vuelta, suyo) {
    const correo = h('input', { type: 'email', name: 'username', autocomplete: 'username', autofocus: !vuelta && !suyo, autocapitalize: 'off', required: true, value: suyo || (vuelta ? vuelta.correo : '') });
    const clave = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', autofocus: !!(vuelta || suyo), required: true });
    const paso = h('div.paso-google', { role: 'status', hidden: true }), decir = (...x) => { vaciar(paso, ...x); paso.hidden = false; };
    /* La contraseña es buena, pero falta la cuenta de Google (la maestra y a quien ella se lo exige): hay que ir a Google y volver */
    const pedirGoogle = err => {
        decir(h('p', err.datos.motivo === 'falta' ? 'La contraseña es correcta. Falta entrar en Google con ese mismo correo.' : err.message + ' Entra en Google con el mismo correo que pones aquí.'),
            boton('Entrar con Google', async () => { try { await texto.terminar(); await borrador(); google.ir(correo.value.trim(), recordar.firstChild.checked); doc.sucio = false; } catch (e) { mal.textContent = e.message; mal.hidden = false; } }, { clase: 'principal' }),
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
const portada = (...x) => { vaciar(app, h('main.portada', h('div.portada-caja', h('p.portada-marca', 'Supuestos C1'), h('h1', 'Editor de supuestos'), ...x, h('p.menudo', h('a', { href: '../' }, 'Volver a la web'))))); const f = app.querySelector('[autofocus]'); if (f) f.focus(); };
api.siCaduca(era => new Promise(ok => { const v = ventana({ titulo: 'La sesión ha caducado', cuerpo: [h('p', 'Vuelve a escribir la contraseña para seguir. No se pierde nada de lo que tienes abierto.'), formularioEntrada(() => v.cerrar(true), null, era.correo)] }); v.cerrada.then(si => { if (si && api.quien().alias !== era.alias) { doc.sucio = false; location.reload(); } else ok(); }); }));

/* Dos pestañas a la vez se pisarían lo guardado: solo una edita */
let soltarTurno = null;
function pedirTurno(quitar) {
    if (!navigator.locks) return Promise.resolve(true);
    return new Promise(ok => {
        navigator.locks.request('editor-supuestos', quitar ? { steal: true } : { ifAvailable: true }, turno => { if (!turno) { ok(false); return undefined; } ok(true); return new Promise(fin => { soltarTurno = fin; }); })
            .catch(() => { cuerpo = null; doc.sucio = false; portada(h('p', 'El editor se ha abierto en otra pestaña. Para seguir aquí, recarga la página.'), boton('Recargar', () => location.reload(), { clase: 'principal' })); });
    });
}
async function empezar() {
    if (self !== top) { vaciar(app, h('p.arranque', 'El editor no se puede abrir dentro de otra página.')); return; }
    const vuelta = await google.volver();
    if (!api.haySesion()) { portada(formularioEntrada(cargar, vuelta)); return; }
    cargar();
}
async function cargar(quitar) {
    if (!await pedirTurno(quitar === true)) { portada(h('p', 'El editor ya está abierto en otra pestaña de este navegador. Solo puede editar una a la vez, para que no se pisen los cambios.'), boton('Usarlo aquí', () => cargar(true), { clase: 'principal' })); return; }
    let juntados = []; const l1 = h('li', 'Python'), l2 = h('li', 'Supuestos'), lista = h('ul.pasos', l1, l2); portada(h('div', { role: 'status' }, h('div.rueda'), lista));
    try {
        await almacen.abrir(api.quien().alias);
        const motor = py.arrancar(t => { l1.textContent = t; }).then(v => { l1.textContent = 'Python ' + v + ' listo'; l1.classList.add('hecho'); });
        const datos = proyecto.iniciar(prefs.leer('rama', null), (n, t) => { l2.textContent = 'Supuestos: ' + n + ' de ' + t; }).then(j => { juntados = j; l2.textContent = 'Supuestos listos'; l2.classList.add('hecho'); });
        await Promise.all([motor, datos]);
        Object.assign(def, await py.llamar('definiciones')); texto.configurar(def);
    } catch (e) {
        if (soltarTurno) soltarTurno();
        portada(h('p.error', { role: 'alert' }, e.message), h('div.fila', boton('Reintentar', () => location.reload(), { clase: 'principal' }), boton('Cerrar sesión', salir))); return;
    }
    montar();
    if (almacen.soloMemoria) avisarVentana('Este navegador no deja guardar', 'Parece una ventana privada: lo que guardes aquí se pierde al cerrarla. Publica antes de salir.');
    const pedido = decodeURIComponent(location.hash.slice(1)); if (/^[A-Za-z0-9_-]+$/.test(pedido) && proyecto.huellaAqui('supuestos/' + pedido + '.html')) await archivo.abrir('supuestos/' + pedido + '.html', true);
    await archivo.contarJuntados(juntados);
}
async function salir() { if (doc.datos && !await archivo.soltar()) return; doc.sucio = false; api.salir(); google.olvidar(); location.reload(); }

/* ───────── cabecera y pestañas ───────── */
const conMenu = (texto_, filas, attrs) => { const b = boton(texto_, () => menu(b, filas()), Object.assign({ 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, attrs)); return b; };
function montar() {
    const titulo = h('b.cab-titulo'), chip = h('span.chip'), rama = h('span.chip.rama');
    const bAbrir = boton('Abrir', archivo.ventanaAbrir, { title: 'Ctrl+O' }), bGuardar = boton('Guardar', () => archivo.guardar(), { title: 'Ctrl+S' }), bVer = boton('Ver', ver, { title: 'Vista previa  ·  F6' }), bPublicar = boton('Publicar', publicar, { clase: 'publicar' });
    const bDes = boton('↶', () => deshacer(), { clase: 'b-icono', title: 'Deshacer  ·  Ctrl+Z', 'aria-label': 'Deshacer' }), bRe = boton('↷', () => deshacer(true), { clase: 'b-icono', title: 'Rehacer  ·  Ctrl+Y', 'aria-label': 'Rehacer' });
    const bHerr = conMenu('Herramientas ▾', () => {
        const no = !doc.datos, nada = no || !doc.datos.preguntas.length;
        return [
            { texto: 'Buscar y reemplazar…', tecla: 'Ctrl+F', apagado: no, al: () => util.buscar(irASitio) }, '-',
            { texto: 'Importar preguntas (Word, CSV, texto)…', apagado: no, al: () => util.importar(aPreguntas) }, { texto: 'Exportar preguntas…', apagado: nada, al: util.exportar },
            { texto: 'Pregunta desde plantilla…', apagado: no, al: () => util.dePlantilla(aPreguntas) }, { texto: 'Copiar de otro supuesto…', apagado: no, al: () => util.copiarDe(aPreguntas) }, '-',
            { texto: 'Preguntas repetidas…', apagado: nada, al: () => util.repetidas(irAPregunta) }, { texto: 'Estadísticas…', apagado: nada, al: util.estadisticas }, { texto: 'Versiones anteriores…', apagado: no || !doc.ruta, al: versiones }, '-',
            { texto: 'Generar simulacro…', al: simulacro }, { texto: 'Impugnaciones recibidas…', al: () => impugnaciones(irAPregunta) }, { texto: 'Poner todo al día…', al: util.alDia }, { texto: 'Calculadora de plazos', al: util.calculadora }];
    });
    const bMas = conMenu('Más ▾', () => {
        const hay = !!doc.datos, ayudas = document.body.classList.contains('con-tecnicas');
        return [
            { texto: 'Nuevo supuesto', al: () => archivo.nuevo() }, { texto: 'Guardar como…', tecla: 'Ctrl+Mayús+S', apagado: !hay, al: () => archivo.guardar({ como: true }) },
            { texto: 'Duplicar como supuesto nuevo…', apagado: !hay, al: archivo.duplicar }, { texto: 'Descargar en un solo archivo…', apagado: !hay, al: util.autonomo },
            { texto: 'Pasar a plantilla nueva…', apagado: !hay || doc.modo === 'json', al: () => archivo.guardar({ plantillaNueva: true }) },
            { texto: 'Descartar cambios y volver a GitHub…', apagado: !hay || !doc.ruta, al: archivo.descartar },
            { texto: 'Borrar este supuesto…', apagado: !hay || !doc.ruta, clase: 'rojo', al: archivo.borrarSupuesto }, '-',
            { texto: 'Menú de inicio…', al: menuInicio }, { texto: 'Normas que se enlazan al BOE…', al: normas.enVentana }, api.quien().maestra ? { texto: 'Editores…', al: editores } : { texto: 'Cambiar mi contraseña…', al: miClave }, '-',
            { texto: 'Traer lo último de GitHub', al: () => archivo.traer() }, !proyecto.p.quien.propone && { texto: 'Rama de trabajo…', al: () => archivo.cambiarRama(() => {}) }, '-',
            { texto: 'Ver todas las ayudas', marcada: ayudas, al: () => { document.body.classList.toggle('con-tecnicas', !ayudas); prefs.poner('ayudas', !ayudas); } },
            { texto: 'Marcas de formato a la vista', tecla: 'Ctrl+Mayús+M', marcada: texto.marcasVisibles(), al: () => texto.ponerMarcas(!texto.marcasVisibles()) }, '-',
            { texto: 'Ayuda', tecla: 'F1', al: ayuda }, { texto: 'Cerrar sesión' + (api.quien().nombre ? ' (' + api.quien().nombre + ')' : ''), al: salir }].filter(Boolean);
    });
    const barraPestanas = h('nav.pestanas', { role: 'tablist', 'aria-label': 'Partes del supuesto' }, PESTANAS.map(([k, n, t]) => boton([h('span.n', n), t], () => irA(k), { role: 'tab', id: 'tab-' + k, 'data-k': k, 'aria-controls': 'cuerpo' })));
    cuerpo = h('main', { id: 'cuerpo', role: 'tabpanel' });
    vaciar(app, h('header.cabecera', h('div.cab-info', titulo, chip, rama), h('div.cab-botones', bDes, bRe, bAbrir, bGuardar, bVer, bPublicar, bHerr, bMas)), barraPestanas, cuerpo);
    document.body.classList.toggle('con-tecnicas', prefs.leer('ayudas', false));
    cab = () => {
        const hay = !!doc.datos, e = doc.ruta ? proyecto.estadoDe(doc.ruta) : '', n = cuantos(), manda = !!proyecto.p.quien.propone, verbo = manda ? 'Enviar' : 'Publicar';
        titulo.textContent = hay ? doc.datos.config.titulo || 'Supuesto sin título' : 'Editor de supuestos'; titulo.title = doc.ruta || '';
        chip.hidden = !hay; const [t, c] = doc.sucio ? ['Sin guardar', 'sucio'] : e === 'pendiente' ? ['Guardado, sin ' + (manda ? 'enviar' : 'publicar'), 'pendiente'] : e === 'subido' ? [manda ? 'Enviado a revisión' : 'Subido a su rama', 'subido'] : doc.ruta ? ['Igual que en GitHub', 'igual'] : ['Nuevo', 'igual']; chip.textContent = t; chip.className = 'chip ' + c;
        rama.hidden = proyecto.p.rama === proyecto.p.principal; rama.textContent = 'rama ' + proyecto.p.rama;
        bGuardar.disabled = bVer.disabled = !hay; bGuardar.classList.toggle('principal', doc.sucio); bPublicar.textContent = n ? verbo + ' (' + n + ')' : verbo; const x = puede(); bDes.disabled = !x.deshacer; bRe.disabled = !x.rehacer;
        barraPestanas.hidden = !hay; barraPestanas.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === pestana)));
        document.title = (doc.sucio ? '● ' : '') + (hay ? titulo.textContent + ' · ' : '') + 'Editor de supuestos';
    };
    repintar();
}
export function irA(k) { pestana = k; repintar(); const b = document.getElementById('tab-' + k); if (b) b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
const aPreguntas = () => irA('preguntas'), irAPregunta = n => { preguntas.irA(n); irA('preguntas'); };
/* Al sitio de un texto encontrado: ['preguntas', 3, 'a', 1], ['enunciados', 0, 'factBlocks', 2, …], ['bloques', 1, 'titulo'] */
function irASitio(r) {
    if (r[0] === 'preguntas') return irAPregunta(r[1]); if (r[0] === 'enunciados') { enunciados.irA(r[1], r[2], r[3]); return irA('enunciados'); }
    if (r[0] === 'bloques') { bloques.irA(r[1]); return irA('bloques'); } irA('general');
}
const ayuda = () => util.ayuda(doc.datos ? PESTANAS.findIndex(p => p[0] === pestana) : null);
const principalDe = { bloques: () => doc.sel.bloque, enunciados: () => doc.sel.enunciado, preguntas: () => doc.sel.pregunta };
/* Los editores que no suben a GitHub han mandado cambios: se ve nada más entrar */
function avisoEnvios() {
    const l = proyecto.p.envios; if (!l.length) return null; const n = l.map(e => e.nombre), quienes = n.length > 1 ? n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1] + ' te han' : n[0] + ' te ha';
    return h('div.aviso-envios', { role: 'status' }, h('p', h('b', quienes + ' mandado cambios'), ' para revisar.'), boton('Verlos', editores, { clase: 'principal' }));
}
async function repintar() {
    if (!cuerpo) return; cab();
    if (!doc.datos) {
        clavePintada = ''; const l = await archivo.lista((r, b) => { if (r) archivo.abrir(r); else archivo.recuperar(b); }).catch(e => h('p.error', e.message));
        if (doc.datos || !cuerpo) return;                                       // mientras llegaba la lista ya se ha abierto uno
        vaciar(cuerpo, h('div.inicio', h('div.fila', h('h1', '¿Qué supuesto quieres editar?'), h('div.fila', boton('＋ Nuevo en blanco', () => archivo.nuevo(), { clase: 'accion' }), boton('Menú de inicio', menuInicio), boton('Normas', normas.enVentana), api.quien().maestra && boton('Editores', editores))), avisoEnvios(), l)); return;
    }
    const clave = pestana + ':' + (doc.ruta || '') + ':' + (principalDe[pestana] ? principalDe[pestana]() : ''), misma = clave === clavePintada, donde = {};
    ['.izquierda', '.derecha', '.una'].forEach(s => { const e = cuerpo.querySelector(s); if (e) donde[s] = e.scrollTop; }); const alto = scrollY;
    cuerpo.querySelectorAll('.lista').forEach(l => { donde[l.getAttribute('aria-label')] = l.scrollTop; });
    const a = document.activeElement, foco = a && a.classList.contains('lista') && cuerpo.contains(a) ? a.getAttribute('aria-label') : null;
    cuerpo.replaceChildren(PESTANAS.find(p => p[0] === pestana)[3].pintar({ irAPregunta }));
    ['.izquierda', '.derecha', '.una'].forEach(s => { const e = cuerpo.querySelector(s); if (e && donde[s] !== undefined && (misma || s === '.izquierda')) e.scrollTop = donde[s]; });
    if (matchMedia('(max-width: 859px)').matches) scrollTo(0, misma ? alto : Math.min(alto, cuerpo.offsetTop - 50));
    cuerpo.querySelectorAll('.lista').forEach(l => { const k = l.getAttribute('aria-label'); if (donde[k] !== undefined) l.scrollTop = donde[k]; const e = l.querySelector('.actual, .elegida'); if (e && (e.offsetTop < l.scrollTop || e.offsetTop + e.offsetHeight > l.scrollTop + l.clientHeight)) l.scrollTop = e.offsetTop - l.clientHeight / 3; if (k === foco) l.focus({ preventScroll: true }); });
    clavePintada = clave;
}
alCambiar(que => { if (!cuerpo) return; if (que === 'todo') repintar(); else { cab(); if (que === 'campo' && pestana === 'preguntas') preguntas.alEscribir(); } });

/* ───────── atajos ───────── */
const moverActual = paso => {
    if (pestana === 'preguntas') preguntas.mover(paso);
    if (pestana === 'bloques') operar('bloque_mover', { i: doc.sel.bloque, paso });
    if (pestana === 'enunciados' && doc.datos.enunciados.length) operar('enunciado_mover', { i: doc.sel.enunciado, paso });
};
document.addEventListener('keydown', e => {
    if (!cuerpo) return; const c = (e.ctrlKey || e.metaKey) && !e.altKey, k = e.key.toLowerCase(), en = document.activeElement, ventanaAbierta = !!document.querySelector('dialog[open]');
    const hacer = fn => { e.preventDefault(); if (!ventanaAbierta) fn(); };
    if (c && k === 's') return hacer(() => archivo.guardar(e.shiftKey ? { como: true } : null));
    if (c && k === 'o') return hacer(archivo.ventanaAbrir);
    if (e.key === 'F1') return hacer(ayuda);
    if (!doc.datos || ventanaAbierta) return;
    if (c && k === 'f') return hacer(() => util.buscar(irASitio));
    if (e.key === 'F6') return hacer(ver);
    if (c && e.shiftKey && k === 'm') return hacer(() => texto.ponerMarcas(!texto.marcasVisibles()));
    if (e.altKey && !c && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return hacer(() => moverActual(e.key === 'ArrowUp' ? -1 : 1));
    if (c && (k === 'z' || k === 'y') && !(en && en.matches('input:not([type=checkbox]):not([type=radio]):not([type=color]), textarea, [contenteditable]'))) return hacer(() => deshacer(k === 'y' || e.shiftKey));
});
addEventListener('beforeunload', e => { if (doc.datos && doc.sucio) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('error', e => { if (e.message) estado('Fallo del editor: ' + e.message, 'mal'); });
addEventListener('unhandledrejection', e => estado('Fallo del editor: ' + (e.reason && e.reason.message || e.reason), 'mal'));

empezar();
