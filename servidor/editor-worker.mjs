/* ════════════════════════════════════════════════════════════════
   SERVIDOR DEL EDITOR WEB  ·  Cloudflare Worker (gratis)
   ────────────────────────────────────────────────────────────────
   El editor de supuestos de la web (carpeta «editor/») no puede guardar en GitHub por sí
   solo: haría falta poner el permiso de GitHub en la página, y lo vería todo el mundo. Este
   servidor lo tiene guardado y solo lo usa para quien ha entrado con la contraseña.

   Qué NO puede hacer aunque alguien consiga entrar: tocar otro repositorio, otra carpeta
   que no sean los supuestos y sus datos (lista PERMITIDAS), otra rama que no sea la
   publicada o las «editor-AAAA-MM-DD», ni borrar el historial.

   Configuración (en Cloudflare → el Worker → Settings → Variables and Secrets):
     EDITOR_CLAVE   (secreto) la contraseña para entrar en el editor (14 caracteres o más)
     FIRMA          (secreto) 40 o más caracteres al azar; firma las sesiones
     GITHUB_TOKEN   (secreto) permiso de GitHub limitado a este repositorio («Contents: read and write»)
     REPO           (texto)   usuario/repositorio
     ORIGENES       (texto)   webs desde las que se puede usar, separadas por comas
     INTENTOS       (KV, opcional) cuenta los intentos fallidos entre todos los servidores
   Pasos completos en servidor/LEEME-EDITOR.md.

   Rutas (todas menos «/» y «/entrar» piden la cabecera Authorization: Bearer SESIÓN):
     GET  /                            comprueba que está configurado (no enseña ningún valor)
     POST /entrar    {clave, recordar} → {sesion, caduca}
     GET  /estado                      → {repo, principal, commit, ramas: [{nombre, commit}]}
     GET  /arbol?ref=rama              → {commit, archivos: {ruta: [huella, tamaño]}}
     GET  /blob?sha=…                  → el archivo con esa huella
     POST /blob      {content, encoding:"base64"}  → {sha}     (imágenes)
     GET  /historial?ruta=…&ref=…&pagina=1  → [{commit, fecha, mensaje}]
     GET  /contenido?ruta=…&commit=…   → el archivo tal como estaba en ese momento
     POST /subir     {rama, padre, mensaje, cambios: [{ruta, texto | sha | borrar}]}  → {commit, enlace}
════════════════════════════════════════════════════════════════ */
const API = 'https://api.github.com';
const SESION_CORTA = 12 * 3600, SESION_LARGA = 30 * 24 * 3600;      // segundos
const MAX_FALLOS = 5, BLOQUEO = 15 * 60;                            // 5 fallos seguidos → 15 minutos de espera
const MAX_IMAGEN = 8 * 1024 * 1024, MAX_TEXTO = 3 * 1024 * 1024, MAX_CAMBIOS = 200;

const RAMA_DIA = /^editor-\d{4}-\d{2}-\d{2}$/;
const HUELLA = /^[0-9a-f]{40}$/;
/* Lo único que se puede leer y escribir */
const VISIBLES = /^(supuestos\/|datos\/|config\/)/;
const PERMITIDAS = [
    /^supuestos\/[A-Za-z0-9_-]+\.html$/,
    /^supuestos\/img\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(png|jpe?g|gif|webp)$/i,
    /^datos\/(supuestos|normas)-datos\.js$/,
    /^config\/version\.js$/
];
const permitida = ruta => typeof ruta === 'string' && PERMITIDAS.some(p => p.test(ruta));

const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

class Fallo extends Error {
    constructor(estado, codigo, mensaje, extra) { super(mensaje || codigo); this.estado = estado; this.codigo = codigo; this.extra = extra || {}; }
}

