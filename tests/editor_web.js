/* Monta el editor de la web en un navegador de pruebas: el servidor de verdad (servidor/editor-worker.mjs)
   contra un GitHub de mentira, y Python desde node_modules en vez de internet. Lo usa tests/run.js («editor»). */
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { crearGitHub, crearAlmacen, archivosDelProyecto } = require('./falso_github.js');

const { crearGoogle } = require('./falso_google.js');
const { crearBoe } = require('./falso_boe.js');

const RAIZ = path.resolve(__dirname, '..');
const CLAVE = 'una clave de prueba bien larga', JEFA = 'jefa@correo.test', SESION = 'https://sesion.supuestosc1.com', API = 'https://editor-api.supuestosc1.com', CDN = 'https://cdn.jsdelivr.net/npm/pyodide@314.0.8/';
const PYODIDE = process.env.PYODIDE_PATH || path.join(RAIZ, 'node_modules', 'pyodide');
const deVerdad = globalThis.fetch;
const TIPOS = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.zip': 'application/zip' };

/* Google, uno para todas las pruebas: «cuenta» es la que se elige en su pantalla (null = se dice que no) */
const google = crearGoogle();
const irA = url => ({ status: 200, contentType: 'text/html', body: '<script>location.replace(' + JSON.stringify(url) + ')</script>' });      // Playwright no deja seguir un 302 inventado

/* El repositorio con lo que se quiera en datos/boe-datos.js, que cambia solo cada día: una prueba no puede depender de lo que diga.
   Con «alDia», además, todos los supuestos dicen una fecha de legislación a la que no le afecta nada */
