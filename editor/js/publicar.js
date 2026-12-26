/* PUBLICAR · lleva a GitHub lo que se ha guardado en este navegador.
   «Publicar» lo pone en la web de un toque; la ventana, para elegir archivos, dejarlo para revisar o ponerle hora.
   Quien no sube a GitHub («propone») usa esta misma ventana para mandárselo a la maestra. */
import { h, ventana, confirmar, avisar, estado, entrada, campo, boton, vaciar, prefs, ocupado, casilla, noticia, cerrarNoticia } from './ui.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { doc, avisar as avisarDoc } from './documento.js';
import * as api from './api.js';
import { guardar, nombreDe, abrir, cuandoSale, ocultarAbierto } from './archivo.js';
import { rapido } from './aspecto.js';
import { esperarWeb, dejarDeMirar, avisarAlSalir, URL_WEB, TARDA } from './salida.js';

const DE_SUPUESTO = /^supuestos\/[^/]+\.html$/, TIPOS = { nuevo: 'nuevo', modificado: 'cambiado', borrado: 'borrado' };
export const nombre = r => r === 'datos/supuestos-datos.js' ? 'Menú de inicio y apartados' : r === 'datos/normas-datos.js' ? 'Normas' : r === proyecto.RESPUESTAS ? 'Respuestas a impugnaciones' : r === 'datos/temas-datos.js' ? 'Temas a la vista' : /^supuestos\/img\//.test(r) ? 'Imagen ' + r.split('/').slice(2).join('/') : /\.html$/.test(r) ? nombreDe(r) : r;
export const cuantos = () => [...proyecto.p.locales.keys()].filter(r => proyecto.estadoDe(r) === 'pendiente').length;
function sugerir(l) {
    const n = t => l.filter(x => x.tipo === t).length; if (l.some(x => x.ruta === proyecto.RESPUESTAS)) { const s = l.filter(x => DE_SUPUESTO.test(x.ruta)); if (l.length === 1 + s.length) return 'Contesto una impugnación' + (s.length ? ' y actualizo ' + s.map(x => x.ruta.split('/').pop()).join(', ') : ''); }
    if (l.length === 1 && l[0].tipo !== 'borrado') return 'Actualizo ' + l[0].ruta.split('/').pop();
    return 'Actualizo ' + l.length + ' archivos (' + n('nuevo') + ' nuevos, ' + n('modificado') + ' modificados, ' + n('borrado') + ' borrados)';
}

/* Una fecha como la quiere el campo «datetime-local»: en la hora de aquí, no en la de Greenwich */
export const paraCampo = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
/* Se mira cada vez, no al cargar la página: entonces todavía no se sabe quién va a entrar */
const luego = () => api.quien().maestra ? 'La web no cambia hasta que la pases tú, en «Editores».' : 'La web no cambia hasta que lo revise quien la lleva.';

/* Los errores que no se pueden publicar, de todas esas páginas */
async function gravesDe(rutas) {
    const malos = [];
    for (const r of rutas.filter(x => DE_SUPUESTO.test(x) && proyecto.huellaAqui(x))) { try { (await py.llamar('graves', { ruta: r })).forEach(x => malos.push(nombreDe(r) + ': ' + x)); } catch (e) { malos.push(nombreDe(r) + ': ' + e.message); } }
    return malos;
}
const listaDe = malos => malos.slice(0, 6).join('  ·  ') + (malos.length > 6 ? '  …' : '');
/* Ya ha salido: no hace falta que salga otra vez a su hora */
async function sinRepetir(rutas) { const { sobran } = proyecto.yaProgramado(rutas); if (sobran.length) await proyecto.quitarProgramadas(sobran).catch(() => {}); }

/* ───────── de un toque ─────────
   Con un supuesto abierto sale ese, con el menú y las normas; desde la portada, todo. Si hay algo que decidir se
   abre la ventana: lo mismo cambiado en dos sitios, o un menú que lleva también otro supuesto nuevo o borrado
   (si el abierto ya estaba en la web, sale él y el menú se queda para después). */
