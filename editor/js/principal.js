/* EDITOR DE SUPUESTOS EN LA WEB · arranque, cabecera, apartados y atajos */
import { h, boton, menu, estado, noticia, vaciar, prefs, sinGritar, avisar as avisarVentana } from './ui.js';
import * as api from './api.js';
import * as almacen from './almacen.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import * as texto from './texto.js';
import { doc, def, alCambiar, avisar, deshacer, puede } from './documento.js';
import * as archivo from './archivo.js';
import { publicar, elegirYPublicar, deUnToque, cuantos } from './publicar.js';
import * as vista from './vista.js';
import * as repaso from './repaso.js';
import * as senales from './senales.js';
import * as examen from './apartado-examen.js';
import * as enunciados from './apartado-enunciados.js';
import * as preguntas from './apartado-preguntas.js';
import * as ajustes from './apartado-ajustes.js';
import { comprobar } from './comprobar.js';
import { otraLey } from './citas.js';
import * as normas from './normas.js';
import * as util from './herramientas.js';
import { buscar } from './buscar.js';
import { bajarCompleto, importarCompleto } from './ida-y-vuelta.js';
import { estadisticas, falladas } from './estadisticas.js';
import { versiones } from './versiones.js';
import { impugnaciones } from './impugnaciones.js';
import { inicio, deLaWeb } from './inicio.js';
import { buscarOrden } from './ordenes.js';
import { ventanaPendiente } from './pendiente.js';
import { leer } from './leer.js';
import { repasoDeEstilo } from './estilo.js';
import * as aspecto from './aspecto.js';
import { papelera } from './papelera.js';
import { banco } from './banco.js';
import { temasDePreguntas } from './temas.js';
import { plantillas } from './plantillas.js';
import { calendario } from './calendario.js';
import { pruebas } from './pruebas.js';
import { leyes } from './leyes.js';
import { novedades } from './novedades.js';
import { apartados } from './apartados.js';
import * as cadena from './cadena.js';
import { supuestoNuevo } from './nuevo.js';
import { simulacro } from './simulacro.js';
import { formularioEntrada, portada, pedirTurno, soltarTurno, siSePierde } from './entrar.js';
import * as google from './google.js';
import * as aparatos from './aparatos.js';
import { antesDeAbrir } from './seguir.js';

const app = document.getElementById('app'), MOVIL = matchMedia('(max-width: 859px)');
const APARTADOS = [['examen', 'Examen', examen], ['enunciados', 'Enunciados', enunciados], ['preguntas', 'Preguntas', preguntas], ['ajustes', 'Ajustes', ajustes]];
let apartado = 'preguntas', cuerpo = null, marco = null, izquierda = null, cab = null, clavePintada = '', abierto = null;

/* ───────── arrancar ───────── */
aspecto.aplicar();
async function empezar() {
    if (self !== top) { vaciar(app, h('p.arranque', 'El editor no se puede abrir dentro de otra página.')); return; }
    siSePierde(() => { cuerpo = null; }); const vuelta = await google.volver();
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
    montar(); archivo.alIrAAbrir(antesDeAbrir);
    if (almacen.soloMemoria) avisarVentana('Este navegador no deja guardar', 'Parece una ventana privada: lo que guardes aquí se pierde al cerrarla. Publica antes de salir.');
    /* #supuesto, o #supuesto:5 para abrirlo por esa pregunta (el botón «Editar» de la web) */
    const pedido = /^([A-Za-z0-9_-]+)(?::(\d+))?$/.exec(decodeURIComponent(location.hash.slice(1)));
    /* ?rapido: desde la web, para arreglar esa pregunta y publicar, sin lo demás del editor */
    if (pedido && pedido[2] && new URLSearchParams(location.search).has('rapido')) rapido(true);
    if (pedido && proyecto.huellaAqui('supuestos/' + pedido[1] + '.html') && await archivo.abrir('supuestos/' + pedido[1] + '.html', true) && pedido[2] && +pedido[2] <= doc.datos.preguntas.length) irAPregunta(+pedido[2] - 1);
    if (aspecto.rapido() && !doc.datos) rapido(false);
    await archivo.contarJuntados(juntados); vigilar();
}
async function salir() { if (doc.datos && !await archivo.soltar()) return; doc.sucio = false; api.salir(); google.olvidar(); location.reload(); }

/* ───────── GitHub cambia mientras se edita ─────────
   Al volver a esta ventana, y cada cinco minutos, se mira si alguien ha publicado. Si no hay nada a medias se
   trae solo; si lo hay, se avisa y se decide cuándo. */
