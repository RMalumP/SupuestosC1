/* ════════════════════════════════════════════════════════════════
   SERVIDOR DE SESIÓN PARA GOOGLE DRIVE  ·  Cloudflare Worker (gratis)
   Uno solo para varias webs: Supuestos C1 y GPapers (tabla APPS).
   ────────────────────────────────────────────────────────────────
   Sirve para que la sincronización con Drive no se corte cada hora: guarda un
   permiso de larga duración de Google (refresh token) y, con él, da a la web un
   acceso nuevo cada vez que caduca, sin abrir ninguna ventana.

   No guarda nada: el permiso de larga duración va CIFRADO dentro de la «llave de
   sesión» que se queda en el navegador de cada persona. Solo este servidor puede
   descifrarla (con CLAVE), y solo sirve para la carpeta oculta de la web en Drive.

   Configuración (en Cloudflare → el Worker → Settings → Variables and Secrets):
     CLAVE                  (secreto) una frase larga y aleatoria inventada (40+ caracteres)
     ORIGENES               (texto)   webs que pueden usarlo, separadas por comas:
                                      https://supuestosc1.com,https://www.supuestosc1.com,https://rmalump.github.io
     GOOGLE_CLIENT_ID       (texto)   Supuestos C1: el ID de cliente de OAuth (…apps.googleusercontent.com)
     GOOGLE_CLIENT_SECRET   (secreto) Supuestos C1: el «secreto del cliente» de ese mismo ID
     GPAPERS_CLIENT_ID      (texto)   GPapers: su ID de cliente (otro proyecto de Google Cloud)
     GPAPERS_CLIENT_SECRET  (secreto) GPapers: su secreto del cliente
   Una app sin sus dos variables queda desactivada. Pasos completos en servidor/LEEME.md.

   Rutas («app» = supuestosc1 si no se indica):
     GET  /entrar?app=…&estado=…&volver=…[&cuenta=…][&alcance=…]  → lleva a la pantalla de permiso de Google
     GET  /callback                    → vuelta de Google; regresa a la web con un código de un solo uso en el #fragmento
     POST /canjear  {codigo}  → {sid, access_token, expires_in, scope}
     POST /token    {sid}     → {access_token, expires_in, scope}      (401 {error:"sesion"} si el permiso ya no vale)
════════════════════════════════════════════════════════════════ */
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const APPDATA = 'https://www.googleapis.com/auth/drive.appdata';
const FILE = 'https://www.googleapis.com/auth/drive.file';
const ITEM = 'https://www.googleapis.com/auth/drive.item';     // GPapers (en pruebas): carpetas y archivos que el usuario elige en el selector de Google
// Cada web: nombres de sus variables, permisos que puede pedir (siempre incluye la carpeta oculta)
// y la palabra con la que vuelve el código en la dirección (#palabra=…)
const APPS = {
    // dominio: variable opcional con la dirección propia del servidor para esa web (p. ej. https://sesion.supuestosc1.com). Con ella,
    // la pantalla de Google vuelve por esa dirección y dice «Ir a supuestosc1.com» en lugar de «Ir a …workers.dev». Vacía: como siempre
    supuestosc1: { id: 'GOOGLE_CLIENT_ID', secreto: 'GOOGLE_CLIENT_SECRET', alcances: [APPDATA], frag: 'supc1sync', dominio: 'DOMINIO_SUPUESTOSC1' },
    gpapers: { id: 'GPAPERS_CLIENT_ID', secreto: 'GPAPERS_CLIENT_SECRET', alcances: [APPDATA, FILE, ITEM], frag: 'gpsync', dominio: 'DOMINIO_GPAPERS',
        // la extensión del navegador vuelve a su dirección especial (identity.getRedirectURL): solo la de ESTA extensión
        volver: ['https://nhbadmkaafllgfbjnkbabkkjflgpjoob.chromiumapp.org',          // Chrome, Edge, Brave (identificador fijo por la clave nueva, extensión 1.7.0)
            'https://agabhccdhabdhmoeifaigcphlpcjmooi.chromiumapp.org',          // el de la clave antigua (perdida), para las instalaciones de antes
            'https://29f691b633a17106385799dea3c46f0ee174e11b.extensions.allizom.org']   // Firefox (SHA-1 de gpapers@rmalump.github.io)
    }
};
// La extensión llama a /canjear y /token desde su proceso de fondo (origen chrome-extension:// o moz-extension://, que en Firefox cambia en
// cada instalación). Sin un código o una llave válidos no consigue nada, y esos solo llegan a las direcciones de vuelta de arriba.
const ORIGEN_EXT = /^(chrome-extension:\/\/(nhbadmkaafllgfbjnkbabkkjflgpjoob|agabhccdhabdhmoeifaigcphlpcjmooi)|moz-extension:\/\/[0-9a-f-]{36})$/;
function laApp(env, nombre) {
    nombre = nombre || 'supuestosc1';
    const a = Object.prototype.hasOwnProperty.call(APPS, nombre) ? APPS[nombre] : null;
    if (!a || !env[a.id] || !env[a.secreto]) return null;
    const dom = /^https:\/\/[a-z0-9.-]+$/i.test(String(env[a.dominio] || '').trim().replace(/\/+$/, '')) ? String(env[a.dominio]).trim().replace(/\/+$/, '') : '';
    return { nombre, id: env[a.id], secreto: env[a.secreto], alcances: a.alcances, frag: a.frag, volver: a.volver || [], dominio: dom };
}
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
function permitido(env, url, app) { try { const o = new URL(url).origin; return origenes(env).includes(o) || !!(app && app.volver.includes(o)); } catch (e) { return false; } }
function json(datos, estado, cors) { return new Response(JSON.stringify(datos), { status: estado || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors || {}) }); }
function pagina(texto, estado) {
    return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Servidor de sesión</title><p style="font:16px sans-serif;margin:2em">' + texto + '</p>',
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
    const app = laApp(env, u.searchParams.get('app'));
    if (!app) return pagina('Aplicación desconocida o sin configurar.');
    if (!permitido(env, volver, app)) return pagina('Dirección de vuelta no permitida.');
    if (!/^[\w-]{8,100}$/.test(estado)) return pagina('Falta el estado.');
    const pedidos = String(u.searchParams.get('alcance') || '').split(/[\s,]+/).filter(Boolean);
    if (pedidos.some(a => !app.alcances.includes(a))) return pagina('Permiso no permitido para esta aplicación.');
    const alcances = [APPDATA].concat(pedidos.filter(a => a !== APPDATA));
    const st = await cifrar(env, 'estado', { e: estado, v: volver, t: Date.now(), a: app.nombre });
    const q = new URLSearchParams({
        client_id: app.id, redirect_uri: (app.dominio || u.origin) + '/callback', response_type: 'code', scope: alcances.join(' '),
        access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state: st
    });
    const cuenta = u.searchParams.get('cuenta'); if (cuenta && cuenta.length < 200) q.set('login_hint', cuenta);
    return irA(AUTH + '?' + q.toString());
}

