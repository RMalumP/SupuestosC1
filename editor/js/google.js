/* LA CUENTA DE GOOGLE DE LA MAESTRA (y de los editores a los que ella se lo exija)
   Para entrar en esas cuentas, además de la contraseña hay que estar conectado a Google Drive con su
   correo. Quien lo comprueba es el servidor del editor; aquí solo se le consigue el acceso temporal a Drive:
   si en este navegador la web ya sincroniza con esa cuenta, se usa esa conexión y no se pregunta nada; si no,
   se va a Google y se vuelve, con el mismo servidor de sesión que la sincronización (servidor/worker.mjs). */
const SRV = String((window.SUPC1_SYNC || {}).servidor || '').replace(/\/+$/, ''), K = 'editor:google', K_IDA = 'editor:google-ida';
const leer = (almacen, k) => { try { return almacen().getItem(k); } catch (e) { return null; } }, poner = (almacen, k, v) => { try { almacen().setItem(k, v); } catch (e) { /* sin permiso para guardar */ } }, quitar = (almacen, k) => { try { almacen().removeItem(k); } catch (e) { /* idem */ } };
const local = () => localStorage, pestana = () => sessionStorage;
let reciente = null;                                                                  // el acceso que se acaba de traer de Google

export function olvidar() { reciente = null; quitar(local, K); quitar(pestana, K); }   // la conexión de la web para sincronizar no se toca
async function servidor(ruta, datos) {
    const r = await fetch(SRV + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error || 'servidor'), { estado: r.status }); return j;
}
const renovar = async sid => sid && SRV ? (await servidor('/token', { sid })).access_token : null;

/* Los accesos que hay a mano, del más probable al menos */
const FUENTES = [
    async () => reciente,
    async () => { const sid = leer(pestana, K) || leer(local, K); try { return await renovar(sid); } catch (e) { if (e.estado === 401) olvidar(); return null; } },
    async () => { const t = JSON.parse(leer(local, 'supc1:sync-token') || 'null'); return t && t.t && t.exp > Date.now() + 60000 ? t.t : null; },      // los de js/app-sync.js
    async () => renovar(leer(local, 'supc1:sync-sid'))
];
/* Prueba a entrar con cada uno. Si ninguno es de la cuenta que toca, lanza el último aviso del servidor */
export async function entrarCon(entrar, primero) {
    let aviso = primero;
    for (const f of FUENTES) {
        const acceso = await f().catch(() => null); if (!acceso) continue;
        try { return await entrar(acceso); } catch (e) { if (e.codigo !== 'google') throw e; aviso = e; }
    }
    throw aviso;
}

/* A Google, y vuelta a esta misma página con un código de un solo uso en la dirección (#supc1sync=…) */
export function ir(correo, recordar) {
    if (!SRV) throw new Error('Para comprobar tu cuenta de Google hace falta el servidor de sesión de Drive (servidor/LEEME.md).');
    const estado = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    poner(pestana, K_IDA, JSON.stringify({ estado, correo, recordar, sitio: location.hash }));
    location.assign(SRV + '/entrar?' + new URLSearchParams({ estado, volver: location.href.split('#')[0], cuenta: correo }));
}
/* Al cargar la página: si se vuelve de Google → {correo, recordar, fallo}; si no, null */
export async function volver() {
    if (!/^#supc1sync(_error)?=/.test(location.hash)) return null;
    const q = new URLSearchParams(location.hash.slice(1)); let ida = {}; try { ida = JSON.parse(leer(pestana, K_IDA)) || {}; } catch (e) { /* no es de aquí */ } quitar(pestana, K_IDA);
    history.replaceState(null, '', location.pathname + location.search + (ida.sitio || ''));
    const r = { correo: ida.correo || '', recordar: !!ida.recordar, fallo: '' };
    if (!ida.estado || q.get('estado') !== ida.estado) r.fallo = 'La vuelta de Google no corresponde a esta página. Prueba otra vez.';
    else if (q.get('supc1sync_error')) r.fallo = q.get('supc1sync_error') === 'access_denied' ? 'No se ha dado el permiso en Google. Hace falta para comprobar que eres tú.' : 'Google no ha terminado de entrar. Prueba otra vez.';
    else try { const j = await servidor('/canjear', { codigo: q.get('supc1sync') }); olvidar(); reciente = j.access_token; poner(ida.recordar ? local : pestana, K, j.sid); } catch (e) { r.fallo = 'No se ha podido terminar de entrar en Google. Prueba otra vez.'; }
    return r;
}
