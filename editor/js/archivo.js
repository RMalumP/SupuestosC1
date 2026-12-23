/* ABRIR, GUARDAR Y EMPEZAR SUPUESTOS */
import { h, ventana, elegir, confirmar, avisar, ocupado, estado, entrada, campo, opciones, vaciar, prefs, boton } from './ui.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import * as almacen from './almacen.js';
import * as fotos from './imagenes.js';
import { terminar } from './texto.js';
import * as pendiente from './pendiente.js';
import { tirarSupuesto, DIAS } from './papelera.js';
import { pedirAlta } from './nuevo.js';
import { doc, avisar as avisarDoc, alCambiar, poner, guardado, guardadoSolo, sinBorrador, borrador, clave, cerrar, conImagenes } from './documento.js';

conImagenes(fotos.deBorrador);
export const nombreDe = ruta => (ruta || '').replace(/^supuestos\//, '').replace(/\.html$/, '');
const cuando = t => new Date(t).toLocaleString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const fallo = (titulo, e) => avisar(titulo, e.message || String(e));

/* ¿Se puede dejar lo que hay abierto? */
export async function soltar() {
    await terminar(); if (enCurso) await enCurso; if (!doc.datos || !doc.sucio) return true;
    if (await guardarSolo()) return true;
    const r = await elegir('Cambios sin guardar', '«' + (doc.datos.config.titulo || 'Supuesto nuevo') + '» tiene cambios sin guardar.', [{ texto: 'Cancelar', valor: null }, { texto: 'No guardar', valor: 'no', clase: 'peligro' }, { texto: 'Guardar', valor: 'si', clase: 'principal' }]);
    if (r === 'si') return guardar();
    if (r === 'no') { await sinBorrador(doc.ruta); return true; }
    return false;
}

/* ───────── guardado automático ─────────
   A los cuatro segundos de parar, lo que se ha cambiado se guarda en este navegador sin preguntar nada y sin
   redibujar. Solo cuando no hay nada que decidir: el supuesto ya existe, su página está al día y no ha
   cambiado por otro lado. Si no, se queda el borrador y hay que pulsar «Guardar». */
const ESPERA = 4000; let esperaSolo, guardandoSolo = null, falloSolo = '';
export const seGuardaSolo = () => !!doc.datos && !!doc.ruta && doc.modo === 'json' && !doc.atrasado && doc.base === proyecto.huellaAqui(doc.ruta) && !falloSolo;
export async function guardarSolo() {
    clearTimeout(esperaSolo); if (guardandoSolo) await guardandoSolo; if (!doc.sucio) return true; if (guardando || !seGuardaSolo()) return false;
    const ruta = doc.ruta, vuelta = doc.vuelta;
    guardandoSolo = (async () => {
        try {
            const r = await py.llamar('guardar_solo', { datos: doc.datos }); await proyecto.recoger(r.cambios);
            if (doc.ruta !== ruta) return true; doc.base = proyecto.huellaAqui(ruta); if (guardadoSolo(r.imagenes, vuelta)) await sinBorrador(ruta); return !doc.sucio;
        } catch (e) { falloSolo = e.message; estado('No se ha podido guardar solo: ' + e.message + ' Pulsa «Guardar».', 'mal'); avisarDoc('estado'); return false; }
    })();
    const ok = await guardandoSolo; guardandoSolo = null; return ok;
}
alCambiar(() => { clearTimeout(esperaSolo); if (doc.sucio && seGuardaSolo()) esperaSolo = setTimeout(guardarSolo, ESPERA); });

export const cuandoSale = t => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(/\.(?=,)/, '');
/* ───────── lista de supuestos (al entrar y en «Abrir») ───────── */
/* Lo de su tarjeta del menú. Las preguntas se cuentan de verdad en cuanto «Pendiente» ha mirado todos los supuestos */
function datosDe(x) {
    const y = pendiente.de(x.ruta), n = y ? y.preguntas : +x.preguntas, d = /^\d{4}-\d\d-\d\d$/.test(x.publicado) && new Date(x.publicado + 'T12:00');
    return [x.ref, n && n + (n === 1 ? ' pregunta' : ' preguntas'), d && 'publicado el ' + d.toLocaleDateString('es-ES', Object.assign({ day: 'numeric', month: 'short' }, d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }))].filter(Boolean).join(' · ');
}
/* Enseñarlo u ocultarlo en la portada de la web, sin pasar por «Menú de inicio» */
/* El que está abierto: que no salga en el menú de la web, aunque se publique */
export async function ocultarAbierto(si) {
    try { await ensenarEnLaWeb({ archivo: nombreDe(doc.ruta), titulo: doc.datos.config.titulo || nombreDe(doc.ruta) }, !si); doc.oculto = si; avisarDoc('estado'); return true; } catch (e) { fallo('No se ha podido cambiar', e); return false; }
}
async function ensenarEnLaWeb(x, si) {
    const r = await py.llamar('menu_ocultar', { archivo: x.archivo, oculto: !si }); await proyecto.recoger(r.cambios); x.oculto = !si; avisarDoc('estado');
    estado('«' + x.titulo + '» ' + (si ? 'saldrá' : 'dejará de salir') + ' en el menú de la web. ' + proyecto.comoSale());
}
export async function lista(alElegir, alBuscar) {
    const [todos, borradores] = await Promise.all([py.llamar('supuestos'), almacen.todos('borradores')]);
    const sitio = h('div.supuestos'), conBorrador = new Set(borradores.map(b => b.clave)), nuevo = borradores.find(b => !b.ruta);
    const manda = !!proyecto.p.quien.propone, SITUACION = { pendiente: manda ? 'Sin enviar' : 'Sin publicar', subido: manda ? 'Enviados a revisión' : 'Para revisar', programado: 'Programados', mirar: 'Con algo que mirar' }, filtros = h('div.filtros', { role: 'group', 'aria-label': 'Ver solo' }); let ultima = '', solo = null;
    const esta = (x, k) => k === 'mirar' ? pendiente.cuantosDe(x.ruta) > 0 : proyecto.estadoDe(x.ruta) === k;
    const fijar = x => { const l = prefs.leer('fijados', []), y = l.includes(x.ruta); prefs.poner('fijados', y ? l.filter(r => r !== x.ruta) : l.concat(x.ruta)); pintar(ultima); const b = sitio.querySelector('[data-fijar="' + x.ruta + '"]'); if (b) b.focus(); estado(y ? 'Ya no está fijado.' : 'Fijado arriba, en este navegador.'); };
    const cambiarVista = async x => { try { await ensenarEnLaWeb(x, x.oculto); pintar(ultima); const b = sitio.querySelector('[data-ocultar="' + x.ruta + '"]'); if (b) b.focus(); } catch (e) { estado(e.message, 'mal'); } };
    const pintar = q => {
        ultima = q; const hay = Object.keys(SITUACION).filter(k => k === solo || todos.some(x => esta(x, k)));
        vaciar(filtros, hay.length > 0 && [boton('Todos', () => { solo = null; pintar(ultima); }, { clase: 'filtro-chip', 'aria-pressed': String(!solo) }), hay.map(k => boton(SITUACION[k] + ' (' + todos.filter(x => esta(x, k)).length + ')', () => { solo = solo === k ? null : k; pintar(ultima); }, { clase: 'filtro-chip', 'aria-pressed': String(solo === k) }))]); filtros.hidden = !hay.length;
        const t = q.trim().toLowerCase().split(/\s+/).filter(Boolean), vale = x => (!solo || esta(x, solo)) && t.every(p => (x.titulo + ' ' + x.ref + ' ' + x.desc + ' ' + x.archivo).toLowerCase().includes(p));
        const grupos = new Map(), fijos = prefs.leer('fijados', []), entero = !t.length && !solo, delante = entero ? fijos.map(r => todos.find(x => x.ruta === r)).filter(Boolean) : [], hace = !entero || todos.length < 9 ? [] : prefs.leer('recientes', []).filter(r => !fijos.includes(r)).map(r => todos.find(x => x.ruta === r)).filter(Boolean); if (delante.length) grupos.set('Fijados', delante); if (hace.length) grupos.set('Abiertos hace poco', hace); todos.filter(vale).forEach(x => { if (!grupos.has(x.grupo)) grupos.set(x.grupo, []); grupos.get(x.grupo).push(x); });
        vaciar(sitio, nuevo && !t.length && h('section', h('h3', 'Sin guardar'), h('button.tarjeta', { type: 'button', onclick: () => alElegir(null, nuevo) }, h('b', nuevo.datos.config.titulo || 'Supuesto nuevo'), h('span.menudo', 'Borrador del ' + cuando(nuevo.t)))),
            [...grupos].map(([g, l]) => h('section', h('h3', g), l.map(x => {
                const e = proyecto.estadoDe(x.ruta);
                return h('div.con-fijar', h('button.tarjeta', { type: 'button', 'data-ruta': x.ruta, title: x.archivo, onclick: () => alElegir(x.ruta) }, h('b', x.titulo), h('span.menudo', datosDe(x)),
                    h('span.chips', x.oculto && h('span.chip', 'oculto en el menú'), conBorrador.has(x.ruta) && h('span.chip.sucio', 'borrador sin guardar'), e === 'pendiente' && h('span.chip.pendiente', proyecto.p.quien.propone ? 'sin enviar' : 'sin publicar'), e === 'subido' && h('span.chip.subido', proyecto.p.quien.propone ? 'enviado a revisión' : 'para revisar'), e === 'programado' && h('span.chip.subido', 'sale el ' + cuandoSale(proyecto.programadoDe(x.ruta).cuando)), pendiente.etiquetas(x.ruta))),
                    alBuscar && x.enMenu && boton(x.oculto ? 'Mostrar' : 'Ocultar', () => cambiarVista(x), { clase: 'ver-ocultar' + (x.oculto ? ' mostrar' : ''), 'data-ocultar': x.ruta, 'aria-label': (x.oculto ? 'Mostrar en la web «' : 'Ocultar en la web «') + x.titulo + '»', title: x.oculto ? 'Que salga en el menú de la web' : 'Que no salga en el menú de la web (se sigue abriendo con su enlace)' }),
                    boton(fijos.includes(x.ruta) ? '★' : '☆', () => fijar(x), { clase: 'fijar', 'data-fijar': x.ruta, 'aria-pressed': String(fijos.includes(x.ruta)), 'aria-label': (fijos.includes(x.ruta) ? 'Quitar de arriba «' : 'Fijar arriba «') + x.titulo + '»', title: fijos.includes(x.ruta) ? 'Quitar de arriba' : 'Fijar arriba' }));
            }))), !grupos.size && h('p.vacio', 'Ninguno coincide.'));
    };
    pintar('');
    return Object.assign(h('div.lista-supuestos', entrada('', q => { pintar(q); if (alBuscar) alBuscar(q); }, { type: 'search', placeholder: 'Buscar supuesto…', 'aria-label': 'Buscar supuesto', autofocus: !alBuscar, clase: 'buscador' }), filtros, sitio), { repintar: () => pintar(ultima), rutas: todos.map(x => x.ruta) });
}
export async function ventanaAbrir() {
    if (!await soltar()) return;
    let v; const cuerpo = await lista((ruta, b) => { v.cerrar(null); if (ruta) abrir(ruta, true); else recuperar(b); }).catch(e => { fallo('Abrir', e); return null; });
    if (cuerpo) v = ventana({ titulo: 'Abrir un supuesto', cuerpo, ancho: 'ancha', botones: [{ texto: 'Cancelar', valor: null }] });
}