async function callback(req, env) {
    const u = new URL(req.url);
    const st = await descifrar(env, 'estado', u.searchParams.get('state'));
    const app = st && laApp(env, st.a);
    if (!st || !app || Date.now() - st.t > VIDA_ESTADO || !permitido(env, st.v, app)) return pagina('El enlace ha caducado. Vuelve a la web y pulsa otra vez «Sincronizar».');
    const fallo = error => irA(conFragmento(st.v, { [app.frag + '_error']: error, estado: st.e }));
    if (u.searchParams.get('error')) return fallo(u.searchParams.get('error').slice(0, 40));
    const r = await google(TOKEN, {
        code: u.searchParams.get('code') || '', client_id: app.id, client_secret: app.secreto,
        redirect_uri: u.origin + '/callback', grant_type: 'authorization_code'
    });
    if (!r.ok || !r.j.access_token) return fallo('canje');
    if (!String(r.j.scope || '').split(' ').includes(APPDATA)) return fallo('access_denied');      // no marcó el permiso de Drive
    if (!r.j.refresh_token) return fallo('sin_permiso_largo');
    const sid = await cifrar(env, 'sesion', { r: r.j.refresh_token, a: app.nombre });
    const codigo = await cifrar(env, 'codigo', { s: sid, a: r.j.access_token, x: r.j.expires_in, sc: r.j.scope || '', t: Date.now() });
    return irA(conFragmento(st.v, { [app.frag]: codigo, estado: st.e }));
}

async function api(ruta, req, env, cors) {
    let b = {}; try { b = await req.json(); } catch (e) { return json({ error: 'json' }, 400, cors); }
    if (ruta === '/canjear') {
        const c = await descifrar(env, 'codigo', b.codigo);
        if (!c || Date.now() - c.t > VIDA_CODIGO) return json({ error: 'codigo' }, 400, cors);
        return json({ sid: c.s, access_token: c.a, expires_in: c.x, scope: c.sc || '' }, 200, cors);
    }
    const s = await descifrar(env, 'sesion', b.sid);
    if (ruta === '/token') {
        const app = s && laApp(env, s.a);      // las llaves de antes (sin «a») son de Supuestos C1
        if (!s || !app) return json({ error: 'sesion' }, 401, cors);
        const r = await google(TOKEN, { client_id: app.id, client_secret: app.secreto, refresh_token: s.r, grant_type: 'refresh_token' });
        if (r.ok && r.j.access_token) return json({ access_token: r.j.access_token, expires_in: r.j.expires_in, scope: r.j.scope || '' }, 200, cors);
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
            if (req.method === 'GET' && ruta === '/') return pagina('Servidor de sesión (' + Object.keys(APPS).filter(n => laApp(env, n)).join(', ') + '): funciona.', 200);
            const origen = req.headers.get('Origin') || '';
            if (!origenes(env).includes(origen) && !ORIGEN_EXT.test(origen)) return json({ error: 'origen' }, 403);
            const cors = { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
            if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
            if (req.method !== 'POST') return json({ error: 'metodo' }, 405, cors);
            return await api(ruta, req, env, cors);
        } catch (e) {
            return json({ error: 'servidor', detalle: String(e && e.message || e).slice(0, 80) }, 500);
        }
    }
};
