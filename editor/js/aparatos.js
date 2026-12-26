/* SEGUIR EN OTRO APARATO · lo que se deja guardado y sin publicar en un navegador se puede seguir en otro
   ──────────────────────────────────────────────────────────────────────────────────────────────────
   Cada navegador deja en el servidor una copia de lo que tiene sin publicar, solo para su cuenta. En otro se ofrece seguir con
   ello, y entonces cambia de sitio: allí se suelta en cuanto se vuelve a mirar, para no tener dos copias distintas de lo mismo. */
import * as api from './api.js';
import * as proyecto from './proyecto.js';
import { prefs } from './ui.js';

const CADA = 120000, REPASO = 10000;                                  // como mucho una copia cada dos minutos; al irse de la página, enseguida
const EQUIPO = prefs.leer('aparato', null) || api.idNuevo(); prefs.poner('aparato', EQUIPO);
const ua = navigator.userAgent, NOMBRES = [[/iPhone/, 'el iPhone'], [/iPad/, 'el iPad'], [/Android.*Mobile/, 'el móvil Android'], [/Android/, 'la tableta Android'], [/Windows/, 'el ordenador con Windows'], [/Macintosh/, navigator.maxTouchPoints > 1 ? 'el iPad' : 'el Mac'], [/CrOS/, 'el Chromebook'], [/Linux/, 'el ordenador con Linux']];
const NOMBRE = ((NOMBRES.find(x => x[0].test(ua)) || [])[1] || 'otro aparato') + (/Firefox\//.test(ua) ? ', en Firefox' : /Edg\//.test(ua) ? ', en Edge' : '');
export const puede = () => proyecto.p.sabe.includes('aparatos') && api.haySesion();
let otros = [], alSoltar = (rutas, donde, ya) => ya(), dejando = null, dejado = 0; const dejadas = () => 'dejado:' + api.quien().alias;      // lo último que se dejó: {firma, shas}

/* ───────── lo de aquí, para seguir en otro ───────── */
const firmaDe = l => l.map(x => x.ruta + '=' + x.sha).sort().join('\n');
export async function dejar(ya) {
    if (dejando || !puede()) return dejando; const l = proyecto.aMedias(), firma = firmaDe(l), antes = prefs.leer(dejadas(), { firma: '', shas: [] });
    if (firma === antes.firma || firma && !ya && Date.now() - dejado < CADA) return; dejado = Date.now();
    dejando = (async () => {
        const mandar = async xs => { for (const x of xs) await api.dejarArchivo(EQUIPO, x.bytes); }, nuevos = l.filter(x => x.sha && !antes.shas.includes(x.sha)); await mandar(nuevos);
        const r = await api.dejarDeAparato({ equipo: EQUIPO, nombre: NOMBRE, recien: nuevos.map(x => x.sha), archivos: Object.fromEntries(l.map(x => [x.ruta, { sha: x.sha || null, base: x.base || null }])) });
        await mandar(l.filter(x => r.faltan.includes(x.sha))); const sueltas = await soltar(r.llevado), quedan = l.filter(x => !sueltas.includes(x.ruta)); prefs.poner(dejadas(), { firma: firmaDe(quedan), shas: quedan.map(x => x.sha).filter(Boolean) });
    })().catch(() => { /* sin conexión: se deja en la siguiente vuelta */ }).finally(() => { dejando = null; }); return dejando;
}
/* Lo que se ha seguido en otro y aquí sigue igual ya no cuenta como de aquí. Si se ha tocado después, se queda → lo que se suelta */
async function soltar(llevado) {
    const todas = Object.keys(llevado), rutas = todas.filter(r => proyecto.p.locales.has(r) && proyecto.huellaAqui(r) === llevado[r].sha); if (!todas.length) return [];
    if (rutas.length && await alSoltar(rutas, llevado[rutas[0]].nombre, () => proyecto.soltar(rutas)) === false) return []; await api.yaSuelto(EQUIPO); return rutas;
}

/* ───────── lo de los demás ───────── */
/* Lo que allí es distinto de aquí y de la web */
const distintas = x => Object.keys(x.archivos).filter(r => x.archivos[r].sha !== (proyecto.huellaAqui(r) || null));
export async function mirar() { if (!puede()) return; const r = await api.aparatos(EQUIPO); otros = r.aparatos; await soltar(r.llevado); }
proyecto.antesDeJuntar(() => mirar().catch(() => { /* se verá al volver a mirar */ }));
export const firma = () => hay().map(x => x.equipo + x.fecha + x.rutas).join();
export const hay = () => otros.map(x => Object.assign({}, x, { rutas: distintas(x) })).filter(x => x.rutas.length);
/* El aparato donde se ha dejado a medias ese supuesto, si aquí no se ha tocado */
export const quienTiene = ruta => proyecto.p.locales.has(ruta) ? null : hay().find(x => x.rutas.includes(ruta)) || null;
const carpeta = ruta => 'supuestos/img/' + ruta.slice(10, -5) + '/';
/* Un supuesto con sus imágenes, y lo que es de todos (el menú, las normas…) */
export const conLoSuyo = (x, ruta) => x.rutas.filter(r => r === ruta || r.startsWith(carpeta(ruta)) || !r.startsWith('supuestos/'));
export const sinLoSuyo = (rutas, fuera) => rutas.filter(r => !fuera.some(y => r === y || r.startsWith(carpeta(y))));
/* Trae aquí esas rutas de ese aparato → lo que se ha tenido que juntar con la web, como proyecto.actualizar */
export async function traer(de_, todas, avance) {
    await mirar(); const x = otros.find(o => o.equipo === de_.equipo), rutas = x ? todas.filter(r => x.archivos[r]) : [], l = []; if (!rutas.length) throw new Error('Allí ya no queda nada de eso sin publicar.');      // puede haber seguido escribiendo
    for (const ruta of rutas) { const { sha, base } = x.archivos[ruta]; avance('Trayendo ' + (l.length + 1) + ' de ' + rutas.length + '…'); l.push({ ruta, sha, base, bytes: sha ? await api.archivoDeAparato(x.equipo, sha) : null }); }
    const juntados = await proyecto.tomarDeAparato(l), de = Object.fromEntries(rutas.map(r => [r, x.archivos[r].sha])); otros.filter(o => o.equipo === x.equipo).forEach(o => rutas.forEach(r => { delete o.archivos[r]; }));
    dejado = 0; await dejar(true); await api.llevarDeAparato({ de: x.equipo, nombre: NOMBRE, archivos: de }).catch(() => { /* allí se quedará su copia: al publicar se verá que ha cambiado en los dos */ }); return juntados;
}
/* fn(rutas, dónde se han seguido, soltarlas): cómo se sueltan sin estorbar a lo que esté abierto → false si aún no se puede */
export function empezar(fn) { alSoltar = fn; setInterval(() => dejar(), REPASO); }
