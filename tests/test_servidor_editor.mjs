/* Pruebas del servidor del editor web (servidor/editor-worker.mjs) contra un GitHub de mentira.
   Se ejecutan con:  node --test tests/test_servidor_editor.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import servidor from '../servidor/editor-worker.mjs';
const { crearGitHub } = createRequire(import.meta.url)('./falso_github.js');

const ORIGEN = 'https://web.test', CLAVE = 'una clave bien larga', VERSION = 'self.SUPC1_VERSION = "v1.1";\n';
const HTML = '<!doctype html><p>un supuesto de prueba</p>';
let repo = 0;
function montar(extra) {
    const gh = crearGitHub({ repo: 'persona/web' + (++repo), principal: 'ramas/publicada', archivos: { 'supuestos/supuesto_1.html': HTML, 'config/version.js': VERSION, 'index.html': 'portada', 'secreto.txt': 'x' } });
    globalThis.fetch = gh.fetch;
    const env = Object.assign({ EDITOR_CLAVE: CLAVE, FIRMA: 'f'.repeat(40), GITHUB_TOKEN: gh.o.token, REPO: gh.o.repo, ORIGENES: ORIGEN + ', https://otra.test/' }, extra);
    const ip = '10.0.0.' + repo;
    let sesion = '';
    const pedir = async (metodo, ruta, cuerpo, op) => {
        op = op || {};
        const cab = Object.assign({ Origin: ORIGEN, 'CF-Connecting-IP': ip }, sesion ? { Authorization: 'Bearer ' + sesion } : {}, op.cab);
        const r = await servidor.fetch(new Request('https://editor.test' + ruta, { method: metodo, headers: cab, body: cuerpo && JSON.stringify(cuerpo) }), env);
        const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; }
        return { estado: r.status, j, r };
    };
    const entrar = async (clave, op) => { const r = await pedir('POST', '/entrar', { clave: clave === undefined ? CLAVE : clave }, op); if (r.j.sesion) sesion = r.j.sesion; return r; };
    return { gh, env, pedir, entrar, poner: s => { sesion = s; }, sesion: () => sesion };
}
const PRINCIPAL = 'ramas/publicada', DIA = 'editor-2026-12-21';
const cabeza = (s, rama) => s.gh.refs.get(rama || PRINCIPAL);

test('sin contraseña no se ve ni se toca nada', async () => {
    const s = montar();
    for (const [m, r] of [['GET', '/estado'], ['GET', '/arbol?ref=' + PRINCIPAL], ['GET', '/blob?sha=' + 'a'.repeat(40)], ['POST', '/subir'], ['POST', '/blob'], ['GET', '/historial'], ['GET', '/contenido']]) {
        const x = await s.pedir(m, r, m === 'POST' ? {} : undefined); assert.equal(x.estado, 401, r); assert.equal(x.j.error, 'sesion');
    }
    assert.equal(s.gh.peticiones.length, 0);
});

test('la contraseña abre una sesión que caduca y que no se puede falsificar', async () => {
    const s = montar();
    assert.equal((await s.entrar('otra')).estado, 401);
    const e = await s.entrar(); assert.equal(e.estado, 200);
    assert.ok(Math.abs(e.j.caduca - Date.now() / 1000 - 12 * 3600) < 5);
    assert.equal((await s.pedir('GET', '/estado')).estado, 200);
    const buena = s.sesion(), [cuerpo, firma] = buena.split('.');
    const larga = Buffer.from(JSON.stringify({ e: 9999999999, n: 'x' })).toString('base64url');
    for (const mala of [larga + '.' + firma, cuerpo + '.' + 'A'.repeat(43), cuerpo, 'x']) { s.poner(mala); assert.equal((await s.pedir('GET', '/estado')).estado, 401); }
    s.poner(buena);
    const ahora = Date.now; Date.now = () => ahora() + 13 * 3600 * 1000;
    try { assert.equal((await s.pedir('GET', '/estado')).estado, 401); } finally { Date.now = ahora; }
    assert.ok((await s.pedir('POST', '/entrar', { clave: CLAVE, recordar: true })).j.caduca > Date.now() / 1000 + 29 * 86400);
});

test('al cambiar la contraseña las sesiones abiertas dejan de valer', async () => {
    const s = montar(); await s.entrar(); s.env.EDITOR_CLAVE = 'otra contraseña larga';
    assert.equal((await s.pedir('GET', '/estado')).estado, 401);
});

test('cinco fallos seguidos bloquean esa dirección, aunque luego se acierte', async () => {
    const kv = new Map(), s = montar({ INTENTOS: { get: async k => kv.has(k) ? JSON.parse(kv.get(k)) : null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); } } });
    for (let i = 4; i >= 0; i--) assert.equal((await s.entrar('mal ' + i)).j.quedan, i);
    const x = await s.entrar(); assert.equal(x.estado, 429); assert.equal(x.j.minutos, 15); assert.equal(kv.size, 1);
    assert.equal((await s.entrar(CLAVE, { cab: { 'CF-Connecting-IP': '10.9.9.9' } })).estado, 200);
    const ahora = Date.now; Date.now = () => ahora() + 16 * 60000;
    try { assert.equal((await s.entrar()).estado, 200); } finally { Date.now = ahora; }
});

test('solo atiende a la web del editor y nunca enseña los secretos', async () => {
    const s = montar();
    const f = await s.pedir('GET', '/estado', undefined, { cab: { Origin: 'https://mala.test' } });
    assert.equal(f.estado, 403); assert.equal(f.r.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal((await s.pedir('OPTIONS', '/subir')).estado, 204);
    assert.equal((await s.pedir('OPTIONS', '/subir', undefined, { cab: { Origin: 'https://otra.test' } })).estado, 204);
    const p = await s.pedir('GET', '/'); assert.equal(p.estado, 200); assert.match(p.j, /funciona/);
    s.env.FIRMA = 'corta'; s.env.EDITOR_CLAVE = 'corta';
    const q = await s.pedir('GET', '/'); assert.equal(q.estado, 500); assert.match(q.j, /EDITOR_CLAVE.*FIRMA/); assert.doesNotMatch(q.j, /corta/);
    assert.equal((await s.entrar('corta')).j.error, 'configuracion');
});

test('lee el estado, la lista de archivos, uno suelto y su historial', async () => {
    const s = montar(); await s.entrar(); s.gh.cambiar(PRINCIPAL, { 'supuestos/supuesto_1.html': HTML + '2' }, 'Segundo\n\ndetalle'); s.gh.cambiar(DIA, { 'config/version.js': VERSION + ' ' }); s.gh.refs.set('editor-otra', cabeza(s));
    const e = (await s.pedir('GET', '/estado')).j;
    assert.deepEqual([e.principal, e.commit, e.ramas], [PRINCIPAL, cabeza(s), [{ nombre: DIA, commit: cabeza(s, DIA) }]]);
    const a = (await s.pedir('GET', '/arbol?ref=' + PRINCIPAL)).j;
    assert.deepEqual(Object.keys(a.archivos).sort(), ['config/version.js', 'supuestos/supuesto_1.html']);
    assert.equal((await s.pedir('GET', '/blob?sha=' + a.archivos['supuestos/supuesto_1.html'][0])).j, HTML + '2');
    const h = (await s.pedir('GET', '/historial?ruta=supuestos/supuesto_1.html&ref=' + PRINCIPAL)).j;
    assert.deepEqual(h.map(c => c.mensaje), ['Segundo', 'Inicio']);
    assert.equal((await s.pedir('GET', '/contenido?ruta=supuestos/supuesto_1.html&commit=' + h[1].commit)).j, HTML);
    for (const mala of ['/arbol?ref=otra', '/historial?ruta=secreto.txt&ref=' + PRINCIPAL, '/contenido?ruta=secreto.txt&commit=' + h[1].commit, '/contenido?ruta=supuestos/supuesto_1.html&commit=HEAD', '/blob?sha=x']) assert.equal((await s.pedir('GET', mala)).estado, 400, mala);
});

test('sube a la rama del día (nueva y ya creada) y a la publicada', async () => {
    const s = montar(); await s.entrar(); const antes = cabeza(s);
    let r = await s.pedir('POST', '/subir', { rama: DIA, padre: antes, mensaje: 'Uno', cambios: [{ ruta: 'supuestos/supuesto_1.html', texto: HTML + 'ñ' }] });
    assert.equal(r.estado, 200); assert.match(r.j.enlace, /compare\/ramas\/publicada\.\.\.editor-2026-12-21/);
    assert.equal(cabeza(s), antes); assert.equal(s.gh.leer(DIA, 'supuestos/supuesto_1.html').toString(), HTML + 'ñ');
    const img = await s.pedir('POST', '/blob', { content: Buffer.from('foto').toString('base64'), encoding: 'base64' });
    r = await s.pedir('POST', '/subir', { rama: DIA, padre: r.j.commit, mensaje: 'Dos', cambios: [{ ruta: 'supuestos/img/supuesto_1/foto-1.png', sha: img.j.sha }, { ruta: 'supuestos/supuesto_1.html', borrar: true }] });
    assert.equal(r.estado, 200); assert.equal(s.gh.leer(DIA, 'supuestos/img/supuesto_1/foto-1.png').toString(), 'foto'); assert.equal(s.gh.leer(DIA, 'supuestos/supuesto_1.html'), undefined);
    r = await s.pedir('POST', '/subir', { rama: PRINCIPAL, padre: antes, mensaje: 'Tres', cambios: [{ ruta: 'config/version.js', texto: VERSION.replace('1.1', '1.2') }] });
    assert.equal(r.j.commit, cabeza(s)); assert.match(r.j.enlace, /commits/);
    assert.equal(s.gh.leer(PRINCIPAL, 'index.html').toString(), 'portada');
    r = await s.pedir('POST', '/subir', { rama: PRINCIPAL, padre: cabeza(s), mensaje: 'Nada', cambios: [{ ruta: 'config/version.js', texto: VERSION.replace('1.1', '1.2') }] });
    assert.equal(r.j.sinCambios, true);
});

test('si la rama ha avanzado mientras tanto no se pisa nada', async () => {
    const s = montar(); await s.entrar(); const antes = cabeza(s); s.gh.cambiar(PRINCIPAL, { 'supuestos/supuesto_1.html': HTML + ' de otra persona' });
    const cambios = [{ ruta: 'supuestos/supuesto_1.html', texto: HTML + ' mio' }];
    for (const rama of [PRINCIPAL, DIA]) {
        const r = await s.pedir('POST', '/subir', { rama, padre: antes, mensaje: 'x', cambios }); assert.equal(r.estado, 409); assert.equal(r.j.commit, cabeza(s));
    }
    /* …y si avanza justo entre la comprobación y el guardado, GitHub lo rechaza */
    let una = true; s.gh.fallo = (m, p) => { if (una && m === 'POST' && p.endsWith('/git/commits')) { una = false; s.gh.cambiar(PRINCIPAL, { 'config/version.js': VERSION + '//' }); } return null; };
    assert.equal((await s.pedir('POST', '/subir', { rama: PRINCIPAL, padre: cabeza(s), mensaje: 'x', cambios })).estado, 409);
    assert.match(s.gh.leer(PRINCIPAL, 'supuestos/supuesto_1.html').toString(), /otra persona/);
});