/* Vuelve a la portada (lo abierto ya se ha guardado o se ha dicho que no) */
export function salirDelSupuesto() { fotos.olvidar(); cerrar(); enDireccion(); }

/* ───────── abrir ───────── */
const enDireccion = () => { try { history.replaceState(null, '', doc.ruta ? '#' + nombreDe(doc.ruta) : location.pathname); } catch (e) { /* da igual */ } };
export async function abrir(ruta, yaSoltado) {
    if (!yaSoltado && !await soltar()) return false;
    try {
        if (proyecto.chocaAlAbrir(ruta)) {
            const r = await elegir('Ha cambiado en los dos sitios', '«' + nombreDe(ruta) + '» tiene cambios guardados en este navegador y, mientras tanto, también ha cambiado lo publicado.\n\n¿Con cuál te quedas?', [{ texto: 'Con lo publicado', valor: 'alli' }, { texto: 'Con lo de este navegador', valor: 'aqui', clase: 'principal' }]);
            if (!r) return false; if (r === 'alli') await proyecto.descartar([ruta]);
        }
        const d = await ocupado('Abriendo…', async () => { await proyecto.imagenesDe(nombreDe(ruta)); return py.llamar('abrir', { ruta }); });
        fotos.olvidar(); falloSolo = ''; doc.base = proyecto.huellaAqui(ruta); poner(d); doc.base = proyecto.huellaAqui(ruta); enDireccion(); prefs.poner('recientes', [ruta].concat(prefs.leer('recientes', []).filter(r => r !== ruta)).slice(0, 4));
        const b = await almacen.leer('borradores', clave(ruta)); if (b) await ofrecer(b);
        if (d.modo === 'js-sin-config') await avisar('Plantilla antigua', 'Este archivo usa la plantilla antigua: el título, la referencia, el ámbito y los minutos están escritos a mano dentro del HTML.\n\nLos enunciados y las preguntas se guardan bien, pero los cambios del apartado «Examen» no se aplicarán.');
        return true;
    } catch (e) { fallo('No se ha podido abrir', e); return false; }
}
async function ofrecer(b) {
    const cambiado = b.base && b.base !== doc.base ? '\n\nOjo: el archivo ha cambiado después de ese borrador. Si lo recuperas y guardas, se queda lo del borrador.' : '';
    const r = await elegir('Hay un borrador', 'La última vez se quedaron cambios sin guardar (' + cuando(b.t) + ').' + cambiado, [{ texto: 'Descartarlo', valor: 'no', clase: 'peligro' }, { texto: 'Recuperar', valor: 'si', clase: 'principal' }]);
    if (r === 'no') return sinBorrador(b.ruta);
    if (r === 'si') { await fotos.recuperar(b.imagenes); await proyecto.imagenesDeDatos(b.datos); poner({ datos: b.datos, ruta: doc.ruta, modo: doc.modo, atrasado: doc.atrasado }, true); estado('Borrador recuperado. Guárdalo para conservarlo.'); }
}
/* Un supuesto nuevo que se quedó sin guardar */
export async function recuperar(b) {
    try { const d = await py.llamar('nuevo', { datos: b.datos }); await fotos.recuperar(b.imagenes); await proyecto.imagenesDeDatos(b.datos); fotos.olvidar(); poner(d, true); doc.base = null; enDireccion(); estado('Borrador recuperado. Guárdalo para ponerle nombre.'); } catch (e) { fallo('No se ha podido recuperar', e); }
}
/* nombre: el que se propone al guardarlo */
export async function nuevo(yaSoltado, datos, mensaje, nombre) {
    if (!yaSoltado && !await soltar()) return false;
    const b = await almacen.leer('borradores', clave(null));
    if (b && !await confirmar('Hay un supuesto nuevo sin guardar', '«' + (b.datos.config.titulo || 'Sin título') + '», del ' + cuando(b.t) + '. Si empiezas otro, ese borrador se pierde.', 'Empezar otro', true)) return false;
    try { await sinBorrador(null); const d = await py.llamar('nuevo', datos ? { datos } : {}); if (datos) await proyecto.imagenesDeDatos(datos); fotos.olvidar(); poner(d, !!datos); doc.nombre = nombre || null; doc.base = null; enDireccion(); if (datos) borrador(); estado(mensaje || 'Supuesto nuevo en blanco. Empieza por «Examen».'); return true; } catch (e) { fallo('No se ha podido empezar', e); return false; }
}

