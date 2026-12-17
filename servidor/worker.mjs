/* ════════════════════════════════════════════════════════════════
   SERVIDOR DE SESIÓN PARA GOOGLE DRIVE  ·  Cloudflare Worker (gratis)
   ────────────────────────────────────────────────────────────────
   Sirve para que la sincronización con Drive no se corte cada hora: guarda un
   permiso de larga duración de Google (refresh token) y, con él, da a la web un
   acceso nuevo cada vez que caduca, sin abrir ninguna ventana.

   No guarda nada: el permiso de larga duración va CIFRADO dentro de la «llave de
   sesión» que se queda en el navegador de cada persona. Solo este servidor puede
   descifrarla (con CLAVE), y solo sirve para la carpeta oculta de la web en Drive.

   Configuración (en Cloudflare → el Worker → Settings → Variables and Secrets):
     GOOGLE_CLIENT_ID      (texto)   el ID de cliente de OAuth (…apps.googleusercontent.com)
     GOOGLE_CLIENT_SECRET  (secreto) el «secreto del cliente» de ese mismo ID
     CLAVE                 (secreto) una frase larga y aleatoria inventada (40+ caracteres)
     ORIGENES              (texto)   https://supuestosc1.com,https://www.supuestosc1.com
   Pasos completos en servidor/LEEME.md.

   Rutas:
     GET  /entrar?estado=…&volver=…[&cuenta=…]  → lleva a la pantalla de permiso de Google
     GET  /callback                              → vuelta de Google; regresa a la web con un código de un solo uso
     POST /canjear  {codigo}  → {sid, access_token, expires_in}
     POST /token    {sid}     → {access_token, expires_in}      (401 {error:"sesion"} si el permiso ya no vale)
════════════════════════════════════════════════════════════════ */
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const ALCANCE = 'https://www.googleapis.com/auth/drive.appdata';
const VIDA_ESTADO = 15 * 60000;     // tiempo para completar la pantalla de Google
const VIDA_CODIGO = 10 * 60000;     // tiempo para canjear el código al volver a la web

const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function clave(env) {
    if (!env.CLAVE || env.CLAVE.length < 20) throw new Error('falta CLAVE');
    const h = await crypto.subtle.digest('SHA-256', enc.encode(env.CLAVE));
    return crypto.subtle.importKey('raw', h, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
// «uso» impide que un texto cifrado para una cosa (estado, código, sesión) sirva para otra
async function cifrar(env, uso, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(uso) }, await clave(env), enc.encode(JSON.stringify(obj)));
    const todo = new Uint8Array(12 + ct.byteLength); todo.set(iv); todo.set(new Uint8Array(ct), 12);
    return b64u(todo);
}
async function descifrar(env, uso, texto) {
    try {
        const b = deb64u(String(texto || '')); if (b.length < 29) return null;
        const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: enc.encode(uso) }, await clave(env), b.slice(12));
        return JSON.parse(dec.decode(pt));
    } catch (e) { return null; }
}

const origenes = env => String(env.ORIGENES || '').split(',').map(s => s.trim()).filter(Boolean);
function permitido(env, url) { try { return origenes(env).includes(new URL(url).origin); } catch (e) { return false; } }
function json(datos, estado, cors) { return new Response(JSON.stringify(datos), { status: estado || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors || {}) }); }
function pagina(texto, estado) {
    return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Supuestos C1</title><p style="font:16px sans-serif;margin:2em">' + texto + '</p>',
        { status: estado || 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
const irA = url => new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'no-store' } });
const conFragmento = (volver, datos) => volver.split('#')[0] + '#' + new URLSearchParams(datos).toString();

async function google(url, datos) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(datos) });
    let j = {}; try { j = await r.json(); } catch (e) { /* sin cuerpo */ }
    return { ok: r.ok, estado: r.status, j };
}