/* ───────── configuración ───────── */
function faltaConfiguracion(env) {
    const f = [];
    if (String(env.EDITOR_CLAVE || '').length < 14) f.push('EDITOR_CLAVE (14 caracteres o más)');
    if (String(env.FIRMA || '').length < 40) f.push('FIRMA (40 caracteres o más)');
    if (!env.GITHUB_TOKEN) f.push('GITHUB_TOKEN');
    if (!/^[\w.-]+\/[\w.-]+$/.test(String(env.REPO || '').trim())) f.push('REPO (usuario/repositorio)');
    if (!origenes(env).length) f.push('ORIGENES');
    return f;
}
const origenes = env => String(env.ORIGENES || '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);

/* ───────── sesión ─────────
   La sesión es una fecha de caducidad firmada. La firma depende también de la contraseña:
   al cambiarla, todas las sesiones abiertas dejan de valer. */
async function claveFirma(env) {
    const h = await crypto.subtle.digest('SHA-256', enc.encode(env.FIRMA + '\n' + env.EDITOR_CLAVE));
    return crypto.subtle.importKey('raw', h, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
async function crearSesion(env, segundos) {
    const caduca = Math.floor(Date.now() / 1000) + segundos;
    const cuerpo = b64u(enc.encode(JSON.stringify({ e: caduca, n: b64u(crypto.getRandomValues(new Uint8Array(9))) })));
    const firma = await crypto.subtle.sign('HMAC', await claveFirma(env), enc.encode(cuerpo));
    return { sesion: cuerpo + '.' + b64u(firma), caduca };
}
async function sesionValida(env, cabecera) {
    const m = /^Bearer ([\w-]{10,200})\.([\w-]{40,60})$/.exec(cabecera || '');
    if (!m) return false;
    try {
        if (!await crypto.subtle.verify('HMAC', await claveFirma(env), deb64u(m[2]), enc.encode(m[1]))) return false;
        return JSON.parse(dec.decode(deb64u(m[1]))).e > Date.now() / 1000;
    } catch (e) { return false; }
}
/* Compara las contraseñas sin que el tiempo que tarda diga cuántas letras coinciden */
async function mismaClave(a, b) {
    const k = await crypto.subtle.importKey('raw', crypto.getRandomValues(new Uint8Array(32)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const [x, y] = await Promise.all([a, b].map(async t => new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(String(t))))));
    let distinto = 0; for (let i = 0; i < x.length; i++) distinto |= x[i] ^ y[i];
    return distinto === 0;
}

/* ───────── intentos fallidos, por dirección de internet ───────── */
const memoria = new Map();
function quien(req) {
    const ip = req.headers.get('CF-Connecting-IP') || 'desconocida';
    return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;      // en IPv6 cada casa tiene un bloque /64 entero
}
async function leerFallos(env, ip) {
    let f = memoria.get(ip) || null;
    if (env.INTENTOS) { try { const k = await env.INTENTOS.get('f:' + ip, 'json'); if (k && (!f || k.n > f.n)) f = k; } catch (e) { /* sin KV se sigue con la memoria */ } }
    return f && f.t > Date.now() ? f : { n: 0, t: 0 };
}
async function anotarFallo(env, ip, f) {
    const nuevo = { n: f.n + 1, t: Date.now() + BLOQUEO * 1000 };
    if (memoria.size > 5000) memoria.clear();
    memoria.set(ip, nuevo);
    if (env.INTENTOS) { try { await env.INTENTOS.put('f:' + ip, JSON.stringify(nuevo), { expirationTtl: BLOQUEO }); } catch (e) { /* idem */ } }
    return nuevo;
}
async function olvidarFallos(env, ip, f) {
    memoria.delete(ip);
    if (f.n && env.INTENTOS) { try { await env.INTENTOS.delete('f:' + ip); } catch (e) { /* idem */ } }
}

async function entrar(req, env) {
    const ip = quien(req), f = await leerFallos(env, ip);
    if (f.n >= MAX_FALLOS) {
        const minutos = Math.max(1, Math.ceil((f.t - Date.now()) / 60000));
        throw new Fallo(429, 'espera', 'Demasiados intentos fallidos. Espera ' + minutos + ' minuto(s) y vuelve a probar.', { minutos });
    }
    const b = await leerJson(req, 4096);
    if (typeof b.clave !== 'string' || !await mismaClave(b.clave, env.EDITOR_CLAVE)) {
        const ahora = await anotarFallo(env, ip, f);
        await new Promise(ok => setTimeout(ok, 500));
        throw new Fallo(401, 'clave', 'La contraseña no es correcta.', { quedan: Math.max(0, MAX_FALLOS - ahora.n) });
    }
    await olvidarFallos(env, ip, f);
    return crearSesion(env, b.recordar === true ? SESION_LARGA : SESION_CORTA);
}

/* ───────── GitHub ───────── */
async function github(env, ruta, opciones) {
    const o = opciones || {};
    const r = await fetch(API + '/repos/' + env.REPO.trim() + ruta, {
        method: o.metodo || 'GET',
        headers: Object.assign({
            Authorization: 'Bearer ' + env.GITHUB_TOKEN, 'User-Agent': 'editor-web', 'X-GitHub-Api-Version': '2022-11-28',
            Accept: o.crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json'
        }, o.cuerpo ? { 'Content-Type': 'application/json' } : {}),
        body: o.cuerpo && (typeof o.cuerpo === 'string' || o.cuerpo instanceof ArrayBuffer ? o.cuerpo : JSON.stringify(o.cuerpo))
    });
    if (r.ok || (o.tolera || []).includes(r.status)) return r;
    if (r.status === 401) throw new Fallo(502, 'github_permiso', 'GitHub rechaza el permiso guardado: ha caducado o se ha borrado. Hay que poner uno nuevo (GITHUB_TOKEN).');
    if (r.status === 403 || r.status === 429) {
        if (r.headers.get('x-ratelimit-remaining') === '0' || r.headers.get('retry-after')) throw new Fallo(503, 'github_limite', 'GitHub ha puesto un límite temporal de peticiones. Prueba dentro de unos minutos.');
        throw new Fallo(502, 'github_permiso', 'El permiso de GitHub no deja hacer esto. Tiene que ser de este repositorio y con «Contents: read and write».');
    }
    if (r.status === 404) throw new Fallo(404, 'no_existe', 'GitHub no encuentra lo que se ha pedido.');
    throw new Fallo(502, 'github', 'GitHub ha contestado con el error ' + r.status + '.');
}
const githubJson = async (env, ruta, opciones) => (await github(env, ruta, opciones)).json();

let guardada = { repo: '', rama: '', t: 0 };
async function principal(env) {
    if (guardada.repo !== env.REPO || Date.now() - guardada.t > 5 * 60000) guardada = { repo: env.REPO, rama: (await githubJson(env, '')).default_branch, t: Date.now() };
    return guardada.rama;
}
/* Último commit de una rama, o null si no existe */
async function cabeza(env, rama) {
    const r = await github(env, '/git/ref/heads/' + rama.split('/').map(encodeURIComponent).join('/'), { tolera: [404] });
    return r.status === 404 ? null : (await r.json()).object.sha;
}
async function ramaValida(env, rama) {
    if (typeof rama === 'string' && (RAMA_DIA.test(rama) || rama === await principal(env))) return rama;
    throw new Fallo(400, 'rama', 'Esa rama no se puede usar desde el editor.');
}

async function estado(env) {
    const rama = await principal(env);
    const [commit, refs] = await Promise.all([cabeza(env, rama), githubJson(env, '/git/matching-refs/heads/editor-')]);
    const ramas = refs.map(r => ({ nombre: r.ref.replace('refs/heads/', ''), commit: r.object.sha }))
        .filter(r => RAMA_DIA.test(r.nombre)).sort((a, b) => a.nombre < b.nombre ? 1 : -1).slice(0, 10);
    return { repo: env.REPO.trim(), principal: rama, commit, ramas };
}

async function arbol(env, ref) {
    await ramaValida(env, ref);
    const commit = await cabeza(env, ref);
    if (!commit) throw new Fallo(404, 'no_existe', 'La rama «' + ref + '» no existe.');
    const j = await githubJson(env, '/git/trees/' + commit + '?recursive=1');
    if (j.truncated) throw new Fallo(502, 'github', 'El repositorio es demasiado grande para listarlo de una vez.');
    const archivos = {};
    j.tree.forEach(t => { if (t.type === 'blob' && VISIBLES.test(t.path)) archivos[t.path] = [t.sha, t.size || 0]; });
    return { commit, archivos };
}

async function historial(env, q) {
    const ruta = q.get('ruta'), ref = await ramaValida(env, q.get('ref')), pagina = Math.max(1, Math.min(50, parseInt(q.get('pagina'), 10) || 1));
    if (!permitida(ruta)) throw new Fallo(400, 'ruta', 'Ese archivo no se puede consultar desde el editor.');
    const j = await githubJson(env, '/commits?' + new URLSearchParams({ path: ruta, sha: ref, per_page: '20', page: String(pagina) }));
    return j.map(c => ({ commit: c.sha, fecha: c.commit.committer.date, mensaje: c.commit.message.split('\n')[0].slice(0, 200) }));
}

/* Un commit con los cambios, encima del que ha visto la persona («padre»). Si entretanto la
   rama ha avanzado no se sube nada: se avisa y el editor vuelve a mirar qué ha cambiado. */
async function subir(req, env) {
    const b = await leerJson(req, 2 * MAX_TEXTO);
    const rama = await ramaValida(env, b.rama), mensaje = String(b.mensaje || '').trim().slice(0, 2000);
    if (!mensaje) throw new Fallo(400, 'mensaje', 'Falta el mensaje que describe el cambio.');
    if (!HUELLA.test(b.padre || '')) throw new Fallo(400, 'padre', 'Falta la versión de partida.');
    if (!Array.isArray(b.cambios) || !b.cambios.length || b.cambios.length > MAX_CAMBIOS) throw new Fallo(400, 'cambios', 'No hay cambios que subir, o son demasiados de una vez.');
    const vistas = new Set();
    const entradas = b.cambios.map(c => {
        if (!c || !permitida(c.ruta) || vistas.has(c.ruta)) throw new Fallo(400, 'ruta', 'Ese archivo no se puede subir desde el editor: ' + String(c && c.ruta).slice(0, 100));
        vistas.add(c.ruta);
        const e = { path: c.ruta, mode: '100644', type: 'blob' };
        if (c.borrar === true) return Object.assign(e, { sha: null });
        if (HUELLA.test(c.sha || '')) return Object.assign(e, { sha: c.sha });
        if (typeof c.texto !== 'string' || c.texto.length < 20) throw new Fallo(400, 'vacio', 'El archivo ' + c.ruta + ' está vacío: no se sube.');
        return Object.assign(e, { content: c.texto });
    });

    const publicada = await principal(env), actual = await cabeza(env, rama);
    const desde = actual || await cabeza(env, publicada);      // una rama del día nueva sale de la publicada
    if (desde !== b.padre) throw new Fallo(409, 'ha_cambiado', 'La rama «' + rama + '» ha cambiado en GitHub mientras tanto.', { commit: desde });
    const base = await githubJson(env, '/git/commits/' + b.padre);
    const nuevo = await githubJson(env, '/git/trees', { metodo: 'POST', cuerpo: { base_tree: base.tree.sha, tree: entradas } });
    const enlace = 'https://github.com/' + env.REPO.trim() + (rama === publicada ? '/commits/' + rama : '/compare/' + publicada + '...' + rama + '?expand=1');
    if (nuevo.sha === base.tree.sha) return { commit: b.padre, rama, enlace, sinCambios: true };
    const c = await githubJson(env, '/git/commits', { metodo: 'POST', cuerpo: { message: mensaje, tree: nuevo.sha, parents: [b.padre] } });
    const r = actual
        ? await github(env, '/git/refs/heads/' + rama.split('/').map(encodeURIComponent).join('/'), { metodo: 'PATCH', cuerpo: { sha: c.sha, force: false }, tolera: [409, 422] })
        : await github(env, '/git/refs', { metodo: 'POST', cuerpo: { ref: 'refs/heads/' + rama, sha: c.sha }, tolera: [409, 422] });
    if (!r.ok) throw new Fallo(409, 'ha_cambiado', 'La rama «' + rama + '» ha cambiado en GitHub mientras tanto, o está protegida.');
    return { commit: c.sha, rama, enlace };
}

async function subirImagen(req, env) {
    const cuerpo = await req.arrayBuffer();
    if (cuerpo.byteLength > MAX_IMAGEN * 1.4) throw new Fallo(413, 'grande', 'La imagen pesa demasiado (máximo 8 MB).');
    const j = await githubJson(env, '/git/blobs', { metodo: 'POST', cuerpo });
    return { sha: j.sha };
}

/* ───────── entrada ───────── */
async function leerJson(req, maximo) {
    const t = await req.text();
    if (t.length > maximo) throw new Fallo(413, 'grande', 'Es demasiado grande para subirlo de una vez.');
    try { const j = JSON.parse(t); if (j && typeof j === 'object') return j; } catch (e) { /* abajo */ }
    throw new Fallo(400, 'json', 'La petición no se entiende.');
}
const CABECERAS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const json = (datos, codigo, cors) => new Response(JSON.stringify(datos), { status: codigo || 200, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, CABECERAS, cors || {}) });
const bytes = (r, cors) => new Response(r.body, { status: 200, headers: Object.assign({ 'Content-Type': 'application/octet-stream' }, CABECERAS, cors) });

async function atender(req, env, url, cors) {
    const ruta = url.pathname, q = url.searchParams, metodo = req.method;
    const falta = faltaConfiguracion(env);
    if (falta.length) throw new Fallo(500, 'configuracion', 'Al servidor del editor le falta: ' + falta.join(', ') + '.');
    if (metodo === 'POST' && ruta === '/entrar') return json(await entrar(req, env), 200, cors);
    if (!await sesionValida(env, req.headers.get('Authorization'))) throw new Fallo(401, 'sesion', 'La sesión ha caducado. Vuelve a escribir la contraseña.');
    if (metodo === 'GET') {
        if (ruta === '/estado') return json(await estado(env), 200, cors);
        if (ruta === '/arbol') return json(await arbol(env, q.get('ref')), 200, cors);
        if (ruta === '/historial') return json(await historial(env, q), 200, cors);
        if (ruta === '/blob') {
            if (!HUELLA.test(q.get('sha') || '')) throw new Fallo(400, 'huella', 'Falta la huella del archivo.');
            return bytes(await github(env, '/git/blobs/' + q.get('sha'), { crudo: true }), cors);
        }
        if (ruta === '/contenido') {
            if (!permitida(q.get('ruta')) || !HUELLA.test(q.get('commit') || '')) throw new Fallo(400, 'ruta', 'Ese archivo no se puede consultar desde el editor.');
            return bytes(await github(env, '/contents/' + q.get('ruta') + '?ref=' + q.get('commit'), { crudo: true }), cors);
        }
    }
    if (metodo === 'POST' && ruta === '/subir') return json(await subir(req, env), 200, cors);
    if (metodo === 'POST' && ruta === '/blob') return json(await subirImagen(req, env), 200, cors);
    throw new Fallo(404, 'ruta', 'Esa dirección no existe.');
}

export default {
    async fetch(req, env) {
        const url = new URL(req.url);
        if (req.method === 'GET' && url.pathname === '/') {
            const falta = faltaConfiguracion(env);
            return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Servidor del editor</title><p style="font:16px sans-serif;margin:2em">'
                + (falta.length ? 'Servidor del editor: falta configurar ' + falta.join(', ') + '.' : 'Servidor del editor: funciona.') + '</p>',
            { status: falta.length ? 500 : 200, headers: Object.assign({ 'Content-Type': 'text/html; charset=utf-8' }, CABECERAS) });
        }
        const origen = req.headers.get('Origin') || '';
        if (!origenes(env).includes(origen)) return json({ error: 'origen', mensaje: 'Esta web no puede usar el servidor del editor.' }, 403);
        const cors = { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
        if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
        try {
            return await atender(req, env, url, cors);
        } catch (e) {
            if (e instanceof Fallo) return json(Object.assign({ error: e.codigo, mensaje: e.message }, e.extra), e.estado, cors);
            return json({ error: 'servidor', mensaje: 'El servidor del editor ha fallado: ' + String(e && e.message || e).slice(0, 120) }, 500, cors);
        }
    }
};
