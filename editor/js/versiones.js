/* VERSIONES ANTERIORES del supuesto abierto, sacadas del historial de GitHub */
import { h, ventana, vaciar, boton, avisar, confirmar } from './ui.js';
import { lista } from './lista.js';
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import * as fotos from './imagenes.js';
import { terminar } from './texto.js';
import { doc, operar } from './documento.js';
import { nombreDe } from './archivo.js';

export const cuando = t => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/* Las imágenes que esa versión usaba y ya no están: se traen de entonces, y al guardar vuelven a su carpeta */
export async function imagenesDeEntonces(datos, commit) {
    const listas = datos.enunciados.flatMap(e => e.factBlocks.map(f => f.imgs)).concat(datos.preguntas.flatMap(q => [q.imgs, q.imgsLaw]));
    for (const im of listas.flat().filter(x => x && x.src && !proyecto.huellaAqui('supuestos/' + x.src))) { try { im.origen = await fotos.guardarNueva(im.src.split('/').pop(), await api.contenido('supuestos/' + im.src, commit)); } catch (e) { /* se avisará al guardar */ } }
}
export async function versiones() {
    await terminar(); const ruta = doc.ruta, rama = proyecto.p.rama;
    if (!ruta || !proyecto.p.arbol[ruta]) return avisar('Versiones anteriores', 'Este supuesto todavía no se ha publicado, así que no hay versiones anteriores.');
    let l = [], i = 0, pagina = 0, quedan = true; const izq = h('div'), der = h('div.version', { role: 'status' }), mas = boton('Ver más antiguas', () => traer()), leidas = new Map();
    async function traer() {
        mas.disabled = true;
        try { const x = await api.historial(ruta, rama, ++pagina); l = l.concat(x); quedan = x.length === 20; pintar(); if (pagina === 1) ver(0); } catch (e) { pagina--; vaciar(der, h('p.error', e.message)); } finally { mas.disabled = false; }
    }
    function pintar() {
        vaciar(izq, lista({ etiqueta: 'Versiones', elegida: i, vacio: 'No hay versiones.', alElegir: (j, teclas) => { ver(j); if (teclas) izq.firstChild.focus(); }, filas: l.map((x, k) => ({ hijos: h('span.dos-renglones', h('span', cuando(x.fecha), k === 0 && h('small', ' (la última)')), h('small', x.mensaje)) })) })); mas.hidden = !quedan;
    }
    async function ver(j) {
        i = j; pintar(); const x = l[j]; if (!x) return; bCargar.disabled = true; vaciar(der, h('p.menudo', 'Comparando…'));
        try {
            if (!leidas.has(x.commit)) leidas.set(x.commit, await py.llamar('leer_version', { datos: doc.datos, html: new TextDecoder().decode(await api.contenido(ruta, x.commit)) })); if (i !== j) return; const r = leidas.get(x.commit);
            bCargar.disabled = !r.cambios.length; vaciar(der, h('h3', cuando(x.fecha)), r.cambios.length ? [h('p.menudo', 'Si cargas esta versión, respecto a lo que tienes ahora en el editor:'), h('ul.cambios', r.cambios.map(c => h('li', c)))] : h('p', 'Es igual que lo que tienes ahora en el editor.'));
        } catch (e) { if (i === j) vaciar(der, h('p.error', 'No se puede leer esa versión: ' + e.message)); }
    }
    const bCargar = boton('Cargar esta versión', async () => {
        const x = l[i], { datos } = leidas.get(x.commit); if (!await confirmar('Cargar esta versión', 'Se pone en el editor lo del ' + cuando(x.fecha) + '. No cambia nada en la web hasta que guardes y publiques, y se puede deshacer.', 'Cargarla')) return;
        await imagenesDeEntonces(datos, x.commit); if (await operar('poner_datos', { nuevos: datos, mensaje: 'Versión del ' + cuando(x.fecha) + ' cargada. Pulsa Guardar si es la que quieres.' })) v.cerrar(true);
    }, { clase: 'principal', disabled: true });
    const v = ventana({ titulo: 'Versiones anteriores de ' + nombreDe(ruta), ancho: 'grande', clase: 'versiones', cuerpo: h('div.normas-partes', h('div', izq, mas), der), botones: [{ texto: 'Cerrar', valor: null }, bCargar] }); mas.hidden = true; traer();
}