let miradoEn = Date.now(), mirando = false, aviso = null;
function vigilar() {
    setInterval(mirar, 60000); addEventListener('focus', () => mirar(60000)); document.addEventListener('visibilitychange', () => { if (!document.hidden) mirar(60000); else archivo.guardarSolo().then(() => aparatos.dejar(true)); });      // al irse, lo de aquí queda listo para seguir en otro
    aparatos.empezar(seguidoEnOtro);
}
async function mirar(cada) {
    if (!cuerpo || mirando || document.hidden || !api.haySesion() || Date.now() - miradoEn < (typeof cada === 'number' ? cada : 300000) || document.querySelector('dialog[open], .ocupado')) return;
    mirando = true; miradoEn = Date.now();
    try {
        const e = await api.estado(), r = e.ramas.find(x => x.nombre === proyecto.p.rama), ahora = r ? r.commit : e.commit;
        const habia = aparatos.firma(); await aparatos.mirar();
        if (ahora && ahora !== proyecto.p.commit) { if (!doc.datos) await archivo.traer(); else if (!aviso.childNodes.length) avisoCambio(); }
        if (!doc.datos && aparatos.firma() !== habia) avisar('todo');
    } catch (e) { /* sin conexión: ya se mirará */ } finally { mirando = false; }
}
/* Lo que se dejó aquí se ha seguido en otro aparato: se suelta. Lo que está abierto a medio escribir se queda */
async function seguidoEnOtro(rutas, donde, soltarlas) {
    const abierto = doc.datos && rutas.includes(doc.ruta); if (abierto && doc.sucio) return false; const titulo = abierto && doc.datos.config.titulo; if (abierto) archivo.salirDelSupuesto(); await soltarlas();
    if (cuerpo && rutas.length) { avisar(doc.datos ? 'estado' : 'todo'); noticia((abierto ? '«' + sinGritar(titulo) + '»' : 'Lo que tenías aquí sin publicar') + ' lo has seguido en ' + donde + '.', []); }
}
function avisoCambio() {
    const cerrar = () => { vaciar(aviso); aviso.hidden = true; };
    vaciar(aviso, h('span', 'Alguien ha publicado cambios mientras editabas.'), boton('Traerlos', async () => { cerrar(); await archivo.traer(); }, { clase: 'principal' }), boton('Luego', cerrar)); aviso.hidden = false;
}