function proyectoCon(novedades, alDia) {
    const archivos = archivosDelProyecto(RAIZ); archivos['datos/boe-datos.js'] = 'self.SUPC1_BOE = ' + JSON.stringify({ mirado: '2026-12-01', citadas: { 'RD 625/2014': 'BOE-A-2014-7684', 'Ley 19/2021': 'BOE-A-2021-21007', 'RD 1299/2006': 'BOE-A-2006-22169' }, novedades: novedades || {} }) + ';\n';
    const N = 'datos/normas-datos.js'; archivos[N] = archivos[N].toString().replace(/window\.NOVEDADES = \{[\s\S]*?\n\};/, 'window.NOVEDADES = {\n  "BOE-A-2006-20764": {"solo": true}\n};');      // sin lo ya revisado de verdad
    if (alDia) Object.keys(archivos).filter(r => /^supuestos\/[^/]+\.html$/.test(r)).forEach(r => { archivos[r] = archivos[r].toString().replace(/("ambito"\s*:\s*")(?:[^"\\]|\\.)*"/, '$1Legislación a 1 de enero de 2099"'); });
    return crearGitHub({ archivos });
}
/* → {gh, env, ctx}: gh es el repositorio de mentira; env, la configuración del servidor.
   Salvo con «sinGoogle», la web ya está conectada a Drive con la cuenta de la maestra */
async function montar(navegador, BASE, opciones) {
    const o = opciones || {}, origen = new URL(BASE).origin, gh = o.gh || crearGitHub({ archivos: archivosDelProyecto(RAIZ) });
    const boe = o.boe || crearBoe(); const env = o.env || { EDITOR_CORREO: JEFA, EDITOR_CLAVE: CLAVE, FIRMA: 'f'.repeat(48), GITHUB_TOKEN: gh.o.token, REPO: gh.o.repo, ORIGENES: origen, ALMACEN: crearAlmacen() };
    const servidor = (await import(pathToFileURL(path.join(RAIZ, 'servidor', 'editor-worker.mjs')).href)).default;
    const sesion = (await import(pathToFileURL(path.join(RAIZ, 'servidor', 'worker.mjs')).href)).default, envSesion = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'x', CLAVE: 'c'.repeat(48), ORIGENES: origen };
    const conectada = [{ origin: origen, localStorage: [{ name: 'supc1:sync-token', value: JSON.stringify({ t: google.acceso(JEFA), exp: Date.now() + 3600000 }) }] }];
    globalThis.fetch = (u, op) => google.es(u.url || u) ? google.fetch(u, op) : new URL(u.url || u).hostname === 'www.boe.es' ? boe.fetch(u, op) : ['api.github.com', 'docs.google.com'].includes(new URL(u.url || u).hostname) ? gh.fetch(u, op) : deVerdad(u, op);
    const ctx = await navegador.newContext(Object.assign({ viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce', serviceWorkers: 'block' }, o.sinGoogle ? {} : { storageState: { cookies: [], origins: conectada } }, o.contexto));
    await ctx.route('**/*', async r => {
        const p = r.request(), u = new URL(p.url());
        if (u.origin === origen || u.protocol === 'blob:' || u.protocol === 'data:') return r.continue();
        if (u.href.startsWith(CDN)) { const f = path.join(PYODIDE, u.pathname.split('/').pop()); return r.fulfill({ status: 200, contentType: TIPOS[path.extname(f)], headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(f) }); }
        if (u.origin === API) {
            const cuerpo = p.postDataBuffer(), s = await servidor.fetch(new Request(u, { method: p.method(), headers: Object.assign({}, await p.allHeaders(), { origin: origen, 'cf-connecting-ip': '10.0.0.1' }), body: cuerpo && cuerpo.length ? cuerpo : undefined, redirect: 'manual' }), env);
            if (s.status === 303) return r.fulfill(Object.assign(irA(s.headers.get('Location')), { headers: s.headers.has('Set-Cookie') ? { 'Set-Cookie': s.headers.get('Set-Cookie') } : {} }));
            return r.fulfill({ status: s.status, headers: Object.fromEntries(s.headers), body: Buffer.from(await s.arrayBuffer()) });
        }
        if (u.origin === SESION) {
            const s = await sesion.fetch(new Request(u, { method: p.method(), headers: { origin: origen, 'content-type': 'application/json' }, body: p.postData() || undefined }), envSesion);
            return r.fulfill(s.status === 302 ? irA(s.headers.get('Location')) : { status: s.status, headers: Object.fromEntries(s.headers), body: Buffer.from(await s.arrayBuffer()) });
        }
        if (u.hostname === 'accounts.google.com') { google.sugerida = u.searchParams.get('login_hint'); return r.fulfill(irA(u.searchParams.get('redirect_uri') + '?' + new URLSearchParams(Object.assign({ state: u.searchParams.get('state') }, google.cuenta ? { code: google.codigo(google.cuenta) } : { error: 'access_denied' })))); }
        return r.abort();
    });
    return { gh, env, ctx, google, boe, servidor };
}
async function pagina(ctx, BASE, ruta) {
    const pg = await ctx.newPage(); pg.setDefaultTimeout(6000); pg.errores = []; pg.on('pageerror', e => pg.errores.push(e.message));
    pg.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|favicon/.test(m.text())) pg.errores.push(m.text()); });
    await pg.goto(BASE + 'editor/' + (ruta || '')); return pg;
}
async function entrar(pg, clave, correo) {
    await pg.fill('input[type=email]', correo || JEFA); await pg.fill('input[type=password]', clave || CLAVE); await pg.click('form button[type=submit]');
    if (!clave || correo) await pg.waitForSelector('.inicio .tarjeta, .derecha', { timeout: 120000 });
}
const datosDe = html => JSON.parse(/<script type="application\/json" id="datos-supuesto">([\s\S]*?)<\/script>/.exec(html)[1]);
/* Lo que repiten todas las pruebas. «a.pg» es la página que se mira si algo falla */
function ayudas(grupo, registrar) {
    const a = { pg: null };
    const ver = (nombre, ok, detalle) => registrar(grupo, nombre, !!ok, detalle === undefined ? '' : typeof detalle === 'string' ? detalle : JSON.stringify(detalle).slice(0, 700));
    const probar = async (nombre, fn) => { try { const r = await fn(); ver(nombre, r === undefined || r === true, r); } catch (e) {
        ver(nombre, false, String(e && e.stack || e).split('\n').slice(0, 14).join('\n') + '\n' + await a.pg.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => { const t = d.textContent.slice(0, 160); d.close(); return 'ventana abierta: ' + t; }).join('\n')).catch(() => ''));
    } };
    const doc = pg => pg.evaluate(async () => { const { doc } = await import('/editor/js/documento.js'); return { datos: doc.datos, sel: doc.sel, sucio: doc.sucio, ruta: doc.ruta }; });
    const estado = pg => pg.textContent('#estado');
    const abrir = async (pg, nombre) => { if (await pg.$('.derecha')) await pg.click('.cab-volver'); await pg.click('.inicio [data-ruta="supuestos/' + nombre + '.html"]'); await pg.waitForFunction(n => location.hash === '#' + n && document.querySelector('.derecha') && !document.querySelector('.ocupado'), nombre); };
    /* En el móvil, los apartados están detrás del botón de abajo */
    const pestana = async (pg, k) => { if (!await pg.isVisible('#tab-' + k)) await pg.click('.barra-movil .abrir-lado'); await pg.click('#tab-' + k); };
    const titulo = async (pg, t) => { await pestana(pg, 'examen'); await pg.locator('.izquierda .fila-lista').first().click(); await pg.fill('.derecha input >> nth=0', t); };
    /* Lo que no se usa a diario está en un grupo del menú, que hay que abrir */
    const menu = async (pg, texto) => { await pg.click('.b-menu'); const fila = pg.locator('.menu >> text=' + texto).first(); for (const g of await pg.$$('.menu-grupo')) { if (await fila.isVisible()) break; await g.click(); } await fila.click(); };
    const escribir = async (pg, i, texto) => { const z = pg.locator('.derecha .escribir').nth(i); await z.click(); await pg.keyboard.press('Control+A'); await pg.keyboard.type(texto); };
    const ventana = (pg, boton) => pg.click('dialog[open] .v-pie button:has-text("' + boton + '")');
    const guardado = pg => pg.waitForFunction(() => /^(Guardado|●)/.test(document.getElementById('estado').textContent) && !document.title.startsWith('●'));
    return Object.assign(a, { ver, probar, doc, estado, abrir, pestana, titulo, menu, escribir, ventana, guardado });
}
module.exports = { montar, proyectoCon, pagina, entrar, ayudas, datosDe, CLAVE, JEFA };
