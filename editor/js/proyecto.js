/* EL PROYECTO · los archivos de GitHub más lo que se ha guardado aquí y aún no se ha publicado
   ──────────────────────────────────────────────────────────────────────────────────────────
     arbol     lo que hay en la rama con la que se trabaja: {ruta: [huella, tamaño]}
     locales   lo guardado en este navegador: {ruta: {bytes, sha, base, subido}}
               base    huella que tenía el archivo en GitHub cuando se empezó a cambiar
               subido  {rama: huella} lo último que se ha publicado desde aquí en cada rama
     envio     (quien no sube a GitHub) lo que ha mandado a revisar: {archivos: {ruta: {sha, base}}, …}
     envios    (la maestra) quién le ha mandado cambios
     sabe      lo que hace este servidor y uno sin poner al día no
   Las huellas son las de git, así «es igual que en GitHub» se sabe sin bajar nada. */
import * as api from './api.js';
import * as almacen from './almacen.js';
import * as py from './py.js';

export const p = { repo: '', principal: '', rama: '', commit: '', arbol: {}, ramas: [], locales: new Map(), quien: api.quien(), envio: null, envios: [], sabe: [], programadas: null };
const ENVIO = 'envío', enviado = ruta => p.quien.propone && p.envio ? p.envio.archivos[ruta] : undefined;      // no puede ser el nombre de una rama
const enPython = new Map();                                           // ruta → huella de lo que tiene Python en su copia
const DE_TEXTO = r => /^supuestos\/[^/]+\.html$/.test(r) || /^datos\/[^/]+\.js$/.test(r) || r === 'config/version.js' || r === 'config/impugnaciones-config.js';
const huellaGitHub = r => (p.arbol[r] || [null])[0];
/* Huella de lo que se ve aquí: lo guardado en este navegador o, si no, lo de GitHub */
export const huellaAqui = r => p.locales.has(r) ? p.locales.get(r).sha : huellaGitHub(r);
/* Qué hay que hacer para que lo guardado llegue a la web */
export const comoSale = () => p.quien.propone ? 'Para mandarlo a revisión, pulsa «Enviar».' : 'Para que salga en la web, pulsa «Publicar».';
export const hoy = () => { const d = new Date(), z = x => String(x).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
export const ramaDia = () => 'editor-' + (p.quien.alias ? p.quien.alias + '-' : '') + hoy();

async function porTandas(lista, cuantos, fn) {
    let i = 0; await Promise.all(Array.from({ length: Math.min(cuantos, lista.length) }, async () => { while (i < lista.length) await fn(lista[i++]); }));
}
export async function bajar(sha) {
    const c = await almacen.leer('blobs', sha); if (c) return c.bytes;
    const bytes = await api.blob(sha); almacen.poner('blobs', { sha, bytes }).catch(() => {}); return bytes;
}
/* Deja en la copia de Python esas rutas tal como están en este proyecto */
async function llevar(rutas, avance) {
    const poner = [], quitar = []; let hechas = 0;
    const faltan = rutas.filter(r => enPython.get(r) !== huellaAqui(r));
    await porTandas(faltan, 6, async r => {
        const sha = huellaAqui(r);
        if (!sha) quitar.push(r); else poner.push([r, p.locales.has(r) ? p.locales.get(r).bytes : await bajar(sha)]);
        hechas++; if (avance) avance(hechas, faltan.length);
    });
    await py.escribir(poner); await py.borrar(quitar);
    poner.forEach(([r]) => enPython.set(r, huellaAqui(r))); quitar.forEach(r => enPython.delete(r));
}
const rutasDe = filtro => [...new Set(Object.keys(p.arbol).concat([...p.locales.keys()], [...enPython.keys()]))].filter(filtro);

export async function iniciar(ramaPreferida, avance) {
    (await almacen.todos('locales')).forEach(x => p.locales.set(x.ruta, x));
    return actualizar(ramaPreferida, avance);
}

/* ───────── el menú, las normas y las respuestas cambiados en dos sitios se juntan solos (Py/fusionar.py) ───────── */
export const MENU = 'datos/supuestos-datos.js', NORMAS = 'datos/normas-datos.js', RESPUESTAS = 'datos/impugnaciones-datos.js';
const JUNTABLES = [MENU, NORMAS, RESPUESTAS];
async function juntar(ruta, base, alli, mio) {
    const r = await py.llamar('juntar', { ruta, base: deBytes(base), suyo: deBytes(alli), mio: deBytes(mio) });
    return { bytes: new TextEncoder().encode(r.texto), sha: r.huella, choques: r.choques };
}
/* Un archivo guardado aquí que también ha cambiado allí: {bytes, sha, choques}, o null si no toca o no se puede */
async function juntarLocal(x, alli, rama) {
    if (!JUNTABLES.includes(x.ruta) || !x.sha || !x.base || !alli || [x.sha, x.base, (x.subido || {})[rama]].includes(alli)) return null;
    try { return await juntar(x.ruta, await bajar(x.base), await bajar(alli), x.bytes); } catch (e) { return null; }
}

/* Vuelve a mirar GitHub. Lo guardado aquí se respeta; lo que ya es igual que allí deja de contar como cambio.
   Devuelve lo que se ha tenido que juntar: [{ruta, choques}] */
let sueltaLoLlevado = () => {}; export const antesDeJuntar = fn => { sueltaLoLlevado = fn; };      // lo que se ha seguido en otro aparato no se junta: ya va con lo de allí
export async function actualizar(rama, avance) {
    const e = await api.estado(), juntados = []; p.repo = e.repo; p.principal = e.principal; p.ramas = e.ramas; p.quien = e.quien; p.envio = e.envio || null; p.envios = e.envios || []; p.sabe = e.sabe || [];
    const quiero = rama || p.rama || e.principal, existe = quiero === e.principal || e.ramas.some(r => r.nombre === quiero);
    p.rama = existe ? quiero : e.principal;
    const a = await api.arbol(p.rama); p.commit = a.commit; p.arbol = a.archivos; await recuperarEnvio(); await sueltaLoLlevado();
    for (const x of [...p.locales.values()]) {
        const alli = huellaGitHub(x.ruta), j = await juntarLocal(x, alli, p.rama);
        if (j) { Object.assign(x, { bytes: j.bytes, sha: j.sha, base: alli }); await almacen.poner('locales', x); juntados.push({ ruta: x.ruta, choques: j.choques }); }
        if (x.sha === alli) await olvidar(x.ruta);
    }
    await llevar(rutasDe(DE_TEXTO), avance);
    const vivos = new Set(Object.values(p.arbol).map(x => x[0])); almacen.claves('blobs').then(ks => ks.filter(k => !vivos.has(k)).forEach(k => almacen.quitar('blobs', k))).catch(() => {});
    return juntados;
}
/* Lo que ya se mandó a revisar se sigue viendo en cualquier ordenador, salvo que aquí se haya cambiado después */
async function recuperarEnvio() {
    for (const [ruta, f] of Object.entries(p.quien.propone && p.envio ? p.envio.archivos : {})) {
        const x = p.locales.get(ruta); if (f.sha === huellaGitHub(ruta) || (x && (x.sha === f.sha || x.sha !== (x.subido || {})[ENVIO]))) continue;
        const n = { ruta, sha: f.sha, base: f.base, bytes: f.sha ? await api.miArchivo(f.sha) : null, subido: { [ENVIO]: f.sha }, t: Date.now() };
        p.locales.set(ruta, n); await almacen.poner('locales', n);
    }
}
async function retirar(rutas) { const l = rutas.filter(r => enviado(r)); if (l.length) p.envio = await api.enviar({ cambios: l.map(ruta => ({ ruta, retirar: true })) }); }
async function olvidar(ruta) { p.locales.delete(ruta); await almacen.quitar('locales', ruta); }

/* Las imágenes solo se bajan al abrir su supuesto */
export const imagenesDe = nombre => llevar(rutasDe(r => r.startsWith('supuestos/img/' + nombre + '/')));
/* Las que usan esos datos, aunque sean de otros supuestos (copias y simulacros sin guardar) */
export async function imagenesDeDatos(datos) { for (const n of new Set([...JSON.stringify(datos).matchAll(/"src":"img\/([A-Za-z0-9_-]+)\//g)].map(m => m[1]))) await imagenesDe(n); }

/* Python ha escrito en su copia: lo que cambia respecto a GitHub se guarda en este navegador */
export async function recoger(cambios) {
    const iguales = [];
    for (const [ruta, sha] of Object.entries(cambios || {})) {
        const antes = p.locales.get(ruta), base = antes ? antes.base : huellaGitHub(ruta);
        if (sha) enPython.set(ruta, sha); else enPython.delete(ruta);
        if (sha === huellaGitHub(ruta)) { await olvidar(ruta); iguales.push(ruta); continue; }
        const x = { ruta, sha, base, bytes: sha ? await py.leer(ruta) : null, subido: antes ? antes.subido : {}, t: Date.now() };
        p.locales.set(ruta, x); await almacen.poner('locales', x);
    }
    await retirar(iguales).catch(() => {});                                // sin conexión: se retirará al enviar o al descartar
}
/* Un cambio que toca varios supuestos de una vez, sin abrirlos. volver(): los deja como estaban, menos los que se hayan cambiado
   después, que se devuelven en una lista */
export async function enVarios(nombre, args) {
    const antes = new Map(p.locales), r = await py.llamar(nombre, args); await recoger(r.cambios);
    return Object.assign(r, { volver: async () => {
        const rutas = Object.keys(r.cambios), tocadas = rutas.filter(x => huellaAqui(x) !== r.cambios[x]), l = rutas.filter(x => !tocadas.includes(x));
        for (const x of l) if (antes.has(x)) { p.locales.set(x, antes.get(x)); await almacen.poner('locales', antes.get(x)); } else await olvidar(x);
        await llevar(l); return tocadas;
    } });
}
/* Tira lo guardado aquí de unos archivos y vuelve a lo que hay en GitHub */
export async function descartar(rutas) { await retirar(rutas); for (const r of rutas) await olvidar(r); await llevar(rutas); }
/* Lo mismo con un supuesto entero: la página, sus imágenes y su tarjeta del menú */
export async function descartarSupuesto(ruta) {
    const n = ruta.slice(10, -5); await descartar([...p.locales.keys()].filter(r => r === ruta || r.startsWith('supuestos/img/' + n + '/')));
    if (p.locales.has(MENU) && p.arbol[MENU]) await recoger((await py.llamar('menu_restaurar', { archivo: n, original: deBytes(await bajar(huellaGitHub(MENU))) })).cambios);
    const f = enviado(MENU), x = p.locales.get(MENU); if (f && x && f.sha !== x.sha) await enviar({ rutas: [MENU], mensaje: 'Retiro lo de ' + n, avance: () => {} });      // el menú ya mandado llevaba su tarjeta cambiada
}
/* GitHub ha cambiado un archivo que aquí también está cambiado */
export const chocaAlAbrir = ruta => { const x = p.locales.get(ruta); return !!x && x.base !== huellaGitHub(ruta) && !Object.values(x.subido || {}).includes(huellaGitHub(ruta)); };
export const estadoDe = ruta => { const x = p.locales.get(ruta), f = enviado(ruta); if (x && p.quien.propone) return f && f.sha === x.sha ? 'subido' : 'pendiente'; return !x ? '' : programadoDe(ruta) ? 'programado' : Object.values(x.subido || {}).includes(x.sha) ? 'subido' : 'pendiente'; };

/* ───────── publicar ───────── */
export function destinos() {
    if (p.quien.propone) return [{ clave: 'envio', rama: ENVIO }];
    const d = [{ clave: 'dia', rama: ramaDia() }];
    if (p.rama !== p.principal && p.rama !== ramaDia()) d.push({ clave: 'actual', rama: p.rama });
    return p.quien.directo ? d.concat({ clave: 'principal', rama: p.principal }, p.programadas && (hayReloj() || p.quien.maestra) ? { clave: 'hora', rama: p.principal, apagado: !hayReloj() } : []) : d;
}
/* Cómo está la rama donde se va a publicar: {nueva, commit, archivos}. Una rama del día que no existe sale de la publicada. */
export async function mirar(rama) {
    const e = await api.estado(); p.ramas = e.ramas; p.envio = e.envio || null;
    if (rama === ENVIO) {                                                  // se compara con lo ya mandado; si la web ha cambiado, lo verá quien lo revise
        const archivos = {}; for (const x of p.locales.values()) { const f = enviado(x.ruta), s = f ? f.sha : x.base; if (s) archivos[x.ruta] = [s, 0]; }
        return { rama, nueva: false, archivos, juntos: {} };
    }
    const nueva = rama !== e.principal && !e.ramas.some(r => r.nombre === rama), a = await api.arbol(nueva ? e.principal : rama);
    const juntos = {}; for (const x of p.locales.values()) { const j = await juntarLocal(x, (a.archivos[x.ruta] || [null])[0], rama); if (j) juntos[x.ruta] = j; }
    return { rama, nueva, commit: a.commit, archivos: a.archivos, juntos };
}
export function pendientes(destino) {
    const lista = [...p.locales.values()].map(x => {
        const alli = (destino.archivos[x.ruta] || [null])[0], subido = (x.subido || {})[destino.rama], j = destino.juntos[x.ruta];
        return { ruta: x.ruta, tipo: !x.sha ? 'borrado' : x.base ? 'modificado' : 'nuevo', ya: alli === (j ? j.sha : x.sha), junta: !!j, choques: j ? j.choques : [], choca: j ? j.choques.length > 0 : alli !== x.sha && alli !== x.base && alli !== subido };
    });
    return lista.sort((a, b) => a.ruta < b.ruta ? -1 : 1);
}
const esImagen = r => /^supuestos\/img\//.test(r);
/* Un supuesto se publica siempre con sus imágenes (como imagenes.acompanantes en Python) */
export function conImagenes(marcadas, lista) {
    const carpetas = marcadas.filter(r => /\.html$/.test(r)).map(r => 'supuestos/img/' + r.slice(10, -5) + '/');
    return marcadas.concat(lista.map(x => x.ruta).filter(r => !marcadas.includes(r) && carpetas.some(c => r.startsWith(c))));
}
const deBytes = b => new TextDecoder('utf-8', { ignoreBOM: true }).decode(b);      // el menú empieza con una marca que hay que respetar
const base64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };

const VERSION = 'config/version.js';
export const textoDe = async sha => deBytes(await bajar(sha));
/* La versión que toca, contando desde la más alta de esos árboles */
const siguienteVersion = async arboles => py.llamar('version_siguiente', { textos: await Promise.all([...new Set(arboles.map(a => a[VERSION][0]))].map(async s => deBytes(await bajar(s)))) });

async function enviar({ rutas, mensaje, avance }) {
    const lista = rutas.map(r => p.locales.get(r)).filter(Boolean);
    for (const x of lista) if (x.sha) { avance('Enviando ' + x.ruta.split('/').pop() + '…'); await api.enviarArchivo(x.bytes); }
    p.envio = await api.enviar({ mensaje, cambios: lista.map(x => ({ ruta: x.ruta, sha: x.sha || null, base: x.base || null })) });
    for (const x of lista) { x.subido = Object.assign({}, x.subido, { [ENVIO]: x.sha }); await almacen.poner('locales', x); }
    return { version: null };
}
export async function publicar({ destino, rutas, mensaje, subirVersion, avance }) {
    if (destino.rama === ENVIO) return enviar({ rutas, mensaje, avance });
    const cambios = [], lista = rutas.map(r => p.locales.get(r)).filter(Boolean), juntos = lista.filter(x => destino.juntos[x.ruta]);
    for (const x of lista) {
        if (!x.sha) { if (destino.archivos[x.ruta]) cambios.push({ ruta: x.ruta, borrar: true }); continue; }
        if (!esImagen(x.ruta)) { cambios.push({ ruta: x.ruta, texto: deBytes((destino.juntos[x.ruta] || x).bytes) }); continue; }
        avance('Subiendo ' + x.ruta.split('/').pop() + '…'); const r = await api.subirImagen(base64(x.bytes)); cambios.push({ ruta: x.ruta, sha: r.sha });
    }
    const antes = {}; cambios.forEach(c => { antes[c.ruta] = (destino.archivos[c.ruta] || [null])[0]; });      // para poder volver atrás
    let version = null;
    if (subirVersion) {
        const publicada = p.principal === destino.rama || destino.nueva ? destino.archivos : (await api.arbol(p.principal)).archivos;
        version = await siguienteVersion([destino.archivos, publicada]); cambios.push({ ruta: VERSION, texto: version.texto });
    }
    if (!cambios.length) return { sinCambios: true, version: null };
    avance('Guardando…');
    const r = await api.subir({ rama: destino.rama, padre: destino.commit, mensaje, cambios });
    for (const x of juntos) { const j = destino.juntos[x.ruta]; x.bytes = j.bytes; x.sha = j.sha; await py.escribir([[x.ruta, x.bytes]]); enPython.set(x.ruta, x.sha); }
    for (const x of lista) { x.subido = Object.assign({}, x.subido, { [destino.rama]: x.sha }); if (p.locales.has(x.ruta)) await almacen.poner('locales', x); }
    if (destino.rama === p.rama) await actualizar(p.rama);
    return Object.assign(r, { version, antes });
}
/* ───────── publicar a una hora ─────────
   Lo programado se queda en el servidor, que lo saca a su hora aunque no haya nadie con el editor abierto.
   p.programadas: {reloj, programadas}, o null si el servidor es de antes y no sabe. */
const DE = 'programado:';
export const esperan = () => (p.programadas ? p.programadas.programadas : []).filter(x => x.estado === 'espera');
export const hayReloj = () => !!p.programadas && p.programadas.reloj > Date.now() - 3 * 3600000;
export const programadoDe = ruta => { const x = p.locales.get(ruta), k = x && Object.keys(x.subido || {}).find(y => y.startsWith(DE) && x.subido[y] === x.sha), f = k && esperan().find(y => DE + y.id === k); return f || null; };
export async function mirarProgramadas() {
    try { p.programadas = await api.programadas(); } catch (e) { if (['ruta', 'sin_almacen'].includes(e.codigo)) p.programadas = null; else throw e; }
    const vivas = new Set(esperan().map(x => DE + x.id)), hechas = new Set((p.programadas ? p.programadas.programadas : []).filter(x => x.estado === 'hecha').map(x => DE + x.id));
    for (const x of p.locales.values()) {                                 // lo que ya salió, se quitó o falló deja de estar «programado»
        const viejas = Object.keys(x.subido || {}).filter(k => k.startsWith(DE) && !vivas.has(k)); if (!viejas.length) continue;
        x.subido = Object.assign({}, x.subido); viejas.forEach(k => { if (hechas.has(k)) x.subido[p.principal] = x.subido[k]; delete x.subido[k]; }); await almacen.poner('locales', x);
    }
    return p.programadas;
}
/* Lo programado antes con los mismos supuestos: {sobran, estorban}. Lo que solo trae archivos de estos sobra; lo demás hay que mirarlo */
export function yaProgramado(rutas) {
    const propias = f => f.archivos.filter(r => !JUNTABLES.includes(r)), l = esperan().filter(f => f.archivos.some(r => rutas.includes(r) && !JUNTABLES.includes(r)));
    return { sobran: l.filter(f => f.mia && propias(f).every(r => rutas.includes(r))), estorban: l.filter(f => !f.mia || !propias(f).every(r => rutas.includes(r))) };
}
export async function programar({ destino, rutas, mensaje, subirVersion, cuando, avance }) {
    const id = api.idNuevo(), lista = rutas.map(r => p.locales.get(r)).filter(Boolean), cambios = [], sobran = yaProgramado(rutas).sobran;
    for (const x of lista) {
        const y = destino.juntos[x.ruta] || x, base = (destino.archivos[x.ruta] || [null])[0], sha = x.sha ? y.sha : null; if (sha === base) continue;
        if (sha) { avance('Enviando ' + x.ruta.split('/').pop() + '…'); await (esImagen(x.ruta) ? api.programarArchivo(id, sha, base64(y.bytes), 'base64') : api.programarArchivo(id, sha, deBytes(y.bytes), 'utf-8')); }
        cambios.push({ ruta: x.ruta, sha, base });
    }
    if (!cambios.length) return null;
    avance('Programando…'); const f = await api.programar({ id, cuando, mensaje, version: !!subirVersion, cambios });
    for (const x of lista) { x.subido = Object.assign({}, x.subido, { [DE + id]: x.sha }); await almacen.poner('locales', x); }
    for (const s of sobran) await api.quitarProgramada(s.id);
    await mirarProgramadas(); return f;
}
export async function quitarProgramadas(l) { for (const f of l) await api.quitarProgramada(f.id); return mirarProgramadas(); }

/* ───────── seguir en otro aparato (aparatos.js) ───────── */
export const aMedias = () => [...p.locales.values()].filter(x => x.ruta !== VERSION && estadoDe(x.ruta) === 'pendiente');
/* Lo guardado sin publicar en otro aparato pasa a estar guardado aquí. El menú y las normas se juntan con lo que hubiera */
export async function tomarDeAparato(l) {
    for (const f of l) {
        const mio = p.locales.get(f.ruta); let x = { ruta: f.ruta, sha: f.sha, base: f.base, bytes: f.bytes, subido: {}, t: Date.now() };
        if (mio && mio.sha !== f.sha && JUNTABLES.includes(f.ruta) && mio.sha && f.sha && f.base) { try { const j = await juntar(f.ruta, await bajar(f.base), mio.bytes, f.bytes); x = Object.assign({}, mio, { bytes: j.bytes, sha: j.sha, t: Date.now() }); } catch (e) { /* se queda lo que se trae */ } }
        p.locales.set(f.ruta, x); await almacen.poner('locales', x);
    }
    await llevar(l.map(f => f.ruta)); return actualizar();
}
/* Ya se ha seguido con esto en otro: aquí vuelve a verse lo publicado */
export async function soltar(rutas) { for (const r of rutas) await olvidar(r); await llevar(rutas); }

/* ───────── direcciones de prueba ───────── lo guardado aquí sin publicar, tal como está ahora: {id, archivos} para el servidor */
export const sinPublicar = () => [...p.locales.values()].filter(x => x.sha !== huellaGitHub(x.ruta) && x.ruta !== VERSION);
export async function mandarAPrueba(avance) {
    const id = api.idNuevo(), l = sinPublicar();
    for (const x of l) if (x.sha) { avance('Enviando ' + x.ruta.split('/').pop() + '…'); await (esImagen(x.ruta) ? api.programarArchivo(id, x.sha, base64(x.bytes), 'base64') : api.programarArchivo(id, x.sha, deBytes(x.bytes), 'utf-8')); }
    return { id, archivos: l.map(x => ({ ruta: x.ruta, sha: x.sha })) };
}

/* Vuelve a dejar la web como estaba antes de publicar eso. Lo cambiado no se pierde: queda otra vez aquí, sin publicar */
export async function volverAtras({ antes, commit, rama, version }) {
    const a = await api.arbol(rama), rutas = Object.keys(antes).filter(r => (a.archivos[r] || [null])[0] !== antes[r]);
    if (a.commit !== commit) throw new Error('Alguien ha publicado después. Para no pisar lo suyo, vuelve atrás desde «Versiones anteriores».');
    const cambios = rutas.map(r => antes[r] ? { ruta: r, sha: antes[r] } : { ruta: r, borrar: true }), mios = [];
    for (const r of rutas) { const sha = (a.archivos[r] || [null])[0]; mios.push({ ruta: r, sha, base: antes[r], bytes: sha ? await bajar(sha) : null, subido: {}, t: Date.now() }); }
    const v = version ? await siguienteVersion([a.archivos]) : null; if (v) cambios.push({ ruta: VERSION, texto: v.texto });
    await api.subir({ rama, padre: a.commit, mensaje: 'Vuelvo a la versión anterior', cambios });
    for (const x of mios) { p.locales.set(x.ruta, x); await almacen.poner('locales', x); }
    if (rama === p.rama) await actualizar(p.rama);
    return v && v.despues;
}

/* ───────── pasar a la web lo de una rama o lo que ha mandado un editor (solo la maestra) ─────────
   Se comparan tres versiones: la de partida, la de la rama y la de la web. Lo que solo ha cambiado la rama
   entra tal cual; el menú y las normas se juntan; si un supuesto ha cambiado en los dos sitios, se pregunta. */
async function completar(f, w, b, leer, ajena) {
    /* lo de otra persona se vuelve a escribir siempre con sus datos dentro de nuestro archivo: no entra tal cual */
    if ((f.choca || ajena) && JUNTABLES.includes(f.ruta) && w && leer) {
        try { const j = await juntar(f.ruta, await bajar(b || w), await bajar(w), await leer()); f.texto = deBytes(j.bytes); if (f.choca) Object.assign(f, { junta: true, choques: j.choques, choca: j.choques.length > 0 }); }
        catch (e) { if (ajena) f.graves = ['no se puede leer (' + e.message + ')']; /* si no, se pregunta */ }
    }
    /* de la página de otra persona se publican solo los datos, dentro de nuestra plantilla */
    if (leer && /\.html$/.test(f.ruta)) { try { const r = await py.llamar('revisar_pagina', { html: deBytes(await leer()), web: w ? await textoDe(w) : null, ajena }); f.cambios = r.cambios; f.graves = r.graves; if (ajena) f.texto = r.html; } catch (e) { f.graves = ['no se puede leer (' + e.message + ')']; } }
}
/* Lo que ha mandado un editor que no sube a GitHub: está en el almacén del servidor, no en una rama */
export async function revisarEnvio(e) {
    const web = await api.arbol(p.principal), filas = [];
    for (const [ruta, x] of Object.entries(e.archivos)) {
        const w = (web.archivos[ruta] || [null])[0]; if (w === x.sha) continue;
        const f = { ruta, tipo: !x.sha ? 'borrado' : x.base ? 'modificado' : 'nuevo', sha: x.sha, web: w, base: x.base, choca: w !== x.base, choques: [], bytes: x.sha ? await api.archivoDeEnvio(e.correo, x.sha) : null };
        await completar(f, w, x.base, x.sha ? async () => f.bytes : null, true); if (x.sha && f.texto === undefined && !esImagen(ruta)) f.texto = deBytes(f.bytes); filas.push(f);
    }
    return { envio: e, rama: e.nombre, web, filas, cambios: e.cambios, fuera: [] };
}
async function huellaGit(bytes) {
    const t = new Uint8Array(await new Blob(['blob ' + bytes.length + '\0', bytes]).arrayBuffer()); return [...new Uint8Array(await crypto.subtle.digest('SHA-1', t))].map(b => b.toString(16).padStart(2, '0')).join('');
}
/* Lo pone en este navegador como si lo hubiera cambiado la maestra: así lo ve, lo retoca y lo publica ella */
export const pisaria = r => r.filas.map(f => f.ruta).filter(x => p.locales.has(x));
export async function tomarEnvio(r) {
    for (const f of r.filas) {
        const bytes = f.sha ? (f.texto === undefined ? f.bytes : new TextEncoder().encode(f.texto)) : null;
        const x = { ruta: f.ruta, sha: bytes ? await huellaGit(bytes) : null, base: f.junta ? f.web : f.base, bytes, subido: {}, t: Date.now() }; p.locales.set(f.ruta, x); await almacen.poner('locales', x);
    }
    await llevar(r.filas.map(f => f.ruta));
}
export async function cerrarEnvio(e) { await api.cerrarEnvio({ correo: e.correo, fecha: e.fecha }); p.envios = p.envios.filter(x => x.alias !== e.alias); }
export async function revisarRama(rama) {
    const c = await api.comparar(rama); if (c.cortado) throw new Error('Esa rama cambia demasiados archivos: fusiónala en GitHub.');
    const [web, suya, base] = [await api.arbol(p.principal), await api.arbol(rama), await api.arbolDe(c.base)], de = (a, r) => (a.archivos[r] || [null])[0], filas = [];
    for (const ruta of c.archivos.filter(r => r !== VERSION)) {
        const w = de(web, ruta), s = de(suya, ruta), b = de(base, ruta); if (w === s) continue;
        const f = { ruta, tipo: !s ? 'borrado' : b ? 'modificado' : 'nuevo', sha: s, choca: w !== b, choques: [] };
        await completar(f, w, b, s ? () => bajar(s) : null, /^editor-.+-\d{4}-\d\d-\d\d$/.test(rama)); filas.push(f);
    }
    return { rama, web, suya, filas, cambios: c.cambios, fuera: c.fuera, enlace: c.enlace };
}
/* rutas: las que entran en la web. La rama queda como pasada aunque alguna no entre. */
export async function pasarALaWeb(r, rutas) {
    const cambios = r.filas.filter(f => rutas.includes(f.ruta)).map(f => f.tipo === 'borrado' ? { ruta: f.ruta, borrar: true } : f.texto !== undefined ? { ruta: f.ruta, texto: f.texto } : { ruta: f.ruta, sha: f.sha }).filter(c => !c.borrar || r.web.archivos[c.ruta]);
    if (r.envio) for (const c of cambios) if (c.sha) c.sha = (await api.subirImagen(base64(r.filas.find(f => f.ruta === c.ruta).bytes))).sha;      // sus imágenes aún no están en GitHub
    const version = cambios.length ? await siguienteVersion([r.web.archivos].concat(r.suya ? r.suya.archivos : [])) : null; if (version) cambios.push({ ruta: VERSION, texto: version.texto });
    const x = r.envio && !cambios.length ? {} : await api.subir({ rama: p.principal, padre: r.web.commit, mensaje: 'Paso a la web lo de ' + r.rama + (r.cambios.length ? '\n\n' + r.cambios.map(c => '- ' + c.mensaje.split('\n')[0]).join('\n') : ''), cambios, ...(r.suya ? { unir: r.rama, unirCommit: r.suya.commit } : {}) });
    if (r.envio) await cerrarEnvio(r.envio);
    return Object.assign(x, { version });
}
