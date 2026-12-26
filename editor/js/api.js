/* SERVIDOR DEL EDITOR · entrar con la contraseña y pedirle archivos de GitHub
   La dirección sale de la etiqueta «editor-api» de index.html. La sesión que da el servidor se
   guarda en este navegador (solo hasta cerrar la pestaña, salvo que se marque «Recordar»). */
import * as google from './google.js';

const BASE = document.querySelector('meta[name="editor-api"]').content.replace(/\/+$/, ''), K = 'editor:sesion';

export class ErrorApi extends Error { constructor(mensaje, codigo, estado, datos) { super(mensaje); this.codigo = codigo; this.estado = estado; this.datos = datos || {}; } }

function leer() {
    for (const s of [() => sessionStorage, () => localStorage]) { try { const v = JSON.parse(s().getItem(K)); if (v && v.sesion && v.caduca > Date.now() / 1000 + 60) return v; } catch (e) { /* sin permiso o vacía */ } }
    return null;
}
let sesion = leer(), alCaducar = null, renovando = null;
export const haySesion = () => !!sesion;
/* Quién ha entrado: {maestra, correo, nombre, alias, directo} */
export const quien = () => (sesion && sesion.quien) || { maestra: false, correo: '', nombre: '', alias: '', directo: false };
export const siCaduca = fn => { alCaducar = fn; };              // fn(quién era)
export function salir() { sesion = null; try { sessionStorage.removeItem(K); localStorage.removeItem(K); } catch (e) { /* nada guardado */ } }
function abrir(s, recordar) {
    sesion = s; try { sessionStorage.removeItem(K); localStorage.removeItem(K); (recordar ? localStorage : sessionStorage).setItem(K, JSON.stringify(s)); } catch (e) { /* vale mientras no se cierre */ }
}
/* La maestra necesita además su cuenta de Google: si el servidor la pide, se le manda la que haya en este navegador */
export async function entrar(correo, clave, recordar) {
    const con = async acceso => abrir(await pedir('/entrar', { metodo: 'POST', cuerpo: { correo, clave, recordar: !!recordar, google: acceso }, sinSesion: true }), recordar);
    try { await con(); } catch (e) { if (e.codigo !== 'google') throw e; await google.entrarCon(con, e); }
}
export async function cambiarClave(actual, nueva) {
    let recordar = false; try { recordar = !!localStorage.getItem(K); } catch (e) { /* no se recuerda */ }
    abrir(await pedir('/clave', { metodo: 'POST', cuerpo: { actual, nueva, recordar } }), recordar);
}

