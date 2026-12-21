/* Llamadas a Python (Py/puente_web.py), que corre en py-worker.js */
let w = null, n = 0, alAvanzar = () => {}; const esperas = new Map();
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
    return pedir('arrancar');
}
export async function llamar(nombre, args) {
    const r = JSON.parse(await pedir('llamar', { nombre, args: JSON.stringify(args || {}) }));
    if (r.error !== undefined) throw new ErrorPy(r.error, r.tipo);
    return r.ok;
}
export const escribir = archivos => archivos.length ? pedir('escribir', { archivos }) : Promise.resolve();
export const borrar = rutas => rutas.length ? pedir('borrar', { rutas }) : Promise.resolve();
export const leer = ruta => pedir('leer', { ruta });
