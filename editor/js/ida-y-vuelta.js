/* EL SUPUESTO COMPLETO · bajarlo en un solo archivo, cambiarlo en el ordenador y volver a traerlo
   Lo que se baja se abre sin la web. Al traerlo vuelven los datos, no la página (Py/ida_y_vuelta.py). */
import { h, ventana, avisar, ocupado, estado, boton, opciones, descargar, vaciar } from './ui.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { terminar } from './texto.js';
import { doc, operar } from './documento.js';
import { abrir, nuevo, nombreDe } from './archivo.js';
import { nuevas } from './imagenes.js';
import { elegirArchivo } from './herramientas.js';

const hoy = () => new Date().toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/* Python dice qué le falta de la web (motor, estilos, fuentes); se baja y se vuelve a pedir */
async function bajar(args, nombre) {
    const ausentes = [];
    try {
        const r = await ocupado('Preparando el archivo…', async decir => {
            for (let i = 0; i < 8; i++) {
                const x = await py.llamar('autonomo', Object.assign({ ausentes, fecha: hoy() }, args)); if (x.html) return x;
                decir('Metiendo dentro ' + x.traer.length + (x.traer.length === 1 ? ' archivo' : ' archivos') + ' de la web…');
                const l = await Promise.all(x.traer.map(async ruta => { try { const f = await fetch('../' + ruta); if (f.ok) return [ruta, new Uint8Array(await f.arrayBuffer())]; } catch (e) { /* no está */ } ausentes.push(ruta); return null; })); await py.escribir(l.filter(Boolean));
            }
            throw new Error('No se han podido reunir todas las piezas de la página.');
        });
        descargar(nombre + '_completo.html', r.html, 'text/html'); const faltan = r.faltan.concat(ausentes);
        if (faltan.length) await avisar('Bajar el supuesto completo', 'Descargado, pero no encontré esto y se ha quitado:\n\n' + faltan.map(x => '· ' + x).join('\n')); else estado('Descargado. Se abre sin la web y, si lo cambias, se trae con «Importar supuesto completo…».');
    } catch (e) { avisar('Bajar el supuesto completo', e.message); }
}
export async function bajarCompleto() {
    await terminar(); if (doc.modo !== 'json') return avisar('Bajar el supuesto completo', 'Este supuesto usa la plantilla antigua. Pásalo antes a la nueva: Menú → Este supuesto → «Pasar a plantilla nueva…».');
    await bajar({ datos: doc.datos, ruta: doc.ruta }, nombreDe(doc.ruta) || 'supuesto');
}

export function importarCompleto(alTerminar) {
    let r = null, sobre = true; const sitio = h('div', { role: 'status' });
    async function leer(f) {
        r = null; bTraer.disabled = true; vaciar(sitio, h('p.menudo', 'Leyendo «' + f.name + '»…'));
        try {
            await terminar(); r = await py.llamar('leer_completo', { html: await f.text(), abierto: doc.datos && doc.ruta ? { ruta: doc.ruta, datos: doc.datos } : null });
        } catch (e) { return vaciar(sitio, h('p.error.con-cambios', { role: 'alert' }, e.message)); }
        sobre = !!r.ruta; pintar();
    }
    function pintar() {
        const igual = sobre && !r.cambios.length; bTraer.disabled = igual; bTraer.textContent = sobre ? 'Traer los cambios' : 'Crear el supuesto';
        vaciar(sitio, h('h3', r.titulo), h('p.menudo', r.datos.preguntas.length + (r.datos.preguntas.length === 1 ? ' pregunta' : ' preguntas') + (r.fecha ? ' · bajado el ' + r.fecha : '')),
            r.ruta && opciones('destino', [[true, 'Cambiar el que ya hay (' + r.archivo + ')'], [false, 'Hacer con él un supuesto nuevo']], sobre, x => { sobre = x; pintar(); }),
            sobre && r.cambiadoAqui && !igual && h('p.error', 'Este supuesto ha cambiado en el editor después de bajarlo. Si sigues, se queda lo del archivo: mira la lista.'),
            sobre && (igual ? h('p', 'Es igual que lo que hay en el editor.') : [h('p.menudo', 'Respecto a lo que hay ahora en el editor:'), h('ul.cambios', r.cambios.map(c => h('li', c)))]),
            r.paginaCambiada && h('p.menudo', 'También ha cambiado la página (diseño, botones o código). Eso no se trae: es la misma para todos los supuestos. Los colores y los textos de los botones sí, si los has cambiado arriba, en los datos.'),
            r.faltan.length > 0 && h('p.menudo', 'No puedo traer estas imágenes; añádelas en el editor: ' + r.faltan.join('; ')));
    }
    const archivo = elegirArchivo('.html,.htm,text/html', leer);
    const bTraer = boton('Traer los cambios', async () => {
        const { datos } = r; try { for (const o of r.imagenes) nuevas.set(o, await py.leer(o)); } catch (e) { return avisar('Importar', e.message); }
        if (sobre) {
            if (doc.ruta !== r.ruta && !await abrir(r.ruta)) return;
            await proyecto.imagenesDeDatos(datos); if (!await operar('poner_datos', { nuevos: datos, mensaje: 'Traído del archivo. Se puede deshacer; en la web no cambia nada hasta que publiques.' })) return;
        } else if (!await nuevo(false, datos, 'Traído del archivo como supuesto nuevo. Guárdalo para ponerle nombre.', r.ruta ? r.archivo + '_copia' : r.archivo || undefined)) return;
        v.cerrar(true); if (alTerminar) alTerminar();
    }, { clase: 'principal', disabled: true });
    const v = ventana({ titulo: 'Importar un supuesto completo', ancho: 'ancha', clase: 'versiones', cuerpo: [h('p', 'Trae un supuesto que hayas bajado con «Bajar supuesto completo…» y cambiado en tu ordenador.'),
        h('div.fila', boton('Elegir archivo…', () => archivo.click(), { clase: 'accion' }), archivo, boton('Bajar una plantilla vacía', () => bajar({}, 'plantilla'), { clase: 'enlace', title: 'Para escribir un supuesto desde cero en tu ordenador' })), sitio], botones: [{ texto: 'Cancelar', valor: null }, bTraer] });
}