/* Empieza otro con lo mismo que el abierto */
export async function duplicar() {
    if (!await soltar()) return; const d = structuredClone(doc.datos); d.config.titulo = (d.config.titulo + ' (copia)').trim();
    await nuevo(true, d, 'Copia sin guardar: cambia el título y la referencia, y guárdala con otro nombre.');
}

/* ───────── guardar (en este navegador) ───────── */
async function pedirSitioMenu(ruta, letra) {
    const sitios = await py.llamar('destinos_menu'); if (!sitios.length) return null;
    let clave_ = (sitios.find(s => s.clave === 'generales/avanzados') || sitios[0]).clave;
    const e = entrada(letra, () => {}, { clase: 'corto', maxlength: 4 });
    const r = await ventana({ titulo: 'Añadir al menú principal', cuerpo: [h('p', '«' + nombreDe(ruta) + '» todavía no está en el menú de la web. ¿Dónde lo pongo?'), opciones('sitio', sitios.map(s => [s.clave, s.texto]), clave_, v => { clave_ = v; }), campo({ titulo: 'Texto del círculo (1 a 4 caracteres)', control: e })], botones: [{ texto: 'Ahora no', valor: 'no' }, { texto: 'Añadir al menú', valor: 'si', clase: 'principal' }] }).cerrada;
    return r === null ? undefined : r === 'si' ? { clave: clave_, letra: e.value } : null;
}
export const decirCreado = n => estado('Creado' + (n ? ' con ' + n + (n === 1 ? ' pregunta' : ' preguntas') : '') + '. ' + proyecto.comoSale());
/* opciones: {como: pedir nombre, alta: {ruta, menu} ya elegidos, plantillaNueva: pasar a la plantilla nueva} */
let guardando = false, enCurso = null;
export async function guardar(o) { const yo = guardarYa(o); if (!enCurso) enCurso = yo; const ok = await yo; if (enCurso === yo) enCurso = null; return ok; }
async function guardarYa(o) {
    o = o || {}; if (!doc.datos || guardando) return false; clearTimeout(esperaSolo); if (guardandoSolo) await guardandoSolo; guardando = true;
    try {
        await terminar();
        const alta = o.alta || (o.como || !doc.ruta ? await pedirAlta({ titulo: doc.datos.config.titulo, nombre: doc.ruta ? nombreDe(doc.ruta) + '_copia' : doc.nombre, conMenu: true }) : null), ruta = alta ? alta.ruta : doc.ruta; if (!ruta) return false;
        const a = await py.llamar('antes_de_guardar', { datos: doc.datos, ruta });
        if (a.existe && !await confirmar('Ya existe', 'Ya hay un supuesto que se llama «' + nombreDe(ruta) + '». Si sigues, lo sustituyes por este.', 'Sustituirlo', true)) return false;
        if (ruta === doc.ruta && doc.base !== proyecto.huellaAqui(ruta) && !await confirmar('El archivo ha cambiado por otro lado', '«' + nombreDe(ruta) + '» se ha modificado después de abrirlo aquí (por ejemplo, al traer lo último publicado).\n\nSi guardas, esos cambios se pierden y se queda lo que ves en el editor.', 'Guardar de todas formas', true)) return false;
        if (a.pierdeBloques && !o.plantillaNueva) {
            const r = await elegir('La plantilla clásica no tiene bloques', 'Este archivo usa la plantilla clásica, que solo guarda una lista de preguntas seguidas.\n\nSi guardas así se pierden los bloques, sus colores, su baremo, la sección de teoría y los ajustes de botones y envío.', [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar así', valor: 'asi', clase: 'peligro' }, { texto: 'Pasar a la plantilla nueva', valor: 'nueva', clase: 'principal' }]);
            if (!r) return false; if (r === 'nueva') o.plantillaNueva = true;
        }
        if (a.graves.length && !o.alta && !await confirmar('Hay errores graves', 'Antes de guardar conviene arreglar:\n\n' + a.graves.slice(0, 10).map(x => '· ' + x).join('\n\n') + (a.graves.length > 10 ? '\n\n…y ' + (a.graves.length - 10) + ' más.' : ''), 'Guardar de todas formas')) return false;
        let alDia = true;
        if (a.atrasado) {
            const r = await elegir('Poner la página al día', 'Este supuesto se creó con una versión anterior de la plantilla y su página no tiene las mejoras posteriores.\n\n¿Rehacerla con la plantilla actual? No se toca ni una pregunta: solo cambia el armazón.', [{ texto: 'Dejarla como está', valor: 'no' }, { texto: 'Ponerla al día', valor: 'si', clase: 'principal' }]);
            if (!r) return false; alDia = r === 'si';
        }
        let menu = null;
        if (!a.enMenu) { menu = alta ? alta.menu : await pedirSitioMenu(ruta, a.letra); if (menu === undefined) return false; }
        const antigua = doc.ruta, r = await py.llamar('guardar', { datos: doc.datos, ruta, al_dia: alDia, plantilla_nueva: !!o.plantillaNueva, menu });
        await proyecto.recoger(r.cambios); await sinBorrador(antigua); fotos.olvidar(); falloSolo = ''; doc.base = proyecto.huellaAqui(ruta); guardado(r); enDireccion();
        const sinCambio = !proyecto.estadoDe(ruta); if (!o.callado) estado(sinCambio ? 'Guardado: es igual que lo publicado.' : 'Guardado en este navegador' + (r.menu === 'añadido' ? ' y añadido al menú' : '') + '. ' + proyecto.comoSale());
        if (String(r.menu).startsWith('error')) await avisar('Menú principal', 'El supuesto se ha guardado, pero no he podido tocar su tarjeta del menú:\n\n' + r.menu.slice(7));
        if (r.faltanImagenes.length) await avisar('Imágenes que faltan', 'El supuesto se ha guardado, pero no encuentro estas imágenes. No se verán hasta que las vuelvas a añadir:\n\n' + r.faltanImagenes.slice(0, 10).map(x => '· ' + x).join('\n\n'));
        return true;
    } catch (e) { await fallo('No se ha podido guardar', e); return false; } finally { guardando = false; }
}

/* ───────── volver a lo de GitHub, traer lo último, cambiar de rama ───────── */
export async function descartar() {
    const ruta = doc.ruta; if (!ruta) return;
    if (!proyecto.estadoDe(ruta) && !doc.sucio) return estado('Este supuesto está igual que lo publicado.');
    if (!await confirmar('Descartar los cambios', 'Se pierden los cambios de «' + nombreDe(ruta) + '» que hay en este navegador y se vuelve a lo que hay ' + (proyecto.p.rama === proyecto.p.principal ? 'publicado en la web' : 'en la rama «' + proyecto.p.rama + '»') + '.', 'Descartar', true)) return;
    try {
        await sinBorrador(ruta); await proyecto.descartarSupuesto(ruta); doc.sucio = false;
        if (proyecto.huellaAqui(ruta)) await abrir(ruta, true); else { cerrar(); enDireccion(); estado('Descartado: ese supuesto aún no estaba publicado.'); }
    } catch (e) { fallo('No se ha podido descartar', e); }
}
/* El menú o las normas también habían cambiado en la web y se han juntado los dos cambios */
export async function contarJuntados(l) {
    const malos = l.filter(x => x.choques.length); if (!l.length) return;
    if (!malos.length) return estado('El menú o las normas también habían cambiado en la web: se han juntado los dos cambios.');
    await avisar('Cambiado en los dos sitios', 'Se han juntado los cambios, pero en esto habéis tocado lo mismo y se queda lo de este navegador. Revísalo antes de publicar:\n\n' + malos.flatMap(x => x.choques).slice(0, 12).map(x => '· ' + x).join('\n'));
}
export async function traer(rama) {
    try {
        await borrador(); if (doc.sucio) await guardarSolo(); const antes = proyecto.p.commit, ruta = doc.ruta;
        const juntados = await ocupado('Mirando si hay algo nuevo…', decir => proyecto.actualizar(rama, (n, t) => decir('Trayendo archivos… ' + n + ' de ' + t)));
        estado(antes === proyecto.p.commit ? 'Ya tenías lo último.' : 'Traído lo último de «' + proyecto.p.rama + '».'); await contarJuntados(juntados);
        avisarDoc(doc.datos ? 'estado' : 'todo'); if (!ruta || doc.ruta !== ruta || doc.base === proyecto.huellaAqui(ruta)) return true;
        if (!proyecto.huellaAqui(ruta)) { await avisar('Ya no está', '«' + nombreDe(ruta) + '» no existe en «' + proyecto.p.rama + '». Si lo guardas, se volverá a crear.'); return true; }
        if (!doc.sucio) { await abrir(ruta, true); return true; }
        await avisar('Ha cambiado el supuesto abierto', '«' + nombreDe(ruta) + '» es distinto en la web y aquí tienes cambios sin guardar. Sigues viendo los tuyos: al guardar se te preguntará.');
        return true;
    } catch (e) { fallo('No se ha podido traer', e); return false; }
}
export async function cambiarRama(alCambiar) {
    await traer(); const { ramas, principal, rama } = proyecto.p; let r = rama;
    const lista_ = [[principal, 'La publicada (' + principal + ')']].concat(ramas.filter(x => x.nombre !== principal).map(x => [x.nombre, x.nombre]));
    if (lista_.length === 1) return avisar('Rama de trabajo', 'Solo existe la rama publicada («' + principal + '»). Cuando publiques en una rama del día, podrás seguir trabajando sobre ella desde aquí.');
    const ok = await ventana({ titulo: 'Rama de trabajo', cuerpo: [h('p', 'Elige de dónde se abren los supuestos. Si has publicado en una rama del día y aún no está en la web, elígela aquí para seguir con esos cambios desde otro ordenador.'), opciones('rama', lista_, rama, v => { r = v; })], botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Usar esta rama', valor: true, clase: 'principal' }] }).cerrada;
    if (ok && r !== rama && await cambiarA(r)) alCambiar(r);
}
export async function cambiarA(rama) { if (!await traer(rama)) return false; prefs.poner('rama', rama); avisarDoc('todo'); return true; }

/* ───────── borrar el supuesto abierto ───────── */
export async function borrarSupuesto() {
    const ruta = doc.ruta, n = nombreDe(ruta); if (!ruta) return;
    if (!await confirmar('Borrar el supuesto', '¿Borrar «' + (doc.datos.config.titulo || n) + '» (' + n + '), con sus imágenes y su tarjeta del menú?\n\nDe la web no desaparece hasta que publiques. Se queda ' + DIAS + ' días en la papelera.', 'Borrar', true)) return;
    try {
        await proyecto.imagenesDe(n); await tirarSupuesto(); const r = await py.llamar('borrar_supuesto', { ruta }); await proyecto.recoger(r.cambios); await sinBorrador(ruta); fotos.olvidar(); cerrar(); enDireccion();
        estado(proyecto.estadoDe(ruta) ? 'Borrado en este navegador. ' + proyecto.comoSale() : 'Borrado: todavía no estaba publicado.');
    } catch (e) { fallo('No se ha podido borrar', e); }
}
