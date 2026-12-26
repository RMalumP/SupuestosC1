/* SEGUIR AQUÍ · lo que se ofrece cuando en otro aparato hay algo sin publicar (qué se deja y cómo se trae: aparatos.js) */
import { h, boton, ventana, estado, ocupado, avisar, prefs, sinGritar } from './ui.js';
import * as py from './py.js';
import * as aparatos from './aparatos.js';
import * as proyecto from './proyecto.js';
import { nombreDe, contarJuntados } from './archivo.js';
import { tirarGuardado } from './papelera.js';
import { doc, avisar as avisarDoc } from './documento.js';

const esSupuesto = r => /^supuestos\/[^/]+\.html$/.test(r), listar = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l[0];
export function haceRato(t) {
    const m = Math.round((Date.now() - t) / 60000); if (m < 2) return 'ahora mismo'; if (m < 60) return 'hace ' + m + ' minutos'; if (m < 1440) return 'hace ' + (m < 90 ? 'una hora' : Math.round(m / 60) + ' horas');
    const d = Math.round(m / 1440); return 'hace ' + (d === 1 ? 'un día' : d + ' días');
}
async function titulos(rutas) { const l = await py.llamar('supuestos').catch(() => []), de = new Map(l.map(x => [x.ruta, x.titulo])); return rutas.map(r => '«' + sinGritar(de.get(r) || nombreDe(r)) + '»'); }

/* «Ahora no»: no se vuelve a ofrecer hasta que allí se cambie algo más */
const dejarlo = x => prefs.poner('seguir-luego', Object.assign({}, prefs.leer('seguir-luego', {}), { [x.equipo]: x.fecha }));
/* El aviso de la portada: uno por aparato */
export async function avisoAparatos() {
    const luego = prefs.leer('seguir-luego', {}), l = aparatos.hay().filter(x => luego[x.equipo] !== x.fecha);
    return Promise.all(l.map(async x => {
        const t = await titulos(x.rutas.filter(esSupuesto)), que = !t.length ? 'cambios en el menú o en las normas' : t.length > 3 ? t.length + ' supuestos' : listar(t);
        const caja = h('div.aviso-envios.aviso-aparato', { role: 'status' }, h('p', h('b', 'Sin publicar en ' + x.nombre), ', de ' + haceRato(x.fecha) + ': ' + que + '.'),
            h('span.fila', boton('Ahora no', () => { dejarlo(x); caja.remove(); }, { clase: 'enlace' }), boton('Seguir aquí', async e => { e.currentTarget.disabled = true; if (!await seguir(x, x.rutas)) caja.querySelector('.principal').disabled = false; }, { clase: 'principal' }))); return caja;
    }));
}
/* Lo trae. Si algún supuesto también se ha cambiado aquí, se pregunta con cuál se queda uno; el otro no se pierde */
export async function seguir(x, rutas) {
    const dos = rutas.filter(r => esSupuesto(r) && proyecto.p.locales.has(r)); let traigo = rutas;
    if (dos.length) {
        const r = await ventana({ titulo: 'Cambiado en los dos aparatos', cuerpo: [h('p', listar(await titulos(dos)) + (dos.length === 1 ? ' está cambiado' : ' están cambiados') + ' aquí y en ' + x.nombre + ', cada uno por su lado. ¿Con cuál te quedas?'), h('p.menudo', 'Si eliges lo de allí, lo de aquí va a la papelera. Si eliges lo de aquí, lo de allí se queda como está.')],
            botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Con lo de aquí', valor: 'aqui' }, { texto: 'Con lo de allí', valor: 'alli', clase: 'principal' }] }).cerrada;
        if (!r) return false; if (r === 'aqui') { traigo = aparatos.sinLoSuyo(rutas, dos); dejarlo(x); } else for (const y of dos) await tirarGuardado(y);
    }
    try {
        const juntados = traigo.length ? await ocupado('Trayendo…', decir => aparatos.traer(x, traigo, decir)) : []; avisarDoc(doc.datos ? 'estado' : 'todo');
        const n = traigo.filter(esSupuesto).length; estado(!traigo.length ? 'Se queda lo de aquí.' : (n > 1 ? 'Traídos ' + n + ' supuestos' : 'Traído') + ' ' + ('de ' + x.nombre).replace('de el ', 'del ') + '. ' + proyecto.comoSale()); await contarJuntados(juntados); return true;
    } catch (e) { await avisar('No se ha podido traer', e.message); return false; }
}
/* Al abrir uno que está a medias en otro aparato, se dice antes de tocarlo aquí → false si no se abre */
const dichos = new Set();
export async function antesDeAbrir(ruta) {
    const x = aparatos.quienTiene(ruta); if (!x || dichos.has(ruta + x.fecha)) return true;
    const r = await ventana({ titulo: 'A medias en otro aparato', cuerpo: h('p', (await titulos([ruta]))[0] + ' tiene cambios sin publicar en ' + x.nombre + ', de ' + haceRato(x.fecha) + '. ¿Sigues con ellos aquí?'), botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Abrir lo publicado', valor: 'web' }, { texto: 'Seguir con ellos', valor: 'si', clase: 'principal' }] }).cerrada;
    if (r === 'web') dichos.add(ruta + x.fecha); return r === 'si' ? seguir(x, aparatos.conLoSuyo(x, ruta)) : r === 'web';
}
