/* Pruebas del servidor del editor web (servidor/editor-worker.mjs) contra un GitHub de mentira.
   Se ejecutan con:  node --test tests/test_servidor_editor.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import servidor, { juntarMenu } from '../servidor/editor-worker.mjs';
const requerir = createRequire(import.meta.url), { crearGitHub, crearAlmacen } = requerir('./falso_github.js'), { crearGoogle } = requerir('./falso_google.js'), { crearBoe } = requerir('./falso_boe.js');

const ORIGEN = 'https://web.test', JEFA = 'jefa@correo.test', CLAVE = 'una clave bien larga', VERSION = 'self.SUPC1_VERSION = "v1.1";\n';
const HTML = '<!doctype html><p>un supuesto de prueba</p>';
let repo = 0;
function montar(extra) {
    const gh = crearGitHub({ repo: 'persona/web' + (++repo), principal: 'ramas/publicada', archivos: { 'supuestos/supuesto_1.html': HTML, 'config/version.js': VERSION, 'index.html': 'portada', 'secreto.txt': 'x' } });
    const google = crearGoogle(), suyo = google.acceso(JEFA);          // la maestra está en Google con su cuenta, salvo que la prueba diga otra cosa
    globalThis.fetch = (u, op) => google.es(u.url || u) ? google.fetch(u, op) : gh.fetch(u, op);
    const env = Object.assign({ EDITOR_CORREO: 'Jefa@correo.test', EDITOR_CLAVE: CLAVE, FIRMA: 'f'.repeat(40), GITHUB_TOKEN: gh.o.token, REPO: gh.o.repo, ORIGENES: ORIGEN + ', https://otra.test/' }, extra);
    const ip = '10.0.0.' + repo;
    let sesion = '';
    const pedir = async (metodo, ruta, cuerpo, op) => {
        op = op || {};
        const cab = Object.assign({ Origin: ORIGEN, 'CF-Connecting-IP': ip }, sesion ? { Authorization: 'Bearer ' + sesion } : {}, op.cab);
        const r = await servidor.fetch(new Request('https://editor.test' + ruta, { method: metodo, headers: cab, body: cuerpo && JSON.stringify(cuerpo) }), env);
        const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; }
        return { estado: r.status, j, r };
    };
    const entrar = async (clave, op) => { const r = await pedir('POST', '/entrar', { correo: JEFA, clave: clave === undefined ? CLAVE : clave, google: suyo }, op); if (r.j.sesion) sesion = r.j.sesion; return r; };
    return { gh, google, suyo, env, pedir, entrar, poner: s => { sesion = s; }, sesion: () => sesion };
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
    assert.ok((await s.pedir('POST', '/entrar', { correo: JEFA, clave: CLAVE, google: s.suyo, recordar: true })).j.caduca > Date.now() / 1000 + 29 * 86400);
});

test('al cambiar la contraseña las sesiones abiertas dejan de valer', async () => {
    const s = montar(); await s.entrar(); s.env.EDITOR_CLAVE = 'otra contraseña larga';
    assert.equal((await s.pedir('GET', '/estado')).estado, 401);
});

test('cinco fallos seguidos bloquean esa dirección, aunque luego se acierte', async () => {
    const s = montar({ ALMACEN: crearAlmacen() });
    for (let i = 4; i >= 0; i--) assert.equal((await s.entrar('mal ' + i)).j.quedan, i);
    const x = await s.entrar(); assert.equal(x.estado, 429); assert.equal(x.j.minutos, 15); assert.equal(s.env.ALMACEN.m.size, 1);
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

test('qué ha tocado cada uno: quién firma cada cambio y qué archivos toca', async () => {
    const s = await conAna(), otra = 'datos/impugnaciones-datos.js', nuevo = 'supuestos/supuesto_9.html'; assert.deepEqual((await s.pedir('GET', '/estado')).j.sabe, ['respuestas', 'actividad', 'temas', 'aparatos']);
    assert.equal((await s.pedir('POST', '/cuentas/cambiar', { correo: 'ana@correo.test', directo: true })).estado, 200); await s.comoAna();
    const r = await s.pedir('POST', '/subir', { rama: PRINCIPAL, padre: cabeza(s), mensaje: 'Contesto', cambios: [{ ruta: otra, texto: 'self.SUPC1_RESPUESTAS = {\n};\n' }, { ruta: nuevo, texto: HTML }, { ruta: 'supuestos/supuesto_1.html', borrar: true }] }); assert.equal(r.estado, 200, JSON.stringify(r.j)); s.poner(s.maestra);
    for (const ruta of ['supuestos', 'datos']) { const h = (await s.pedir('GET', '/historial?ruta=' + ruta + '&ref=' + PRINCIPAL)).j[0]; assert.deepEqual([h.commit, h.mensaje, h.editor, h.padre === s.gh.commits.get(h.commit).padres[0]], [r.j.commit, 'Contesto', 'Ana Pérez', true]); }
    s.gh.cambiar(PRINCIPAL, { 'secreto.txt': 'y', [nuevo]: HTML + '2' }); assert.equal((await s.pedir('GET', '/historial?ruta=supuestos&ref=' + PRINCIPAL)).j[0].editor, null);
    assert.deepEqual((await s.pedir('GET', '/cambio?commit=' + r.j.commit)).j.archivos.sort((a, b) => a.ruta < b.ruta ? -1 : 1), [{ ruta: otra, tipo: 'nuevo' }, { ruta: 'supuestos/supuesto_1.html', tipo: 'borrado' }, { ruta: nuevo, tipo: 'nuevo' }]);
    assert.deepEqual((await s.pedir('GET', '/cambio?commit=' + cabeza(s))).j.archivos, [{ ruta: nuevo, tipo: 'modificado' }]); assert.equal((await s.pedir('GET', '/cambio?commit=HEAD')).estado, 400); s.poner(''); assert.equal((await s.pedir('GET', '/cambio?commit=' + cabeza(s))).estado, 401);
});

test('seguir en otro aparato: cada uno deja lo suyo, y lo que se lleva otro se apunta para cuando vuelva', async () => {
    const s = await conAna(), PC = 'ordenador001', MOVIL = 'movil00000001', A = 'supuestos/supuesto_1.html', B = 'datos/normas-datos.js', claves = () => [...s.env.ALMACEN.m.keys()].filter(k => /^[mwl]:/.test(k)).sort();
    const mandar = async (equipo, t) => { const r = await servidor.fetch(new Request('https://editor.test/aparatos/archivo?equipo=' + equipo, { method: 'POST', headers: { Origin: ORIGEN, Authorization: 'Bearer ' + s.sesion(), 'CF-Connecting-IP': '10.7.7.7' }, body: Buffer.from(t) }), s.env); return (await r.json()).sha; };
    const dejar = (equipo, archivos, recien) => s.pedir('POST', '/aparatos', { equipo, nombre: 'el ' + equipo, archivos, recien }), ver = async equipo => (await s.pedir('GET', '/aparatos?equipo=' + equipo)).j, base = 'b'.repeat(40);
    const a1 = await mandar(PC, 'uno'), b1 = await mandar(PC, 'normas'); assert.deepEqual((await dejar(PC, { [A]: { sha: a1, base }, [B]: { sha: b1, base }, 'supuestos/nuevo.html': { sha: 'c'.repeat(40), base: null } }, [a1, b1])).j, { faltan: ['c'.repeat(40)], llevado: {} });
    assert.deepEqual((await dejar(PC, { [A]: { sha: a1, base }, [B]: { sha: b1, base } })).j.faltan, []); assert.deepEqual((await ver(PC)).aparatos, []);
    const [x] = (await ver(MOVIL)).aparatos; assert.deepEqual([x.equipo, x.nombre, x.archivos[A]], [PC, 'el ' + PC, { sha: a1, base }]); assert.equal((await s.pedir('GET', '/aparatos/archivo?equipo=' + PC + '&sha=' + a1)).j, 'uno');
    /* el móvil se lleva uno: el ordenador se entera, y si aún no lo sabe no lo vuelve a apuntar */
    assert.deepEqual((await s.pedir('POST', '/aparatos/llevar', { de: PC, nombre: 'el móvil', archivos: { [A]: a1, [B]: 'd'.repeat(40) } })).j, { quedan: 1 }); assert.ok(!claves().some(k => k.endsWith(a1))); assert.deepEqual(Object.keys((await ver(MOVIL)).aparatos[0].archivos), [B]);
    assert.deepEqual((await ver(PC)).llevado, { [A]: { sha: a1, nombre: 'el móvil' } }); assert.deepEqual((await dejar(PC, { [A]: { sha: a1, base }, [B]: { sha: b1, base } })).j.llevado[A].sha, a1); assert.deepEqual(Object.keys((await ver(MOVIL)).aparatos[0].archivos), [B]);
    await s.pedir('POST', '/aparatos/suelto', { equipo: PC }); assert.deepEqual((await ver(PC)).llevado, {}); await dejar(PC, {}); assert.deepEqual(claves(), []);
    /* nada raro, y cada cuenta lo suyo */
    assert.equal((await dejar(PC, { 'index.html': { sha: a1, base } })).j.error, 'ruta'); assert.equal((await dejar(PC, { 'config/version.js': { sha: a1, base } })).j.error, 'ruta'); assert.equal((await dejar(PC, { [A]: { sha: 'x', base } })).j.error, 'huella'); assert.equal((await dejar('../x', {})).j.error, 'aparato');
    await mandar(PC, 'uno'); await dejar(PC, { [A]: { sha: a1, base } }); await s.comoAna(); assert.deepEqual((await ver(MOVIL)).aparatos, []); assert.equal((await s.pedir('GET', '/aparatos/archivo?equipo=' + PC + '&sha=' + a1)).estado, 404);
    /* al quitar la cuenta se va lo suyo, y no caben infinitos aparatos */
    await mandar(MOVIL, 'de ana'); await dejar(MOVIL, { [A]: { sha: await mandar(MOVIL, 'de ana'), base } }); assert.equal(claves().length, 4); s.poner(s.maestra); await s.pedir('POST', '/cuentas/borrar', { correo: 'ana@correo.test' }); assert.equal(claves().length, 2);
    for (let i = 0; i < 9; i++) await dejar('aparato0000' + i, { [A]: { sha: null, base } }); assert.equal((await ver(MOVIL)).aparatos.length, 8);
    s.poner(''); assert.equal((await s.pedir('GET', '/aparatos?equipo=' + PC)).estado, 401);
});