/* ───────── cabecera y marco ───────── */
const conMenu = (texto_, filas, attrs) => { const b = boton(texto_, () => menu(b, filas()), Object.assign({ 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, attrs)); return b; };
const temas = { claro: 'claro', oscuro: 'oscuro' };
/* Sin la lista ni «Así se ve»: solo lo que se escribe */
function soloLaFicha(si) { aspecto.concentrar(si); aFicha(); vista.recolocar(); if (si) estado('Solo la ficha. Alt+C o «Salir» para volver.'); }
function ponerTema(t) { document.documentElement.dataset.tema = t; prefs.poner('tema', t); vista.alCambiarTema(); }
/* Solo la pregunta que se venía a arreglar. Se sale a todo lo demás con «Editor entero» */
function rapido(si) { document.body.classList.toggle('rapido', si); if (!si) { history.replaceState(null, '', location.pathname + location.hash); cab(); vista.recolocar(); } }
/* Lo de cada día, a la vista; lo demás, en cinco grupos que se abren ahí mismo. Todo se encuentra también con «Buscar una orden…» */
function filasMenu() {
    const hay = !!doc.datos, nada = !hay || !doc.datos.preguntas.length, ayudas = document.body.classList.contains('con-tecnicas'), oscuro = document.documentElement.dataset.tema === 'oscuro', completo = { texto: 'Importar supuesto completo…', al: () => importarCompleto() };
    return [
        { texto: BUSCAR_ORDEN, tecla: 'Ctrl+K', al: () => buscarOrden(ordenes()) }, { texto: hay ? 'Buscar y cambiar…' : 'Buscar y cambiar en todos los supuestos…', tecla: 'Ctrl+F', al: () => buscar(irAOtro) }, '-',
        hay && { texto: 'Abrir otro…', tecla: 'Ctrl+O', al: archivo.ventanaAbrir }, { texto: 'Supuesto nuevo', tecla: 'Alt+N', al: () => supuestoNuevo() }, !hay && completo, hay && { texto: 'Oculto en la web', marcada: !!doc.oculto, apagado: doc.oculto === null, al: () => archivo.ocultarAbierto(!doc.oculto) }, deUnToque() && { texto: 'Publicar de otra forma…', al: elegirYPublicar }, '-',
        hay && { grupo: 'Este supuesto', filas: [
            { texto: 'Leer entero o imprimir…', apagado: nada, al: () => leer(irASitio) }, { texto: 'Hacerlo como un alumno…', apagado: nada, al: () => vista.comoAlumno(irAPregunta) }, { texto: 'Guardar como…', tecla: 'Ctrl+Mayús+S', al: () => archivo.guardar({ como: true }) }, { texto: 'Duplicar como supuesto nuevo…', al: archivo.duplicar }, { texto: 'Versiones anteriores…', apagado: !doc.ruta, al: versiones },
            doc.modo !== 'json' && { texto: 'Pasar a plantilla nueva…', al: () => archivo.guardar({ plantillaNueva: true }) }, { texto: 'Descartar cambios y volver a lo publicado…', apagado: !doc.ruta, al: archivo.descartar }, { texto: 'Borrar este supuesto…', apagado: !doc.ruta, clase: 'rojo', al: archivo.borrarSupuesto }] },
        hay && { grupo: 'Archivos', filas: [{ texto: 'Importar preguntas…', al: () => util.importar(aPreguntas) }, { texto: 'Exportar preguntas…', apagado: nada, al: util.exportar }, { texto: 'Bajar supuesto completo…', al: bajarCompleto }, completo] },
        hay && { grupo: 'Herramientas', filas: [{ texto: 'Repaso de estilo…', apagado: nada, al: () => repasoDeEstilo(irASitio) }, { texto: 'Estadísticas…', apagado: nada, al: () => estadisticas(irAPregunta) }, { texto: 'Qué preguntas se fallan más…', apagado: nada || !doc.ruta, al: () => falladas(irAPregunta) }, { texto: 'Preguntas repetidas…', apagado: nada, al: () => util.repetidas(irAPregunta) }, { texto: 'Papelera…', al: () => papelera(irAPregunta) }, { texto: 'Plantillas propias…', al: () => plantillas() }, senales.notasPerdidas().length && { texto: 'Notas de preguntas borradas…', al: notasPerdidas }] },
        { grupo: 'Toda la web', filas: [{ texto: 'Pendiente en todos los supuestos…', al: () => ventanaPendiente(irAOtro, () => impugnaciones(irAPregunta)) }, { texto: 'Calendario…', al: calendario }, { texto: 'Banco de preguntas…', al: () => banco(aPreguntas) }, { texto: 'Temas de las preguntas…', al: temasDePreguntas }, { texto: 'Ha cambiado una ley…', al: () => leyes(irAOtro) }, { texto: 'Apartados de la web…', al: apartados }, { texto: 'Novedades legislativas…', al: novedades }, { texto: 'Impugnaciones…', al: () => impugnaciones(irAPregunta) }, { texto: 'Simulacro con preguntas al azar…', al: simulacro }, { texto: 'Calculadora de plazos', al: util.calculadora }, api.quien().maestra && { texto: 'Direcciones de prueba…', al: pruebas },
            { texto: 'Traer lo último publicado', al: () => archivo.traer() }, !proyecto.p.quien.propone && { texto: 'Rama de trabajo…', al: () => archivo.cambiarRama(r => estado('Trabajando en «' + r + '».')) }] },
        { grupo: 'Preferencias', filas: [
            { texto: 'Tema oscuro', marcada: oscuro, al: () => ponerTema(oscuro ? 'claro' : 'oscuro') }, { texto: 'Letra y espacio…', al: () => aspecto.ventanaAspecto(ponerTema) }, hay && !MOVIL.matches && { texto: 'Solo la ficha', tecla: 'Alt+C', marcada: aspecto.concentrado(), al: () => soloLaFicha(!aspecto.concentrado()) }, hay && { texto: 'Ver todas las ayudas', marcada: ayudas, al: () => { document.body.classList.toggle('con-tecnicas', !ayudas); prefs.poner('ayudas', !ayudas); } },
            hay && { texto: 'Marcas de formato a la vista', tecla: 'Ctrl+Mayús+M', marcada: texto.marcasVisibles(), al: () => texto.ponerMarcas(!texto.marcasVisibles()) }] }, '-',
        !MOVIL.matches && { texto: 'Atajos de teclado', tecla: '?', al: util.atajos }, { texto: 'Ayuda', tecla: 'F1', al: ayuda }, { texto: 'Cerrar sesión' + (api.quien().nombre ? ' (' + api.quien().nombre + ')' : ''), al: salir }];
}
/* Lo del menú, los botones de arriba y lo que en la portada es de toda la web (sin repetir lo que ya está en el menú) */
const BUSCAR_ORDEN = 'Buscar una orden…', paraIr = { pregunta: n => irAPregunta(n), sitio: (r, s) => irAOtro(r, s), lista: () => aPreguntas() };
function ordenes() {
    const hay = !!doc.datos, l = filasMenu().filter(f => f && f.texto !== BUSCAR_ORDEN), esta = t => l.some(f => (f.filas || [f]).some(x => x && x.texto && x.texto.startsWith(t)));
    return [{ texto: 'Publicar', apagado: document.querySelector('.cabecera .publicar').disabled, al: publicar }, hay && { texto: 'Guardar', tecla: 'Ctrl+S', al: () => archivo.guardar() }, hay && { texto: 'Vista previa', tecla: 'F6', al: vista.ver }].concat(l, { grupo: 'De toda la web', filas: deLaWeb(paraIr).filter(x => !esta(x[0])).map(([texto_, que, al]) => ({ texto: texto_, que, al })) });
}
function notasPerdidas() {
    const l = senales.notasPerdidas(); avisarVentana('Notas de preguntas que ya no están', l.map(x => '✎ ' + x.nota + '\nDe la pregunta «' + x.q + '…»' + (x.quien ? ', de ' + x.quien : '')).join('\n\n') + '\n\nAl cerrar esta ventana se quitan.').then(ok => { if (ok) l.slice().forEach(senales.quitarPerdida); });
}
const ensenar = v => { marco.dataset.vista = v; };
const aFicha = () => ensenar('ficha');
async function volver() { if (await archivo.soltar()) { archivo.salirDelSupuesto(); scrollTo(0, 0); } }
function montar() {
    const titulo = h('b.cab-titulo'), como = h('span.cab-estado'), rama = h('span.chip.rama'), oculto = h('span.chip', { title: 'No sale en el menú de la web. Se cambia en Menú → «Oculto en la web»' }, 'oculto en la web');
    const bVolver = boton(['‹', h('span', ' Supuestos')], volver, { clase: 'cab-volver', 'aria-label': 'Volver a los supuestos' }), bGuardar = boton('Guardar', () => archivo.guardar(), { clase: 'guardar', title: 'Ctrl+S' }), bVer = boton('Vista previa', vista.ver, { clase: 'ver solo-ancho', title: 'Cómo queda en la web  ·  F6' }), bPublicar = boton('Publicar', publicar, { clase: 'publicar' }), bOtra = boton('▾', elegirYPublicar, { clase: 'publicar-mas solo-ancho', title: 'Elegir archivos, dejarlo para revisar o ponerle hora', 'aria-label': 'Publicar de otra forma' });
    const bDes = boton('↶', () => deshacer(), { clase: 'b-icono solo-ancho', title: 'Deshacer  ·  Ctrl+Z', 'aria-label': 'Deshacer' }), bRe = boton('↷', () => deshacer(true), { clase: 'b-icono solo-ancho', title: 'Rehacer  ·  Ctrl+Y', 'aria-label': 'Rehacer' });
    const bAvisos = boton('', () => comprobar({ sitioDe, irAPregunta, aNormas }), { clase: 'b-avisos', title: 'Lo que hay que mirar' }), bMenu = conMenu(['Menú', h('span.solo-ancho', ' ▾')], () => (MOVIL.matches && doc.datos ? [{ texto: 'Rehacer', apagado: !puede().rehacer, al: () => deshacer(true) }, '-'] : []).concat(filasMenu()), { clase: 'b-menu', 'aria-label': 'Menú' });
    const rotulos = {}, nav = h('nav.apartados', { role: 'tablist', 'aria-label': 'Partes del supuesto' }, APARTADOS.map(([k, t]) => boton([h('span', t), rotulos[k] = h('small')], () => irA(k), { role: 'tab', id: 'tab-' + k, 'data-k': k, 'aria-controls': 'cuerpo' })));
    izquierda = h('div.izquierda'); cuerpo = h('main', { id: 'cuerpo' }); aviso = h('div.aviso-cambio', { role: 'status', hidden: true });
    /* en el móvil, elegir algo de la lista enseña su ficha */
    izquierda.addEventListener('click', e => { if (apartado !== 'preguntas' && e.target.closest('.fila-lista, .pie-lista button')) aFicha(); }, true);
    const lado = h('aside.lado', nav, izquierda), abajo = h('div.barra-movil', { role: 'toolbar', 'aria-label': 'Moverse' });
    marco = h('div.marco', { dataset: { vista: 'ficha' } }, lado, cuerpo, vista.alLado(() => cab()), abajo); texto.burbuja();
    vista.seguir(dondeVa);
    vaciar(app, h('header.cabecera', bVolver, h('div.cab-info', titulo, h('span.cab-linea', como, oculto, rama)), h('div.cab-botones', boton('Salir de «Solo la ficha»', () => soloLaFicha(false), { clase: 'salir-solo', title: 'Alt+C' }), boton('Editor entero', () => rapido(false), { clase: 'salir-rapido', title: 'Ver la lista, la vista previa y todo lo demás' }), bDes, bRe, bAvisos, bVer, bGuardar, h('span.par-publicar', bPublicar, bOtra), bMenu)), aviso, h('div.franjas', h('div.cadena', { id: 'cadena', role: 'group', 'aria-label': 'Lista que estás mirando', hidden: true }), h('div.noticia', { id: 'noticia', role: 'status', hidden: true })), marco); cadena.pintar();
    document.body.classList.toggle('con-tecnicas', prefs.leer('ayudas', false));
    cab = () => {
        const hay = !!doc.datos, e = doc.ruta ? proyecto.estadoDe(doc.ruta) : '', n = cuantos(), manda = !!proyecto.p.quien.propone, verbo = manda ? 'Enviar' : 'Publicar', solo = hay && archivo.seGuardaSolo(), d = doc.datos;
        app.classList.toggle('en-supuesto', hay); titulo.textContent = hay ? sinGritar(comoSeLlama(d.config.titulo)) || 'Supuesto sin título' : 'Editor de supuestos'; titulo.title = doc.ruta || '';
        const [t, c] = !hay ? [n ? n + (n === 1 ? ' cambio' : ' cambios') + ' sin ' + (manda ? 'enviar' : 'publicar') : '', ''] : doc.sucio ? [solo ? 'Escribiendo…' : 'Sin guardar', solo ? '' : 'sucio'] : e === 'pendiente' ? ['Sin ' + (manda ? 'enviar' : 'publicar'), 'pendiente'] : e === 'subido' ? [manda ? 'Enviado a revisión' : 'Dejado para revisar', 'subido'] : e === 'programado' ? ['Sale el ' + archivo.cuandoSale(proyecto.programadoDe(doc.ruta).cuando), 'subido'] : doc.ruta ? [proyecto.p.rama === proyecto.p.principal ? 'Publicado' : 'Igual que en la rama', ''] : ['Nuevo', ''];
        como.textContent = t; como.className = 'cab-estado ' + c; rama.hidden = proyecto.p.rama === proyecto.p.principal; rama.textContent = 'rama ' + proyecto.p.rama; oculto.hidden = !hay || !doc.oculto;
        bVolver.hidden = bDes.hidden = bRe.hidden = bAvisos.hidden = nav.hidden = abajo.hidden = !hay; bVer.hidden = !hay || vista.seVeAlLado(); bGuardar.hidden = !hay || solo; bGuardar.classList.toggle('principal', doc.sucio);
        bPublicar.textContent = n ? verbo + ' (' + n + ')' : verbo; bPublicar.disabled = !n && !(hay && (doc.sucio || doc.solo)); bPublicar.title = bPublicar.disabled ? 'No hay cambios que ' + verbo.toLowerCase() : deUnToque() ? 'Sale en la web en uno o dos minutos' : ''; bOtra.hidden = !deUnToque(); bOtra.disabled = bPublicar.disabled && !proyecto.p.locales.size; const x = puede(); bDes.disabled = !x.deshacer; bRe.disabled = !x.rehacer; marco.classList.toggle('con-vista', vista.seVeAlLado());
        if (hay) {
            const er = repaso.errores(), av = repaso.avisos(); bAvisos.className = 'b-avisos ' + (er ? 'error' : av ? 'aviso' : 'bien'); vaciar(bAvisos, er ? '✗ ' + er : av ? '! ' + av : '✔', h('span.solo-ancho', er ? (er === 1 ? ' error' : ' errores') : av ? (av === 1 ? ' aviso' : ' avisos') : ' Sin avisos')); bAvisos.setAttribute('aria-label', er || av ? er + ' errores y ' + av + ' avisos' : 'Sin errores ni avisos');
            const bl = d.bloques.length; rotulos.examen.textContent = d.config.minutos + ' min · ' + bl + (bl === 1 ? ' bloque' : ' bloques'); rotulos.enunciados.textContent = d.enunciados.length; rotulos.preguntas.textContent = d.preguntas.length; rotulos.ajustes.textContent = Object.values(ajustes.cambiados()).some(Boolean) ? 'personalizados' : 'los de siempre';
            nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === apartado))); pintarAbajo(abajo);
        }
        document.title = (hay && doc.sucio ? '● ' : '') + (hay ? titulo.textContent + ' · ' : '') + 'Editor de supuestos';
    };
    vista.olvidar(); repintar();
}
/* «Así se ve» acompaña a lo que se edita: {que: pregunta | portada | bloque | enunciado | opciones | botones, n: la primera pregunta que lo enseña} */
function dondeVa() {
    const d = doc.datos, s = doc.sel, primera = f => d.preguntas.findIndex(f);
    if (apartado === 'examen') { const b = s.examen === 'bloque' && d.bloques[s.bloque]; return b ? { que: 'bloque', n: primera(q => q.bloqueId === b.id) } : { que: 'portada', n: 0 }; }
    if (apartado === 'enunciados' && d.enunciados[s.enunciado]) { const { id } = d.enunciados[s.enunciado]; return { que: 'enunciado', id, n: primera(q => q.statementId === id) }; }
    if (apartado === 'ajustes' && s.ajustes !== 'colores') return { que: s.ajustes === 'botones' || s.ajustes === 'envio' ? 'botones' : 'opciones', n: s.pregunta };
    return { que: 'pregunta', n: s.pregunta };
}
/* Como en su fila de la portada («Supuesto 1 · Los otros Alcántara»), mientras no se le cambie el título */
const comoSeLlama = t => { const plano = x => String(x || '').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase(); return doc.enMenu && plano(t) && plano(doc.enMenu).includes(plano(t)) ? doc.enMenu : t; };
/* En el móvil, lo de moverse va abajo, a mano */
function pintarAbajo(el) {
    const m = APARTADOS.find(a => a[0] === apartado)[2].movil(), b = (t, al, o) => boton(t, al || (() => {}), Object.assign({ disabled: !al }, o)), enLista = marco.dataset.vista === 'lista';
    const mas = m.mas && b('＋', () => m.mas(mas), { clase: 'accion', 'aria-label': 'Añadir', 'aria-haspopup': 'menu' });
    vaciar(el, b(enLista ? '✕ Cerrar' : [h('b', '☰ ' + APARTADOS.find(a => a[0] === apartado)[1]), m.texto && m.texto !== APARTADOS.find(a => a[0] === apartado)[1] && h('small', m.texto)], () => { ensenar(enLista ? 'ficha' : 'lista'); if (!enLista) { scrollTo(0, 0); const a = izquierda.querySelector('.actual, .elegida'); if (a) a.scrollIntoView({ block: 'center' }); } cab(); }, { clase: 'abrir-lado', 'aria-expanded': String(enLista), 'aria-label': enLista ? 'Cerrar la lista' : 'Partes del supuesto y lista. Ahora: ' + APARTADOS.find(a => a[0] === apartado)[1] + ' ' + (m.texto || '') }),
        h('span.partido', b('‹', m.antes, { 'aria-label': 'Anterior' }), b('›', m.despues, { 'aria-label': 'Siguiente' })), b('↶', puede().deshacer && (() => deshacer()), { 'aria-label': 'Deshacer' }), b('Vista', vista.ver, { 'aria-label': 'Vista previa' }), mas);
}

