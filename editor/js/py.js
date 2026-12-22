/* Llamadas a Python (Py/puente_web.py), que corre en py-worker.js */
import { apartados } from './ui.js';

let w = null, n = 0, listo = null, alAvanzar = () => {}; const esperas = new Map();
export class ErrorPy extends Error { constructor(m, tipo) { super(m); this.tipo = tipo; } }

function pedir(accion, datos, mover) {
    return new Promise((ok, mal) => { const id = ++n; esperas.set(id, { ok, mal }); w.postMessage({ id, accion, datos }, mover || []); });
}
export function arrancar(avance) {
    alAvanzar = avance || alAvanzar;
    w = new Worker(new URL('./py-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = e => {
        if (e.data.avance) return alAvanzar(e.data.avance);
        const x = esperas.get(e.data.id); if (!x) return; esperas.delete(e.data.id);
        if (e.data.mal !== undefined) x.mal(new ErrorPy(e.data.mal, 'fallo')); else x.ok(e.data.ok);
    };
    w.onerror = e => { const err = new ErrorPy('El motor del editor no ha arrancado' + (e.message ? ': ' + e.message : '.'), 'fallo'); esperas.forEach(x => x.mal(err)); esperas.clear(); };
    listo = pedir('arrancar'); return listo;
}
export async function llamar(nombre, args) {
    await listo; const r = JSON.parse(await pedir('llamar', { nombre, args: JSON.stringify(args || {}) }));
    if (r.error !== undefined) throw new ErrorPy(apartados(r.error), r.tipo);
    return r.ok;
}
/* Los archivos se pueden pedir mientras Python arranca: esperan a que esté */
export const escribir = async archivos => { await listo; if (archivos.length) await pedir('escribir', { archivos }); };
export const borrar = async rutas => { await listo; if (rutas.length) await pedir('borrar', { rutas }); };
export const leer = async ruta => { await listo; return pedir('leer', { ruta }); };
