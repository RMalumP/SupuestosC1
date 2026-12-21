/* Monta el editor de la web en un navegador de pruebas: el servidor de verdad (servidor/editor-worker.mjs)
   contra un GitHub de mentira, y Python desde node_modules en vez de internet. Lo usa tests/run.js («editor»). */
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { crearGitHub, crearAlmacen, archivosDelProyecto } = require('./falso_github.js');

const RAIZ = path.resolve(__dirname, '..');
const CLAVE = 'una clave de prueba bien larga', API = 'https://editor-api.supuestosc1.com', CDN = 'https://cdn.jsdelivr.net/npm/pyodide@314.0.8/';
const PYODIDE = process.env.PYODIDE_PATH || path.join(RAIZ, 'node_modules', 'pyodide');
const deVerdad = globalThis.fetch;
const TIPOS = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.zip': 'application/zip' };

/* → {gh, env, ctx}: gh es el repositorio de mentira; env, la configuración del servidor */
async function montar(navegador, BASE, opciones) {
    const o = opciones || {}, origen = new URL(BASE).origin, gh = o.gh || crearGitHub({ archivos: archivosDelProyecto(RAIZ) });
    const env = o.env || { EDITOR_CLAVE: CLAVE, FIRMA: 'f'.repeat(48), GITHUB_TOKEN: gh.o.token, REPO: gh.o.repo, ORIGENES: origen, ALMACEN: crearAlmacen() };
    const servidor = (await import(pathToFileURL(path.join(RAIZ, 'servidor', 'editor-worker.mjs')).href)).default;
    globalThis.fetch = (u, op) => ['api.github.com', 'docs.google.com'].includes(new URL(u.url || u).hostname) ? gh.fetch(u, op) : deVerdad(u, op);
    const ctx = await navegador.newContext(Object.assign({ viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce', serviceWorkers: 'block' }, o.contexto));
    await ctx.route('**/*', async r => {
        const p = r.request(), u = new URL(p.url());
        if (u.origin === origen || u.protocol === 'blob:' || u.protocol === 'data:') return r.continue();
        if (u.href.startsWith(CDN)) { const f = path.join(PYODIDE, u.pathname.split('/').pop()); return r.fulfill({ status: 200, contentType: TIPOS[path.extname(f)], headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(f) }); }
        if (u.origin === API) {
            const cuerpo = p.postDataBuffer(), s = await servidor.fetch(new Request(u, { method: p.method(), headers: Object.assign({}, p.headers(), { origin: origen, 'cf-connecting-ip': '10.0.0.1' }), body: cuerpo && cuerpo.length ? cuerpo : undefined }), env);
            return r.fulfill({ status: s.status, headers: Object.fromEntries(s.headers), body: Buffer.from(await s.arrayBuffer()) });
        }
        return r.abort();
    });
    return { gh, env, ctx };
}
async function pagina(ctx, BASE, ruta) {
    const pg = await ctx.newPage(); pg.setDefaultTimeout(6000); pg.errores = []; pg.on('pageerror', e => pg.errores.push(e.message));
    pg.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|favicon/.test(m.text())) pg.errores.push(m.text()); });
    await pg.goto(BASE + 'editor/' + (ruta || '')); return pg;
}
async function entrar(pg, clave, correo) {
    await pg.fill('input[type=email]', correo || ''); await pg.fill('input[type=password]', clave || CLAVE); await pg.click('form button[type=submit]');
    if (!clave || correo) await pg.waitForSelector('.inicio .tarjeta, .dos, .una', { timeout: 120000 });
}
const datosDe = html => JSON.parse(/<script type="application\/json" id="datos-supuesto">([\s\S]*?)<\/script>/.exec(html)[1]);
/* Lo que repiten todas las pruebas. «a.pg» es la página que se mira si algo falla */
function ayudas(grupo, registrar) {
    const a = { pg: null };
    const ver = (nombre, ok, detalle) => registrar(grupo, nombre, !!ok, detalle === undefined ? '' : typeof detalle === 'string' ? detalle : JSON.stringify(detalle).slice(0, 700));
    const probar = async (nombre, fn) => { try { const r = await fn(); ver(nombre, r === undefined || r === true, r); } catch (e) {
        ver(nombre, false, String(e && e.stack || e).split('\n').slice(0, 5).join('\n') + '\n' + await a.pg.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => { const t = d.textContent.slice(0, 160); d.close(); return 'ventana abierta: ' + t; }).join('\n')).catch(() => ''));
    } };
    const doc = pg => pg.evaluate(async () => { const { doc } = await import('/editor/js/documento.js'); return { datos: doc.datos, sel: doc.sel, sucio: doc.sucio, ruta: doc.ruta }; });
    const estado = pg => pg.textContent('#estado');
    const abrir = async (pg, nombre) => { if (await pg.$('.dos, .una')) await pg.click('.cab-botones >> text=Abrir'); await pg.click('[data-ruta="supuestos/' + nombre + '.html"]'); await pg.waitForFunction(n => location.hash === '#' + n && document.querySelector('.dos, .una') && !document.querySelector('.ocupado'), nombre); };
    const pestana = (pg, k) => pg.click('#tab-' + k);
    const escribir = async (pg, i, texto) => { const z = pg.locator('.derecha .escribir').nth(i); await z.click(); await pg.keyboard.press('Control+A'); await pg.keyboard.type(texto); };
    const ventana = (pg, boton) => pg.click('dialog[open] .v-pie button:has-text("' + boton + '")');
    const guardado = pg => pg.waitForFunction(() => /^(Guardado|●)/.test(document.getElementById('estado').textContent) && !document.title.startsWith('●'));
    return Object.assign(a, { ver, probar, doc, estado, abrir, pestana, escribir, ventana, guardado });
}
module.exports = { montar, pagina, entrar, ayudas, datosDe, CLAVE };