/* ───────── ir de un sitio a otro ───────── */
const recordar = () => { if (doc.ruta) { const l = prefs.leer('sitios', {}); delete l[doc.ruta]; l[doc.ruta] = [apartado, doc.sel.pregunta]; const k = Object.keys(l); if (k.length > 40) delete l[k[0]]; prefs.poner('sitios', l); } };
export function irA(k) { const antes = apartado; apartado = k; if (antes !== k && MOVIL.matches && marco.dataset.vista === 'lista' && k !== 'preguntas' && k !== 'enunciados') aFicha(); repintar(); }
const aPreguntas = () => { aFicha(); irA('preguntas'); }, irAPregunta = n => { preguntas.irA(n); aPreguntas(); };
/* Al sitio de un texto encontrado: ['preguntas', 3, 'a', 1], ['enunciados', 0, 'factBlocks', 2, …], ['bloques', 1, 'titulo'] */
function irASitio(r) {
    aFicha(); if (r[0] === 'preguntas') return irAPregunta(r[1]); if (r[0] === 'enunciados') { enunciados.irA(r[1], r[2], r[3]); return irA('enunciados'); }
    examen.irA(r[0] === 'bloques' ? r[1] : undefined); irA('examen');
}
async function irAOtro(ruta, sitio) { if (doc.ruta !== ruta && !await archivo.abrir(ruta)) return false; irASitio(sitio); return true; }
/* Dónde se arregla cada aviso */
function sitioDe(x) {
    if (x.pregunta !== null) return { texto: 'Ir a la pregunta ' + (x.pregunta + 1), al: () => irAPregunta(x.pregunta) };
    const d = doc.datos, e = d.enunciados.findIndex(y => new RegExp('nunciado «?' + y.id + '\\b').test(x.original)), b = d.bloques.findIndex(y => x.original.includes('«' + y.titulo + '»') || x.original.includes('«' + y.id + '»'));
    if (e >= 0) return { texto: 'Ir al enunciado', al: () => irASitio(['enunciados', e]) }; if (/^Envío/.test(x.original)) return { texto: 'Ir a Ajustes', al: () => { ajustes.irA('envio'); aFicha(); irA('ajustes'); } };
    if (/pestaña 5/.test(x.original)) return { texto: 'Ir a Ajustes', al: () => { ajustes.irA('botones'); aFicha(); irA('ajustes'); } }; if (b >= 0) return { texto: 'Ir al bloque', al: () => irASitio(['bloques', b]) };
    return /pestaña 2/.test(x.original) ? { texto: 'Ir a los bloques', al: () => irASitio(['bloques', 0]) } : /título|tiempo/.test(x.original) ? { texto: 'Ir a Examen', al: () => irASitio(['config']) } : null;
}
const aNormas = t => normas.enVentana((/la cita «([^»]*)/.exec(t) || ['', ''])[1]);
const ayuda = () => util.ayuda(doc.datos ? apartado : undefined);
preguntas.conectar({
    aFicha, aEnunciado: i => irASitio(['enunciados', i]), aBloque: i => irASitio(['bloques', i]), aNormas, impugnaciones: clave => impugnaciones(irAPregunta, clave),
    otraLey: x => otraLey(x.cita, () => aNormas(x.original)), importar: () => util.importar(aPreguntas), exportar: util.exportar, plantilla: () => util.dePlantilla(aPreguntas), copiar: () => util.copiarDe(aPreguntas), banco: () => banco(aPreguntas)
});

