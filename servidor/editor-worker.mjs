/* ════════════════════════════════════════════════════════════════
   SERVIDOR DEL EDITOR WEB  ·  Cloudflare Worker (gratis)
   ────────────────────────────────────────────────────────────────
   El editor de supuestos de la web (carpeta «editor/») no puede guardar en GitHub por sí
   solo: haría falta poner el permiso de GitHub en la página, y lo vería todo el mundo. Este
   servidor lo tiene guardado y solo lo usa para quien ha entrado con su contraseña.

   Hay una cuenta maestra (la de EDITOR_CLAVE) y las de otros editores, que da de alta la
   maestra desde el propio editor. Para entrar en la maestra no basta la contraseña: además hay
   que estar conectado a Google Drive con la cuenta de EDITOR_CORREO (ver «exigirGoogle»); a cada
   uno de los demás se le exige o no lo mismo, con su correo, según decida la maestra. Cada uno
   de los otros editores puede, según decida la maestra: solo mandarle los cambios («propone»: no
   escribe nada en GitHub; van al almacén y ella los revisa), publicar en su rama
   («editor-NOMBRE-AAAA-MM-DD») o también directo en la web.

   Qué NO se puede hacer aunque alguien consiga entrar: tocar otro repositorio, otra carpeta
   que no sean los supuestos y sus datos (lista PERMITIDAS), otra rama que no sea la
   publicada o las «editor-…», ni borrar el historial.

   Configuración (en Cloudflare → el Worker → Settings → Variables and Secrets):
     EDITOR_CLAVE   (secreto) la contraseña de la cuenta maestra (14 caracteres o más)
     EDITOR_CORREO  (secreto) el correo de la cuenta maestra: el de la cuenta de Google que se le exige
     FIRMA          (secreto) 40 o más caracteres al azar; firma las sesiones y protege las contraseñas
     GITHUB_TOKEN   (secreto) permiso de GitHub limitado a este repositorio («Contents: read and write»)
     REPO           (texto)   usuario/repositorio
     ORIGENES       (texto)   webs desde las que se puede usar, separadas por comas
     GOOGLE_CLIENT_ID (texto, opcional) solo si cambia el «clientId» de config/sync-config.js
     ALMACEN        (KV) las cuentas de los otros editores, lo que mandan a revisar, lo programado, lo que se tiene a medias en cada aparato, las plantillas propias, las direcciones de prueba y los intentos fallidos. Sin él solo entra la maestra
   Pasos completos en servidor/LEEME-EDITOR.md.

   Rutas (todas menos «/», «/editor» y «/entrar» piden la cabecera Authorization: Bearer SESIÓN):
     GET  /                            comprueba que está configurado (no enseña ningún valor)
     POST /editor    {google}          → {editor: sí o no}   ¿la cuenta de Google conectada en la web es de un editor? Solo decide
                                       si la web enseña el botón «Editar»; no abre ninguna sesión: para entrar sigue haciendo falta la contraseña
     POST /entrar    {correo, clave, recordar, google?} → {sesion, caduca, quien}   («google»: el acceso a Drive, a quien se le exige)
     POST /clave     {actual, nueva, recordar} → {sesion, caduca, quien}   (cambiar la propia)
     GET  /estado                      → {repo, principal, commit, ramas: [{nombre, commit}], quien, sabe}
     GET  /arbol?ref=rama  (o ?commit=…)  → {commit, archivos: {ruta: [huella, tamaño]}}
     GET  /blob?sha=…                  → el archivo con esa huella
     POST /blob      {content, encoding:"base64"}  → {sha}     (imágenes)
     GET  /historial?ruta=…&ref=…&pagina=1  → [{commit, fecha, mensaje, editor, autor, padre}]     («ruta=supuestos» o «datos», lo de todos; «editor»: quién, si no fue la maestra)
     GET  /cambio?commit=…             → {commit, padre, archivos: [{ruta, tipo}]}     qué tocó
     GET  /contenido?ruta=…&commit=…   → el archivo tal como estaba en ese momento
     POST /subir     {rama, padre, mensaje, cambios: [{ruta, texto | sha | borrar}]}  → {commit, enlace}
   Solo quien manda sus cambios a la maestra («propone»); /estado le da además su «envio»:
     POST /enviar/archivo   (los bytes, tal cual)  → {sha}        GET /enviar/archivo?sha=…  → uno de los suyos
     POST /enviar    {mensaje, cambios: [{ruta, sha, base} | {ruta, retirar: true}]}  → su envío, o null si queda vacío
   Solo la cuenta maestra; /estado le da además «envios», un resumen de cada uno:
     GET  /envios                      → [{correo, nombre, alias, fecha, cambios: [{fecha, mensaje}], archivos: {ruta: {sha, base, tam}}}]
     GET  /envios/archivo?correo=…&sha=…  → ese archivo
     POST /envios/cerrar     {correo, fecha}       ya está revisado: se quita
     GET  /cuentas                     → [{correo, nombre, alias, propone, directo, google, activa, creada, ultimo}]
     POST /cuentas           {correo, nombre, clave, propone, directo, google} → la cuenta nueva
     POST /cuentas/cambiar   {correo, nombre?, propone?, directo?, google?, activa?, clave?} → la cuenta cambiada
     POST /cuentas/borrar    {correo}
     GET  /comparar?rama=…             → qué trae una rama: {base, delante, commit, archivos, cambios}
     POST /subir con «unir»: rama      → además, deja esa rama como ya pasada a la web
   Las impugnaciones (la hoja de Google de config/impugnaciones-config.js):
     GET  /impugnaciones                          → {csv, estados: {clave: {estado, nota, fecha, quien}}}
     POST /impugnaciones {claves, estado?, nota?} → lo mismo, solo de esas
   Las notas de revisión de las preguntas (no salen en la web: van en el almacén):
     GET  /notas?supuesto=NOMBRE       → {notas: {id: {q, n, nota, quien, fecha}}}
     GET  /notas                       → {supuestos: {NOMBRE: {id: …}}}, las de todos
     POST /notas     {supuesto, poner: [{id, q, n, nota}], quitar: [id]}  → {notas}   («q», el principio de la pregunta, y «n», su número: para reconocerla)
   Las respuestas de los exámenes, pregunta a pregunta («hojaDetalle» de config/impugnaciones-config.js):
     GET  /detalle                     → {csv}
   La legislación consolidada del BOE (el navegador no puede pedírsela), tal cual la da su servicio de datos abiertos:
     GET  /boe?norma=BOE-A-…           → XML con sus bloques (artículos, disposiciones) y cuándo cambió cada uno
     GET  /boe?norma=BOE-A-…&bloque=…  → XML con ese bloque en todas sus versiones
   Publicar a una hora (maestra y quien publica directo). Lo saca el reloj: un «Cron Trigger» que llama a este servidor cada 10 minutos:
     GET  /programadas                 → {reloj, programadas: [{id, cuando, mensaje, archivos, estado, motivo, nombre, mia, …}]}   («reloj»: última vez que sonó, o null)
     POST /programar/archivo?id=…&sha=…  {content, encoding}  → {sha}
     POST /programar         {id, cuando, mensaje, version, cambios: [{ruta, sha, base}]}  → la ficha
     POST /programar/hora    {id, cuando}            POST /programar/quitar  {id}
   Seguir en otro aparato: lo guardado y sin publicar en cada navegador («equipo»). Cada uno ve solo lo suyo:
     GET  /aparatos?equipo=…           → {aparatos: [{equipo, nombre, fecha, archivos: {ruta: {sha, base}}}], llevado: {ruta: {sha, nombre}}}     los demás, y lo de este que se ha seguido en otro
     POST /aparatos/archivo?equipo=…   (los bytes, tal cual)  → {sha}        GET /aparatos/archivo?equipo=…&sha=…  → uno de ellos
     POST /aparatos          {equipo, nombre, archivos, recien: [sha]}  → {faltan: [sha], llevado}     lo que hay ahora en este, entero
     POST /aparatos/llevar   {de, nombre, archivos: {ruta: sha}}        se sigue aquí («nombre») con lo de otro
     POST /aparatos/suelto   {equipo}     este ya ha soltado lo llevado
   Plantillas propias (un enunciado, un bloque o una pregunta guardados para otra vez). Las ven todos los que tienen cuenta:
     GET  /plantillas                  → {plantillas: [{id, que, titulo, detalle, nombre, mia, fecha}]}      GET /plantillas?id=…  → su contenido
     POST /plantillas        {id, que, titulo, detalle, datos}      POST /plantillas/quitar  {id}
   Direcciones de prueba: la web con otra versión o con supuestos ocultos a la vista, con PIN o sin él. Solo las lleva la maestra:
     GET  /pruebas                     → {pruebas: [{n, activa, caduca, nombre, pin, rama, ocultos, temas, capa, fecha}], ramas: [nombre]}
     POST /pruebas           {n, activa, caduca, nombre, pin, rama, ocultos: "todos" | [supuesto], temas?, capa?: null | {id, archivos: [{ruta, sha}]}}  → la dirección
                                       («temas»: «Cómo vas por temas» y «Simulacro a medida», «» como en la web, «no» o encendidos con el simulacro de esa parte: «especifica», «general» o «todas»)
                                       («caduca»: cuándo se apaga sola, o null; «capa»: cambios sin publicar que se ven solo ahí; antes se mandan con /programar/archivo)
     GET  /prueba1/… a /prueba5/…      la web de prueba. Es lo único, con «/», que se ve sin sesión: basta la dirección y, si tiene, su PIN
════════════════════════════════════════════════════════════════ */
const API = 'https://api.github.com';
const SESION_CORTA = 12 * 3600, SESION_LARGA = 30 * 24 * 3600;      // segundos
const MAX_FALLOS = 5, MAX_FALLOS_CUENTA = 20, BLOQUEO = 15 * 60;    // 5 fallos desde un sitio (o 20 contra una cuenta) → 15 minutos de espera
const MAX_IMAGEN = 8 * 1024 * 1024, MAX_TEXTO = 3 * 1024 * 1024, MAX_CAMBIOS = 200;

