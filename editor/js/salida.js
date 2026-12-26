/* CUÁNDO SE VE EN LA WEB LO PUBLICADO
   GitHub tarda más o menos un minuto en montar la web. Se va leyendo la versión que da ella misma (config/version.js, que sube con
   cada publicación): cuando ya es la nueva, lo que se acaba de publicar está. Nada de esto pasa por el servidor. */
import { estado } from './ui.js';

export const URL_WEB = new URL('../', location.href).href;
const numero = t => { const m = /v(\d+)\.(\d+)/.exec(t || ''); return m ? m[1] * 1e6 + +m[2] : 0; };
export const tiempos = { primera: 20000, cada: 7000, tarde: 300000, tope: 1800000 };      // las pruebas los acortan
let turno = 0;
export const dejarDeMirar = () => { turno++; };
const leer = () => fetch(URL_WEB + 'config/version.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => numero((/SUPC1_VERSION\s*=\s*"([^"]+)"/.exec(t) || [])[1]), () => 0);

/* version: la que se acaba de publicar. decir('sale') cuando ya se ve · decir('tarda') si a los cinco minutos aún no */
export async function esperarWeb(version, decir) {
    const yo = ++turno, desde = Date.now(); let avisado = false;
    for (let espera = tiempos.primera; ; espera = avisado ? tiempos.cada * 4 : tiempos.cada) {
        await new Promise(ok => setTimeout(ok, espera)); if (yo !== turno) return;
        const v = await leer(); if (yo !== turno) return; if (v >= numero(version)) return decir('sale');
        const van = Date.now() - desde; if (van > tiempos.tope) return; if (van > tiempos.tarde && !avisado) { avisado = true; decir('tarda'); }
    }
}
export const TARDA = 'Está tardando más de lo normal en salir en la web. Suele ser cosa de GitHub: está guardado, no hace falta publicarlo otra vez.';
/* Lo mismo, dicho abajo */
export const avisarAlSalir = (version, texto) => { if (version) esperarWeb(version, como => estado(como === 'sale' ? '✔ ' + texto : TARDA, como === 'sale' ? '' : 'mal')); };