/* ───────── dibujar ───────── */
const principalDe = { examen: () => doc.sel.examen + doc.sel.bloque, enunciados: () => doc.sel.enunciado, preguntas: () => doc.sel.pregunta, ajustes: () => doc.sel.ajustes };
async function repintar() {
    if (!cuerpo) return;
    if (!doc.datos) {
        clavePintada = ''; abierto = null; repaso.olvidar(); vista.olvidar(); senales.cargar(); vaciar(izquierda); if (cuerpo.className !== 'inicio') vaciar(cuerpo); cuerpo.className = 'inicio'; aFicha(); cab();
        return inicio(cuerpo, paraIr, () => !doc.datos && !!cuerpo);
    }
    /* recién abierto: por donde se dejó la última vez */
    if (abierto !== (doc.ruta || '-')) {
        const deNuevo = abierto === '-' && doc.ruta; abierto = doc.ruta || '-'; clavePintada = ''; repaso.olvidar();
        if (!deNuevo) { const [k, n] = prefs.leer('sitios', {})[doc.ruta] || [doc.datos.preguntas.length ? 'preguntas' : 'examen', 0]; apartado = APARTADOS.some(a => a[0] === k) ? k : 'preguntas'; if (n < doc.datos.preguntas.length) { doc.sel.pregunta = n; doc.sel.marcadas = [n]; } aFicha(); vista.olvidar(); }
        senales.cargar();
    }
    recordar();
    const clave = apartado + ':' + principalDe[apartado](), mismoApartado = clavePintada.split(':')[0] === apartado, a = document.activeElement, enCaja = a && a.closest && a.closest('.caja[data-campo]');
    const foco = enCaja && cuerpo.contains(a) ? '.caja[data-campo="' + enCaja.dataset.campo + '"]' : a && a.dataset && a.dataset.foco && marco.contains(a) ? '[data-foco="' + a.dataset.foco + '"]' : a && a.classList.contains('lista') && marco.contains(a) ? '.izquierda .lista' : null, seleccion = a && a.dataset && a.dataset.foco === 'buscar' ? a.selectionStart : null;
    const alto = cuerpo.scrollTop, altoPagina = scrollY, lista = izquierda.querySelector('.lista'), altoLista = lista ? lista.scrollTop : 0;
    const { lista: l, ficha } = APARTADOS.find(p => p[0] === apartado)[2].pintar(); cuerpo.className = 'derecha a-' + apartado; vaciar(izquierda, l); vaciar(cuerpo, ficha); izquierda.dataset.k = apartado;
    const n = izquierda.querySelector('.lista'); if (n) { if (mismoApartado) n.scrollTop = altoLista; const e = n.querySelector('.actual, .elegida'); if (e && (e.offsetTop < n.scrollTop || e.offsetTop + e.offsetHeight > n.scrollTop + n.clientHeight)) n.scrollTop = e.offsetTop - n.clientHeight / 3; }
    const e = foco && marco.querySelector(foco); if (e && !e.disabled) { if (e.caja) e.caja.enfocar(true); else { e.focus({ preventScroll: true }); if (seleccion !== null) e.setSelectionRange(seleccion, seleccion); } }
    /* de una pregunta a otra se sigue a la misma altura: así se repasan, por ejemplo, todas las motivaciones */
    cuerpo.scrollTop = mismoApartado ? alto : 0; if (MOVIL.matches && marco.dataset.vista === 'ficha') scrollTo(0, clave === clavePintada || (mismoApartado && apartado === 'preguntas') ? altoPagina : 0);
    clavePintada = clave; cab(); vista.ir();
}
alCambiar(que => {
    if (!cuerpo) return;
    if (que === 'todo') { repintar(); if (doc.datos) { repaso.pronto(clavePintada && repaso.repaso.listo ? 150 : 0); if (!vista.alDia(doc.vuelta)) vista.refrescar(); } return; }
    if (que === 'buenos') { if (doc.datos) repaso.pronto(0); return; }
    if (que === 'señales') { if (apartado === 'preguntas' && doc.datos) { if (senales.filtro(doc.sel.filtro)) repaso.pronto(0); preguntas.trasSenales(); } return; }
    cab(); if (que === 'campo') { repaso.pronto(); vista.alDia(doc.vuelta); vista.refrescar(); }
});
repaso.alRepasar(() => { if (!cuerpo || !doc.datos) return; if (apartado === 'preguntas') preguntas.trasRepaso(); cab(); });
MOVIL.addEventListener('change', () => { if (cuerpo) cab(); });