const RAMA_DIA = /^editor-(?:([a-z0-9]{1,20})-)?\d{4}-\d{2}-\d{2}$/;    // editor-FECHA (maestra) o editor-NOMBRE-FECHA
const MIN_CLAVE = 10, MAX_CLAVE = 200, MAX_CUENTAS = 50;
const HUELLA = /^[0-9a-f]{40}$/, CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/* Lo único que se puede leer y escribir */
const VISIBLES = /^(supuestos\/|datos\/|config\/)/;
const PERMITIDAS = [
    /^supuestos\/[A-Za-z0-9_-]+\.html$/,
    /^supuestos\/img\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(png|jpe?g|gif|webp)$/i,
    /^datos\/(supuestos|normas|impugnaciones|temas)-datos\.js$/,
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
    if (!CORREO.test(maestra(env).correo)) f.push('EDITOR_CORREO (el correo de tu cuenta de Google)');
    if (String(env.EDITOR_CLAVE || '').length < 14) f.push('EDITOR_CLAVE (14 caracteres o más)');
    if (String(env.FIRMA || '').length < 40) f.push('FIRMA (40 caracteres o más)');
    if (!env.GITHUB_TOKEN) f.push('GITHUB_TOKEN');
    if (!/^[\w.-]+\/[\w.-]+$/.test(String(env.REPO || '').trim())) f.push('REPO (usuario/repositorio)');
    if (!origenes(env).length) f.push('ORIGENES');
    return f;
}
const origenes = env => String(env.ORIGENES || '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);

/* ───────── sesión ─────────
   La sesión es una ficha firmada: hasta cuándo vale, de quién es y con qué contraseña se abrió.
   Al cambiar una contraseña (o el correo de la maestra), las sesiones de antes dejan de valer. */
async function hmac(env, para, texto) {
    const h = await crypto.subtle.digest('SHA-256', enc.encode(env.FIRMA + '\n' + para));
    const k = await crypto.subtle.importKey('raw', h, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
}
const marcaMaestra = async env => b64u((await hmac(env, 'maestra', env.EDITOR_CLAVE + '\n' + buzon(env.EDITOR_CORREO))).slice(0, 12));
const alAzar = n => b64u(crypto.getRandomValues(new Uint8Array(n)));

async function crearSesion(env, persona, marca, recordar) {
    const caduca = Math.floor(Date.now() / 1000) + (recordar === true ? SESION_LARGA : SESION_CORTA);
    const cuerpo = b64u(enc.encode(JSON.stringify({ e: caduca, c: persona.maestra ? null : persona.correo, g: persona.google ? 1 : 0, v: marca, n: alAzar(9) })));
    return { sesion: cuerpo + '.' + b64u(await hmac(env, 'sesion', cuerpo)), caduca, quien: persona };
}
/* De quién es la sesión, o null si no vale (caducada, falsa, cuenta quitada o contraseña cambiada) */
async function deQuien(env, cabecera) {
    const m = /^Bearer ([\w-]{10,900})\.([\w-]{40,60})$/.exec(cabecera || '');
    if (!m || !await mismaClave(m[2], b64u(await hmac(env, 'sesion', m[1])))) return null;
    const s = JSON.parse(dec.decode(deb64u(m[1])));
    if (!(s.e > Date.now() / 1000)) return null;
    if (!s.c) return s.v === await marcaMaestra(env) ? maestra(env) : null;
    if (!env.ALMACEN) return null;
    const [c, k] = await Promise.all([leerCuenta(env, s.c), env.ALMACEN.get('k:' + s.c, 'json')]);
    return c && c.activa && k && k.v === s.v && (s.g || c.google !== true) ? comoPersona(c) : null;      // si se le exige Google después de entrar, tiene que volver a entrar
}
/* Compara las contraseñas sin que el tiempo que tarda diga cuántas letras coinciden */
async function mismaClave(a, b) {
    const k = await crypto.subtle.importKey('raw', crypto.getRandomValues(new Uint8Array(32)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const [x, y] = await Promise.all([a, b].map(async t => new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(String(t))))));
    let distinto = 0; for (let i = 0; i < x.length; i++) distinto |= x[i] ^ y[i];
    return distinto === 0;
}

/* ───────── cuentas ─────────
   En el almacén, por cada correo:  c: sus datos (solo los escribe la maestra) · k: su contraseña,
   mezclada con FIRMA y una sal, nunca tal cual · u: cuándo entró por última vez. Van separados para
   que entrar o cambiar la contraseña no pueda deshacer lo que la maestra acaba de decidir. */
const correoLimpio = t => String(t || '').trim().toLowerCase();
const maestra = env => ({ maestra: true, correo: correoLimpio(env.EDITOR_CORREO), nombre: '', alias: '', directo: true, google: true });
const comoPersona = c => ({ maestra: false, correo: c.correo, nombre: c.nombre, alias: c.alias, propone: c.propone === true, directo: c.directo === true && c.propone !== true, google: c.google === true });
const leerCuenta = (env, correo) => env.ALMACEN.get('c:' + correo, 'json');
const VUELTAS = 20000;                  // sin FIRMA, que no está en el almacén, no hay nada que adivinar
async function mezclar(env, clave, sal, vueltas) {
    const k = await crypto.subtle.importKey('raw', await hmac(env, 'claves', clave), 'PBKDF2', false, ['deriveBits']);
    return b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deb64u(sal), iterations: vueltas }, k, 256));
}
async function ponerClave(env, correo, clave) {
    const sal = alAzar(16), k = { sal, vueltas: VUELTAS, clave: await mezclar(env, clave, sal, VUELTAS), v: alAzar(9) };
    await env.ALMACEN.put('k:' + correo, JSON.stringify(k)); return k.v;
}
async function claveDe(env, correo, clave) {           // → la marca de la contraseña si coincide; tarda lo mismo si el correo no existe
    const k = await env.ALMACEN.get('k:' + correo, 'json'), h = await mezclar(env, clave, k ? k.sal : 'AAAAAAAAAAAAAAAAAAAAAA', k ? k.vueltas : VUELTAS);
    return await mismaClave(h, k ? k.clave : '') && k ? k.v : null;
}
function claveNueva(clave) {
    if (typeof clave !== 'string' || clave.trim().length < MIN_CLAVE || clave.length > MAX_CLAVE) throw new Fallo(400, 'clave_corta', 'La contraseña tiene que tener ' + MIN_CLAVE + ' caracteres o más.');
    return clave;
}
function nombreNuevo(nombre) {
    const n = String(nombre || '').replace(/[\x00-\x1f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!n) throw new Fallo(400, 'nombre', 'Falta el nombre.');
    return n;
}
function conAlmacen(env) { if (!env.ALMACEN) throw new Fallo(501, 'sin_almacen', 'Para tener otros editores falta conectar el almacén (ALMACEN) al servidor. Está en el paso 2.5 de la guía.'); }
async function todasLasCuentas(env) {
    const l = await env.ALMACEN.list({ prefix: 'c:' });
    return (await Promise.all(l.keys.map(k => env.ALMACEN.get(k.name, 'json')))).filter(Boolean);
}
async function listarCuentas(env) {
    conAlmacen(env); const l = await todasLasCuentas(env);
    const u = await Promise.all(l.map(c => env.ALMACEN.get('u:' + c.correo)));
    return l.map((c, i) => Object.assign({}, c, { ultimo: u[i] ? +u[i] : null })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
async function crearCuenta(env, b) {
    conAlmacen(env); const correo = correoLimpio(b.correo), nombre = nombreNuevo(b.nombre), clave = claveNueva(b.clave);
    if (correo.length > 120 || !CORREO.test(correo)) throw new Fallo(400, 'correo', 'Ese correo no está bien escrito.');
    const hay = await todasLasCuentas(env);
    if (correo === maestra(env).correo || hay.some(c => c.correo === correo) || await leerCuenta(env, correo)) throw new Fallo(409, 'ya_existe', 'Ya hay una cuenta con ese correo.');
    if (hay.length >= MAX_CUENTAS) throw new Fallo(400, 'muchas', 'No caben más de ' + MAX_CUENTAS + ' cuentas.');
    /* el alias va en el nombre de sus ramas; no cambia nunca y no se repite */
    const base = nombre.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'persona'; let alias = base;
    for (let i = 2; hay.some(c => c.alias === alias); i++) alias = base + i;
    const c = { correo, nombre, alias, propone: b.propone === true, directo: b.directo === true && b.propone !== true, google: b.google === true, activa: true, creada: Date.now() };
    await ponerClave(env, correo, clave); await env.ALMACEN.put('c:' + correo, JSON.stringify(c));
    return Object.assign(c, { ultimo: null });
}
async function cambiarCuenta(env, b) {
    conAlmacen(env); const correo = correoLimpio(b.correo), c = await leerCuenta(env, correo);
    if (!c) throw new Fallo(404, 'no_existe', 'Esa cuenta ya no existe.');
    const clave = b.clave === undefined ? null : claveNueva(b.clave), antes = JSON.stringify(c);
    if (b.nombre !== undefined) c.nombre = nombreNuevo(b.nombre);
    if (typeof b.directo === 'boolean') c.directo = b.directo;
    if (typeof b.propone === 'boolean') c.propone = b.propone;
    if (c.propone) c.directo = false;
    if (typeof b.google === 'boolean') c.google = b.google;
    if (typeof b.activa === 'boolean') c.activa = b.activa;
    if (clave) await ponerClave(env, correo, clave);
    if (JSON.stringify(c) !== antes) await env.ALMACEN.put('c:' + correo, JSON.stringify(c));
    return c;
}
async function borrarCuenta(env, b) {
    conAlmacen(env); const correo = correoLimpio(b.correo);
    await Promise.all(['c:', 'k:', 'u:'].map(x => env.ALMACEN.delete(x + correo)).concat(['m:', 'w:', 'l:'].map(x => limpiar(env, x + correo + ':', new Set()))));          // lo que hubiera mandado a revisar se queda hasta que la maestra decida
    return { borrada: correo };
}

/* ───────── la cuenta de Google de la maestra (y de quien ella diga) ─────────
   La página manda el acceso temporal a Drive (el mismo que usa la sincronización de la web) y aquí se
   le pregunta a Google, no a la página, dos cosas: que ese acceso se dio a ESTA web —si no, valdría el que
   alguien hubiera dado a cualquier otra aplicación— y de qué cuenta es. Aquí no se guarda. */
const GOOGLE_CLIENTE = '592644810471-sahcfa82q4vlaql6a01m1psh4vm3td7q.apps.googleusercontent.com';       // el «clientId» de config/sync-config.js: es público
/* En Gmail los puntos dan igual: a.b@gmail.com y ab@gmail.com son la misma cuenta */
function buzon(correo) {
    const [quien, donde] = correoLimpio(correo).split('@');
    return /^(gmail|googlemail)\.com$/.test(donde || '') ? quien.replace(/\./g, '') + '@gmail.com' : quien + '@' + donde;
}
async function preguntarAGoogle(url, op) {
    let r; try { r = await fetch(url, Object.assign({ signal: AbortSignal.timeout(8000) }, op)); } catch (e) { r = null; }
    if (!r || r.status >= 500 || r.status === 429) throw new Fallo(502, 'google_red', 'Google no contesta y no se puede comprobar tu cuenta. Prueba otra vez en un minuto.');
    if (!r.ok) return null;
    try { return await r.json(); } catch (e) { return null; }
}
async function cuentaDeGoogle(env, acceso) {           // → el correo, o null si ese acceso no vale
    if (typeof acceso !== 'string' || !/^[\w.~+/=-]{20,4000}$/.test(acceso)) return null;
    const cliente = String(env.GOOGLE_CLIENT_ID || '').trim() || GOOGLE_CLIENTE, t = await preguntarAGoogle('https://oauth2.googleapis.com/tokeninfo', { method: 'POST', body: new URLSearchParams({ access_token: acceso }) });
    if (!t || t.aud !== cliente || !(+t.expires_in > 0)) return null;
    const d = await preguntarAGoogle('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: 'Bearer ' + acceso } });
    return d && d.user && typeof d.user.emailAddress === 'string' && CORREO.test(d.user.emailAddress) ? d.user.emailAddress : null;
}
/* ¿Es de un editor la cuenta de Google que hay conectada en la web? Solo se contesta de la propia: el correo
   lo dice Google a partir del acceso, no quien pregunta, así que esto no sirve para averiguar quién es editor. */
async function esEditor(env, b) {
    const correo = await cuentaDeGoogle(env, b.google); if (!correo) return { editor: false };
    const suyo = buzon(correo); if (suyo === buzon(maestra(env).correo)) return { editor: true };
    return { editor: !!env.ALMACEN && (await todasLasCuentas(env)).some(c => c.activa && buzon(c.correo) === suyo) };
}
async function exigirGoogle(env, acceso, suya) {
    const no = (motivo, texto) => new Fallo(403, 'google', texto, { motivo });
    if (!acceso) throw no('falta', 'Falta comprobar tu cuenta de Google.');
    const correo = await cuentaDeGoogle(env, acceso);
    if (!correo) throw no('no_vale', 'La conexión con Google ya no vale.');
    if (buzon(correo) !== buzon(suya)) throw no('otra', 'Estás en Google con otra cuenta, y con esa no se puede entrar aquí.');
}

/* ───────── intentos fallidos, por dirección de internet y por cuenta ───────── */
const memoria = new Map();
function desdeDonde(req) {
    const ip = req.headers.get('CF-Connecting-IP') || 'desconocida';
    return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;      // en IPv6 cada casa tiene un bloque /64 entero
}
async function leerFallos(env, k, tope) {
    let f = memoria.get(k) || null;
    if (env.ALMACEN) { try { const g = await env.ALMACEN.get('f:' + k, 'json'); if (g && (!f || g.n > f.n)) f = g; } catch (e) { /* sin almacén se sigue con la memoria */ } }
    if (!f || f.t <= Date.now()) return { n: 0, t: 0 };
    if (f.n >= tope) {
        const minutos = Math.max(1, Math.ceil((f.t - Date.now()) / 60000));
        throw new Fallo(429, 'espera', 'Demasiados intentos fallidos. Espera ' + minutos + ' minuto(s) y vuelve a probar.', { minutos });
    }
    return f;
}
async function anotarFallo(env, k, f) {
    const nuevo = { n: f.n + 1, t: Date.now() + BLOQUEO * 1000 };
    if (memoria.size > 5000) memoria.clear();
    memoria.set(k, nuevo);
    if (env.ALMACEN) { try { await env.ALMACEN.put('f:' + k, JSON.stringify(nuevo), { expirationTtl: BLOQUEO }); } catch (e) { /* idem */ } }
    return nuevo;
}
async function olvidarFallos(env, k, f) {
    memoria.delete(k);
    if (f.n && env.ALMACEN) { try { await env.ALMACEN.delete('f:' + k); } catch (e) { /* idem */ } }
}

/* Comprueba correo y contraseña contando los fallos (y, a quien se le exige, la cuenta de Google). Devuelve {persona, marca} */
async function identificar(req, env, correo, clave, google, yaDentro) {
    const ip = desdeDonde(req), f = await leerFallos(env, ip, MAX_FALLOS), esMaestra = correo === maestra(env).correo;
    const deCuenta = esMaestra ? null : await leerFallos(env, 'cuenta ' + correo.slice(0, 120), MAX_FALLOS_CUENTA);
    let bien = null;
    if (typeof clave === 'string' && clave.length <= MAX_CLAVE) {
        if (esMaestra) bien = await mismaClave(clave, env.EDITOR_CLAVE) ? { persona: maestra(env), marca: await marcaMaestra(env) } : null;
        else if (env.ALMACEN) { const marca = await claveDe(env, correo, clave), c = marca && await leerCuenta(env, correo); if (c && c.activa) bien = { persona: comoPersona(c), marca }; else if (c) throw new Fallo(403, 'apagada', 'Esta cuenta está desactivada. Habla con quien lleva la web.'); }
    }
    if (bien && bien.persona.google && !yaDentro) await exigirGoogle(env, google, bien.persona.correo);
    if (bien) { await olvidarFallos(env, ip, f); return bien; }
    const ahora = await anotarFallo(env, ip, f); if (deCuenta) await anotarFallo(env, 'cuenta ' + correo.slice(0, 120), deCuenta);
    await new Promise(ok => setTimeout(ok, 500));
    throw new Fallo(401, 'clave', 'El correo o la contraseña no son correctos.', { quedan: Math.max(0, MAX_FALLOS - ahora.n) });
}
async function entrar(req, env) {
    const b = await leerJson(req, 8192), { persona, marca } = await identificar(req, env, correoLimpio(b.correo), b.clave, b.google);
    if (!persona.maestra) { try { await env.ALMACEN.put('u:' + persona.correo, String(Date.now())); } catch (e) { /* solo es para la lista */ } }
    return crearSesion(env, persona, marca, b.recordar);
}
async function cambiarMiClave(req, env, persona) {
    if (persona.maestra) throw new Fallo(400, 'maestra', 'La contraseña maestra se cambia en Cloudflare (EDITOR_CLAVE).');
    const b = await leerJson(req, 4096); claveNueva(b.nueva); await identificar(req, env, persona.correo, b.actual, null, true);
    return crearSesion(env, persona, await ponerClave(env, persona.correo, b.nueva), b.recordar);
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
/* La maestra usa la publicada y cualquier rama del editor; los demás, la publicada (para escribir en
   ella hace falta permiso) y las suyas. */
const esSuya = (persona, rama) => { const m = RAMA_DIA.exec(rama); return !!m && !persona.propone && (persona.maestra || m[1] === persona.alias); };
async function ramaValida(env, persona, rama, escribir) {
    if (typeof rama === 'string' && esSuya(persona, rama)) return rama;
    if (typeof rama !== 'string' || rama !== await principal(env)) throw new Fallo(400, 'rama', 'Esa rama no se puede usar desde el editor.');
    if (escribir && !persona.directo) throw new Fallo(403, 'permiso', 'Tu cuenta no publica directo en la web: publica en tu rama y lo revisará quien lleva la web.');
    return rama;
}

/* Lo que este servidor hace y uno de antes no: el editor no lo ofrece si falta */
const SABE = ['respuestas', 'actividad', 'temas'], CON_ALMACEN = ['aparatos'];
async function estado(env, persona) {
    const rama = await principal(env);
    const [commit, refs] = await Promise.all([cabeza(env, rama), githubJson(env, '/git/matching-refs/heads/editor-')]);
    const fecha = r => r.nombre.slice(-10) + r.nombre;
    const ramas = refs.map(r => ({ nombre: r.ref.replace('refs/heads/', ''), commit: r.object.sha }))
        .filter(r => esSuya(persona, r.nombre)).sort((a, b) => fecha(a) < fecha(b) ? 1 : -1).slice(0, persona.maestra ? 30 : 10);
    const res = { repo: env.REPO.trim(), principal: rama, commit, ramas, quien: persona, sabe: env.ALMACEN ? SABE.concat(CON_ALMACEN) : SABE };
    if (persona.propone) res.envio = await env.ALMACEN.get('e:' + persona.correo, 'json');
    if (persona.maestra && env.ALMACEN) res.envios = (await env.ALMACEN.list({ prefix: 'e:' })).keys.map(k => k.metadata).filter(Boolean);
    return res;
}

async function arbol(env, persona, ref, enCommit) {
    if (!enCommit) await ramaValida(env, persona, ref);
    else if (!HUELLA.test(enCommit)) throw new Fallo(400, 'rama', 'Falta la versión que se quiere ver.');
    const commit = enCommit || await cabeza(env, ref);
    if (!commit) throw new Fallo(404, 'no_existe', 'La rama «' + ref + '» no existe.');
    const j = await githubJson(env, '/git/trees/' + commit + '?recursive=1');
    if (j.truncated) throw new Fallo(502, 'github', 'El repositorio es demasiado grande para listarlo de una vez.');
    const archivos = {};
    j.tree.forEach(t => { if (t.type === 'blob' && VISIBLES.test(t.path)) archivos[t.path] = [t.sha, t.size || 0]; });
    return { commit, archivos };
}

/* Lo que tiene una rama del editor y la web todavía no */
async function comparar(env, persona, rama) {
    await ramaValida(env, persona, rama);
    const j = await githubJson(env, '/compare/' + [await principal(env), rama].map(r => r.split('/').map(encodeURIComponent).join('/')).join('...'));
    const nombres = (j.files || []).flatMap(f => f.previous_filename ? [f.previous_filename, f.filename] : [f.filename]);
    return {
        rama, base: j.merge_base_commit.sha, delante: j.ahead_by, archivos: nombres.filter(permitida), fuera: nombres.filter(n => !permitida(n)), cortado: nombres.length >= 300,
        cambios: (j.commits || []).slice(-15).reverse().map(c => ({ fecha: c.commit.committer.date, mensaje: c.commit.message.slice(0, 300) })),
        enlace: 'https://github.com/' + env.REPO.trim() + '/compare/' + await principal(env) + '...' + rama + '?expand=1'
    };
}

async function historial(env, persona, q) {
    const ruta = q.get('ruta'), ref = await ramaValida(env, persona, q.get('ref')), pagina = Math.max(1, Math.min(50, parseInt(q.get('pagina'), 10) || 1));
    if (!['supuestos', 'datos'].includes(ruta) && !permitida(ruta)) throw new Fallo(400, 'ruta', 'Ese archivo no se puede consultar desde el editor.');
    const j = await githubJson(env, '/commits?' + new URLSearchParams({ path: ruta, sha: ref, per_page: '20', page: String(pagina) }));
    return j.map(c => { const e = /\n\nEditor: ([^\n]{1,40})\s*$/.exec(c.commit.message); return { commit: c.sha, fecha: c.commit.committer.date, mensaje: c.commit.message.split('\n')[0].slice(0, 200), editor: e ? e[1].trim() : null, autor: String((c.commit.author || {}).name || '').slice(0, 60), padre: ((c.parents || [])[0] || {}).sha || null }; });
}
/* Qué archivos del editor tocó un commit de la web, para comparar cómo estaban y cómo quedaron */
async function cambio(env, commit) {
    if (!HUELLA.test(commit || '')) throw new Fallo(400, 'huella', 'Falta decir qué cambio se quiere ver.');
    const j = await githubJson(env, '/commits/' + commit), TIPOS = { added: 'nuevo', removed: 'borrado' };
    return { commit, padre: ((j.parents || [])[0] || {}).sha || null, archivos: (j.files || []).filter(f => permitida(f.filename)).map(f => ({ ruta: f.filename, tipo: TIPOS[f.status] || 'modificado' })) };
}

/* Un commit con los cambios, encima del que ha visto la persona («padre»). Si entretanto la
   rama ha avanzado no se sube nada: se avisa y el editor vuelve a mirar qué ha cambiado. */
async function subir(req, env, persona) {
    const b = await leerJson(req, 2 * MAX_TEXTO);
    const rama = await ramaValida(env, persona, b.rama, true), mensaje = String(b.mensaje || '').trim().slice(0, 2000);
    if (!mensaje) throw new Fallo(400, 'mensaje', 'Falta el mensaje que describe el cambio.');
    if (!HUELLA.test(b.padre || '')) throw new Fallo(400, 'padre', 'Falta la versión de partida.');
    if (!Array.isArray(b.cambios) || (!b.cambios.length && !b.unir) || b.cambios.length > MAX_CAMBIOS) throw new Fallo(400, 'cambios', 'No hay cambios que subir, o son demasiados de una vez.');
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

    const publicada = await principal(env), actual = await cabeza(env, rama), padres = [b.padre];
    if (b.unir !== undefined) {
        if (!persona.maestra || !esSuya(persona, b.unir) || rama !== publicada) throw new Fallo(403, 'permiso', 'Solo la cuenta maestra puede pasar una rama a la web.');
        const otra = await cabeza(env, b.unir); if (!otra || otra !== b.unirCommit) throw new Fallo(409, 'ha_cambiado', 'La rama «' + b.unir + '» ha cambiado mientras tanto.');
        padres.push(otra);
    }
    const desde = actual || await cabeza(env, publicada);      // una rama del día nueva sale de la publicada
    if (desde !== b.padre) throw new Fallo(409, 'ha_cambiado', 'La rama «' + rama + '» ha cambiado en GitHub mientras tanto.', { commit: desde });
    return confirmar(env, persona, { rama, publicada, nueva: !actual, padres, mensaje, entradas });
}
/* El commit encima de padres[0] y la rama puesta en él, si nadie la ha movido entretanto */
async function confirmar(env, persona, { rama, publicada, nueva, padres, mensaje, entradas }) {
    const base = await githubJson(env, '/git/commits/' + padres[0]);
    const arbol = entradas.length ? await githubJson(env, '/git/trees', { metodo: 'POST', cuerpo: { base_tree: base.tree.sha, tree: entradas } }) : base.tree;
    const enlace = 'https://github.com/' + env.REPO.trim() + (rama === publicada ? '/commits/' + rama : '/compare/' + publicada + '...' + rama + '?expand=1');
    if (arbol.sha === base.tree.sha && padres.length === 1) return { commit: padres[0], rama, enlace, sinCambios: true };
    const c = await githubJson(env, '/git/commits', { metodo: 'POST', cuerpo: { message: mensaje + (persona.maestra ? '' : '\n\nEditor: ' + persona.nombre), tree: arbol.sha, parents: padres } });
    const r = !nueva
        ? await github(env, '/git/refs/heads/' + rama.split('/').map(encodeURIComponent).join('/'), { metodo: 'PATCH', cuerpo: { sha: c.sha, force: false }, tolera: [409, 422] })
        : await github(env, '/git/refs', { metodo: 'POST', cuerpo: { ref: 'refs/heads/' + rama, sha: c.sha }, tolera: [409, 422] });
    if (!r.ok) throw new Fallo(409, 'ha_cambiado', 'La rama «' + rama + '» ha cambiado en GitHub mientras tanto, o está protegida.');
    return { commit: c.sha, rama, enlace };
}

/* ───────── impugnaciones ─────────
   El navegador no puede leer la hoja de Google desde otra web: la baja el servidor, y siempre la que
   dice config/impugnaciones-config.js, nunca otra dirección. El estado (pendiente, aceptada, rechazada)
   y la nota de cada una van en el almacén, uno por uno (i:CLAVE), para que dos personas no se pisen. */
const ESTADOS = ['pendiente', 'aceptada', 'rechazada'], MAX_NOTA = 700, MAX_HOJA = 5 * 1024 * 1024;      // la nota, en bytes: el almacén da 1024 por ficha
async function estadosImpugnaciones(env) {
    const res = {}; if (!env.ALMACEN) return null;
    for (let cursor; ;) {
        const l = await env.ALMACEN.list({ prefix: 'i:', cursor }); l.keys.forEach(k => { if (k.metadata) res[k.name.slice(2)] = k.metadata; });
        if (l.list_complete || !l.cursor) return res; cursor = l.cursor;
    }
}
async function bajarHoja(env, clave, cual, siFalta) {
    const t = await (await github(env, '/contents/config/impugnaciones-config.js?ref=' + encodeURIComponent(await principal(env)), { crudo: true })).text();
    const id = /sheetId:\s*"([\w-]+)"/.exec(t), hoja = (new RegExp('\\b' + clave + ':\\s*"([^"]+)"').exec(t) || [])[1] || siFalta;
    if (!id) throw new Fallo(500, 'configuracion', 'No encuentro la hoja en config/impugnaciones-config.js.');
    if (!hoja) throw new Fallo(501, 'sin_hoja', 'Falta decir en config/impugnaciones-config.js («' + clave + '») en qué pestaña de la hoja de Google está ' + cual + '.');
    const r = await fetch('https://docs.google.com/spreadsheets/d/' + id[1] + '/gviz/tq?' + new URLSearchParams({ tqx: 'out:csv', sheet: hoja }), { headers: { 'User-Agent': 'editor-web' } });
    if (!r.ok || !/csv/.test(r.headers.get('content-type') || '')) throw new Fallo(502, 'google', 'Google no deja leer la hoja con ' + cual + '. Tiene que estar compartida para «Cualquier persona con el enlace».');
    const csv = await r.text(); if (csv.length > MAX_HOJA) throw new Fallo(502, 'google', 'La hoja con ' + cual + ' es demasiado grande.');
    return csv;
}
const impugnaciones = async env => ({ csv: await bajarHoja(env, 'hojaImpugnaciones', 'las impugnaciones', 'Impugnaciones'), estados: await estadosImpugnaciones(env) });
const detalle = async env => ({ csv: await bajarHoja(env, 'hojaDetalle', 'el detalle de los exámenes') });
async function marcarImpugnaciones(env, persona, b) {
    conAlmacen(env); const claves = Array.isArray(b.claves) ? [...new Set(b.claves)] : [];
    if (!claves.length || claves.length > 50 || !claves.every(k => typeof k === 'string' && /^[^\x00-\x1f]{1,80}$/.test(k))) throw new Fallo(400, 'clave', 'No se sabe de qué impugnaciones se trata.');
    if (b.estado !== undefined && !ESTADOS.includes(b.estado)) throw new Fallo(400, 'estado', 'Ese estado no existe.');
    if (b.nota !== undefined && (typeof b.nota !== 'string' || enc.encode(b.nota).length > MAX_NOTA)) throw new Fallo(400, 'nota', 'La nota es demasiado larga.');
    const res = {};
    await Promise.all(claves.map(async k => {
        const { metadata } = await env.ALMACEN.getWithMetadata('i:' + k), x = Object.assign({ estado: 'pendiente', nota: '' }, metadata, { fecha: Date.now(), quien: recortar(persona.nombre, 80) });
        if (b.estado !== undefined) x.estado = b.estado; if (b.nota !== undefined) x.nota = b.nota.trim();
        await env.ALMACEN.put('i:' + k, '', { metadata: x }); res[k] = x;
    }));
    return { estados: res };
}

/* ───────── notas de revisión de las preguntas ─────────
   No van en el supuesto, que es público: van en el almacén, una ficha por nota (n:SUPUESTO:ID), y las
   ven todos los que tienen cuenta. Así dos personas que anotan a la vez no se pisan. */
const SUPUESTO = /^[A-Za-z0-9_-]{1,80}$/, ID_NOTA = /^[a-z0-9]{6,24}$/, MAX_NOTAS = 200;
const recortar = (t, max) => { let s = String(t || '').replace(/[\x00-\x09\x0b-\x1f]/g, ' ').trim(); while (enc.encode(s).length > max) s = s.slice(0, -1); return s; };
async function leerNotas(env, supuesto) {
    conAlmacen(env); if (!SUPUESTO.test(supuesto || '')) throw new Fallo(400, 'supuesto', 'Falta decir de qué supuesto son las notas.');
    const prefijo = 'n:' + supuesto + ':', notas = {};
    for (let cursor; ;) {
        const l = await env.ALMACEN.list({ prefix: prefijo, cursor }); l.keys.forEach(k => { if (k.metadata) notas[k.name.slice(prefijo.length)] = k.metadata; });
        if (l.list_complete || !l.cursor) return { notas }; cursor = l.cursor;
    }
}
async function todasLasNotas(env) {
    conAlmacen(env); const supuestos = {};
    for (let cursor; ;) {
        const l = await env.ALMACEN.list({ prefix: 'n:', cursor }); l.keys.forEach(k => { const [, s, id] = k.name.split(':'); if (k.metadata) (supuestos[s] = supuestos[s] || {})[id] = k.metadata; });
        if (l.list_complete || !l.cursor) return { supuestos }; cursor = l.cursor;
    }
}
async function ponerNotas(env, persona, b) {
    const { notas } = await leerNotas(env, b.supuesto), poner = Array.isArray(b.poner) ? b.poner : [], quitar = Array.isArray(b.quitar) ? b.quitar : [];
    if (poner.length + quitar.length > 50 || !poner.concat(quitar.map(id => ({ id }))).every(x => x && ID_NOTA.test(x.id || ''))) throw new Fallo(400, 'nota', 'No se entienden las notas.');
    if (Object.keys(notas).length + poner.filter(x => !notas[x.id]).length > MAX_NOTAS) throw new Fallo(400, 'muchas', 'No caben más de ' + MAX_NOTAS + ' notas en un supuesto.');
    await Promise.all(poner.map(async x => {
        const antes = notas[x.id], nota = recortar(x.nota, 520), y = { q: recortar(x.q, 200), n: Math.max(0, Math.min(999, x.n | 0)), nota, quien: antes && antes.nota === nota ? antes.quien : persona.nombre || 'Maestra', fecha: antes && antes.nota === nota ? antes.fecha : Date.now() };
        await env.ALMACEN.put('n:' + b.supuesto + ':' + x.id, '', { metadata: y }); notas[x.id] = y;
    }).concat(quitar.map(async id => { await env.ALMACEN.delete('n:' + b.supuesto + ':' + id); delete notas[id]; })));
    return { notas };
}

/* ───────── seguir en otro aparato ─────────
   Lo que cada uno tiene guardado y sin publicar en cada navegador (EQUIPO), para seguir con ello en otro. Solo lo ve su cuenta.
     m:CORREO:EQUIPO         {nombre, fecha, archivos: {ruta: {sha, base}}}
     w:CORREO:EQUIPO:HUELLA  cada uno de esos archivos
     l:CORREO:EQUIPO         lo que se ha seguido en otro aparato y ese aún no sabe: {ruta: {sha, nombre}}. Cuando se entera, lo suelta */
const MAX_APARATOS = 8;
const deAparato = (env, persona, equipo) => { conAlmacen(env); if (!ID.test(equipo || '')) throw new Fallo(400, 'aparato', 'No se sabe de qué aparato se trata.'); return persona.correo + ':' + equipo; };
async function aparatos(env, persona, equipo) {
    const mio = deAparato(env, persona, equipo), prefijo = 'm:' + persona.correo + ':', [l, llevado] = await Promise.all([env.ALMACEN.list({ prefix: prefijo }), env.ALMACEN.get('l:' + mio, 'json')]);
    const otros = await Promise.all(l.keys.filter(k => k.name !== 'm:' + mio).map(async k => Object.assign({ equipo: k.name.slice(prefijo.length) }, await env.ALMACEN.get(k.name, 'json'))));
    return { aparatos: otros.filter(x => x.archivos).sort((a, b) => b.fecha - a.fecha), llevado: llevado || {} };
}
async function guardarDeAparato(req, env, persona, equipo) {
    const mio = deAparato(env, persona, equipo), bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > MAX_IMAGEN) throw new Fallo(413, 'grande', 'El archivo pesa demasiado (máximo 8 MB).');
    const sha = await huellaGit(bytes); await env.ALMACEN.put('w:' + mio + ':' + sha, bytes); return { sha };
}
async function archivoDeAparato(env, persona, equipo, sha) {
    const bytes = HUELLA.test(sha || '') && await env.ALMACEN.get('w:' + deAparato(env, persona, equipo) + ':' + sha, 'arrayBuffer');
    if (!bytes) throw new Fallo(404, 'no_existe', 'Todavía no ha llegado todo lo de ese aparato. Prueba otra vez en un minuto.'); return { body: bytes };
}
/* Lo que tiene ahora ese aparato, entero. «recien»: los archivos que acaba de mandar. Pasa a menudo mientras se escribe, así que se
   mira la ficha de antes en vez de pedir la lista del almacén, que en el plan gratis se puede pedir mil veces al día.
   → {faltan: los que no se han mandado nunca, llevado}. Lo que ya se ha seguido en otro no se vuelve a apuntar */
async function dejarDeAparato(env, persona, b) {
    const mio = deAparato(env, persona, b.equipo), rutas = Object.keys(b.archivos || {}), recien = Array.isArray(b.recien) ? b.recien : [], [antes, l_] = await Promise.all(['m:', 'l:'].map(k => env.ALMACEN.get(k + mio, 'json'))), llevado = l_ || {}, archivos = {};
    if (rutas.length > MAX_CAMBIOS) throw new Fallo(413, 'grande', 'Hay demasiados archivos sin publicar.');
    for (const r of rutas) {
        const { sha, base } = b.archivos[r] || {}; if (!permitida(r) || r === 'config/version.js') throw new Fallo(400, 'ruta', 'Ese archivo no se puede guardar desde el editor: ' + r.slice(0, 100));
        if (![sha, base].every(h => h === null || HUELLA.test(h || ''))) throw new Fallo(400, 'huella', 'Falta la huella del archivo.'); if (!llevado[r] || llevado[r].sha !== sha) archivos[r] = { sha, base };
    }
    const huellasDe = x => new Set(Object.values(x).map(f => f.sha).filter(Boolean)), shas = huellasDe(archivos), habia = huellasDe(antes ? antes.archivos : {});
    if (!Object.keys(archivos).length) { if (antes) await olvidarAparato(env, mio); return { faltan: [], llevado }; }
    await env.ALMACEN.put('m:' + mio, JSON.stringify({ nombre: recortar(b.nombre, 60) || 'otro aparato', fecha: Date.now(), archivos })); await Promise.all([...habia].filter(s => !shas.has(s)).map(s => env.ALMACEN.delete('w:' + mio + ':' + s)));
    const l = antes ? [] : (await env.ALMACEN.list({ prefix: 'm:' + persona.correo + ':' })).keys;
    if (l.length > MAX_APARATOS) { const viejos = (await Promise.all(l.map(async k => [k.name.slice(2), ((await env.ALMACEN.get(k.name, 'json')) || {}).fecha || 0]))).sort((x, y) => y[1] - x[1]).slice(MAX_APARATOS); for (const [k] of viejos) await olvidarAparato(env, k); }
    return { faltan: [...shas].filter(s => !habia.has(s) && !recien.includes(s)), llevado };
}
const olvidarAparato = async (env, k) => { await env.ALMACEN.delete('m:' + k); await limpiar(env, 'w:' + k + ':', new Set()); };
/* Lo de un aparato se ha seguido en otro («nombre»): deja de estar pendiente de allí y se le apunta para cuando vuelva */
async function llevarDeAparato(env, persona, b) {
    const suyo = deAparato(env, persona, b.de), x = await env.ALMACEN.get('m:' + suyo, 'json'), llevado = await env.ALMACEN.get('l:' + suyo, 'json') || {}; if (!x) return { quedan: 0 };
    for (const [r, sha] of Object.entries(b.archivos || {})) if (x.archivos[r] && x.archivos[r].sha === sha) { delete x.archivos[r]; llevado[r] = { sha, nombre: recortar(b.nombre, 60) }; }
    await env.ALMACEN.put('l:' + suyo, JSON.stringify(llevado)); const quedan = Object.keys(x.archivos).length;
    if (quedan) { await env.ALMACEN.put('m:' + suyo, JSON.stringify(x)); await limpiar(env, 'w:' + suyo + ':', new Set(Object.values(x.archivos).map(f => f.sha))); } else await olvidarAparato(env, suyo); return { quedan };
}
async function yaSuelto(env, persona, b) { await env.ALMACEN.delete('l:' + deAparato(env, persona, b.equipo)); return { suelto: true }; }

/* ───────── lo que mandan a revisar los editores que no suben a GitHub ─────────
     e:CORREO         su envío abierto. Es uno solo: lo que manda después se añade a él
     a:CORREO:HUELLA  cada archivo. La huella es la de git, así se sabe si ya es igual que en la web */
const MAX_ENVIO = 60 * 1024 * 1024;
async function huellaGit(bytes) {
    const cab = enc.encode('blob ' + bytes.length + '\0'), t = new Uint8Array(cab.length + bytes.length); t.set(cab); t.set(bytes, cab.length);
    return [...new Uint8Array(await crypto.subtle.digest('SHA-1', t))].map(b => b.toString(16).padStart(2, '0')).join('');
}
function soloPropone(persona) { if (!persona.propone) throw new Fallo(403, 'permiso', 'Tu cuenta publica en GitHub: no necesita mandar los cambios a revisión.'); }
async function enviarArchivo(req, env, persona) {
    soloPropone(persona); const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > MAX_IMAGEN) throw new Fallo(413, 'grande', 'El archivo pesa demasiado (máximo 8 MB).');
    if (bytes.length < 20) throw new Fallo(400, 'vacio', 'Ese archivo está vacío: no se envía.');
    const sha = await huellaGit(bytes); await env.ALMACEN.put('a:' + persona.correo + ':' + sha, bytes, { metadata: { tam: bytes.length } }); return { sha };
}
async function limpiar(env, prefijo, menos) {                 // quita lo que empiece así, menos lo que se diga
    for (let cursor; ;) {
        const l = await env.ALMACEN.list({ prefix: prefijo, cursor }); await Promise.all(l.keys.filter(k => !menos.has(k.name.slice(prefijo.length))).map(k => env.ALMACEN.delete(k.name)));
        if (l.list_complete || !l.cursor) return; cursor = l.cursor;
    }
}
const quitarArchivos = (env, correo, menos) => limpiar(env, 'a:' + correo + ':', menos);           // los que ya no son de ningún envío
async function enviar(env, persona, b) {
    soloPropone(persona); const clave = 'e:' + persona.correo, mensaje = String(b.mensaje || '').trim().slice(0, 300), l = b.cambios;
    if (!Array.isArray(l) || !l.length || l.length > MAX_CAMBIOS) throw new Fallo(400, 'cambios', 'No hay cambios que enviar, o son demasiados de una vez.');
    const e = await env.ALMACEN.get(clave, 'json') || { archivos: {}, cambios: [] }; let manda = false;
    for (const c of l) {
        if (!c || !permitida(c.ruta) || c.ruta === 'config/version.js') throw new Fallo(400, 'ruta', 'Ese archivo no se puede enviar desde el editor: ' + String(c && c.ruta).slice(0, 100));
        if (c.retirar === true) { delete e.archivos[c.ruta]; continue; }
        if (![c.sha, c.base].every(h => h === null || HUELLA.test(h || ''))) throw new Fallo(400, 'huella', 'Falta la huella del archivo.');
        let tam = 0; if (c.sha) { const { value, metadata: m } = await env.ALMACEN.getWithMetadata('a:' + persona.correo + ':' + c.sha, 'stream'); if (value && value.cancel) await value.cancel(); if (!m) throw new Fallo(409, 'falta_archivo', 'No ha llegado «' + c.ruta.split('/').pop() + '». Prueba otra vez en un minuto.'); tam = m.tam; }
        e.archivos[c.ruta] = { sha: c.sha, base: c.base, tam }; manda = true;
    }
    const rutas = Object.keys(e.archivos), vivos = new Set(rutas.map(r => e.archivos[r].sha));
    if (rutas.length > MAX_CAMBIOS || rutas.reduce((n, r) => n + e.archivos[r].tam, 0) > MAX_ENVIO) throw new Fallo(413, 'grande', 'Hay demasiado pendiente de revisar. Espera a que lo revisen antes de mandar más.');
    if (!rutas.length) { await env.ALMACEN.delete(clave); await quitarArchivos(env, persona.correo, vivos); return null; }
    if (manda && !mensaje) throw new Fallo(400, 'mensaje', 'Falta el mensaje que describe el cambio.');
    Object.assign(e, { correo: persona.correo, nombre: persona.nombre, alias: persona.alias, fecha: Date.now() }); if (manda) e.cambios = [{ fecha: e.fecha, mensaje }].concat(e.cambios).slice(0, 15);
    await env.ALMACEN.put(clave, JSON.stringify(e), { metadata: { nombre: e.nombre, alias: e.alias, fecha: e.fecha, n: rutas.length } }); await quitarArchivos(env, persona.correo, vivos);
    return e;
}
async function listarEnvios(env) {
    conAlmacen(env); const l = await env.ALMACEN.list({ prefix: 'e:' });
    return (await Promise.all(l.keys.map(k => env.ALMACEN.get(k.name, 'json')))).filter(Boolean).sort((a, b) => b.fecha - a.fecha);
}
async function archivoDeEnvio(env, correo, sha) {
    conAlmacen(env); const bytes = HUELLA.test(sha || '') && await env.ALMACEN.get('a:' + correoLimpio(correo) + ':' + sha, 'arrayBuffer');
    if (!bytes) throw new Fallo(404, 'no_existe', 'Ese archivo ya no está o todavía no ha llegado. Prueba otra vez en un minuto.'); return { body: bytes };
}
async function cerrarEnvio(env, b) {
    conAlmacen(env); const correo = correoLimpio(b.correo), e = await env.ALMACEN.get('e:' + correo, 'json');
    if (e && e.fecha !== b.fecha) throw new Fallo(409, 'ha_cambiado', e.nombre + ' ha mandado más cambios mientras tanto. Míralos antes de quitarlo.');
    await env.ALMACEN.delete('e:' + correo); await quitarArchivos(env, correo, new Set()); return { cerrado: correo };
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

/* ───────── el BOE ───────── */
const BOE = 'https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/', MAX_BOE = 6 * 1024 * 1024;
async function boe(q, cors) {
    const norma = q.get('norma') || '', bloque = q.get('bloque') || '';
    if (!/^BOE-A-\d{4}-\d{1,6}$/.test(norma) || !/^[a-z0-9-]{0,40}$/i.test(bloque)) throw new Fallo(400, 'norma', 'Esa norma no se puede consultar.');
    const pedir = async ruta => { try { return await fetch(BOE + norma + ruta, { headers: { Accept: 'application/xml', 'User-Agent': 'editor-web' }, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 21600, '300-599': 0 } }, signal: AbortSignal.timeout(20000) }); } catch (e) { throw new Fallo(502, 'boe', 'El BOE no contesta. Prueba otra vez en un rato.'); } };
    let r = await pedir('/texto/' + (bloque ? 'bloque/' + bloque : 'indice')); if (r.status === 404 && !bloque) r = await pedir('/indice');
    if (r.status === 404) throw new Fallo(404, 'no_esta', bloque ? 'El BOE no tiene ese artículo.' : 'El BOE no tiene esa norma consolidada.');
    if (!r.ok) throw new Fallo(502, 'boe', 'El BOE ha contestado con el error ' + r.status + '.');
    const t = await r.arrayBuffer(); if (t.byteLength > MAX_BOE) throw new Fallo(502, 'boe', 'El BOE ha contestado algo demasiado grande.');
    return new Response(t, { status: 200, headers: Object.assign({ 'Content-Type': 'application/xml; charset=utf-8' }, CABECERAS, cors) });
}

/* ───────── publicar a una hora ─────────
     p:ID         la ficha: cuándo, qué archivos (con su huella y la que tenían en la web al programarlo) y de quién es
     b:ID:HUELLA  cada archivo, ya en la forma en que lo pide GitHub: al sacarlo solo hay que pasárselo
     reloj        la última vez que sonó el Cron Trigger; así el editor sabe si está puesto
   Si al llegar la hora la web ha cambiado en lo mismo, no se pisa: la ficha queda como fallida, con el motivo.
   El menú es la excepción: cambia con cada supuesto, así que se juntan sus líneas. */
const ID = /^[a-z0-9]{10,24}$/, MENU = 'datos/supuestos-datos.js', DIA = 86400, MAX_PROGRAMADO = 180 * DIA, MAX_ARCHIVOS = 30, MAX_ESPERA = 30;
const nombreDe = ruta => ruta === MENU ? 'el menú de inicio' : ruta === 'datos/normas-datos.js' ? 'las normas' : ruta === 'datos/impugnaciones-datos.js' ? 'las respuestas a las impugnaciones' : ruta === 'datos/temas-datos.js' ? 'los temas' : '«' + ruta.split('/').pop().replace(/\.html$/, '') + '»';
function puedeProgramar(env, persona) { conAlmacen(env); if (!persona.directo) throw new Fallo(403, 'permiso', 'Tu cuenta no publica directo en la web, así que no puede programar.'); }
function horaValida(cuando) {
    if (!Number.isFinite(cuando) || cuando < Date.now() - 60000) throw new Fallo(400, 'hora', 'Esa hora ya ha pasado.');
    if (cuando > Date.now() + MAX_PROGRAMADO * 1000) throw new Fallo(400, 'hora', 'Es demasiado lejos: como mucho, dentro de seis meses.');
    return Math.round(cuando);
}
const guardarFicha = (env, f, dias) => env.ALMACEN.put('p:' + f.id, JSON.stringify(f), Object.assign({ metadata: { cuando: f.cuando, estado: f.estado } }, dias ? { expirationTtl: dias * DIA } : {}));
async function fichas(env, filtro) {
    const claves = []; for (let cursor; ;) { const l = await env.ALMACEN.list({ prefix: 'p:', cursor }); claves.push(...l.keys); if (l.list_complete || !l.cursor) break; cursor = l.cursor; }
    return (await Promise.all(claves.filter(k => k.metadata && (!filtro || filtro(k.metadata))).map(k => env.ALMACEN.get(k.name, 'json')))).filter(Boolean).sort((a, b) => a.cuando - b.cuando);
}
const suFicha = (persona, f) => persona.maestra || f.correo === persona.correo;
const comoFicha = (persona, f) => ({ id: f.id, cuando: f.cuando, mensaje: f.mensaje, archivos: f.cambios.map(c => c.ruta), estado: f.estado, motivo: f.motivo, nombre: f.nombre, mia: suFicha(persona, f), commit: f.commit, version: f.numero });
const quitarBultos = (env, f) => Promise.all([...new Set(f.cambios.map(c => c.sha).filter(Boolean))].map(s => env.ALMACEN.delete('b:' + f.id + ':' + s)));

async function programadas(env, persona) {
    conAlmacen(env); const [l, reloj] = await Promise.all([fichas(env), env.ALMACEN.get('reloj')]);
    return { reloj: +reloj || null, programadas: l.map(f => comoFicha(persona, f)) };
}
async function programarArchivo(req, env, persona, q) {
    puedeProgramar(env, persona); const id = q.get('id') || '', sha = q.get('sha') || '', cuerpo = await req.arrayBuffer();
    if (!ID.test(id) || !HUELLA.test(sha)) throw new Fallo(400, 'huella', 'Falta la huella del archivo.');
    if (cuerpo.byteLength > MAX_IMAGEN * 1.4) throw new Fallo(413, 'grande', 'El archivo pesa demasiado (máximo 8 MB).');
    await env.ALMACEN.put('b:' + id + ':' + sha, cuerpo, { metadata: { tam: cuerpo.byteLength }, expirationTtl: MAX_PROGRAMADO * 2 }); return { sha };
}
async function programar(env, persona, b) {
    puedeProgramar(env, persona); const mensaje = String(b.mensaje || '').trim().slice(0, 300), l = b.cambios, vistas = new Set();
    if (!ID.test(b.id || '')) throw new Fallo(400, 'id', 'No se entiende la petición.');
    if (!mensaje) throw new Fallo(400, 'mensaje', 'Falta el mensaje que describe el cambio.');
    if (!Array.isArray(l) || !l.length) throw new Fallo(400, 'cambios', 'No hay cambios que programar.');
    if (l.length > MAX_ARCHIVOS) throw new Fallo(400, 'cambios', 'Son demasiados archivos para programarlos juntos (máximo ' + MAX_ARCHIVOS + ').');
    for (const c of l) {
        if (!c || !permitida(c.ruta) || c.ruta === 'config/version.js' || vistas.has(c.ruta)) throw new Fallo(400, 'ruta', 'Ese archivo no se puede programar desde el editor: ' + String(c && c.ruta).slice(0, 100));
        if (![c.sha, c.base].every(h => h === null || HUELLA.test(h || '')) || c.sha === c.base) throw new Fallo(400, 'huella', 'Falta la huella del archivo.'); vistas.add(c.ruta);
    }
    const cuando = horaValida(b.cuando), antes = await fichas(env, m => m.estado === 'espera'); if (antes.some(f => f.id === b.id)) throw new Fallo(400, 'id', 'Eso ya está programado.');
    if (antes.length >= MAX_ESPERA) throw new Fallo(400, 'muchas', 'No caben más de ' + MAX_ESPERA + ' publicaciones programadas a la vez.');
    const f = { id: b.id, cuando, mensaje, version: b.version !== false, cambios: l.map(c => ({ ruta: c.ruta, sha: c.sha, base: c.base })), correo: persona.correo, maestra: persona.maestra, nombre: persona.nombre, creada: Date.now(), estado: 'espera' };
    await guardarFicha(env, f); return comoFicha(persona, f);
}
async function laFicha(env, persona, id) {
    puedeProgramar(env, persona); const f = ID.test(id || '') && await env.ALMACEN.get('p:' + id, 'json');
    if (!f) throw new Fallo(404, 'no_existe', 'Eso ya no está programado.'); if (!suFicha(persona, f)) throw new Fallo(403, 'permiso', 'Lo programó otra persona.'); return f;
}
async function cambiarHora(env, persona, b) {
    const f = await laFicha(env, persona, b.id); if (f.estado !== 'espera') throw new Fallo(409, 'ha_cambiado', 'Eso ya no está esperando.');
    f.cuando = horaValida(b.cuando); await guardarFicha(env, f); return comoFicha(persona, f);
}
async function quitarProgramada(env, persona, b) { const f = await laFicha(env, persona, b.id); await env.ALMACEN.delete('p:' + f.id); await quitarBultos(env, f); return { quitada: f.id }; }

/* El menú cambiado en dos sitios: una línea por supuesto. → el texto junto, o null si los dos han tocado lo mismo */
export function juntarMenu(base, suyo, mio) {
    const partir = t => {
        const a = t.indexOf('// >>> SUPUESTOS'), z = t.indexOf('// <<< SUPUESTOS'); if (a < 0 || z < a) return null;
        const l = t.slice(a, z).split('\n'), es = l.map(x => (/^\s*\{.*"archivo":\s*"([\w-]+)".*\},?\s*$/.exec(x) || [])[1]), p = es.findIndex(Boolean), u = es.length - 1 - [...es].reverse().findIndex(Boolean);
        if (p < 0 || es.slice(p, u + 1).some(x => !x) || new Set(es.slice(p, u + 1)).size !== u - p + 1) return null;
        return { antes: t.slice(0, a) + l.slice(0, p).join('\n'), despues: l.slice(u + 1).join('\n') + t.slice(z), orden: es.slice(p, u + 1), filas: new Map(l.slice(p, u + 1).map((x, k) => [es[p + k], x.replace(/,?\s*$/, '')])) };
    };
    const [b, s, m] = [base, suyo, mio].map(partir); if (!b || !s || !m) return null; let choca = false;
    const elegir = (x, y, z) => { if (z === x || z === y) return y; if (y === x) return z; choca = true; return y; };      // lo de partida, lo de la web y lo mío
    const antes = elegir(b.antes, s.antes, m.antes), despues = elegir(b.despues, s.despues, m.despues), filas = new Map();
    for (const k of new Set([...s.orden, ...m.orden, ...b.orden])) { const v = elegir(b.filas.get(k), s.filas.get(k), m.filas.get(k)); if (v !== undefined) filas.set(k, v); }
    if (choca) return null;
    const comunes = b.orden.filter(k => m.filas.has(k)), movi = m.orden.filter(k => b.filas.has(k)).join() !== comunes.join(), [guia, otra] = movi ? [m.orden, s.orden] : [s.orden, m.orden], orden = guia.filter(k => filas.has(k));
    otra.forEach((k, i) => { if (!filas.has(k) || orden.includes(k)) return; const previo = otra.slice(0, i).reverse().find(x => orden.includes(x)); orden.splice(previo ? orden.indexOf(previo) + 1 : 0, 0, k); });
    return antes + '\n' + orden.map(k => filas.get(k)).join(',\n') + '\n' + despues;
}
const textoDeBlob = async (env, sha) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await (await github(env, '/git/blobs/' + sha, { crudo: true })).arrayBuffer());      // el menú empieza con una marca que hay que respetar
async function sacar(env, f) {
    const persona = f.maestra ? maestra(env) : await leerCuenta(env, f.correo).then(c => c && c.activa ? comoPersona(c) : null);
    if (!persona || !persona.directo) throw new Fallo(403, 'permiso', 'La cuenta que lo programó ya no puede publicar en la web.');
    const publicada = await principal(env), padre = await cabeza(env, publicada), hay = (await arbol(env, persona, publicada, padre)).archivos, entradas = [], alli = r => (hay[r] || [null])[0], nueva = { path: '', mode: '100644', type: 'blob' };
    const chocan = f.cambios.filter(c => alli(c.ruta) !== c.sha && alli(c.ruta) !== c.base && !(c.ruta === MENU && c.sha && c.base && alli(c.ruta)));
    if (chocan.length) throw new Fallo(409, 'choca', 'Después de programarlo ha cambiado en la web ' + chocan.map(c => nombreDe(c.ruta)).join(', ') + '. No se ha publicado nada para no pisarlo.');
    for (const c of f.cambios) {
        const w = alli(c.ruta); if (w === c.sha) continue; if (!c.sha) { entradas.push(Object.assign({}, nueva, { path: c.ruta, sha: null })); continue; }
        const cuerpo = await env.ALMACEN.get('b:' + f.id + ':' + c.sha, 'arrayBuffer'); if (!cuerpo) throw new Fallo(404, 'falta_archivo', 'No se encuentra ' + nombreDe(c.ruta) + ' en el servidor.');
        if (w !== c.base) {
            const texto = juntarMenu(await textoDeBlob(env, c.base), await textoDeBlob(env, w), JSON.parse(dec.decode(cuerpo)).content); if (!texto) throw new Fallo(409, 'choca', 'El menú de inicio ha cambiado en la web en lo mismo. No se ha publicado nada para no pisarlo.');
            entradas.push(Object.assign({}, nueva, { path: c.ruta, content: texto })); continue;
        }
        const { sha } = await githubJson(env, '/git/blobs', { metodo: 'POST', cuerpo }); if (sha !== c.sha) throw new Fallo(409, 'falta_archivo', 'El archivo ' + nombreDe(c.ruta) + ' no llegó bien al servidor.');
        entradas.push(Object.assign({}, nueva, { path: c.ruta, sha }));
    }
    let numero; if (!entradas.length) return { commit: padre };
    if (f.version && alli('config/version.js')) {
        const t = await textoDeBlob(env, alli('config/version.js')), x = t.replace(/(SUPC1_VERSION\s*=\s*")v(\d+)\.(\d+)(")/, (_, a, m, n, z) => a + (numero = 'v' + m + '.' + (+n + 1)) + z); if (numero) entradas.push(Object.assign({}, nueva, { path: 'config/version.js', content: x }));
    }
    return Object.assign(await confirmar(env, persona, { rama: publicada, publicada, nueva: false, padres: [padre], mensaje: f.mensaje, entradas }), { numero });
}
/* Cada vez que suena el reloj. Lo que falla porque GitHub no contesta se intenta otra vez durante seis horas */
async function sonar(env) {
    const ahora = Date.now(); if (ahora - (+await env.ALMACEN.get('reloj') || 0) > 50 * 60000) await env.ALMACEN.put('reloj', String(ahora)); let gastadas = 0;
    for (const f of await fichas(env, m => m.estado === 'espera' && m.cuando <= ahora)) {
        const cuestan = f.cambios.filter(c => c.sha).length + 12; if (gastadas && gastadas + cuestan > 48) break; gastadas += cuestan;      // Cloudflare deja 50 peticiones cada vez: lo demás, en la siguiente
        try { const r = await sacar(env, f); await guardarFicha(env, Object.assign(f, { estado: 'hecha', hecha: Date.now(), commit: r.commit, numero: r.numero }), 60); await quitarBultos(env, f); }
        catch (e) { if (['choca', 'permiso', 'falta_archivo'].includes(e.codigo) || ahora - f.cuando > 6 * 3600000) await guardarFicha(env, Object.assign(f, { estado: 'fallo', motivo: e instanceof Fallo ? e.message : 'Ha fallado el servidor.' }), 60); }
    }
}

/* ───────── plantillas propias ─────────  t:ID, con el título y de quién es en la ficha */
const MAX_PLANTILLA = 600000, MAX_PLANTILLAS = 200, QUE = ['enunciado', 'bloque', 'pregunta'];
async function listarPlantillas(env, persona) {
    conAlmacen(env); const l = await env.ALMACEN.list({ prefix: 't:' });
    return { plantillas: l.keys.filter(k => k.metadata).map(k => { const { c, ...m } = k.metadata; return Object.assign({ id: k.name.slice(2), mia: persona.maestra || c === persona.alias }, m); }).sort((a, b) => b.fecha - a.fecha) };
}
async function unaPlantilla(env, id) { conAlmacen(env); const x = ID.test(id) && await env.ALMACEN.get('t:' + id, 'json'); if (!x) throw new Fallo(404, 'no_existe', 'Esa plantilla ya no está.'); return x; }
async function ponerPlantilla(env, persona, b) {
    const { plantillas: l } = await listarPlantillas(env, persona), titulo = recortar(b.titulo, 200);
    if (!ID.test(b.id || '') || !QUE.includes(b.que) || !b.datos || typeof b.datos !== 'object') throw new Fallo(400, 'plantilla', 'No se entiende la plantilla.'); if (!titulo) throw new Fallo(400, 'titulo', 'Ponle un nombre a la plantilla.');
    if (l.some(x => x.id === b.id)) throw new Fallo(400, 'plantilla', 'Esa plantilla ya está guardada.'); if (l.length >= MAX_PLANTILLAS) throw new Fallo(400, 'muchas', 'No caben más de ' + MAX_PLANTILLAS + ' plantillas. Quita alguna.');
    await env.ALMACEN.put('t:' + b.id, JSON.stringify(b.datos), { metadata: { que: b.que, titulo, detalle: recortar(b.detalle, 200), nombre: persona.nombre || 'Maestra', c: persona.alias, fecha: Date.now() } }); return { id: b.id };
}
async function quitarPlantilla(env, persona, b) {
    const x = (await listarPlantillas(env, persona)).plantillas.find(y => y.id === b.id); if (!x) throw new Fallo(404, 'no_existe', 'Esa plantilla ya no está.');
    if (!x.mia) throw new Fallo(403, 'permiso', 'Esa plantilla es de otra persona.'); await env.ALMACEN.delete('t:' + b.id); return { quitada: b.id };
}

/* ───────── direcciones de prueba ─────────
     x:N          qué se ve en /pruebaN y con qué PIN
     b:ID:HUELLA  los archivos sin publicar que se le hayan puesto (como en lo programado)
   Se sirve la web de una rama, retocada: con los supuestos ocultos elegidos a la vista y sin mandar nada fuera. Va
   en la dirección de este servidor, así que lo que se guarda en el navegador no se mezcla con el progreso de verdad. */
const PRUEBAS = 5, PIN_DIAS = 7, MAX_CAPA = 60, MAX_PRUEBA = 366 * DIA, SIN_NADA = { activa: false, caduca: null, nombre: '', pin: '', rama: '', ocultos: [], temas: '', capa: null, fecha: 0 };
const TIPOS_WEB = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', woff2: 'font/woff2' };
const tipoWeb = ruta => TIPOS_WEB[(/\.(\w+)$/.exec(ruta) || [])[1]];
const FUERA_DE_PRUEBA = /^(\.|editor\/|Py\/|servidor\/|tests\/|node_modules\/|package|404\.html$|sw\.js$)/;      // sin «sw.js» no queda copia en el aparato cuando se apaga la dirección
const enMarcha = f => f.activa && !(f.caduca && f.caduca <= Date.now());
const leerPrueba = async (env, n) => Object.assign({ n }, SIN_NADA, n >= 1 && n <= PRUEBAS && env.ALMACEN ? await env.ALMACEN.get('x:' + n, 'json') : null);

async function pruebas(env) {
    conAlmacen(env); const publicada = await principal(env), [l, refs] = await Promise.all([Promise.all(Array.from({ length: PRUEBAS }, (_, i) => leerPrueba(env, i + 1))), githubJson(env, '/branches?per_page=100')]);
    return { pruebas: l, ramas: refs.map(r => r.name).filter(r => r !== publicada) };
}
async function ponerPrueba(env, b) {
    conAlmacen(env); const n = b.n, pin = String(b.pin || '').trim(), rama = String(b.rama || ''), ocultos = b.ocultos === 'todos' ? 'todos' : b.ocultos;
    if (!Number.isInteger(n) || n < 1 || n > PRUEBAS) throw new Fallo(400, 'prueba', 'Esa dirección de prueba no existe.');
    if (pin && !/^\d{4,8}$/.test(pin)) throw new Fallo(400, 'pin', 'El PIN tiene que tener entre 4 y 8 cifras.');
    if (ocultos !== 'todos' && !(Array.isArray(ocultos) && ocultos.length <= 200 && ocultos.every(x => /^[\w-]{1,80}$/.test(x)))) throw new Fallo(400, 'ocultos', 'No se entiende qué supuestos ocultos se quieren ver.');
    if (rama && !await cabeza(env, rama)) throw new Fallo(404, 'no_existe', 'La versión «' + rama + '» ya no existe.');
    const antes = await leerPrueba(env, n), temas = b.temas === undefined ? antes.temas : b.temas; if (!['', 'no', 'especifica', 'general', 'todas'].includes(temas)) throw new Fallo(400, 'temas', 'No se entiende qué temas se quieren ver.');
    const caduca = b.caduca === undefined ? antes.caduca : b.caduca === null ? null : Math.round(b.caduca); let { capa } = antes;
    if (b.activa === true && caduca !== null && !(caduca > Date.now() && caduca <= Date.now() + MAX_PRUEBA * 1000)) throw new Fallo(400, 'caduca', 'Pon una caducidad que no haya pasado y de un año como mucho.');
    if (b.capa !== undefined) {
        const l = b.capa && b.capa.archivos;
        if (b.capa && !(ID.test(b.capa.id || '') && Array.isArray(l) && l.length && l.length <= MAX_CAPA && l.every(a => a && permitida(a.ruta) && (a.sha === null || HUELLA.test(a.sha || ''))))) throw new Fallo(400, 'capa', 'No se entienden los cambios que se quieren probar.');
        capa = b.capa ? { id: b.capa.id, fecha: Date.now(), archivos: l.map(a => ({ ruta: a.ruta, sha: a.sha })) } : null;
    }
    const f = { n, activa: b.activa === true, caduca: Number.isFinite(caduca) ? caduca : null, nombre: recortar(b.nombre, 60), pin, rama, ocultos, temas, capa, fecha: Date.now() }; await env.ALMACEN.put('x:' + n, JSON.stringify(f));
    if (antes.capa && (!capa || capa.id !== antes.capa.id)) await quitarBultos(env, { id: antes.capa.id, cambios: antes.capa.archivos });
    return f;
}

/* Lo que se pide a GitHub se recuerda en la caché de Cloudflare (en las pruebas no la hay): una página son muchos archivos */
async function recordado(sitio, clave, segundos, pide) {
    const cache = typeof caches === 'undefined' ? null : caches.default, k = sitio + '/_recordado/' + clave;
    const hay = cache && await cache.match(k); if (hay) return hay.arrayBuffer();
    const x = await pide(), cuerpo = typeof x === 'string' ? enc.encode(x) : x;
    if (cache) await cache.put(k, new Response(cuerpo, { headers: { 'Cache-Control': 'max-age=' + segundos } })); return cuerpo;
}
/* Todos los archivos de una rama con su huella. Un cambio en ella se ve en medio minuto */
async function archivosDe(env, sitio, rama) {
    const commit = dec.decode(await recordado(sitio, 'rama/' + encodeURIComponent(rama), 30, async () => { const c = await cabeza(env, rama); if (!c) throw new Fallo(404, 'no_existe', 'La versión que se iba a probar ya no existe.'); return c; }));
    return JSON.parse(dec.decode(await recordado(sitio, 'arbol/' + commit, DIA, async () => {
        const j = await githubJson(env, '/git/trees/' + commit + '?recursive=1'), a = {}; j.tree.forEach(t => { if (t.type === 'blob' && tipoWeb(t.path) && !FUERA_DE_PRUEBA.test(t.path)) a[t.path] = t.sha; }); return JSON.stringify(a);
    })));
}

const escapar = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
/* «form-action» y «connect-src» impiden que un examen de prueba llegue a la hoja de resultados o a las impugnaciones, sea cual sea la versión */
const CAB_PRUEBA = Object.assign({}, CABECERAS, { 'Referrer-Policy': 'same-origin', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "form-action 'self'; connect-src 'self' https://api.github.com; worker-src 'none'; manifest-src 'none'; base-uri 'none'; frame-ancestors 'self'" });
function hoja(estado, titulo, cuerpo) {
    return new Response('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapar(titulo) + '</title><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;font:17px/1.5 system-ui,sans-serif;background:light-dark(#f3ece4,#1d1511);color:light-dark(#2b2118,#f3ece4)}main{box-sizing:border-box;width:min(400px,100% - 32px);padding:28px 24px;border-radius:16px;background:light-dark(#fffef9,#2b2019);box-shadow:0 8px 30px rgba(0,0,0,.18)}h1{font-size:1.35rem;margin:0 0 8px}p{margin:0 0 14px}label{display:block;font-weight:700;margin:0 0 6px}input,button{box-sizing:border-box;width:100%;min-height:50px;border-radius:10px;font:inherit}input{border:1px solid #8a6f5c;padding:0 14px;font-size:1.5rem;letter-spacing:.3em;text-align:center;background:transparent;color:inherit}button{margin-top:14px;border:0;background:#2f6f93;color:#fff;font-weight:700;cursor:pointer}a{color:light-dark(#2f6f93,#8fc4d9)}.mal{color:light-dark(#8b1a1a,#ffb4a8);font-weight:700}</style><main><h1>' + escapar(titulo) + '</h1>' + cuerpo + '</main></html>', { status: estado, headers: Object.assign({ 'Content-Type': TIPOS_WEB.html }, CAB_PRUEBA) });
}
const hojaPin = (f, a, mal, estado) => hoja(estado || 401, f.nombre || 'Página de prueba ' + f.n, '<form method="post" action="/prueba' + f.n + '/pin"><p>Esta página de prueba pide un PIN.</p><label for="pin">PIN</label><input id="pin" name="pin" inputmode="numeric" autocomplete="off" maxlength="8" required autofocus' + (mal ? ' aria-describedby="mal"' : '') + '><input type="hidden" name="a" value="' + escapar(a) + '">' + (mal ? '<p class="mal" id="mal" role="alert" style="margin:12px 0 0">' + escapar(mal) + '</p>' : '') + '<button>Entrar</button></form>');
const irse = (a, cab) => new Response(null, { status: 303, headers: Object.assign({}, CAB_PRUEBA, { Location: a }, cab) });
/* Haber acertado el PIN queda firmado en una «cookie» de esa dirección; al cambiar el PIN deja de valer */
const firmaPin = async (env, f, hasta) => b64u(await hmac(env, 'prueba', f.n + '\n' + f.pin + '\n' + hasta));
async function conPin(env, f, req) {
    const m = new RegExp('(?:^|;\\s*)prueba' + f.n + '=(\\d{10})\\.([\\w-]{43})(?:;|$)').exec(req.headers.get('Cookie') || '');
    return !!m && +m[1] > Date.now() / 1000 && mismaClave(m[2], await firmaPin(env, f, m[1]));
}
async function mirarPin(req, env, f) {
    if (+req.headers.get('Content-Length') > 2000) throw new Fallo(413, 'grande', 'Eso no es un PIN.');
    const b = new URLSearchParams((await req.text()).slice(0, 2000)), a = /^\/[\w./-]{0,200}$/.test(b.get('a') || '') ? b.get('a') : '/', deIp = 'prueba ' + f.n + ' ' + desdeDonde(req), deTodos = 'prueba ' + f.n;
    let x, y; try { [x, y] = [await leerFallos(env, deIp, MAX_FALLOS), await leerFallos(env, deTodos, MAX_FALLOS_CUENTA)]; } catch (e) { return hojaPin(f, a, e.message, e.estado); }
    if (!f.pin || await mismaClave((b.get('pin') || '').trim(), f.pin)) {
        await olvidarFallos(env, deIp, x); const hasta = Math.floor(Date.now() / 1000) + PIN_DIAS * DIA;
        return irse('/prueba' + f.n + a, { 'Set-Cookie': 'prueba' + f.n + '=' + hasta + '.' + await firmaPin(env, f, hasta) + '; Path=/prueba' + f.n + '; Max-Age=' + PIN_DIAS * DIA + '; HttpOnly; Secure; SameSite=Lax' });
    }
    await anotarFallo(env, deIp, x); await anotarFallo(env, deTodos, y); return hojaPin(f, a, 'Ese PIN no es.');
}
/* En el menú hay una línea por supuesto: a los elegidos se les quita «oculto» */
export const descubrir = (menu, cuales) => menu.split('\n').map(x => { const m = /^\s*\{.*"archivo":\s*"([\w-]+)".*\},?\s*$/.exec(x); return m && (cuales === 'todos' || cuales.includes(m[1])) ? x.replace(/,\s*"oculto":\s*true/, '').replace(/"oculto":\s*true\s*,\s*/, '') : x; }).join('\n');
function retocar(f, ruta, t) {
    if (ruta === MENU) return descubrir(t, f.ocultos);
    if (ruta === 'config/sync-config.js') return t + '\nif (window.SUPC1_SYNC) { window.SUPC1_SYNC.clientId = ""; window.SUPC1_SYNC.editor = ""; }      // página de prueba: ni Drive ni botón «Editar»\n';
    if (ruta === 'config/telemetria-config.js') return t + '\nif (window.SUPC1_TELEMETRIA) window.SUPC1_TELEMETRIA.activa = false;      // página de prueba\n';
    if (ruta === 'datos/temas-datos.js' && f.temas) return t + '\nObject.assign(self.SUPC1_TEMAS, ' + JSON.stringify(f.temas === 'no' ? { activo: false } : { activo: true, simulacro: f.temas }) + ');      // página de prueba\n';
    if (!/\.html$/.test(ruta)) return t;
    return t.replace(/<body[^>]*>/i, x => x + '\n<div id="barra-prueba" role="note" style="position:relative;z-index:1;padding:7px 60px;background:#ffd54a;color:#2b2118;font:600 14px/1.35 system-ui,sans-serif;text-align:center">Prueba ' + f.n + (f.nombre ? ' · ' + escapar(f.nombre) : '') + '<span style="font-weight:400"> · Nada de lo que hagas aquí se envía ni cuenta en tu progreso</span></div>'
        /* si la página empieza con una cabecera fija, la barra va debajo: encima la descolocaría */
        + '<script>document.addEventListener("DOMContentLoaded",function(){var b=document.getElementById("barra-prueba"),c=b.nextElementSibling;while(c&&/^(SCRIPT|STYLE)$/.test(c.tagName))c=c.nextElementSibling;if(c&&/sticky|fixed/.test(getComputedStyle(c).position))c.after(b)})</script>');
}
async function servirPrueba(req, env, url, m) {
    const f = await leerPrueba(env, +m[1]), base = '/prueba' + f.n, resto = m[2] || '/', aLaWeb = '<p><a href="' + escapar(origenes(env)[0] || '/') + '">Ir a la web</a></p>';
    if (!enMarcha(f)) return f.activa ? hoja(410, 'Esta prueba ha terminado', '<p>La página de prueba ha caducado.</p>' + aLaWeb) : hoja(404, 'Esta página de prueba no está en marcha', '<p>Puede que ya haya terminado la prueba.</p>' + aLaWeb);
    if (url.pathname !== base + resto) return irse(base + resto + url.search);                     // «/Prueba1», o sin la barra final
    if (req.method === 'POST' && resto === '/pin') return mirarPin(req, env, f);
    if (!['GET', 'HEAD'].includes(req.method)) return hoja(405, 'Eso no se puede hacer aquí', aLaWeb);
    let ruta; try { ruta = decodeURIComponent(resto.slice(1)); } catch (e) { ruta = '?'; } if (!ruta || ruta.endsWith('/')) ruta += 'index.html';
    if (f.pin && !await conPin(env, f, req)) return /\.html$/.test(ruta) || !tipoWeb(ruta) ? hojaPin(f, resto === '/pin' ? '/' : resto) : new Response('Falta el PIN', { status: 401, headers: CAB_PRUEBA });
    const hay = await archivosDe(env, url.origin, f.rama || await principal(env)), puesta = f.capa && f.capa.archivos.find(a => a.ruta === ruta), sha = puesta ? puesta.sha : hay[ruta];
    if (!sha && hay[ruta + '/index.html']) return irse(base + '/' + ruta + '/');
    if (!sha) return hoja(404, 'Esa página no está en esta prueba', '<p><a href="' + base + '/">Volver al menú</a></p>');
    const marca = sha + '-' + f.fecha, cab = Object.assign({}, CAB_PRUEBA, { 'Content-Type': tipoWeb(ruta), 'Cache-Control': 'private, no-cache', ETag: '"' + marca + '"' });
    if ((req.headers.get('If-None-Match') || '').includes(marca)) return new Response(null, { status: 304, headers: cab });
    let cuerpo;
    if (puesta) {
        const x = await env.ALMACEN.get('b:' + f.capa.id + ':' + sha, 'json'); if (!x) throw new Fallo(404, 'falta_archivo', 'No se encuentra ' + nombreDe(ruta) + ' en el servidor. Vuelve a poner tus cambios en esta prueba desde el editor.');
        cuerpo = x.encoding === 'base64' ? Uint8Array.from(atob(x.content), c => c.charCodeAt(0)) : enc.encode(x.content);
    } else cuerpo = await recordado(url.origin, 'archivo/' + sha, 30 * DIA, async () => (await github(env, '/git/blobs/' + sha, { crudo: true })).arrayBuffer());
    if (/\.(html|js)$/.test(ruta)) cuerpo = retocar(f, ruta, new TextDecoder('utf-8', { ignoreBOM: true }).decode(cuerpo));
    return new Response(req.method === 'HEAD' ? null : cuerpo, { status: 200, headers: cab });
}

async function atender(req, env, url, cors) {
    const ruta = url.pathname, q = url.searchParams, metodo = req.method;
    const falta = faltaConfiguracion(env);
    if (falta.length) throw new Fallo(500, 'configuracion', 'Al servidor del editor le falta: ' + falta.join(', ') + '.');
    if (metodo === 'POST' && ruta === '/entrar') return json(await entrar(req, env), 200, cors);
    if (metodo === 'POST' && ruta === '/editor') return json(await esEditor(env, await leerJson(req, 8192)), 200, cors);
    const persona = await deQuien(env, req.headers.get('Authorization'));
    if (!persona) throw new Fallo(401, 'sesion', 'La sesión ha caducado. Vuelve a escribir la contraseña.');
    if (ruta.startsWith('/cuentas')) {
        if (!persona.maestra) throw new Fallo(403, 'permiso', 'Solo la cuenta maestra puede llevar las cuentas.');
        if (metodo === 'GET' && ruta === '/cuentas') return json(await listarCuentas(env), 200, cors);
        const que = metodo === 'POST' && { '/cuentas': crearCuenta, '/cuentas/cambiar': cambiarCuenta, '/cuentas/borrar': borrarCuenta }[ruta];
        if (que) return json(await que(env, await leerJson(req, 4096)), 200, cors);
    }
    if (ruta === '/pruebas') {
        if (!persona.maestra) throw new Fallo(403, 'permiso', 'Solo la cuenta maestra puede llevar las direcciones de prueba.');
        if (metodo === 'GET') return json(await pruebas(env), 200, cors);
        if (metodo === 'POST') return json(await ponerPrueba(env, await leerJson(req, 65536)), 200, cors);
    }
    if (ruta.startsWith('/envios')) {
        if (!persona.maestra) throw new Fallo(403, 'permiso', 'Solo la cuenta maestra revisa lo que mandan los editores.');
        if (metodo === 'GET' && ruta === '/envios') return json(await listarEnvios(env), 200, cors);
        if (metodo === 'GET' && ruta === '/envios/archivo') return bytes(await archivoDeEnvio(env, q.get('correo'), q.get('sha')), cors);
        if (metodo === 'POST' && ruta === '/envios/cerrar') return json(await cerrarEnvio(env, await leerJson(req, 4096)), 200, cors);
    }
    if (metodo === 'POST' && ruta === '/enviar') return json(await enviar(env, persona, await leerJson(req, 262144)), 200, cors);
    if (metodo === 'GET' && ruta === '/enviar/archivo') { soloPropone(persona); return bytes(await archivoDeEnvio(env, persona.correo, q.get('sha')), cors); }
    if (metodo === 'POST' && ruta === '/enviar/archivo') return json(await enviarArchivo(req, env, persona), 200, cors);
    if (persona.propone && metodo === 'POST' && (ruta === '/subir' || ruta === '/blob')) throw new Fallo(403, 'permiso', 'Tu cuenta no sube nada a GitHub: manda los cambios a quien lleva la web.');
    if (metodo === 'POST' && ruta === '/clave') return json(await cambiarMiClave(req, env, persona), 200, cors);
    if (metodo === 'GET') {
        if (ruta === '/estado') return json(await estado(env, persona), 200, cors);
        if (ruta === '/arbol') return json(await arbol(env, persona, q.get('ref'), q.get('commit')), 200, cors);
        if (ruta === '/comparar') return json(await comparar(env, persona, q.get('rama')), 200, cors);
        if (ruta === '/cambio') return json(await cambio(env, q.get('commit')), 200, cors);
        if (ruta === '/historial') return json(await historial(env, persona, q), 200, cors);
        if (ruta === '/blob') {
            if (!HUELLA.test(q.get('sha') || '')) throw new Fallo(400, 'huella', 'Falta la huella del archivo.');
            return bytes(await github(env, '/git/blobs/' + q.get('sha'), { crudo: true }), cors);
        }
        if (ruta === '/contenido') {
            if (!permitida(q.get('ruta')) || !HUELLA.test(q.get('commit') || '')) throw new Fallo(400, 'ruta', 'Ese archivo no se puede consultar desde el editor.');
            return bytes(await github(env, '/contents/' + q.get('ruta') + '?ref=' + q.get('commit'), { crudo: true }), cors);
        }
    }
    if (ruta === '/impugnaciones' && metodo === 'GET') return json(await impugnaciones(env), 200, cors);
    if (ruta === '/impugnaciones' && metodo === 'POST') return json(await marcarImpugnaciones(env, persona, await leerJson(req, 16384)), 200, cors);
    if (ruta === '/notas' && metodo === 'GET') return json(q.has('supuesto') ? await leerNotas(env, q.get('supuesto')) : await todasLasNotas(env), 200, cors);
    if (ruta === '/notas' && metodo === 'POST') return json(await ponerNotas(env, persona, await leerJson(req, 65536)), 200, cors);
    if (ruta === '/boe' && metodo === 'GET') return boe(q, cors);
    if (ruta === '/detalle' && metodo === 'GET') return json(await detalle(env), 200, cors);
    if (metodo === 'GET' && ruta === '/programadas') return json(await programadas(env, persona), 200, cors);
    if (metodo === 'POST' && ruta === '/programar/archivo') return json(await programarArchivo(req, env, persona, q), 200, cors);
    const que = metodo === 'POST' && { '/programar': programar, '/programar/hora': cambiarHora, '/programar/quitar': quitarProgramada, '/plantillas': ponerPlantilla, '/plantillas/quitar': quitarPlantilla }[ruta];
    if (que) return json(await que(env, persona, await leerJson(req, MAX_PLANTILLA)), 200, cors);
    if (ruta.startsWith('/aparatos')) {
        if (metodo === 'GET' && ruta === '/aparatos') return json(await aparatos(env, persona, q.get('equipo')), 200, cors);
        if (metodo === 'GET' && ruta === '/aparatos/archivo') return bytes(await archivoDeAparato(env, persona, q.get('equipo'), q.get('sha')), cors);
        if (metodo === 'POST' && ruta === '/aparatos/archivo') return json(await guardarDeAparato(req, env, persona, q.get('equipo')), 200, cors);
        const hace = metodo === 'POST' && { '/aparatos': dejarDeAparato, '/aparatos/llevar': llevarDeAparato, '/aparatos/suelto': yaSuelto }[ruta];
        if (hace) return json(await hace(env, persona, await leerJson(req, 131072)), 200, cors);
    }
    if (metodo === 'GET' && ruta === '/plantillas') return json(q.has('id') ? await unaPlantilla(env, q.get('id')) : await listarPlantillas(env, persona), 200, cors);
    if (metodo === 'POST' && ruta === '/subir') return json(await subir(req, env, persona), 200, cors);
    if (metodo === 'POST' && ruta === '/blob') return json(await subirImagen(req, env), 200, cors);
    throw new Fallo(404, 'ruta', 'Esa dirección no existe.');
}

export default {
    /* El reloj (Settings → Triggers → Cron Triggers): saca lo programado cuya hora ha llegado */
    async scheduled(suceso, env) { if (env.ALMACEN && !faltaConfiguracion(env).length) await sonar(env); },
    async fetch(req, env) {
        const url = new URL(req.url);
        if (req.method === 'GET' && url.pathname === '/') {
            const falta = faltaConfiguracion(env);
            return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Servidor del editor</title><p style="font:16px sans-serif;margin:2em">'
                + (falta.length ? 'Servidor del editor: falta configurar ' + falta.join(', ') + '.' : 'Servidor del editor: funciona.') + '</p>',
            { status: falta.length ? 500 : 200, headers: Object.assign({ 'Content-Type': 'text/html; charset=utf-8' }, CABECERAS) });
        }
        const prueba = /^\/prueba(\d{1,3})(\/.*)?$/i.exec(url.pathname);
        if (prueba) {
            try { return await servirPrueba(req, env, url, prueba); } catch (e) { return hoja(e instanceof Fallo ? e.estado : 500, 'La página de prueba ha fallado', '<p>' + escapar(e instanceof Fallo ? e.message : 'Prueba otra vez en un minuto.') + '</p>'); }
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
