/* Monta el editor de la web en un navegador de pruebas: el servidor de verdad (servidor/editor-worker.mjs)
   contra un GitHub de mentira, y Python desde node_modules en vez de internet. Lo usa tests/run.js («editor»). */
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { crearGitHub, archivosDelProyecto } = require('./falso_github.js');

const RAIZ = path.resolve(__dirname, '..');
const CLAVE = 'una clave de prueba bien larga', API = 'https://editor-api.supuestosc1.com', CDN = 'https://cdn.jsdelivr.net/npm/pyodide@314.0.8/';
const PYODIDE = process.env.PYODIDE_PATH || path.join(RAIZ, 'node_modules', 'pyodide');
const deVerdad = globalThis.fetch;
const TIPOS = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.zip': 'application/zip' };

/* → {gh, env, ctx}: gh es el repositorio de mentira; env, la configuración del servidor */
async function montar(navegador, BASE, opciones) {
    const o = opciones || {}, origen = new URL(BASE).origin, gh = o.gh || crearGitHub({ archivos: archivosDelProyecto(RAIZ) });
    const env = o.env || { EDITOR_CLAVE: CLAVE, FIRMA: 'f'.repeat(48), GITHUB_TOKEN: gh.o.token, REPO: gh.o.repo, ORIGENES: origen };
    const servidor = (await import(pathToFileURL(path.join(RAIZ, 'servidor', 'editor-worker.mjs')).href)).default;
    globalThis.fetch = (u, op) => new URL(u.url || u).hostname === 'api.github.com' ? gh.fetch(u, op) : deVerdad(u, op);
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
async function entrar(pg, clave) {
    await pg.fill('input[type=password]', clave || CLAVE); await pg.click('form button[type=submit]');
    if (!clave) await pg.waitForSelector('.inicio .tarjeta, .dos, .una', { timeout: 120000 });
}
module.exports = { montar, pagina, entrar, CLAVE };