/* ───────── atajos ───────── */
document.addEventListener('keydown', e => {
    if (!cuerpo) return; const c = (e.ctrlKey || e.metaKey) && !e.altKey, alt = e.altKey && !e.ctrlKey && !e.metaKey, k = e.key.toLowerCase(), en = document.activeElement, ventanaAbierta = !!document.querySelector('dialog[open], .ocupado');
    const hacer = fn => { e.preventDefault(); if (!ventanaAbierta) fn(); }, escribiendo = en && en.matches('input:not([type=checkbox]):not([type=radio]):not([type=color]), textarea, select, [contenteditable]');
    if (c && k === 's') return hacer(() => { if (doc.datos) archivo.guardar(e.shiftKey ? { como: true } : null); });
    if (c && k === 'o') return hacer(archivo.ventanaAbrir);
    if (e.key === 'F1') return hacer(ayuda);
    if (c && k === 'k' && !aspecto.rapido()) return hacer(() => buscarOrden(ordenes()));
    if (alt && e.code === 'KeyN') return hacer(() => supuestoNuevo());
    if (e.key === '?' && !escribiendo) return hacer(util.atajos);
    if (c && k === 'f') return hacer(() => buscar(irAOtro));
    if (!doc.datos || ventanaAbierta) return;
    if (e.key === 'F6') return hacer(vista.ver);
    if (alt && e.code === 'KeyC' && !MOVIL.matches) return hacer(() => soloLaFicha(!aspecto.concentrado()));
    if (c && e.shiftKey && k === 'm') return hacer(() => texto.ponerMarcas(!texto.marcasVisibles()));
    if (alt && e.code === 'KeyP') return hacer(() => { aFicha(); if (apartado !== 'preguntas') { apartado = 'preguntas'; clavePintada = ''; } preguntas.anadir(); });
    if (alt && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && en && en.closest('.izquierda .lista')) { const m = APARTADOS.find(a => a[0] === apartado)[2].mover; if (m) return hacer(() => m(e.key === 'ArrowUp' ? -1 : 1)); }
    if (apartado === 'preguntas') {
        if (c && e.key === 'Enter') return hacer(() => preguntas.paso(e.shiftKey ? -1 : 1));
        if (alt && (e.key === 'PageUp' || e.key === 'PageDown')) return hacer(() => preguntas.paso(e.key === 'PageUp' ? -1 : 1));
        if (alt && /^(Digit|Numpad)[1-7]$/.test(e.code)) return hacer(() => preguntas.marcarCorrecta(+e.code.slice(-1) - 1));
    }
    if (c && (k === 'z' || k === 'y') && !escribiendo) return hacer(() => deshacer(k === 'y' || e.shiftKey));
});
addEventListener('beforeunload', e => { if (doc.datos && doc.sucio) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('error', e => { if (e.message && !/ResizeObserver/.test(e.message)) estado('Fallo del editor: ' + e.message, 'mal'); });
addEventListener('unhandledrejection', e => estado('Fallo del editor: ' + (e.reason && e.reason.message || e.reason), 'mal'));

empezar();