test('no deja salir de los archivos y ramas del editor', async () => {
    const s = montar(); await s.entrar(); const padre = cabeza(s), texto = HTML;
    for (const ruta of ['index.html', 'js/app-menu.js', '.github/workflows/pruebas.yml', 'supuestos/../index.html', 'supuestos/x/y.html', 'supuestos/img/a/b.svg', 'supuestos/img/a/../b.png', 'config/sync-config.js', 'datos/otra.js', 'Py/puente_web.py', '', null]) {
        assert.equal((await s.pedir('POST', '/subir', { rama: DIA, padre, mensaje: 'x', cambios: [{ ruta, texto }] })).j.error, 'ruta', String(ruta));
    }
    const c = [{ ruta: 'supuestos/a.html', texto }];
    for (const rama of ['main', 'editor-x', 'refs/heads/' + DIA, null]) assert.equal((await s.pedir('POST', '/subir', { rama, padre, mensaje: 'x', cambios: c })).j.error, 'rama');
    assert.equal((await s.pedir('POST', '/subir', { rama: DIA, padre, mensaje: ' ', cambios: c })).j.error, 'mensaje');
    assert.equal((await s.pedir('POST', '/subir', { rama: DIA, padre, mensaje: 'x', cambios: [{ ruta: 'supuestos/a.html', texto: '' }] })).j.error, 'vacio');
    assert.equal((await s.pedir('POST', '/subir', { rama: DIA, padre, mensaje: 'x', cambios: c.concat(c) })).j.error, 'ruta');
    assert.equal(s.gh.refs.size, 1);
});

test('explica los fallos de GitHub', async () => {
    const s = montar(); await s.entrar();
    const probar = async (estado, cab) => { s.gh.fallo = () => new Response('{}', { status: estado, headers: cab }); return (await s.pedir('GET', '/arbol?ref=' + DIA)).j; };
    assert.equal((await probar(401)).error, 'github_permiso'); assert.equal((await probar(403)).error, 'github_permiso');
    assert.equal((await probar(403, { 'x-ratelimit-remaining': '0' })).error, 'github_limite'); assert.equal((await probar(500)).error, 'github');
    const m = await probar(401); assert.doesNotMatch(JSON.stringify(m), /permiso-de-prueba/);
});