test('lo que lee Cloudflare para publicarlo solo: no quita nada de lo puesto a mano', () => {
    const c = JSON.parse(readFileSync(new URL('../servidor/wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\*[\s\S]*?\*\/\s*$/gm, ''));
    assert.deepEqual([c.name, c.main, c.keep_vars, c.kv_namespaces, c.triggers.crons], ['supuestosc1-editor', 'editor-worker.mjs', true, [{ binding: 'ALMACEN' }], ['*/10 * * * *']]);
    assert.ok(!c.vars && !c.routes && !c.route); assert.ok(existsSync(new URL('../servidor/' + c.main, import.meta.url)));
});

test('explica los fallos de GitHub', async () => {
    const s = montar(); await s.entrar();
    const probar = async (estado, cab) => { s.gh.fallo = () => new Response('{}', { status: estado, headers: cab }); return (await s.pedir('GET', '/arbol?ref=' + DIA)).j; };
    assert.equal((await probar(401)).error, 'github_permiso'); assert.equal((await probar(403)).error, 'github_permiso');
    assert.equal((await probar(403, { 'x-ratelimit-remaining': '0' })).error, 'github_limite'); assert.equal((await probar(500)).error, 'github');
    const m = await probar(401); assert.doesNotMatch(JSON.stringify(m), /permiso-de-prueba/);
});

/* ───────── cuentas de otros editores ───────── */
const ANA = { correo: ' Ana@Correo.test ', nombre: 'Ana Pérez', clave: 'la clave de ana' }, SUYA = 'editor-anaperez-2026-12-21';
async function conAna(extra) {
    const s = montar(Object.assign({ ALMACEN: crearAlmacen() }, extra)); s.correo = JEFA;
    const maestra = (await s.pedir('POST', '/entrar', { correo: 'JEFA@correo.test', clave: CLAVE, google: s.suyo })).j; s.poner(maestra.sesion); s.maestra = maestra.sesion;
    const c = await s.pedir('POST', '/cuentas', ANA); assert.equal(c.estado, 200, JSON.stringify(c.j)); s.ana = c.j;
    s.comoAna = async clave => { const r = await s.pedir('POST', '/entrar', { correo: 'ana@correo.test', clave: clave || ANA.clave }); if (r.j.sesion) s.poner(r.j.sesion); return r; };
    return s;
}

test('la cuenta maestra da de alta a otra persona, que entra con su correo', async () => {
    const s = await conAna();
    assert.deepEqual([s.ana.correo, s.ana.nombre, s.ana.alias, s.ana.directo, s.ana.activa], ['ana@correo.test', 'Ana Pérez', 'anaperez', false, true]);
    assert.doesNotMatch(JSON.stringify([...s.env.ALMACEN.m]), /la clave de ana/);
    const e = await s.comoAna(); assert.deepEqual(e.j.quien, { maestra: false, correo: 'ana@correo.test', nombre: 'Ana Pérez', alias: 'anaperez', propone: false, directo: false, google: false });
    assert.equal((await s.pedir('GET', '/estado')).j.quien.alias, 'anaperez');
    s.poner(s.maestra); const l = (await s.pedir('GET', '/cuentas')).j; assert.equal(l.length, 1); assert.ok(l[0].ultimo > Date.now() - 5000); assert.equal(l[0].clave, undefined);
});

test('quien no es la maestra no toca las cuentas, y sin sesión tampoco', async () => {
    const s = await conAna(); await s.comoAna();
    for (const [m, r] of [['GET', '/cuentas'], ['POST', '/cuentas'], ['POST', '/cuentas/cambiar'], ['POST', '/cuentas/borrar']]) assert.equal((await s.pedir(m, r, m === 'POST' ? { correo: 'ana@correo.test', directo: true } : undefined)).j.error, 'permiso', r);
    s.poner(''); assert.equal((await s.pedir('GET', '/cuentas')).estado, 401);
    assert.equal((await s.pedir('POST', '/cuentas', ANA)).estado, 401);
});

test('correos y contraseñas mal puestos dan el mismo aviso y se cuentan', async () => {
    const s = await conAna(); s.poner('');
    const a = await s.pedir('POST', '/entrar', { correo: 'ana@correo.test', clave: 'no' }), b = await s.pedir('POST', '/entrar', { correo: 'nadie@correo.test', clave: 'no' }), c = await s.pedir('POST', '/entrar', { correo: '', clave: CLAVE }), d = await s.pedir('POST', '/entrar', { correo: 'ana@correo.test', clave: CLAVE });
    for (const x of [a, b, c, d]) { assert.equal(x.estado, 401); assert.equal(x.j.mensaje, a.j.mensaje); } assert.equal(d.j.quedan, 1);
    /* desde muchos sitios a la vez contra la misma cuenta */
    await s.env.ALMACEN.put('f:cuenta ana@correo.test', JSON.stringify({ n: 20, t: Date.now() + 60000 }));
    assert.equal((await s.pedir('POST', '/entrar', { correo: 'ana@correo.test', clave: ANA.clave }, { cab: { 'CF-Connecting-IP': '10.8.8.8' } })).estado, 429);
    assert.equal((await s.pedir('POST', '/entrar', { correo: 'jefa@correo.test', clave: CLAVE, google: s.suyo }, { cab: { 'CF-Connecting-IP': '10.8.8.8' } })).estado, 200);
});

test('datos de alta que no valen', async () => {
    const s = await conAna(), alta = x => s.pedir('POST', '/cuentas', Object.assign({ correo: 'b@b.es', nombre: 'Be', clave: 'una clave buena' }, x));
    assert.equal((await alta({ correo: 'ANA@correo.test' })).j.error, 'ya_existe'); assert.equal((await alta({ correo: 'jefa@correo.test' })).j.error, 'ya_existe');
    assert.equal((await alta({ correo: 'sin arroba' })).j.error, 'correo'); assert.equal((await alta({ clave: 'corta' })).j.error, 'clave_corta'); assert.equal((await alta({ nombre: ' ' })).j.error, 'nombre');
    assert.equal((await alta({ nombre: 'Ana Perez' })).j.alias, 'anaperez2');
    const sin = montar(); await sin.entrar(); assert.equal((await sin.pedir('GET', '/cuentas')).j.error, 'sin_almacen');
});

test('cada editor publica en su rama; directo en la web, solo con permiso', async () => {
    const s = await conAna(), padre = cabeza(s), cambios = [{ ruta: 'supuestos/supuesto_1.html', texto: HTML + ' de Ana' }]; s.gh.cambiar(DIA, { 'config/version.js': VERSION + ' ' });
    s.gh.cambiar('editor-anaperez2-2026-12-21', { 'config/version.js': VERSION + '  ' }); await s.comoAna();
    const subir = rama => s.pedir('POST', '/subir', { rama, padre, mensaje: 'Cambio', cambios });
    assert.equal((await subir(PRINCIPAL)).j.error, 'permiso'); assert.equal((await subir(DIA)).j.error, 'rama'); assert.equal((await subir('editor-anaperez2-2026-12-21')).j.error, 'rama');
    const r = await subir(SUYA); assert.equal(r.estado, 200, JSON.stringify(r.j)); assert.equal(s.gh.commits.get(cabeza(s, SUYA)).mensaje, 'Cambio\n\nEditor: Ana Pérez');
    assert.deepEqual((await s.pedir('GET', '/estado')).j.ramas.map(x => x.nombre), [SUYA]); assert.equal((await s.pedir('GET', '/arbol?ref=' + DIA)).j.error, 'rama'); assert.equal((await s.pedir('GET', '/arbol?ref=' + PRINCIPAL)).estado, 200);
    const ana = s.sesion(); s.poner(s.maestra); assert.equal((await s.pedir('GET', '/estado')).j.ramas.length, 3); assert.equal((await s.pedir('GET', '/arbol?ref=' + SUYA)).estado, 200);
    assert.equal((await s.pedir('POST', '/cuentas/cambiar', { correo: 'ana@correo.test', directo: true })).j.directo, true);
    s.poner(ana); assert.equal((await subir(PRINCIPAL)).estado, 200);
});

test('desactivar, cambiar la contraseña y borrar cierran sus sesiones', async () => {
    const s = await conAna(), cambiar = async x => { s.poner(s.maestra); return s.pedir('POST', '/cuentas/cambiar', Object.assign({ correo: 'ana@correo.test' }, x)); }, vale = async t => { s.poner(t); return (await s.pedir('GET', '/estado')).estado; };
    await s.comoAna(); let ana = s.sesion(); await cambiar({ activa: false }); assert.equal(await vale(ana), 401); assert.equal((await s.comoAna()).j.error, 'apagada');
    await cambiar({ activa: true }); assert.equal(await vale(ana), 200);
    await cambiar({ clave: 'otra clave para ana' }); assert.equal(await vale(ana), 401); assert.equal((await s.comoAna()).estado, 401); await s.comoAna('otra clave para ana'); ana = s.sesion();
    assert.equal((await s.pedir('POST', '/clave', { actual: 'mal', nueva: 'la elegida por ana' })).estado, 401); assert.equal((await s.pedir('POST', '/clave', { actual: 'otra clave para ana', nueva: 'corta' })).j.error, 'clave_corta');
    const n = await s.pedir('POST', '/clave', { actual: 'otra clave para ana', nueva: 'la elegida por ana' }); assert.equal(n.estado, 200); assert.equal(await vale(ana), 401); assert.equal(await vale(n.j.sesion), 200);
    s.poner(s.maestra); assert.equal((await s.pedir('POST', '/clave', { actual: CLAVE, nueva: 'x'.repeat(20) })).j.error, 'maestra');
    await s.pedir('POST', '/cuentas/borrar', { correo: 'ana@correo.test' }); assert.equal(await vale(n.j.sesion), 401); s.poner(s.maestra); assert.deepEqual((await s.pedir('GET', '/cuentas')).j, []); assert.equal([...s.env.ALMACEN.m.keys()].filter(k => /^[cku]:/.test(k)).length, 0);
});

test('cambiar la contraseña maestra no echa a los demás', async () => {
    const s = await conAna(); await s.comoAna(); s.env.EDITOR_CLAVE = 'otra contraseña larga'; assert.equal((await s.pedir('GET', '/estado')).estado, 200); s.poner(s.maestra); assert.equal((await s.pedir('GET', '/estado')).estado, 401);
});

test('la maestra compara una rama y la pasa a la web, y deja de estar pendiente', async () => {
    const s = await conAna(), mejor = [{ ruta: 'supuestos/supuesto_1.html', texto: HTML + ' de Ana' }]; await s.comoAna(); await s.pedir('POST', '/subir', { rama: SUYA, padre: cabeza(s), mensaje: 'Mejoro el 1', cambios: mejor });
    s.gh.cambiar(PRINCIPAL, { 'config/version.js': VERSION + '//' }); const unir = { rama: PRINCIPAL, padre: cabeza(s), mensaje: 'Paso lo de Ana', unir: SUYA, unirCommit: cabeza(s, SUYA) };
    assert.equal((await s.pedir('POST', '/subir', Object.assign({ cambios: mejor }, unir))).j.error, 'permiso'); s.poner(s.maestra);
    const c = (await s.pedir('GET', '/comparar?rama=' + SUYA)).j; assert.deepEqual([c.delante, c.archivos, c.fuera, c.cambios[0].mensaje], [1, ['supuestos/supuesto_1.html'], [], 'Mejoro el 1\n\nEditor: Ana Pérez']);
    const v = (await s.pedir('GET', '/arbol?commit=' + c.base)).j; assert.equal((await s.pedir('GET', '/blob?sha=' + v.archivos['supuestos/supuesto_1.html'][0])).j, HTML);
    assert.equal((await s.pedir('POST', '/subir', Object.assign({ cambios: mejor }, unir, { unirCommit: 'a'.repeat(40) }))).estado, 409);
    assert.equal((await s.pedir('POST', '/subir', Object.assign({ cambios: mejor }, unir))).estado, 200); assert.equal(s.gh.leer(PRINCIPAL, 'supuestos/supuesto_1.html').toString(), HTML + ' de Ana'); assert.equal(s.gh.leer(PRINCIPAL, 'config/version.js').toString(), VERSION + '//');
    assert.equal((await s.pedir('GET', '/comparar?rama=' + SUYA)).j.delante, 0);
});

test('impugnaciones: baja la hoja que dice la configuración y guarda el estado de cada una', async () => {
    const s = await conAna(); await s.comoAna(); const conf = 'window.X = { sheetId: "HOJA-1_a", hojaImpugnaciones: "Impug naciones" };'; s.gh.hoja = 'ID,Texto\nI-7,Está mal\n';
    assert.equal((await s.pedir('GET', '/impugnaciones')).estado, 404); s.gh.cambiar(PRINCIPAL, { 'config/impugnaciones-config.js': conf });
    const r = await s.pedir('GET', '/impugnaciones?hoja=otra'); assert.deepEqual(r.j, { csv: s.gh.hoja, estados: {} }); assert.ok(s.gh.peticiones.some(p => p === 'GET https://docs.google.com/spreadsheets/d/HOJA-1_a/gviz/tq?tqx=out%3Acsv&sheet=Impug+naciones'));
    assert.equal((await s.pedir('POST', '/impugnaciones', { claves: ['I-7', 'I-8'], estado: 'aceptada' })).j.estados['I-8'].estado, 'aceptada'); await s.pedir('POST', '/impugnaciones', { claves: ['I-7'], nota: ' Cambiar la B ' });
    const e = (await s.pedir('GET', '/impugnaciones')).j.estados; assert.deepEqual([e['I-7'].estado, e['I-7'].nota, e['I-8'].nota, e['I-7'].quien], ['aceptada', 'Cambiar la B', '', 'Ana Pérez']);
    for (const mala of [{ claves: [], estado: 'aceptada' }, { claves: ['I-7'], estado: 'quizá' }, { claves: ['I-7'], nota: 'ñ'.repeat(400) }, { claves: ['a\nb'], nota: 'x' }]) assert.equal((await s.pedir('POST', '/impugnaciones', mala)).estado, 400);
    s.gh.hoja = '<html>Iniciar sesión'; assert.equal((await s.pedir('GET', '/impugnaciones')).j.error, 'google');
    s.poner(''); assert.equal((await s.pedir('GET', '/impugnaciones')).estado, 401); assert.equal((await s.pedir('POST', '/impugnaciones', { claves: ['I-7'], estado: 'rechazada' })).estado, 401);
    const sin = montar(); await sin.entrar(); sin.gh.cambiar(PRINCIPAL, { 'config/impugnaciones-config.js': conf }); sin.gh.hoja = 'ID\n'; assert.equal((await sin.pedir('GET', '/impugnaciones')).j.estados, null); assert.equal((await sin.pedir('POST', '/impugnaciones', { claves: ['I-7'], nota: 'x' })).j.error, 'sin_almacen');
});

/* ───────── la maestra, además, con su cuenta de Google ───────── */
test('con la contraseña maestra no basta: hace falta la cuenta de Google exacta', async () => {
    const s = montar(), probar = async google => { const r = await s.pedir('POST', '/entrar', { correo: JEFA, clave: CLAVE, google }); return [r.estado, r.j.error, r.j.motivo, !!r.j.sesion]; };
    assert.deepEqual(await probar(undefined), [403, 'google', 'falta', false]); assert.equal(s.google.peticiones.length, 0);
    assert.deepEqual(await probar(s.google.acceso('otra@correo.test')), [403, 'google', 'otra', false]);
    assert.deepEqual(await probar('ya29.inventado-del-todo-1'), [403, 'google', 'no_vale', false]);
    assert.deepEqual(await probar(s.google.acceso(JEFA, 'otra-aplicacion.apps.googleusercontent.com')), [403, 'google', 'no_vale', false]);       // de su cuenta, pero dado a otra web
    for (const raro of [{}, ['x'], 7, 'x', 'a b\nc'.repeat(9), 'a'.repeat(5000)]) assert.deepEqual(await probar(raro), [403, 'google', 'no_vale', false]);
    s.google.caido = true; assert.deepEqual(await probar(s.suyo), [502, 'google_red', undefined, false]); s.google.caido = false;
    assert.deepEqual(await probar(s.suyo), [200, undefined, undefined, true]);
});

test('sin la contraseña, estar en Google no sirve y no se dice nada de la cuenta', async () => {
    const s = montar(), r = await s.pedir('POST', '/entrar', { correo: JEFA, clave: 'no es esta', google: s.suyo });
    assert.equal(r.estado, 401); assert.equal(r.j.error, 'clave'); assert.equal(r.j.motivo, undefined); assert.equal(s.google.peticiones.length, 0);
});

test('quedarse a falta de Google no borra los intentos fallidos', async () => {
    const s = montar({ ALMACEN: crearAlmacen() }), sinGoogle = () => s.pedir('POST', '/entrar', { correo: JEFA, clave: CLAVE });
    await s.entrar('mal'); await s.entrar('mal'); assert.equal((await sinGoogle()).j.error, 'google'); assert.equal((await s.entrar('mal')).j.quedan, 2);
    await s.entrar(); assert.equal((await s.entrar('mal')).j.quedan, 4);
});

test('en Gmail los puntos dan igual; cambiar el correo maestro cierra las sesiones; sin él no funciona', async () => {
    const s = montar({ EDITOR_CORREO: 'la.jefa@gmail.com' }), con = google => s.pedir('POST', '/entrar', { correo: 'la.jefa@gmail.com', clave: CLAVE, google });
    assert.equal((await con(s.google.acceso('lajefa@gmail.com'))).estado, 200); assert.equal((await con(s.google.acceso('lajefa@gmail.com.test'))).j.motivo, 'otra');
    s.poner((await con(s.google.acceso('la.jefa@gmail.com'))).j.sesion); assert.equal((await s.pedir('GET', '/estado')).estado, 200);
    s.env.EDITOR_CORREO = 'otro@gmail.com'; assert.equal((await s.pedir('GET', '/estado')).estado, 401);
    for (const mal of [undefined, '', 'sin arroba']) { s.env.EDITOR_CORREO = mal; const r = await con(s.suyo); assert.equal(r.j.error, 'configuracion'); assert.match(r.j.mensaje, /EDITOR_CORREO/); }
});

test('a los demás editores no se les pide Google, salvo que la maestra lo marque', async () => {
    const s = await conAna(), cambiar = async x => { s.poner(s.maestra); const r = await s.pedir('POST', '/cuentas/cambiar', Object.assign({ correo: 'ana@correo.test' }, x)); s.poner(''); return r.j; };
    const ana = async google => { const r = await s.pedir('POST', '/entrar', { correo: 'ana@correo.test', clave: ANA.clave, google }); return r.j.sesion ? r.j : r.j.motivo || r.j.error; };
    assert.equal(s.ana.google, false); s.poner(''); const antes = await ana(); assert.ok(antes.sesion); assert.equal(s.google.peticiones.length, 2);        // solo las de la maestra
    assert.equal((await cambiar({ google: true })).google, true);
    s.poner(antes.sesion); assert.equal((await s.pedir('GET', '/estado')).estado, 401); s.poner('');                                                       // la sesión abierta sin Google deja de valer
    assert.equal(await ana(), 'falta'); assert.equal(await ana(s.suyo), 'otra');                                                                              // ni con la cuenta de Google de la maestra
    const dentro = await ana(s.google.acceso('ana@correo.test')); s.poner(dentro.sesion); assert.equal((await s.pedir('GET', '/estado')).j.quien.google, true);
    const nueva = await s.pedir('POST', '/clave', { actual: ANA.clave, nueva: 'otra clave de ana' }); assert.equal(nueva.estado, 200); s.poner(nueva.j.sesion); assert.equal((await s.pedir('GET', '/estado')).estado, 200);
    assert.equal((await cambiar({ nombre: 'Ana P.' })).google, true);                                                                                       // cambiar otra cosa no lo quita
    assert.equal((await cambiar({ google: false })).google, false); s.poner((await s.pedir('POST', '/entrar', { correo: 'ana@correo.test', clave: 'otra clave de ana' })).j.sesion); assert.equal((await s.pedir('GET', '/estado')).estado, 200);
    s.poner(s.maestra); assert.equal((await s.pedir('POST', '/cuentas', { correo: 'eva@correo.test', nombre: 'Eva', clave: 'la clave de eva', google: true })).j.google, true); assert.equal((await s.pedir('GET', '/cuentas')).j.find(c => c.nombre === 'Eva').google, true);
});

/* ───────── quien no sube nada a GitHub: manda los cambios a la maestra ───────── */
async function conPropuesta() {
    const s = await conAna(); s.poner(s.maestra); assert.equal((await s.pedir('POST', '/cuentas/cambiar', { correo: 'ana@correo.test', directo: true, propone: true })).j.directo, false);
    s.maestraDice = async (m, r, c) => { const antes = s.sesion(); s.poner(s.maestra); const x = await s.pedir(m, r, c); s.poner(antes); return x; };
    await s.comoAna(); s.archivo = async t => { const r = await servidor.fetch(new Request('https://editor.test/enviar/archivo', { method: 'POST', headers: { Origin: ORIGEN, Authorization: 'Bearer ' + s.sesion(), 'CF-Connecting-IP': '10.7.7.7' }, body: Buffer.from(t) }), s.env); return (await r.json()).sha; };
    s.base = s.gh.huella(HTML); return s;
}
const RUTA = 'supuestos/supuesto_1.html', escribe = p => /^(POST|PATCH|PUT|DELETE)/.test(p);

test('quien propone no puede escribir nada en GitHub, ni aunque llame al servidor a mano', async () => {
    const s = await conPropuesta(), antes = cabeza(s); s.gh.peticiones.length = 0;
    const cambio = { mensaje: 'x', padre: antes, cambios: [{ ruta: RUTA, texto: HTML + ' colado' }] };
    for (const rama of [PRINCIPAL, SUYA, DIA]) { const r = await s.pedir('POST', '/subir', Object.assign({ rama }, cambio)); assert.equal(r.estado, 403, rama); }
    assert.equal((await s.pedir('POST', '/blob', { content: 'aaaa', encoding: 'base64' })).estado, 403);
    const sha = await s.archivo(HTML + ' de Ana'); assert.equal(sha, s.gh.huella(HTML + ' de Ana')); assert.equal((await s.pedir('POST', '/enviar', { mensaje: 'Cambio la 1', cambios: [{ ruta: RUTA, sha, base: s.base }] })).estado, 200);
    assert.deepEqual(s.gh.peticiones.filter(escribe), []); assert.equal(cabeza(s), antes); assert.equal(s.gh.refs.size, 1);
    assert.deepEqual((await s.pedir('GET', '/estado')).j.ramas, []); assert.equal((await s.pedir('GET', '/envios')).estado, 403); assert.equal((await s.pedir('POST', '/envios/cerrar', { correo: 'ana@correo.test' })).estado, 403);
});

test('lo que manda le sale a la maestra, se acumula, se puede retirar y se cierra', async () => {
    const s = await conPropuesta(), manda = async (mensaje, cambios) => (await s.pedir('POST', '/enviar', { mensaje, cambios })).j, FOTO = 'supuestos/img/supuesto_1/a.png';
    assert.deepEqual((await s.maestraDice('GET', '/estado')).j.envios, []);
    const uno = await s.archivo(HTML + ' uno'), dos = await s.archivo(HTML + ' dos'), foto = await s.archivo('una foto de mentira bien larga');
    await manda('Primero', [{ ruta: RUTA, sha: uno, base: s.base }]); const otra = await s.archivo('una foto de mentira bien larga'); assert.equal(otra, foto);
    const e = await manda('Segundo', [{ ruta: RUTA, sha: await s.archivo(HTML + ' dos'), base: s.base }, { ruta: FOTO, sha: foto, base: null }]); assert.deepEqual(e.cambios.map(c => c.mensaje), ['Segundo', 'Primero']);
    assert.deepEqual((await s.pedir('GET', '/estado')).j.envio.archivos[RUTA], { sha: dos, base: s.base, tam: Buffer.byteLength(HTML + ' dos') });
    assert.deepEqual([...s.env.ALMACEN.m.keys()].filter(k => k.startsWith('a:')).sort(), [dos, foto].sort().map(h => 'a:ana@correo.test:' + h));            // lo sustituido se borra
    const m = (await s.maestraDice('GET', '/estado')).j; assert.equal(m.envios.length, 1); assert.equal(m.envios[0].nombre, 'Ana Pérez'); assert.equal(m.envios[0].n, 2);
    const [x] = (await s.maestraDice('GET', '/envios')).j; assert.equal(x.correo, 'ana@correo.test'); assert.equal((await s.maestraDice('GET', '/envios/archivo?' + new URLSearchParams({ correo: x.correo, sha: dos }))).j, HTML + ' dos'); assert.equal((await s.pedir('GET', '/enviar/archivo?sha=' + dos)).j, HTML + ' dos');
    /* si manda más mientras se revisa, no se cierra sin verlo */
    const viejo = x.fecha; const ahora = Date.now; Date.now = () => ahora() + 5000; try { await manda('Tercero', [{ ruta: FOTO, retirar: true }, { ruta: 'supuestos/supuesto_9.html', sha: uno === dos ? dos : await s.archivo(HTML + ' nueve'), base: null }]); } finally { Date.now = ahora; }
    const c = await s.maestraDice('POST', '/envios/cerrar', { correo: x.correo, fecha: viejo }); assert.equal(c.estado, 409); assert.equal(c.j.error, 'ha_cambiado');
    const [y] = (await s.maestraDice('GET', '/envios')).j; assert.deepEqual(Object.keys(y.archivos).sort(), [RUTA, 'supuestos/supuesto_9.html']);
    assert.equal((await s.maestraDice('POST', '/envios/cerrar', { correo: y.correo, fecha: y.fecha })).estado, 200); assert.equal((await s.pedir('GET', '/estado')).j.envio, null); assert.equal([...s.env.ALMACEN.m.keys()].filter(k => /^[ae]:/.test(k)).length, 0);
    /* retirarlo todo es como no haber mandado nada; un borrado también se manda */
    await manda('Borro', [{ ruta: RUTA, sha: null, base: s.base }]); assert.equal((await s.maestraDice('GET', '/envios')).j[0].archivos[RUTA].sha, null); assert.equal(await manda('', [{ ruta: RUTA, retirar: true }]), null); assert.deepEqual((await s.maestraDice('GET', '/envios')).j, []);
});

test('envíos que no valen', async () => {
    const s = await conPropuesta(), sha = await s.archivo(HTML + ' x'), manda = (cambios, mensaje) => s.pedir('POST', '/enviar', { mensaje: mensaje === undefined ? 'm' : mensaje, cambios });
    for (const ruta of ['config/version.js', 'index.html', 'js/app.js', 'supuestos/../index.html', '.github/workflows/x.yml', undefined]) assert.equal((await manda([{ ruta, sha, base: null }])).j.error, 'ruta', String(ruta));
    assert.equal((await manda([{ ruta: RUTA, sha: 'zz', base: null }])).j.error, 'huella'); assert.equal((await manda([{ ruta: RUTA, sha: 'a'.repeat(40), base: null }])).j.error, 'falta_archivo');
    assert.equal((await manda([])).j.error, 'cambios'); assert.equal((await manda([{ ruta: RUTA, sha, base: null }], '')).j.error, 'mensaje'); assert.equal((await s.maestraDice('GET', '/envios')).j.length, 0);
    assert.equal((await s.maestraDice('POST', '/enviar', { mensaje: 'm', cambios: [{ ruta: RUTA, sha, base: null }] })).estado, 403);
    /* al pasarla a «publica en su rama» deja de mandar y puede publicar */
    await s.maestraDice('POST', '/cuentas/cambiar', { correo: 'ana@correo.test', propone: false }); assert.equal((await manda([{ ruta: RUTA, sha, base: null }])).estado, 403);
    assert.equal((await s.pedir('POST', '/subir', { rama: SUYA, mensaje: 'x', padre: cabeza(s), cambios: [{ ruta: RUTA, texto: HTML + ' en su rama' }] })).estado, 200);
});

test('la web pregunta si la cuenta de Google conectada es de un editor, sin abrir sesión', async () => {
    const s = montar({ ALMACEN: crearAlmacen() }); await s.entrar();
    await s.pedir('POST', '/cuentas', { correo: 'ana.perez@gmail.com', nombre: 'Ana', clave: 'contraseña larga' }); s.poner('');
    const de = async acceso => { const r = await s.pedir('POST', '/editor', { google: acceso }); assert.equal(r.estado, 200); assert.deepEqual(Object.keys(r.j), ['editor']); return r.j.editor; };
    assert.equal(await de(s.suyo), true); assert.equal(await de(s.google.acceso('anaperez@gmail.com')), true);      // en Gmail los puntos dan igual
    assert.equal(await de(s.google.acceso('otra@correo.test')), false); assert.equal(await de(s.google.acceso(JEFA, 'otra-aplicacion')), false); assert.equal(await de('x'), false); assert.equal(await de(undefined), false);
    await s.entrar(); await s.pedir('POST', '/cuentas/cambiar', { correo: 'ana.perez@gmail.com', activa: false }); s.poner('');
    assert.equal(await de(s.google.acceso('ana.perez@gmail.com')), false); assert.equal((await s.pedir('GET', '/estado')).estado, 401);
});

test('notas de revisión: las ven todos, cada una por separado y con sus topes', async () => {
    const s = montar({ ALMACEN: crearAlmacen() }); assert.equal((await s.pedir('GET', '/notas?supuesto=supuesto_1')).estado, 401); await s.entrar();
    const poner = b => s.pedir('POST', '/notas', Object.assign({ supuesto: 'supuesto_1' }, b)), a = await poner({ poner: [{ id: 'aaaaaa1', q: '¿Una?', n: 0, nota: 'Mirar el artículo' }, { id: 'bbbbbb2', q: '¿Dos?', n: 1, nota: 'ñ'.repeat(900) }] });
    assert.equal(a.estado, 200); assert.equal(a.j.notas.aaaaaa1.nota, 'Mirar el artículo'); assert.equal(a.j.notas.aaaaaa1.quien, 'Maestra'); assert.ok(Buffer.byteLength(a.j.notas.bbbbbb2.nota) <= 520);
    assert.deepEqual(Object.keys((await poner({ quitar: ['bbbbbb2'] })).j.notas), ['aaaaaa1']); assert.deepEqual(Object.keys((await s.pedir('GET', '/notas?supuesto=supuesto_1')).j.notas), ['aaaaaa1']); assert.deepEqual((await s.pedir('GET', '/notas?supuesto=supuesto_10')).j.notas, {});
    await s.pedir('POST', '/notas', { supuesto: 'supuesto_10', poner: [{ id: 'cccccc3', q: '¿Tres?', n: 0, nota: 'Otra' }] }); const t = (await s.pedir('GET', '/notas')).j.supuestos; assert.deepEqual(Object.keys(t).sort(), ['supuesto_1', 'supuesto_10']); assert.equal(t.supuesto_10.cccccc3.nota, 'Otra');
    for (const mala of [{ supuesto: '../x' }, { poner: [{ id: 'a:b', nota: 'x' }] }, { quitar: ['x'] }, { poner: Array.from({ length: 51 }, (_, i) => ({ id: 'aaaaaaa' + i, nota: 'x' })) }]) assert.equal((await poner(mala)).estado, 400);
});

test('el BOE: solo se le piden normas y artículos, y se da tal cual', async () => {
    const s = montar(), boe = crearBoe(), antes = globalThis.fetch; assert.equal((await s.pedir('GET', '/boe?norma=BOE-A-2015-11724')).estado, 401); await s.entrar();
    globalThis.fetch = (u, op) => new URL(u.url || u).hostname === 'www.boe.es' ? boe.fetch(u, op) : antes(u, op); boe.cambios['BOE-A-2015-11724/305'] = ['20261120', 'Nuevo.'];
    const i = await s.pedir('GET', '/boe?norma=BOE-A-2015-11724'); assert.equal(i.estado, 200); assert.match(i.r.headers.get('content-type'), /xml/); assert.match(i.j, /<id>a305<\/id><titulo>Artículo 305<\/titulo><fecha_actualizacion>20261120/);
    assert.match((await s.pedir('GET', '/boe?norma=BOE-A-2015-11724&bloque=a305')).j, /fecha_vigencia="20261120"/); assert.equal((await s.pedir('GET', '/boe?norma=BOE-A-2015-11724&bloque=a999')).j.error, 'no_esta');
    const n = boe.peticiones.length; for (const q of ['', '?norma=../x', '?norma=BOE-A-2015-11724&bloque=../metadatos', '?norma=BOE-A-2015-11724%2Fx', '?norma=BOE-B-2015-1']) assert.equal((await s.pedir('GET', '/boe' + q)).estado, 400, q); assert.equal(boe.peticiones.length, n);
    boe.caido = true; assert.equal((await s.pedir('GET', '/boe?norma=BOE-A-2015-11724')).j.error, 'boe');
});

test('detalle de los exámenes: solo la pestaña que dice la configuración', async () => {
    const conf = h => 'window.X = { sheetId: "HOJA_1", hojaImpugnaciones: "Impugnaciones"' + h + ' };', s = montar(); await s.entrar(); s.gh.hoja = 'Tiempo,Nombre supuesto,Pregunta 1\nx,y,Correcta: a\n';
    s.gh.cambiar(PRINCIPAL, { 'config/impugnaciones-config.js': conf('') }); assert.equal((await s.pedir('GET', '/detalle')).j.error, 'sin_hoja');
    s.gh.cambiar(PRINCIPAL, { 'config/impugnaciones-config.js': conf(', hojaDetalle: "Detalle"') }); assert.match((await s.pedir('GET', '/detalle')).j.csv, /Pregunta 1/); assert.match(s.gh.peticiones.filter(x => /docs\.google/.test(x)).pop(), /HOJA_1.*sheet=Detalle/);
});

/* ── publicar a una hora ── */
const MENU = 'datos/supuestos-datos.js', fila = (a, titulo) => '  {"seccion": "temas", "archivo": "' + a + '", "titulo": "' + (titulo || a) + '"}';
const menu = (...filas) => '\ufeff// el menú\n  // >>> SUPUESTOS: una línea por supuesto\n  var SUPUESTOS = [\n' + filas.join(',\n') + '\n  ];\n  // <<< SUPUESTOS\n// fin\n';
const suena = s => servidor.scheduled({}, s.env), HORA = 3600000;
async function enUnaHora(fn, cuanto) { const ahora = Date.now, d = cuanto || HORA + 60000; Date.now = () => ahora() + d; try { return await fn(); } finally { Date.now = ahora; } }
async function programar(s, id, archivos, mas) {
    const cambios = [];
    for (const [ruta, texto, base] of archivos) { const sha = texto === null ? null : s.gh.huella(texto); if (sha) assert.equal((await s.pedir('POST', '/programar/archivo?id=' + id + '&sha=' + sha, { content: texto, encoding: 'utf-8' })).estado, 200); cambios.push({ ruta, sha, base: base === undefined ? (s.gh.archivos(PRINCIPAL)[ruta] || null) : base }); }
    return s.pedir('POST', '/programar', Object.assign({ id, cuando: Date.now() + HORA, mensaje: 'Lo del viernes', cambios }, mas));
}
const lasProgramadas = async s => (await s.pedir('GET', '/programadas')).j;
const conMenu = s => { s.gh.cambiar(PRINCIPAL, { [MENU]: menu(fila('supuesto_1'), fila('supuesto_2')) }); return s; };

test('publicar a una hora: no sale antes, sale a su hora con la versión subida y queda apuntado', async () => {
    const s = conMenu(montar({ ALMACEN: crearAlmacen() })); await s.entrar(); const antes = cabeza(s);
    assert.equal((await lasProgramadas(s)).reloj, null);
    assert.equal((await programar(s, 'abcdefghij1', [['supuestos/supuesto_9.html', HTML + 'ñ9'], ['supuestos/supuesto_1.html', null], [MENU, menu(fila('supuesto_9'), fila('supuesto_2'))]])).estado, 200);
    await suena(s); assert.equal(cabeza(s), antes); let l = await lasProgramadas(s); assert.ok(l.reloj); assert.equal(l.programadas[0].estado, 'espera'); assert.equal(l.programadas[0].mia, true); assert.ok(!JSON.stringify(l).includes('correo.test'));
    await enUnaHora(() => suena(s)); assert.equal(s.gh.leer(PRINCIPAL, 'supuestos/supuesto_9.html').toString(), HTML + 'ñ9'); assert.equal(s.gh.leer(PRINCIPAL, 'supuestos/supuesto_1.html'), undefined);
    assert.match(s.gh.leer(PRINCIPAL, 'config/version.js').toString(), /v1\.2"/); assert.equal(s.gh.commits.get(cabeza(s)).mensaje, 'Lo del viernes');
    l = await lasProgramadas(s); assert.equal(l.programadas[0].estado, 'hecha'); assert.equal(l.programadas[0].version, 'v1.2'); assert.equal([...s.env.ALMACEN.m.keys()].filter(k => k.startsWith('b:')).length, 0);
    const c = cabeza(s); await enUnaHora(() => suena(s), 2 * HORA); assert.equal(cabeza(s), c);
    assert.deepEqual((await s.pedir('GET', '/historial?ruta=supuestos&ref=' + PRINCIPAL)).j.map(x => x.mensaje), ['Lo del viernes', 'Inicio']);
});

test('publicar a una hora: si la web ha cambiado en lo mismo no se pisa; el menú se junta', async () => {
    const s = conMenu(montar({ ALMACEN: crearAlmacen() })); await s.entrar();
    await programar(s, 'choca12345', [['supuestos/supuesto_1.html', HTML + 'mío']]); await programar(s, 'junta12345', [['supuestos/supuesto_9.html', HTML + '9'], [MENU, menu(fila('supuesto_1'), fila('supuesto_9'), fila('supuesto_2'))]]);
    s.gh.cambiar(PRINCIPAL, { 'supuestos/supuesto_1.html': HTML + 'de otra', [MENU]: menu(fila('supuesto_1', 'Otro título'), fila('supuesto_2'), fila('supuesto_3')) }); await enUnaHora(() => suena(s));
    const l = (await lasProgramadas(s)).programadas, de = id => l.find(x => x.id === id); assert.equal(de('choca12345').estado, 'fallo'); assert.match(de('choca12345').motivo, /«supuesto_1»/); assert.equal(s.gh.leer(PRINCIPAL, 'supuestos/supuesto_1.html').toString(), HTML + 'de otra');
    assert.equal(de('junta12345').estado, 'hecha'); assert.equal(s.gh.leer(PRINCIPAL, MENU).toString(), menu(fila('supuesto_1', 'Otro título'), fila('supuesto_9'), fila('supuesto_2'), fila('supuesto_3')));
});

test('publicar a una hora: si GitHub no contesta lo intenta otra vez, y a las seis horas lo deja', async () => {
    const s = montar({ ALMACEN: crearAlmacen() }); await s.entrar(); await programar(s, 'reintenta1', [['supuestos/supuesto_1.html', HTML + '2']]); await programar(s, 'reintenta2', [['supuestos/supuesto_2.html', HTML + '3']]);
    s.gh.fallo = () => new Response('{}', { status: 503 }); await enUnaHora(() => suena(s)); assert.deepEqual((await lasProgramadas(s)).programadas.map(x => x.estado), ['espera', 'espera']);
    s.gh.fallo = null; s.env.ALMACEN.m.delete('b:reintenta2:' + s.gh.huella(HTML + '3')); await enUnaHora(() => suena(s)); assert.deepEqual((await lasProgramadas(s)).programadas.map(x => x.estado), ['hecha', 'fallo']);
    await programar(s, 'reintenta3', [['supuestos/supuesto_1.html', HTML + '4']]); s.gh.fallo = () => new Response('{}', { status: 503 }); await enUnaHora(() => suena(s), 8 * HORA); assert.equal((await lasProgramadas(s)).programadas.find(x => x.id === 'reintenta3').estado, 'fallo');
});

test('publicar a una hora: quién puede, cambiar la hora, quitarlo y peticiones que no valen', async () => {
    const s = montar({ ALMACEN: crearAlmacen() }); await s.entrar(); const jefa = s.sesion(), CL = 'contraseña de ana', X = [['supuestos/supuesto_1.html', HTML + 'x']];
    const alta = (correo, mas) => s.pedir('POST', '/cuentas', Object.assign({ correo, nombre: correo.split('@')[0], clave: CL }, mas)), como = async correo => { s.poner(''); const r = await s.pedir('POST', '/entrar', { correo, clave: CL }); s.poner(r.j.sesion); };
    await alta('ana@x.test', { directo: true }); await alta('bea@x.test', {}); await alta('cris@x.test', { propone: true });
    for (const [mas, error] of [[{ cuando: Date.now() - HORA }, 'hora'], [{ cuando: Date.now() + 400 * 24 * HORA }, 'hora'], [{ cuando: 'mañana' }, 'hora'], [{ mensaje: ' ' }, 'mensaje'], [{ cambios: [] }, 'cambios'], [{ cambios: [{ ruta: 'index.html', sha: 'a'.repeat(40), base: null }] }, 'ruta'], [{ cambios: [{ ruta: 'config/version.js', sha: 'a'.repeat(40), base: null }] }, 'ruta'], [{ cambios: [{ ruta: 'supuestos/a.html', sha: 'x', base: null }] }, 'huella']]) assert.equal((await programar(s, 'novale12345', X, mas)).j.error, error);
    for (const c of ['bea@x.test', 'cris@x.test']) { await como(c); assert.equal((await s.pedir('POST', '/programar', { id: 'nopuede1234' })).estado, 403); assert.equal((await s.pedir('GET', '/programadas')).estado, 200); }
    await como('ana@x.test'); assert.equal((await programar(s, 'deana123456', X)).estado, 200); assert.equal((await programar(s, 'deana123456', X)).estado, 400);
    s.poner(jefa); await programar(s, 'delajefa123', [['supuestos/supuesto_5.html', HTML + '5']]); await como('ana@x.test'); assert.equal((await s.pedir('POST', '/programar/quitar', { id: 'delajefa123' })).estado, 403); assert.deepEqual((await lasProgramadas(s)).programadas.map(x => x.mia).sort(), [false, true]);
    assert.equal((await s.pedir('POST', '/programar/hora', { id: 'deana123456', cuando: Date.now() + 5 * HORA })).estado, 200); const c = cabeza(s); s.poner(jefa); assert.equal((await s.pedir('POST', '/programar/quitar', { id: 'delajefa123' })).estado, 200); await enUnaHora(() => suena(s)); assert.equal(cabeza(s), c);
    await s.pedir('POST', '/cuentas/cambiar', { correo: 'ana@x.test', directo: false }); await enUnaHora(() => suena(s), 5 * HORA + 60000); assert.equal(cabeza(s), c); assert.match((await lasProgramadas(s)).programadas[0].motivo, /ya no puede publicar/);
});

test('el menú se junta línea a línea, y no se inventa nada si los dos tocan lo mismo', () => {
    const [a, b, c, d] = ['a1', 'b2', 'c3', 'd4'].map(x => fila(x)), base = menu(a, b, c);
    assert.equal(juntarMenu(base, base, menu(a, c)), menu(a, c)); assert.equal(juntarMenu(base, menu(a, b), menu(c, b, a)), menu(b, a)); assert.equal(juntarMenu(base, menu(b, a, c), menu(a, b, c, d)), menu(b, a, c, d));
    assert.equal(juntarMenu(base, menu(a, fila('b2', 'suyo'), c), menu(a, fila('b2', 'mío'), c)), null); assert.equal(juntarMenu(base, menu(a, c), menu(a, fila('b2', 'mío'), c)), null); assert.equal(juntarMenu(base, 'otra cosa', base), null);
});

test('plantillas propias: las ven todos y cada uno quita las suyas', async () => {
    const s = montar({ ALMACEN: crearAlmacen() }); await s.entrar(); const jefa = s.sesion(), CL = 'contraseña de ana', P = { id: 'plantilla001', que: 'bloque', titulo: 'Teoría de cotización', detalle: '5 preguntas', datos: { bloques: [{ id: 'B1' }] } };
    assert.equal((await s.pedir('POST', '/plantillas', P)).estado, 200); assert.equal((await s.pedir('POST', '/plantillas', P)).estado, 400); for (const mal of [{ titulo: '' }, { que: 'otra' }, { datos: null }, { id: '../x' }]) assert.equal((await s.pedir('POST', '/plantillas', Object.assign({}, P, { id: 'plantilla002' }, mal))).estado, 400);
    await s.pedir('POST', '/cuentas', { correo: 'ana@x.test', nombre: 'Ana', clave: CL, propone: true }); s.poner(''); s.poner((await s.pedir('POST', '/entrar', { correo: 'ana@x.test', clave: CL })).j.sesion);
    const [x] = (await s.pedir('GET', '/plantillas')).j.plantillas; assert.equal(x.titulo, P.titulo); assert.equal(x.mia, false); assert.equal(x.nombre, 'Maestra'); assert.deepEqual((await s.pedir('GET', '/plantillas?id=' + x.id)).j, P.datos);
    assert.equal((await s.pedir('POST', '/plantillas/quitar', { id: x.id })).estado, 403); assert.equal((await s.pedir('POST', '/plantillas', Object.assign({}, P, { id: 'plantilla003' }))).estado, 200);
    s.poner(jefa); assert.equal((await s.pedir('GET', '/plantillas')).j.plantillas.every(y => y.mia), true); assert.equal((await s.pedir('POST', '/plantillas/quitar', { id: 'plantilla003' })).estado, 200); assert.equal((await s.pedir('GET', '/plantillas?id=plantilla003')).estado, 404);
});

/* ───────── direcciones de prueba ───────── */
const MENU_WEB = '\ufeffvar SUPUESTOS = [\n  // >>> SUPUESTOS\n  {"archivo": "supuesto_1", "titulo": "Uno"},\n  {"archivo": "supuesto_8", "titulo": "Ocho", "oculto": true},\n  {"archivo": "supuesto_9", "oculto": true, "titulo": "Nueve"}\n];\n';
async function conPruebas() {
    const s = montar({ ALMACEN: crearAlmacen() }); s.gh.cambiar(PRINCIPAL, { 'index.html': '<!doctype html><html><head></head><body class="x"><p>portada</p></body></html>', 'datos/supuestos-datos.js': MENU_WEB, 'config/sync-config.js': 'window.SUPC1_SYNC = {};', 'editor/index.html': 'editor', 'servidor/editor-worker.mjs': 'x', 'sw.js': 'x', 'calculadora/plazos/index.html': '<body>plazos</body>', 'icons/uno.png': Buffer.from([137, 80, 255, 0]) }); await s.entrar();
    const ver = async (ruta, op) => { op = op || {}; const r = await servidor.fetch(new Request('https://editor.test' + ruta, { method: op.metodo || 'GET', headers: Object.assign({ 'CF-Connecting-IP': op.ip || '10.8.0.1' }, op.cab), body: op.cuerpo, redirect: 'manual' }), s.env); return { estado: r.status, r, t: await r.text() }; };
    const pin = (n, valor, a, op) => ver('/prueba' + n + '/pin', Object.assign({ metodo: 'POST', cab: { 'Content-Type': 'application/x-www-form-urlencoded' }, cuerpo: String(new URLSearchParams({ pin: valor, a: a || '/' })) }, op));
    return Object.assign(s, { ver, pin, poner_: x => s.pedir('POST', '/pruebas', Object.assign({ n: 1, activa: true, nombre: 'Tema <8>', pin: '', rama: '', ocultos: [] }, x)) });
}

test('pruebas: solo las lleva la maestra, y apagadas no enseñan nada', async () => {
    const s = await conPruebas(), l = (await s.pedir('GET', '/pruebas')).j; assert.equal(l.pruebas.length, 5); assert.ok(l.pruebas.every(f => !f.activa)); assert.ok(!l.ramas.includes(PRINCIPAL));
    assert.equal((await s.ver('/prueba1/')).estado, 404); assert.equal((await s.ver('/prueba9/')).estado, 404);
    for (const mala of [{ n: 6 }, { n: '1' }, { pin: '12' }, { pin: 'abcd' }, { ocultos: ['../x'] }, { ocultos: null }, { temas: 'otra' }, { temas: null }, { capa: { id: 'x', archivos: [] } }, { capa: { id: 'abcdefghij12', archivos: [{ ruta: 'index.html', sha: 'a'.repeat(40) }] } }]) assert.equal((await s.poner_(mala)).estado, 400, JSON.stringify(mala));
    assert.equal((await s.poner_({ rama: 'no-existe' })).estado, 404);
    await s.pedir('POST', '/cuentas', { correo: 'eva@correo.test', nombre: 'Eva', clave: 'clave de eva larga', directo: true }); s.poner((await s.pedir('POST', '/entrar', { correo: 'eva@correo.test', clave: 'clave de eva larga' })).j.sesion);
    assert.equal((await s.pedir('GET', '/pruebas')).estado, 403); assert.equal((await s.poner_({})).estado, 403); s.poner(''); assert.equal((await s.pedir('GET', '/pruebas')).estado, 401);
});

test('pruebas: los temas se encienden, se apagan y se reparten solo en esa dirección', async () => {
    const s = await conPruebas(); s.gh.cambiar(PRINCIPAL, { 'datos/temas-datos.js': 'self.SUPC1_TEMAS = {"activo": false, "simulacro": "especifica", "temas": []};' });
    const ver = async () => { const self = {}; new Function('self', (await s.ver('/prueba1/datos/temas-datos.js')).t)(self); return [self.SUPC1_TEMAS.activo, self.SUPC1_TEMAS.simulacro]; };
    await s.poner_({}); assert.deepEqual(await ver(), [false, 'especifica']);
    await s.poner_({ temas: 'todas' }); assert.deepEqual(await ver(), [true, 'todas']); await s.poner_({}); assert.deepEqual(await ver(), [true, 'todas'], 'sin decirlo, se queda como estaba');
    await s.poner_({ temas: 'no' }); assert.deepEqual(await ver(), [false, 'especifica']); assert.equal((await s.poner_({ temas: '' })).j.temas, ''); assert.deepEqual(await ver(), [false, 'especifica']);
});

test('pruebas: la web con los ocultos elegidos, avisando de que es una prueba y sin poder mandar nada fuera', async () => {
    const s = await conPruebas(); await s.poner_({ ocultos: ['supuesto_8'] });
    assert.equal((await s.ver('/Prueba1')).r.headers.get('Location'), '/prueba1/');
    const p = await s.ver('/prueba1/'); assert.equal(p.estado, 200); assert.match(p.t, /<body class="x">\n<div id="barra-prueba"[^>]*>Prueba 1 · Tema &#60;8&#62;/); assert.match(p.t, /portada/);
    const csp = p.r.headers.get('Content-Security-Policy'); assert.match(csp, /form-action 'self'/); assert.match(csp, /connect-src 'self' https:\/\/api\.github\.com;/); assert.match(p.r.headers.get('X-Robots-Tag'), /noindex/);
    const m = (await s.ver('/prueba1/datos/supuestos-datos.js')).t; assert.match(m, /"titulo": "Ocho"\}/); assert.match(m, /"supuesto_9", "oculto": true/);
    await s.poner_({ ocultos: 'todos' }); const todos = await s.ver('/prueba1/datos/supuestos-datos.js'); assert.doesNotMatch(todos.t, /oculto/); assert.match(todos.t, /"archivo": "supuesto_9", "titulo": "Nueve"\}/);
    assert.match((await s.ver('/prueba1/config/sync-config.js')).t, /clientId = ""/);
    assert.equal((await s.ver('/prueba1/datos/supuestos-datos.js', { cab: { 'If-None-Match': todos.r.headers.get('ETag') } })).estado, 304);
    for (const no of ['editor/', 'editor/index.html', 'servidor/editor-worker.mjs', 'sw.js', 'secreto.txt', '..%2fsecreto.txt', '%E0', 'no.html']) assert.equal((await s.ver('/prueba1/' + no)).estado, 404, no);
    assert.equal((await s.ver('/prueba1/calculadora/plazos')).r.headers.get('Location'), '/prueba1/calculadora/plazos/'); assert.match((await s.ver('/prueba1/calculadora/plazos/')).t, /plazos/);
    assert.equal((await s.ver('/prueba1/icons/uno.png')).r.headers.get('Content-Type'), 'image/png'); assert.equal((await s.ver('/prueba1/', { metodo: 'DELETE' })).estado, 405);
    await s.poner_({ activa: false }); assert.equal((await s.ver('/prueba1/')).estado, 404);
});

test('pruebas: con PIN no se ve ni un archivo sin él; al cambiarlo deja de valer el de antes', async () => {
    const s = await conPruebas(); await s.poner_({ pin: '0412' });
    const p = await s.ver('/prueba1/supuestos/supuesto_1.html'); assert.equal(p.estado, 401); assert.match(p.t, /name="a" value="\/supuestos\/supuesto_1\.html"/); assert.doesNotMatch(p.t, /supuesto de prueba/);
    assert.equal((await s.ver('/prueba1/datos/supuestos-datos.js')).t, 'Falta el PIN');
    assert.equal((await s.pin(1, '0000')).estado, 401);
    const e = await s.pin(1, '0412', '/supuestos/supuesto_1.html'); assert.equal(e.estado, 303); assert.equal(e.r.headers.get('Location'), '/prueba1/supuestos/supuesto_1.html');
    const c = e.r.headers.get('Set-Cookie'); assert.match(c, /Path=\/prueba1;.*HttpOnly; Secure; SameSite=Lax/); assert.doesNotMatch(c, /0412/); const cab = { Cookie: 'otra=1; ' + c.split(';')[0] };
    assert.match((await s.ver('/prueba1/supuestos/supuesto_1.html', { cab })).t, /supuesto de prueba/);
    assert.equal((await s.ver('/prueba1/', { cab: { Cookie: 'prueba1=9999999999.' + 'A'.repeat(43) } })).estado, 401);
    await s.poner_({ n: 2, pin: '0412' }); assert.equal((await s.ver('/prueba2/', { cab: { Cookie: cab.Cookie.replace('prueba1', 'prueba2') } })).estado, 401);
    assert.equal((await s.pin(1, '0412', '//mala.test')).r.headers.get('Location'), '/prueba1//mala.test'); assert.equal((await s.pin(1, '0412', 'https://mala.test')).r.headers.get('Location'), '/prueba1/');
    const ahora = Date.now; Date.now = () => ahora() + 8 * 86400000; try { assert.equal((await s.ver('/prueba1/', { cab })).estado, 401); } finally { Date.now = ahora; }
    await s.poner_({ pin: '9999' }); assert.equal((await s.ver('/prueba1/', { cab })).estado, 401);
});

test('pruebas: se apagan solas al caducar, y se pueden volver a encender', async () => {
    const s = await conPruebas(), hora = 3600000, ahora = Date.now, caduca = ahora() + 24 * hora; assert.equal((await s.poner_({ caduca, pin: '0412' })).j.caduca, caduca);
    for (const mala of [ahora() - hora, ahora() + 400 * 24 * hora, 'mañana']) assert.equal((await s.poner_({ caduca: mala })).estado, 400, String(mala));
    const cab = { Cookie: (await s.pin(1, '0412')).r.headers.get('Set-Cookie').split(';')[0] }; assert.equal((await s.ver('/prueba1/', { cab })).estado, 200);
    Date.now = () => ahora() + 25 * hora; try {
        for (const r of ['/prueba1/', '/prueba1/datos/supuestos-datos.js']) { const x = await s.ver(r, { cab }); assert.equal(x.estado, 410); assert.match(x.t, /ha terminado/); }
        await s.entrar(); assert.equal((await s.poner_({ pin: '0412' })).estado, 400); assert.equal((await s.poner_({ activa: false })).estado, 200);
        assert.equal((await s.poner_({ caduca: null })).j.caduca, null); assert.equal((await s.ver('/prueba1/')).estado, 200);
    } finally { Date.now = ahora; }
});

test('pruebas: el PIN no se puede adivinar probando', async () => {
    const s = await conPruebas(); await s.poner_({ n: 3, pin: '0412' });
    for (let i = 0; i < 5; i++) assert.equal((await s.pin(3, '000' + i)).estado, 401);
    const x = await s.pin(3, '0412'); assert.equal(x.estado, 429); assert.match(x.t, /Espera 15 minuto/);
    for (let i = 0; i < 15; i++) assert.equal((await s.pin(3, '000' + i % 10, '/', { ip: '10.8.1.' + i })).estado, 401);
    assert.equal((await s.pin(3, '0412', '/', { ip: '10.8.2.1' })).estado, 429);
});

test('pruebas: otra versión de la web, y cambios sin publicar que solo se ven ahí', async () => {
    const s = await conPruebas(); s.gh.cambiar('funcion/nueva', { 'index.html': '<body>función nueva</body>' }); const antes = s.gh.refs.get(PRINCIPAL);
    assert.ok((await s.pedir('GET', '/pruebas')).j.ramas.includes('funcion/nueva')); await s.poner_({ rama: 'funcion/nueva' }); assert.match((await s.ver('/prueba1/')).t, /función nueva/);
    const nuevo = '<body>sin publicar</body>', sha = s.gh.huella(nuevo), foto = Buffer.from([255, 216, 0]), shaFoto = s.gh.huella(foto), id = 'capadeprueba1';
    await s.pedir('POST', '/programar/archivo?id=' + id + '&sha=' + sha, { content: nuevo, encoding: 'utf-8' }); await s.pedir('POST', '/programar/archivo?id=' + id + '&sha=' + shaFoto, { content: foto.toString('base64'), encoding: 'base64' });
    const f = (await s.poner_({ capa: { id, archivos: [{ ruta: 'supuestos/supuesto_77.html', sha }, { ruta: 'supuestos/img/supuesto_77/a.png', sha: shaFoto }, { ruta: 'supuestos/supuesto_1.html', sha: null }] } })).j; assert.equal(f.capa.archivos.length, 3);
    assert.match((await s.ver('/prueba1/supuestos/supuesto_77.html')).t, /sin publicar/); assert.equal((await s.ver('/prueba1/supuestos/img/supuesto_77/a.png')).estado, 200); assert.equal((await s.ver('/prueba1/supuestos/supuesto_1.html')).estado, 404);
    assert.equal(s.gh.refs.get(PRINCIPAL), antes); assert.ok(![...s.gh.blobs.keys()].includes(sha));                     // en GitHub no hay nada
    await s.poner_({ nombre: 'Otro' }); assert.match((await s.ver('/prueba1/supuestos/supuesto_77.html')).t, /sin publicar/);
    await s.poner_({ capa: null }); assert.equal((await s.ver('/prueba1/supuestos/supuesto_77.html')).estado, 404); assert.ok(![...s.env.ALMACEN.m.keys()].some(k => k.startsWith('b:')));
});