async function pedir(ruta, o) {
    o = o || {}; let r;
    try {
        r = await fetch(BASE + ruta, {
            method: o.metodo || 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
            headers: Object.assign({}, o.cuerpo ? { 'Content-Type': 'application/json' } : o.crudo ? { 'Content-Type': 'application/octet-stream' } : {}, sesion && !o.sinSesion ? { Authorization: 'Bearer ' + sesion.sesion } : {}),
            body: o.cuerpo ? JSON.stringify(o.cuerpo) : o.crudo
        });
    } catch (e) { throw new ErrorApi(navigator.onLine === false ? 'No hay conexión a internet.' : 'No se puede conectar con el servidor del editor.', 'red', 0); }
    if (r.ok) return o.bytes ? new Uint8Array(await r.arrayBuffer()) : r.json();
    let j = {}; try { j = await r.json(); } catch (e) { /* sin cuerpo */ }
    if (j.error === 'sesion' && !o.sinSesion && alCaducar && !o.repetida) {
        const era = quien(); salir(); renovando = renovando || alCaducar(era).finally(() => { renovando = null; }); await renovando;
        return pedir(ruta, Object.assign({}, o, { repetida: true }));
    }
    throw new ErrorApi(j.mensaje || 'El servidor del editor ha contestado con el error ' + r.status + '.', j.error || 'servidor', r.status, j);
}
const q = o => '?' + new URLSearchParams(o);
export const estado = () => pedir('/estado');
export const arbol = rama => pedir('/arbol' + q({ ref: rama }));
export const arbolDe = commit => pedir('/arbol' + q({ commit }));
export const comparar = rama => pedir('/comparar' + q({ rama }));
export const blob = sha => pedir('/blob' + q({ sha }), { bytes: true });
export const historial = (ruta, ref, pagina) => pedir('/historial' + q({ ruta, ref, pagina: pagina || 1 }));
export const contenido = (ruta, commit) => pedir('/contenido' + q({ ruta, commit }), { bytes: true });
export const cambio = commit => pedir('/cambio' + q({ commit }));
export const subirImagen = base64 => pedir('/blob', { metodo: 'POST', cuerpo: { content: base64, encoding: 'base64' } });
export const subir = datos => pedir('/subir', { metodo: 'POST', cuerpo: datos });
/* Mandar los cambios a la maestra sin subir nada a GitHub (quien «propone») y lo que ve ella */
export const enviarArchivo = bytes => pedir('/enviar/archivo', { metodo: 'POST', crudo: bytes });
export const miArchivo = sha => pedir('/enviar/archivo' + q({ sha }), { bytes: true });
export const enviar = datos => pedir('/enviar', { metodo: 'POST', cuerpo: datos });
export const envios = () => pedir('/envios');
export const archivoDeEnvio = (correo, sha) => pedir('/envios/archivo' + q({ correo, sha }), { bytes: true });
export const cerrarEnvio = datos => pedir('/envios/cerrar', { metodo: 'POST', cuerpo: datos });
/* La hoja de Google de las impugnaciones y lo que se ha decidido de cada una */
export const impugnaciones = () => pedir('/impugnaciones');
export const marcarImpugnaciones = datos => pedir('/impugnaciones', { metodo: 'POST', cuerpo: datos });
/* Notas de revisión de las preguntas y lo que se ha contestado en los exámenes */
export const notas = supuesto => pedir('/notas' + q({ supuesto }));
export const todasLasNotas = () => pedir('/notas');
export const ponerNotas = datos => pedir('/notas', { metodo: 'POST', cuerpo: datos });
export const detalle = () => pedir('/detalle');
/* La ley en el BOE: el índice de una norma o, con «bloque», un artículo. En XML */
export const boe = (norma, bloque) => pedir('/boe' + q(bloque ? { norma, bloque } : { norma }), { bytes: true }).then(x => new TextDecoder().decode(x));
/* Publicar a una hora (lo saca el reloj del servidor) y las plantillas propias */
export const programadas = () => pedir('/programadas');
export const programarArchivo = (id, sha, content, encoding) => pedir('/programar/archivo' + q({ id, sha }), { metodo: 'POST', cuerpo: { content, encoding } });
export const programar = datos => pedir('/programar', { metodo: 'POST', cuerpo: datos });
export const cambiarHora = (id, cuando) => pedir('/programar/hora', { metodo: 'POST', cuerpo: { id, cuando } });
export const quitarProgramada = id => pedir('/programar/quitar', { metodo: 'POST', cuerpo: { id } });
export const plantillas = () => pedir('/plantillas');
export const plantilla = id => pedir('/plantillas' + q({ id }));
export const ponerPlantilla = datos => pedir('/plantillas', { metodo: 'POST', cuerpo: datos });
export const quitarPlantilla = id => pedir('/plantillas/quitar', { metodo: 'POST', cuerpo: { id } });
/* Seguir en otro aparato: lo guardado sin publicar en cada navegador (aparatos.js) */
export const aparatos = equipo => pedir('/aparatos' + q({ equipo }));
export const dejarArchivo = (equipo, bytes) => pedir('/aparatos/archivo' + q({ equipo }), { metodo: 'POST', crudo: bytes });
export const archivoDeAparato = (equipo, sha) => pedir('/aparatos/archivo' + q({ equipo, sha }), { bytes: true });
export const dejarDeAparato = datos => pedir('/aparatos', { metodo: 'POST', cuerpo: datos });
export const llevarDeAparato = datos => pedir('/aparatos/llevar', { metodo: 'POST', cuerpo: datos });
export const yaSuelto = equipo => pedir('/aparatos/suelto', { metodo: 'POST', cuerpo: { equipo } });
/* Direcciones de prueba de la web (solo la maestra) */
export const pruebas = () => pedir('/pruebas');
export const ponerPrueba = datos => pedir('/pruebas', { metodo: 'POST', cuerpo: datos });
export const idNuevo = () => Date.now().toString(36) + [...crypto.getRandomValues(new Uint8Array(8))].map(b => (b % 36).toString(36)).join('');
/* Las dos hojas las piden varios sitios: valen diez minutos, y «true» las vuelve a bajar */
const unRato = pide => { let p = null, t = 0; return deNuevo => { if (!p || deNuevo || Date.now() - t > 600000) { t = Date.now(); const esta = p = pide(); esta.catch(() => { if (p === esta) p = null; }); } return p; }; };
export const hojaImpugnaciones = unRato(impugnaciones), hojaExamenes = unRato(detalle);
/* Cuentas de otros editores (solo la maestra) */
export const cuentas = () => pedir('/cuentas');
export const cuenta = (que, datos) => pedir('/cuentas' + (que === 'crear' ? '' : '/' + que), { metodo: 'POST', cuerpo: datos });