async function entrar(req, env) {
    const u = new URL(req.url), volver = u.searchParams.get('volver') || '', estado = u.searchParams.get('estado') || '';
    if (!permitido(env, volver)) return pagina('Dirección de vuelta no permitida.');
    if (!/^[\w-]{8,100}$/.test(estado)) return pagina('Falta el estado.');
    const st = await cifrar(env, 'estado', { e: estado, v: volver, t: Date.now() });
    const q = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID, redirect_uri: u.origin + '/callback', response_type: 'code', scope: ALCANCE,
        access_type: 'offline', prompt: 'consent', include_granted_scopes: 'false', state: st
    });
    const cuenta = u.searchParams.get('cuenta'); if (cuenta && cuenta.length < 200) q.set('login_hint', cuenta);
    return irA(AUTH + '?' + q.toString());
}

async function callback(req, env) {
    const u = new URL(req.url);
    const st = await descifrar(env, 'estado', u.searchParams.get('state'));
    if (!st || Date.now() - st.t > VIDA_ESTADO || !permitido(env, st.v)) return pagina('El enlace ha caducado. Vuelve a la web y pulsa otra vez «Sincronizar».');
    const fallo = error => irA(conFragmento(st.v, { supc1sync_error: error, estado: st.e }));
    if (u.searchParams.get('error')) return fallo(u.searchParams.get('error').slice(0, 40));
    const r = await google(TOKEN, {
        code: u.searchParams.get('code') || '', client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: u.origin + '/callback', grant_type: 'authorization_code'
    });
    if (!r.ok || !r.j.access_token) return fallo('canje');
    if (!String(r.j.scope || '').split(' ').includes(ALCANCE)) return fallo('access_denied');      // no marcó el permiso de Drive
    if (!r.j.refresh_token) return fallo('sin_permiso_largo');
    const sid = await cifrar(env, 'sesion', { r: r.j.refresh_token });
    const codigo = await cifrar(env, 'codigo', { s: sid, a: r.j.access_token, x: r.j.expires_in, t: Date.now() });
    return irA(conFragmento(st.v, { supc1sync: codigo, estado: st.e }));
}

async function api(ruta, req, env, cors) {
    let b = {}; try { b = await req.json(); } catch (e) { return json({ error: 'json' }, 400, cors); }
    if (ruta === '/canjear') {
        const c = await descifrar(env, 'codigo', b.codigo);
        if (!c || Date.now() - c.t > VIDA_CODIGO) return json({ error: 'codigo' }, 400, cors);
        return json({ sid: c.s, access_token: c.a, expires_in: c.x }, 200, cors);
    }
    const s = await descifrar(env, 'sesion', b.sid);
    if (ruta === '/token') {
        if (!s) return json({ error: 'sesion' }, 401, cors);
        const r = await google(TOKEN, { client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: s.r, grant_type: 'refresh_token' });
        if (r.ok && r.j.access_token) return json({ access_token: r.j.access_token, expires_in: r.j.expires_in }, 200, cors);
        if (r.j.error === 'invalid_grant' || r.estado === 400 || r.estado === 401) return json({ error: 'sesion' }, 401, cors);      // permiso retirado o caducado
        return json({ error: 'google' }, 502, cors);
    }
    return json({ error: 'ruta' }, 404, cors);
}

export default {
    async fetch(req, env) {
        const ruta = new URL(req.url).pathname;
        try {
            if (req.method === 'GET' && ruta === '/entrar') return await entrar(req, env);
            if (req.method === 'GET' && ruta === '/callback') return await callback(req, env);
            if (req.method === 'GET' && ruta === '/') return pagina('Servidor de sesión de Supuestos C1: funciona.', 200);
            const origen = req.headers.get('Origin') || '';
            if (!origenes(env).includes(origen)) return json({ error: 'origen' }, 403);
            const cors = { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
            if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
            if (req.method !== 'POST') return json({ error: 'metodo' }, 405, cors);
            return await api(ruta, req, env, cors);
        } catch (e) {
            return json({ error: 'servidor', detalle: String(e && e.message || e).slice(0, 80) }, 500);
        }
    }
};
