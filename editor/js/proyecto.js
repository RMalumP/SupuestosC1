/* EL PROYECTO · los archivos de GitHub más lo que se ha guardado aquí y aún no se ha publicado
   ──────────────────────────────────────────────────────────────────────────────────────────
     arbol     lo que hay en la rama con la que se trabaja: {ruta: [huella, tamaño]}
     locales   lo guardado en este navegador: {ruta: {bytes, sha, base, subido}}
               base    huella que tenía el archivo en GitHub cuando se empezó a cambiar
               subido  {rama: huella} lo último que se ha publicado desde aquí en cada rama
   Las huellas son las de git, así «es igual que en GitHub» se sabe sin bajar nada. */
import * as api from './api.js';
import * as almacen from './almacen.js';
import * as py from './py.js';

export const p = { repo: '', principal: '', rama: '', commit: '', arbol: {}, ramas: [], locales: new Map() };
const enPython = new Map();                                           // ruta → huella de lo que tiene Python en su copia
const DE_TEXTO = r => /^supuestos\/[^/]+\.html$/.test(r) || /^datos\/[^/]+\.js$/.test(r) || r === 'config/version.js' || r === 'config/impugnaciones-config.js';
const huellaGitHub = r => (p.arbol[r] || [null])[0];
/* Huella de lo que se ve aquí: lo guardado en este navegador o, si no, lo de GitHub */
export const huellaAqui = r => p.locales.has(r) ? p.locales.get(r).sha : huellaGitHub(r);
export const hoy = () => { const d = new Date(), z = x => String(x).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
export const ramaDia = () => 'editor-' + hoy();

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
    await actualizar(ramaPreferida, avance);
}
/* Vuelve a mirar GitHub. Lo guardado aquí se respeta; lo que ya es igual que allí deja de contar como cambio. */
export async function actualizar(rama, avance) {
    const e = await api.estado(); p.repo = e.repo; p.principal = e.principal; p.ramas = e.ramas;
    const quiero = rama || p.rama || e.principal, existe = quiero === e.principal || e.ramas.some(r => r.nombre === quiero);
    p.rama = existe ? quiero : e.principal;
    const a = await api.arbol(p.rama); p.commit = a.commit; p.arbol = a.archivos;
    for (const x of [...p.locales.values()]) if (x.sha === huellaGitHub(x.ruta)) await olvidar(x.ruta);
    await llevar(rutasDe(DE_TEXTO), avance);
    const vivos = new Set(Object.values(p.arbol).map(x => x[0])); almacen.claves('blobs').then(ks => ks.filter(k => !vivos.has(k)).forEach(k => almacen.quitar('blobs', k))).catch(() => {});
}
async function olvidar(ruta) { p.locales.delete(ruta); await almacen.quitar('locales', ruta); }

/* Las imágenes solo se bajan al abrir su supuesto */
export const imagenesDe = nombre => llevar(rutasDe(r => r.startsWith('supuestos/img/' + nombre + '/')));

/* Python ha escrito en su copia: lo que cambia respecto a GitHub se guarda en este navegador */
export async function recoger(cambios) {
    for (const [ruta, sha] of Object.entries(cambios || {})) {
        const antes = p.locales.get(ruta), base = antes ? antes.base : huellaGitHub(ruta);
        if (sha) enPython.set(ruta, sha); else enPython.delete(ruta);
        if (sha === huellaGitHub(ruta)) { await olvidar(ruta); continue; }
        const x = { ruta, sha, base, bytes: sha ? await py.leer(ruta) : null, subido: antes ? antes.subido : {}, t: Date.now() };
        p.locales.set(ruta, x); await almacen.poner('locales', x);
    }
}
/* Tira lo guardado aquí de unos archivos y vuelve a lo que hay en GitHub */
export async function descartar(rutas) { for (const r of rutas) await olvidar(r); await llevar(rutas); }
/* GitHub ha cambiado un archivo que aquí también está cambiado */
export const chocaAlAbrir = ruta => { const x = p.locales.get(ruta); return !!x && x.base !== huellaGitHub(ruta) && !Object.values(x.subido || {}).includes(huellaGitHub(ruta)); };
export const estadoDe = ruta => { const x = p.locales.get(ruta); return !x ? '' : Object.values(x.subido || {}).includes(x.sha) ? 'subido' : 'pendiente'; };

/* ───────── publicar ───────── */
export function destinos() {
    const d = [{ clave: 'dia', rama: ramaDia() }];
    if (p.rama !== p.principal && p.rama !== ramaDia()) d.push({ clave: 'actual', rama: p.rama });
    return d.concat({ clave: 'principal', rama: p.principal });
}
/* Cómo está la rama donde se va a publicar: {nueva, commit, archivos}. Una rama del día que no existe sale de la publicada. */
export async function mirar(rama) {
    const e = await api.estado(); p.ramas = e.ramas;
    const nueva = rama !== e.principal && !e.ramas.some(r => r.nombre === rama), a = await api.arbol(nueva ? e.principal : rama);
    return { rama, nueva, commit: a.commit, archivos: a.archivos };
}
export function pendientes(destino) {
    const lista = [...p.locales.values()].map(x => {
        const alli = (destino.archivos[x.ruta] || [null])[0], subido = (x.subido || {})[destino.rama];
        return { ruta: x.ruta, tipo: !x.sha ? 'borrado' : x.base ? 'modificado' : 'nuevo', ya: alli === x.sha, choca: alli !== x.sha && alli !== x.base && alli !== subido };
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

export async function publicar({ destino, rutas, mensaje, subirVersion, avance }) {
    const cambios = [], lista = rutas.map(r => p.locales.get(r)).filter(Boolean);
    for (const x of lista) {
        if (!x.sha) { if (destino.archivos[x.ruta]) cambios.push({ ruta: x.ruta, borrar: true }); continue; }
        if (!esImagen(x.ruta)) { cambios.push({ ruta: x.ruta, texto: deBytes(x.bytes) }); continue; }
        avance('Subiendo ' + x.ruta.split('/').pop() + '…'); const r = await api.subirImagen(base64(x.bytes)); cambios.push({ ruta: x.ruta, sha: r.sha });
    }
    let version = null;
    if (subirVersion) {
        const e = await api.estado(), publicada = p.principal === destino.rama || destino.nueva ? destino.archivos : (await api.arbol(e.principal)).archivos;
        const textos = await Promise.all([...new Set([destino.archivos, publicada].map(a => a['config/version.js'][0]))].map(async s => deBytes(await bajar(s))));
        version = await py.llamar('version_siguiente', { textos }); cambios.push({ ruta: 'config/version.js', texto: version.texto });
    }
    if (!cambios.length) return { sinCambios: true, version: null };
    avance('Guardando en GitHub…');
    const r = await api.subir({ rama: destino.rama, padre: destino.commit, mensaje, cambios });
    for (const x of lista) { x.subido = Object.assign({}, x.subido, { [destino.rama]: x.sha }); if (p.locales.has(x.ruta)) await almacen.poner('locales', x); }
    if (destino.rama === p.rama) await actualizar(p.rama);
    return Object.assign(r, { version });
}