export const deUnToque = () => !proyecto.p.quien.propone && proyecto.p.rama === proyecto.p.principal && proyecto.destinos().some(d => d.clave === 'principal');
let enMarcha = false;
export async function publicar() {
    if (!deUnToque()) return elegirYPublicar(); if (enMarcha) return; enMarcha = true;
    try { if ((doc.sucio || doc.solo) && !await guardar({ callado: true })) return; await aLaWeb(false); } catch (e) { avisar('No se ha podido publicar', e.message); } finally { enMarcha = false; }
}
/* Solo esos archivos (con sus imágenes): lo demás que haya sin publicar se queda como está */
export async function publicarSolo(rutas) {
    const van = rutas.filter(Boolean); if (doc.sucio && !await guardar({ callado: true })) return; if (!van.some(r => proyecto.estadoDe(r) === 'pendiente')) return estado('Hecho.');
    if (!deUnToque()) return elegirYPublicar(); if (enMarcha) return; enMarcha = true;
    try { await aLaWeb(true, false, van); } catch (e) { avisar('No se ha podido publicar', e.message); } finally { enMarcha = false; }
}
/* Lo que mandó un editor y se abrió aquí para retocarlo: cuando ya ha salido todo, se quita solo de la lista de «Editores» */
async function cerrarTomados(rutas) {
    const l = prefs.leer('tomados', []), cerrados = []; if (!l.length) return cerrados; const siguen = [];
    for (const e of l) {
        const faltan = e.faltan.filter(r => !rutas.includes(r) && proyecto.p.locales.has(r)); if (faltan.length || !e.faltan.some(r => rutas.includes(r))) { siguen.push(Object.assign(e, { faltan })); continue; }
        try { await proyecto.cerrarEnvio(e); cerrados.push(e.nombre); } catch (x) { /* ha mandado algo más desde entonces: sigue en la lista */ }
    }
    prefs.poner('tomados', siguen); return cerrados;
}
/* ¿El abierto está en la web igual de visible u oculto que aquí? Si no, el menú tiene que ir con él */
async function comoEnLaWeb(destino) {
    const m = destino.archivos[proyecto.MENU], linea = m && (await proyecto.textoDe(m[0])).split('\n').find(x => x.includes('"archivo": "' + nombreDe(doc.ruta) + '"')); return !linea || /"oculto":\s*true/.test(linea) === !!doc.oculto;
}
async function aLaWeb(todo, repetido, solo) {
    cerrarNoticia(); if (!proyecto.p.locales.size) return estado('No hay nada que publicar: está todo publicado.');
    const r = await ocupado('Publicando…', async decir => {
        const destino = await proyecto.mirar(proyecto.p.principal), filas = proyecto.pendientes(destino).filter(f => !f.ya), mias = filas.filter(f => proyecto.estadoDe(f.ruta) === 'pendiente' && (!solo || solo.includes(f.ruta))); if (!mias.length) return { elegir: true };
        const este = !todo && mias.find(f => f.ruta === doc.ruta), va = f => rutas.includes(f.ruta); let rutas = proyecto.conImagenes(mias.map(f => f.ruta).filter(x => !este || x === doc.ruta || !/^supuestos\//.test(x)), filas);
        const menuDeOtro = () => rutas.includes(proyecto.MENU) && filas.some(f => DE_SUPUESTO.test(f.ruta) && f.tipo !== 'modificado' && !va(f)); if (este && este.tipo === 'modificado' && menuDeOtro() && await comoEnLaWeb(destino)) rutas = rutas.filter(x => x !== proyecto.MENU);
        if (filas.some(f => f.choca && va(f)) || menuDeOtro()) return { elegir: true };
        const malos = await gravesDe(rutas); if (malos.length) return { malos };
        const l = filas.filter(va); try { return { rutas, hecho: await proyecto.publicar({ destino, rutas, mensaje: sugerir(l), subirVersion: prefs.leer('subirVersion', true), avance: decir }) }; } catch (e) { if (e.codigo === 'ha_cambiado' && !repetido) return { otraVez: true }; throw e; }
    });
    if (r.otraVez) return aLaWeb(todo, true, solo); if (r.elegir) return elegirYPublicar();
    if (r.malos) return avisar('No se ha publicado', 'Hay errores graves; arréglalos antes.\n\n' + r.malos.slice(0, 8).map(x => '· ' + x).join('\n\n'));
    await sinRepetir(r.rutas); const cerrados = await cerrarTomados(r.rutas); avisarDoc('estado'); hecho(r.hecho, 'principal', r.rutas, cerrados);
}

export async function elegirYPublicar() {
    const maestra = api.quien().maestra, LUEGO = luego(), manda = !!proyecto.p.quien.propone, VERBO = manda ? 'Enviar' : 'Publicar', verbo = VERBO.toLowerCase(), AHI = manda ? 'lo que ya has enviado' : 'esa rama';
    cerrarNoticia(); if (doc.sucio || doc.solo) { if (!await guardar({ callado: true })) return; }      // el guardado automático no quita las imágenes que sobran ni avisa de los errores
    if (!proyecto.p.locales.size) return estado('No hay nada que ' + verbo + ': está todo ' + (manda ? 'enviado' : 'publicado') + '.');
    const destinos = proyecto.destinos().sort((a, b) => (b.clave === 'principal') - (a.clave === 'principal')), prefe = prefs.leer('destino', destinos[0].clave); let clave = destinos.some(d => d.clave === prefe) ? prefe : destinos[0].clave, destino = null, filas = [], marcadas = new Set(), tocado = false, turno = 0;
    const TEXTO = { envio: () => ['A quien lleva la web', 'Lo revisa y decide qué se publica. No se sube nada a GitHub.'], dia: r => ['Dejarlo para revisar', LUEGO + ' Se guarda en la rama ' + r + '.'], actual: r => ['Dejarlo en la rama con la que trabajas', LUEGO + ' Es ' + r + '.'], principal: () => ['Que salga en la web', 'Se ve en uno o dos minutos. Si te arrepientes, podrás volver atrás.'], hora: () => ['Que salga solo a una hora', proyecto.hayReloj() ? 'Sale aunque no tengas el editor abierto.' : 'Falta poner el reloj en Cloudflare: está en la guía servidor/LEEME-EDITOR.md, «Publicar a una hora».'] };
    const manana = new Date(Date.now() + 86400000); manana.setHours(9, 0, 0, 0); const hora = entrada(paraCampo(manana), () => { aviso.className = 'menudo'; }, { type: 'datetime-local', min: paraCampo(new Date()), step: 600 }), cuando = h('div.cuando', campo({ titulo: 'Día y hora', control: hora }), h('p.menudo', 'Puede tardar hasta diez minutos más. Lo verás en «Calendario», y allí se cambia o se quita.'));
    const lista = h('div.archivos'), aviso = h('p.menudo', { role: 'status' }), mensaje = entrada('', () => { tocado = true; }, { maxlength: 200 });
    const version = casilla('Subir el número de versión (quien tenga la web instalada verá el aviso de «Actualizar»)', prefs.leer('subirVersion', true), v => prefs.poner('subirVersion', v));
    const radios = h('div.opciones', { role: 'radiogroup', 'aria-label': 'Dónde' }, destinos.map(d => h('label.casilla.dos-lineas', h('input', { type: 'radio', name: 'destino', checked: d.clave === clave, disabled: !!d.apagado, onchange: () => { clave = d.clave; rotular(); mirar(); } }), h('span', h('b', TEXTO[d.clave](d.rama)[0]), h('small', TEXTO[d.clave](d.rama)[1])))));
    const bPublicar = boton('', () => subir(), { clase: 'principal' }), rotular = () => { bPublicar.textContent = manda ? VERBO : clave === 'principal' ? 'Publicar en la web' : clave === 'hora' ? 'Programar' : 'Dejar para revisar'; cuando.hidden = clave !== 'hora'; }; rotular();
    const v = ventana({ titulo: VERBO, ancho: 'ancha', cuerpo: [h('h3', manda ? '¿A quién?' : '¿Dónde?'), radios, cuando, doc.ruta && doc.oculto !== null && casilla(h('span', h('b', 'Dejarlo oculto'), h('small', ' «' + (doc.datos.config.titulo || nombreDe(doc.ruta)) + '» no saldrá en el menú de la web. Se abre con su enlace.')), doc.oculto, async (si, el) => { if (!await ocultarAbierto(si)) el.checked = !si; await mirar(); }), h('h3', 'Archivos'), lista, aviso, manda ? campo({ titulo: 'Mensaje (qué has cambiado)', control: mensaje }) : h('details', h('summary', 'Más opciones'), h('div.parte', campo({ titulo: 'Qué has cambiado (queda en el historial)', control: mensaje }), version))], botones: [{ texto: 'Cerrar', valor: null }, bPublicar] });

    async function mirar() {
        const yo = ++turno; bPublicar.disabled = true; aviso.textContent = manda ? 'Mirando qué has enviado ya…' : 'Mirando si ha cambiado algo…'; aviso.className = 'menudo';
        try {
            const d = await proyecto.mirar(destinos.find(x => x.clave === clave).rama); if (yo !== turno) return;
            destino = d; filas = proyecto.pendientes(d); marcadas = new Set(filas.filter(f => !f.ya && !f.choca).map(f => f.ruta)); pintar();
        } catch (e) { if (yo === turno) fallar(e.message); }
    }
    const fallar = t => { aviso.textContent = t; aviso.className = 'error'; bPublicar.disabled = false; };
    function pintar() {
        vaciar(lista, filas.map(f => h('div.archivo', { clase: f.choca ? 'choca' : f.ya ? 'ya' : '' },
            h('label.casilla', h('input', { type: 'checkbox', checked: marcadas.has(f.ruta), disabled: f.ya, onchange: e => { if (e.target.checked) marcadas.add(f.ruta); else marcadas.delete(f.ruta); resumir(); } }), h('span', h('b', nombre(f.ruta)), h('small', f.ya ? (manda ? 'ya enviado' : clave === 'principal' ? 'ya está en la web' : 'ya está para revisar') : TIPOS[f.tipo], f.junta && !f.choca && !f.ya && ' · se junta con lo que ha cambiado en ' + AHI, f.choca && (f.junta ? ' · cambiado en los dos sitios (' + f.choques.join('; ') + '): si lo marcas, en eso se queda lo tuyo' : manda ? ' · enviaste otra cosa desde otro ordenador: si lo marcas, se queda lo de aquí' : ' · también ha cambiado en esa rama: si lo marcas, se queda lo tuyo')))),
            boton('Descartar', () => descartar(f.ruta), { clase: 'enlace', title: 'Tirar este cambio y volver a lo publicado' + (manda ? ' (y retirarlo de lo enviado)' : '') })))); resumir();
    }
    function resumir() {
        const l = filas.filter(f => marcadas.has(f.ruta)); if (!tocado) mensaje.value = l.length ? sugerir(l) : '';
        bPublicar.disabled = !l.length; aviso.className = 'menudo'; aviso.textContent = !filas.length ? 'Nada que ' + verbo + '.' : l.length ? l.length + (l.length === 1 ? ' archivo' : ' archivos') + ' de ' + filas.length + '.' : 'Marca lo que quieras ' + verbo + '.';
    }
    async function descartar(ruta) {
        if (!await confirmar('Descartar', 'Se pierde el cambio de «' + nombre(ruta) + '» y se vuelve a lo publicado.' + (manda ? ' Si ya lo habías enviado, se retira.' : ''), 'Descartar', true)) return;
        try { await (/\.html$/.test(ruta) ? proyecto.descartarSupuesto(ruta) : proyecto.descartar([ruta])); avisarDoc('estado'); if (doc.ruta === ruta && proyecto.huellaAqui(ruta)) await abrir(ruta, true); await mirar(); } catch (e) { fallar(e.message); }
    }
    async function subir(repetido) {
        let rutas = filas.filter(f => marcadas.has(f.ruta)).map(f => f.ruta); if (!rutas.length) return;
        rutas = proyecto.conImagenes(rutas, filas.filter(f => !f.ya)); const sale = new Date(hora.value).getTime();
        if (clave === 'hora') {
            if (!(sale > Date.now())) { hora.focus(); return fallar('Pon un día y una hora que no hayan pasado.'); }
            const { estorban } = proyecto.yaProgramado(rutas); if (estorban.length) return fallar('Parte de esto ya está programado para el ' + cuandoSale(estorban[0].cuando) + (estorban[0].mia ? ', junto con otras cosas. Quítalo antes en «Calendario».' : ' por otra persona.'));
        }
        if (!repetido) {
            const malos = await gravesDe(rutas); if (malos.length) return fallar('Hay errores graves; arréglalos antes de ' + verbo + '. ' + listaDe(malos));
            const pisa = filas.filter(f => f.choca && rutas.includes(f.ruta));
            if (pisa.length && !await confirmar('Se van a sustituir cambios', 'Esto ha cambiado también en ' + (manda ? AHI : '«' + destino.rama + '»') + ' y se quedará lo de aquí:\n\n' + pisa.map(f => '· ' + nombre(f.ruta)).join('\n\n'), VERBO + ' lo mío', true)) return;
        }
        bPublicar.disabled = true;
        try {
            if (clave === 'hora') {
                const f = await ocupado('Programando…', decir => proyecto.programar({ destino, rutas, mensaje: mensaje.value.trim() || sugerir(filas.filter(x => rutas.includes(x.ruta))), subirVersion: version.firstChild.checked, cuando: sale, avance: decir }));
                avisarDoc('estado'); v.cerrar(null); return estado(f ? 'Programado: saldrá solo el ' + cuandoSale(f.cuando) + '.' : 'No había nada que programar: ya estaba igual en la web.');
            }
            const r = await ocupado(manda ? 'Enviando…' : 'Publicando…', decir => proyecto.publicar({ destino, rutas, mensaje: mensaje.value.trim() || sugerir(filas.filter(f => rutas.includes(f.ruta))), subirVersion: version.firstChild.checked, avance: decir }));
            let cerrados = []; if (clave === 'principal') { await sinRepetir(rutas); cerrados = await cerrarTomados(rutas); }
            if (!manda) prefs.poner('destino', clave); avisarDoc('estado'); v.cerrar(null); hecho(r, clave, rutas, cerrados);
        } catch (e) {
            // Alguien ha publicado mientras tanto: se vuelve a mirar y, si no toca lo mismo, se sigue solo
            if (e.codigo === 'ha_cambiado' && !repetido) { const antes = marcadas; await mirar(); if (!filas.some(f => f.choca && antes.has(f.ruta))) { marcadas = new Set([...antes].filter(r => filas.some(f => f.ruta === r && !f.ya))); pintar(); if (marcadas.size) return subir(true); } }
            fallar(e.message);
        }
    }
    mirar();
}
/* La web vuelve a quedar como estaba. No hace falta preguntar: lo cambiado sigue aquí y se puede publicar otra vez */
async function atras(r) {
    cerrarNoticia(); dejarDeMirar(); try { const v = await ocupado('Volviendo a lo de antes…', () => proyecto.volverAtras(r)); avisarDoc('estado'); estado('La web vuelve a como estaba. Tus cambios siguen aquí, sin publicar.'); avisarAlSalir(v, 'La web ya está como antes.'); } catch (e) { avisar('No se ha podido volver atrás', e.message); }
}
function hecho(r, clave, rutas, cerrados = []) {
    if (clave === 'envio') return estado('Enviado. Lo verá quien lleva la web; si lo publica, aquí saldrá como publicado.');
    if (r.sinCambios) return estado('No había nada que publicar: ya estaba igual.');
    const n = r.version ? ' Versión ' + r.version.despues + '.' : ''; if (clave !== 'principal') return noticia('Guardado para revisar en la rama «' + r.rama + '».' + n + ' ' + luego(), [h('a', { href: r.enlace, target: '_blank', rel: 'noopener' }, 'Ver el cambio en GitHub')]);
    const l = rutas.filter(x => DE_SUPUESTO.test(x)), que = l.length === 1 ? '«' + (l[0] === doc.ruta ? (doc.datos.config.titulo || nombre(l[0])).replace(/\.$/, '') : nombre(l[0])) + '»' : l.length ? l.length + ' supuestos' : nombre(rutas[0]), quedan = cuantos();
    /* Mientras no sale, se dice; al salir, el mismo aviso lo cuenta y deja verlo */
    const sale = h('span.sale', r.version ? [h('i.rueda-mini'), 'Saliendo en la web, tarda un minuto más o menos.'] : 'Se ve en la web en uno o dos minutos.'), ver = h('a', { href: URL_WEB + (l.length === 1 && proyecto.huellaAqui(l[0]) ? l[0] : ''), target: '_blank', rel: 'noopener', hidden: true }, 'Verlo en la web');
    if (r.version) esperarWeb(r.version.despues, como => { const sigue = sale.isConnected && !sale.closest('[hidden]'), bien = como === 'sale'; if (sigue) { vaciar(sale, bien ? '✔ Ya se ve en la web.' : TARDA); sale.classList.toggle('mal', !bien); ver.hidden = !bien; } else estado(bien ? '✔ Ya se ve en la web: ' + que + '.' : TARDA, bien ? '' : 'mal'); });
    noticia([h('b', 'Publicado: ' + que + '. '), sale, (l.length === 1 && l[0] === doc.ruta && doc.oculto ? ' Está oculto: no sale en el menú, solo se abre con su enlace.' : '') + n + (cerrados.length ? ' Lo de ' + cerrados.join(' y ') + ' ya no sale en «Editores».' : '')], [ver, boton('Volver atrás', () => atras(r)), quedan > 0 && deUnToque() && boton('Publicar lo demás (' + quedan + ')', async () => { try { await aLaWeb(true); } catch (e) { avisar('No se ha podido publicar', e.message); } }),
        rapido() && boton('Cerrar y volver a la web', () => close(), { clase: 'principal' })]);      // venía de la web a arreglar una pregunta: se vuelve allí
}
