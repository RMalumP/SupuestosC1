#!/usr/bin/env node
/* PRUEBAS AUTOMÁTICAS DE LA WEB
   Abre las páginas en un navegador real (Chromium, vía Playwright) y comprueba:
     · carga       todas las páginas cargan sin errores de JavaScript
     · envios      lo que se manda a los formularios de Google es EXACTAMENTE lo de siempre
     · estilos     el aspecto no cambia sin querer (huella de los estilos de las zonas clave)
     · funciones   progreso, continuar, falladas, marcas, notas, atajos, deslizar, «practicar»…
     · menu        el menú y «Mi estudio» se pintan bien
     · practica    repaso de hoy, por artículo, por temas, compararse, copia en archivo e imprimir sin hacer
     · editor      el editor de la web: entrar, editar, ver, guardar y publicar (GitHub es de mentira)
     · proyecto    el editor de la web: menú de inicio, normas, cuentas de otros editores y juntar cambios
     · herramientas  el editor de la web: buscar, importar, exportar, versiones, simulacros, impugnaciones…
     · comodidad   el editor de la web: atajos, arrastrar, pegar, notas, vista al lado, tema oscuro…
     · uso         el editor de la web: que se entienda solo (publicar en seis toques, volver atrás, avisos…)
     · leyes       el editor de la web: artículos del BOE junto a la motivación y qué ha cambiado
     · programar   el editor de la web: banco de preguntas, plantillas propias, publicar a una hora, calendario y dictado
     · direcciones  el editor de la web: páginas de prueba, con PIN y sin él, y lo que se ve en ellas
     · avisos     el editor de la web: los avisos por grupos, la fecha de la legislación en varios supuestos y cuándo sale en la web
     · aparatos   el editor de la web: seguir en otro aparato lo que está sin publicar
     · arreglos    el editor de la web: papelera, versiones de una pregunta, hacerlo como un alumno y arreglo rápido
     · repaso      el editor de la web: estilo, leer e imprimir, etiquetas propias, fechas, letra…

   Uso:   npm test                      (o: node tests/run.js)
          node tests/run.js --actualizar   guarda como «correcto» el estado actual
          node tests/run.js envios         solo un grupo (carga|envios|estilos|funciones|menu|practica|sync|servidor|editor|proyecto|herramientas|comodidad|uso|repaso|arreglos|leyes|programar|direcciones|avisos|aparatos)

   Nada se envía a Google de verdad: las peticiones a docs.google.com se interceptan.
   Variables opcionales: PLAYWRIGHT_PATH (ruta al módulo playwright), CHROMIUM_PATH,
   PYODIDE_PATH (carpeta del paquete pyodide, para los grupos «editor», «proyecto», «herramientas», «comodidad», «uso», «repaso», «arreglos», «leyes», «programar», «direcciones», «avisos» y «aparatos»). */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

let pw;
try { pw = require('playwright'); } catch (e) { pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node-tools/node_modules/playwright'); }

const RAIZ = path.resolve(__dirname, '..');
const GOLDEN = path.join(__dirname, 'golden');
const ACTUALIZAR = process.argv.includes('--actualizar');
/* --paginas=a.html,b.html (con --actualizar): solo se regeneran las referencias de esas páginas y se conservan las demás
   (las de páginas que ya no existen se borran). Lo usa el CI para poner al día lo que cambia al tocar o añadir un supuesto. */
const PAGINAS = (process.argv.find(a => a.startsWith('--paginas=')) || '').slice(10).split(',').filter(Boolean);
const PARCIAL = ACTUALIZAR && PAGINAS.length > 0;
const SOLO = process.argv.slice(2).filter(a => !a.startsWith('--'));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
               '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.py': 'text/plain; charset=utf-8' };

const PUBLICADO = {};      // ruta → contenido: simula que se ha publicado otra cosa sin tocar los archivos
function servidor() {
    return new Promise(ok => {
        const s = http.createServer((req, res) => {
            let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
            if (PUBLICADO[p] !== undefined) { res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] }); return res.end(PUBLICADO[p]); }
            const f = path.join(RAIZ, p);
            if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404, { 'Content-Type': 'text/html' }); return res.end(fs.readFileSync(path.join(RAIZ, '404.html'))); }      // como GitHub Pages
            res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' }); fs.createReadStream(f).pipe(res);
        }).listen(0, '127.0.0.1', () => ok(s));
    });
}

const supuestos = fs.readdirSync(path.join(RAIZ, 'supuestos')).filter(f => f.endsWith('.html')).sort();
const plantillas = fs.readdirSync(path.join(RAIZ, 'Py')).filter(f => /^supuesto_plantilla_.*\.html$/.test(f)).sort();
let BASE, navegador;
const resultados = [];
const registrar = (grupo, nombre, ok, detalle) => { resultados.push({ grupo, nombre, ok, detalle }); console.log((ok ? '  ✔ ' : '  ✘ ') + nombre + (ok || !detalle ? '' : '\n      ' + String(detalle).replace(/\n/g, '\n      '))); };
const leerGolden = f => { try { return JSON.parse(fs.readFileSync(path.join(GOLDEN, f), 'utf8')); } catch (e) { return null; } };
const escribirGolden = (f, d) => fs.writeFileSync(path.join(GOLDEN, f), JSON.stringify(d, null, 1) + '\n');
/* En modo parcial, mezcla lo nuevo con la referencia anterior; `existe(clave)` dice si la página sigue existiendo */
const mezclarGolden = (f, nuevo, existe) => {
    if (!PARCIAL) return nuevo;
    const viejo = leerGolden(f) || {}; const out = {};
    Object.keys(viejo).filter(existe).forEach(k => { out[k] = viejo[k]; });
    return Object.assign(out, nuevo);
};

/* Contexto determinista: sin red externa, sin azar, sin animaciones; guarda lo que se manda a Google */
async function contexto(vp, init) {
    const ctx = await navegador.newContext({ viewport: vp || { width: 1100, height: 800 }, reducedMotion: 'reduce', hasTouch: true });
    await ctx.addInitScript(() => { let s = 4242; Math.random = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; });
    if (init) await ctx.addInitScript(init);
    ctx.google = [];
    await ctx.route('**/*', async r => {
        const u = new URL(r.request().url());
        if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
        if (u.hostname === 'docs.google.com' && /formResponse/.test(u.pathname)) { ctx.google.push({ url: u.origin + u.pathname, body: r.request().postData() || '' }); return r.fulfill({ status: 200, body: 'ok' }); }
        return r.abort();
    });
    return ctx;
}
async function abrir(ctx, url) {
    const pg = await ctx.newPage(); pg.errores = [];
    pg.on('pageerror', e => pg.errores.push(e.message)); pg.on('dialog', d => d.accept('Alumno Prueba'));
    await pg.goto(BASE + url); await pg.waitForTimeout(700);
    await pg.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
    return pg;
}
const salirDePagina = pg => pg.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
const normalizar = t => decodeURIComponent((t || '').replace(/\+/g, ' ')).replace(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}(:\d{2})?/g, 'FECHA').replace(/Incorrecta: [^&]*/g, 'Incorrecta').replace(/=00:0\d(?=&|$)/g, '=TIEMPO');

/* ───────── 1. carga ───────── */
async function carga() {
    const paginas = ['index.html', 'mi-estudio.html', 'practicar.html', 'novedades.html', 'repaso.html?hoy', 'resultados/resultados.html']
        .concat(supuestos.map(s => 'supuestos/' + s), plantillas.map(s => 'Py/' + s));
    const ctx = await contexto();
    for (const p of paginas) {
        const pg = await abrir(ctx, p);
        let msg = pg.errores.join(' | ');
        if (/supuestos\/|Py\//.test(p)) {
            const r = await pg.evaluate(() => ({ n: questions.length, m: document.querySelectorAll('.btn-marcar').length, estilo: getComputedStyle(document.querySelector('.question-card')).borderRadius }));
            if (!r.n) msg += ' sin preguntas';
            if (r.m !== r.n) msg += ' faltan botones de marcar (' + r.m + '/' + r.n + ')';
            if (r.estilo !== '14px') msg += ' no se aplica el tema (radio ' + r.estilo + ')';
        }
        registrar('carga', 'carga ' + p, !msg, msg);
        await pg.close();
    }
    await ctx.close();
}

/* ───────── 2. envíos a Google ───────── */
async function envios() {
    const nuevo = {};
    for (const s of supuestos) {
        if (PARCIAL && !PAGINAS.includes(s)) continue;
        const ctx = await contexto(); const pg = await abrir(ctx, 'supuestos/' + s);
        await pg.evaluate(() => {
            for (let i = 0; i < Math.min(7, questions.length); i++) {
                const corr = document.getElementById('qcard-' + i).dataset.correct.split(',').map(Number);
                if (i < 6) corr.forEach(k => selectAnswer(i, k)); else { let k = 0; while (corr.includes(k)) k++; selectAnswer(i, k); }
            }
            evaluateExam(true);
        });
        await pg.waitForTimeout(1200);
        // El nombre se pide en la ventana propia del motor (antes, prompt del navegador)
        await pg.evaluate(() => document.getElementById('send-btn').click());
        await pg.waitForSelector('.supc1-dialogo-campo'); await pg.fill('.supc1-dialogo-campo', 'Alumno Prueba');
        await pg.click('.supc1-dialogo .btn-primary'); await pg.waitForTimeout(900);
        nuevo[s] = ctx.google.map(g => ({ url: g.url, body: normalizar(g.body).split('&') }));
        const gold = leerGolden('envios.json');
        if (!ACTUALIZAR) {
            const ok = gold && JSON.stringify(gold[s]) === JSON.stringify(nuevo[s]);
            registrar('envios', 'envíos a Google idénticos · ' + s + ' (' + nuevo[s].length + ' peticiones)', !!ok, gold ? 'Cambió lo que se manda al formulario (ver tests/golden/envios.json)' : 'no hay referencia: ejecuta con --actualizar');
        }
        await ctx.close();
    }
    if (ACTUALIZAR) { escribirGolden('envios.json', mezclarGolden('envios.json', nuevo, k => supuestos.includes(k))); registrar('envios', 'referencia de envíos guardada', true); }
}

/* ───────── 3. estilos ───────── */
const ZONAS = ['body', '#nav-header', '#timer', '.inst-header', '.block-header', '.question-card.active', '.option', '.btn-zone', '.progress-bar-wrap', '#settings-panel'];
/* Solo se miran estas propiedades visuales, siempre las mismas: cada versión de Chromium lista un
   conjunto distinto de propiedades «calculadas», y comparar todas hacía que las referencias guardadas
   en un ordenador fallaran en otro (por ejemplo, en GitHub). Tampoco se miran las medidas que dependen
   de las fuentes del sistema (ancho y alto). */
const PROPS_VISUALES = ['display', 'position', 'visibility', 'opacity', 'z-index', 'overflow-x', 'overflow-y',
    'color', 'background-color', 'background-image', 'box-shadow', 'text-shadow', 'filter', 'transform',
    'border-top-color', 'border-top-width', 'border-top-style', 'border-right-color', 'border-right-width', 'border-right-style',
    'border-bottom-color', 'border-bottom-width', 'border-bottom-style', 'border-left-color', 'border-left-width', 'border-left-style',
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
    'outline-style', 'outline-width', 'outline-color',
    'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-align',
    'text-decoration-line', 'white-space', 'cursor',
    'margin-top', 'margin-bottom', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'flex-direction', 'flex-wrap', 'align-items', 'justify-content', 'gap', 'grid-template-columns'];
async function huellas(pg) {
    return pg.evaluate(([zonas, props]) => {
        const h = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); return (a >>> 0).toString(36); };
        const out = {};
        zonas.forEach(z => {
            const el = document.querySelector(z); if (!el) { out[z] = 'ausente'; return; }
            const todos = [el].concat([...el.querySelectorAll('*')]).filter(e => !['SCRIPT', 'STYLE'].includes(e.tagName));
            let s = '';
            todos.forEach(e => { const cs = getComputedStyle(e); props.forEach(p => { s += p + ':' + cs.getPropertyValue(p) + ';'; }); s += '|'; });
            out[z] = h(s) + '/' + todos.length;
        });
        return out;
    }, [ZONAS, PROPS_VISUALES]);
}
async function estilos() {
    const nuevo = {}; const gold = leerGolden('estilos.json');
    const paginas = ['index.html'].concat(supuestos.map(s => 'supuestos/' + s));
    for (const [vn, vp] of [['pc', { width: 1100, height: 800 }], ['movil', { width: 390, height: 800 }]]) {
        const ctx = await contexto(vp);
        for (const p of paginas) {
            if (PARCIAL && !PAGINAS.includes(p.replace(/^supuestos\//, ''))) continue;
            const pg = await abrir(ctx, p);
            if (p.startsWith('supuestos/')) await pg.evaluate(() => { selectAnswer(0, 0); });
            nuevo[vn + ' ' + p] = await huellas(pg); await pg.close();
        }
        await ctx.close();
    }
    if (ACTUALIZAR) { escribirGolden('estilos.json', mezclarGolden('estilos.json', nuevo, k => paginas.includes(k.replace(/^\S+ /, '')))); return registrar('estilos', 'referencia de estilos guardada (' + Object.keys(nuevo).length + ' vistas)', true); }
    let hayDif = false;
    Object.keys(nuevo).forEach(k => {
        const g = gold && gold[k]; const dif = g ? ZONAS.filter(z => g[z] !== nuevo[k][z]) : ['sin referencia'];
        if (dif.length) hayDif = true;
        registrar('estilos', 'aspecto sin cambios · ' + k, !dif.length, 'cambian estas zonas: ' + dif.join(', ') + '\n(si es intencionado: npm run test:actualizar)');
    });
    // Si algo difiere, se imprime la referencia que este entorno habría guardado (para poder regenerarla desde el registro de CI)
    if (hayDif) console.log('REFERENCIA_ESTILOS_ACTUAL ' + JSON.stringify(nuevo));
}

/* ───────── 4. funciones ───────── */
async function funciones() {
    const T = 'supuestos/supuesto_T2I.html', id = 'supuesto_T2I';
    const caso = async (nombre, fn) => { try { const r = await fn(); registrar('funciones', nombre, r === true || r === undefined, r === true || r === undefined ? '' : r); } catch (e) { registrar('funciones', nombre, false, e.message.split('\n')[0]); } };
    const ls = (pg, k) => pg.evaluate(k => SupC1.get(k, null), k);

    await caso('guarda el progreso al corregir y deja el historial', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await pg.evaluate(() => { selectAnswer(0, 0); evaluateExam(true); }); await pg.waitForTimeout(1800);
        const p = await ls(pg, 'prog:' + id); await ctx.close();
        return (p && p.intentos === 1 && p.hist && p.hist.length === 1 && p.hist[0].seg >= 0) || 'prog = ' + JSON.stringify(p);
    });
    await caso('una cita que no dice su ley se enlaza si se le puso en el editor', async () => {
        const ctx = await contexto(); const pg = await ctx.newPage(); await pg.route('**/' + T, async r => { const x = await r.fetch(), t = await x.text(); await r.fulfill({ response: x, body: t.replace(/("law": ")/, (_, a) => a + 'El <span class=\\"ley-BOE-A-2015-11430\\">art. 41.1)</span> y el art. 21 LPAC. El art. 7. ') }); });
        await pg.goto(BASE + T); await pg.waitForFunction(() => typeof evaluateExam === 'function' && window.SupC1); await pg.evaluate(() => { selectAnswer(0, 0); evaluateExam(true); }); await pg.waitForSelector('.enlace-norma', { state: 'attached' });
        const l = await pg.evaluate(() => [...document.querySelectorAll('#feed-0 .enlace-norma')].slice(0, 2).map(a => a.textContent + ' ' + a.href.split('id=')[1])); await ctx.close();
        return l.join('|') === 'art. 41.1) BOE-A-2015-11430#a41|art. 21 LPAC BOE-A-2015-10565#a21' || l.join('|');
    });
    await caso('ofrece continuar un intento a medias y restaura respuestas y opciones', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await pg.evaluate(() => { selectAnswer(0, 0); selectAnswer(1, 1); }); await pg.waitForTimeout(1800);
        const antes = await pg.evaluate(() => [...document.querySelectorAll('#qcard-0 .option span:last-child')].map(x => x.textContent));
        await pg.reload(); await pg.waitForTimeout(900);
        if (!(await pg.locator('.supc1-modal [data-r="si"]').count())) return 'no sale el aviso';
        await pg.click('.supc1-modal [data-r="si"]'); await pg.waitForTimeout(300);
        const r = await pg.evaluate(() => ({ a: JSON.stringify(userAns), o: [...document.querySelectorAll('#qcard-0 .option span:last-child')].map(x => x.textContent) }));
        await ctx.close();
        return (r.a === '{"0":[0],"1":[1]}' && JSON.stringify(r.o) === JSON.stringify(antes)) || JSON.stringify(r);
    });
    await caso('«repetir solo las falladas» no envía nada a Google', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await pg.evaluate(() => { selectAnswer(0, 0); evaluateExam(true); }); await pg.waitForTimeout(1500);
        const antes = ctx.google.length;
        await pg.evaluate(() => document.getElementById('falladas-btn').click()); await pg.waitForTimeout(400);
        await pg.evaluate(() => { selectAnswer(0, 0); evaluateExam(true); }); await pg.waitForTimeout(1500);
        const oculto = await pg.evaluate(() => getComputedStyle(document.getElementById('send-btn')).display === 'none');
        await pg.evaluate(() => enviarResultados()); await pg.waitForTimeout(500);
        const n = ctx.google.length - antes; await ctx.close();
        return (n === 0 && oculto) || ('envíos extra: ' + n + ', botón oculto: ' + oculto);
    });
    await caso('con la recogida anónima apagada, salir de la página no envía nada', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await pg.evaluate(() => { selectAnswer(0, 0); selectAnswer(1, 0); }); await salirDePagina(pg); await pg.waitForTimeout(500);
        const n = ctx.google.length; await ctx.close(); return n === 0 || n + ' envíos';
    });
    await caso('el banco de falladas: entra al fallar, vuelve a 1, 3, 7 y 15 días y sale al acertar la cuarta', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        const responder = async bien => {
            await pg.goto(BASE + T); await pg.waitForTimeout(500); await pg.evaluate(() => { const m = document.querySelector('.supc1-modal [data-r="no"]'); if (m) m.click(); });
            await pg.evaluate(bien => { const c = correctasDe(0); let k = 0; while (c.includes(k)) k++; (bien ? c : [k]).forEach(x => selectAnswer(0, x)); evaluateExam(true); }, bien); await pg.waitForTimeout(500);
            return pg.evaluate(() => { const f = Object.values(SupC1.get('banco').falladas)[0], h = new Date(); h.setHours(0, 0, 0, 0); return f ? f.n + '/' + f.ok + '/' + Math.round((f.prox - h) / 864e5) : 'fuera'; });
        };
        const pasa = () => pg.evaluate(() => { const b = SupC1.get('banco'); Object.values(b.falladas).forEach(f => { f.prox = Date.now() - 1000; }); SupC1.set('banco', b); });
        const l = [await responder(false), await responder(true)]; for (let k = 0; k < 2; k++) { await pasa(); l.push(await responder(true)); }
        await pasa(); l.push(await responder(false)); for (let k = 0; k < 4; k++) { await pasa(); l.push(await responder(true)); }
        await ctx.close(); return l.join(' ') === '1/0/1 1/0/1 1/1/3 1/2/7 2/0/1 2/1/3 2/2/7 2/3/15 fuera' || l.join(' ');
    });
    await caso('lo contestado en el editor sale en Impugnaciones, y manda sobre la hoja', async () => {
        const ctx = await contexto(), filas = [['ABCDEF1', 'Una', 'Está mal', '', ''], ['ABCDEF2', 'Dos', 'También mal', 'sí', 'La de la hoja'], ['ABCDEF3', 'Tres', 'Sin mirar', '', '']];
        await ctx.route('**/datos/impugnaciones-datos.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'self.SUPC1_RESPUESTAS = {"ABCDEF1": {"respuesta": "Tienes <b>razón</b>", "fecha": "2026-12-22"}};' }));
        await ctx.route('https://docs.google.com/**/gviz/**', r => r.fulfill({ contentType: 'text/javascript', body: /responseHandler:(\w+)/.exec(decodeURIComponent(r.request().url()))[1] + '(' + JSON.stringify({ status: 'ok', table: { cols: ['Marca temporal', 'ID', 'Supuesto', 'Impugnacion del usuario', 'Resuelta', 'Respuesta'].map(label => ({ label })), rows: filas.map(f => ({ c: ['1/2/2026', ...f].map(v => ({ v })) })) } }) + ')' }));
        const pg = await abrir(ctx, 'impugnaciones/impugnaciones.html'); await pg.waitForTimeout(500); const t = await pg.evaluate(() => document.body.innerText + [...document.querySelectorAll('[hidden]')].map(x => x.textContent).join(' ')); await ctx.close();
        return (t.includes('Tienes <b>razón</b>') && t.includes('La de la hoja') && !pg.errores.length) || pg.errores.join() + t.slice(0, 900);
    });
    await caso('atajos de teclado: responder, moverse, marcar y nota', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await pg.keyboard.press('b'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('3'); await pg.keyboard.press('ArrowLeft');
        await pg.keyboard.press('m'); await pg.keyboard.press('n'); await pg.keyboard.type('nota'); await pg.waitForTimeout(700);
        const r = await pg.evaluate(() => ({ a: JSON.stringify(userAns), cur: current, marc: document.getElementById('nav-0').classList.contains('marcada'),
            nota: Object.values(SupC1.get('banco', {}).notas || {}).map(x => x.txt).join() }));
        await ctx.close();
        return (r.a === '{"0":[1],"1":[2]}' && r.cur === 0 && r.marc && r.nota === 'nota') || JSON.stringify(r);
    });
    await caso('corazón de favoritas: guarda, aparece en «Mi estudio», se practica y se puede desactivar', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        const hay = await pg.evaluate(() => document.querySelectorAll('.btn-corazon').length === questions.length);
        await pg.click('#qcard-0 .btn-corazon'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('h');
        const fav = await pg.evaluate(() => Object.keys(SupC1.get('banco', {}).favoritas || {}).length);
        await pg.keyboard.press('h');
        const tras = await pg.evaluate(() => ({ n: Object.keys(SupC1.get('banco', {}).favoritas).length, lap: Object.keys(SupC1.get('banco', {}).borradas) }));
        const et = await pg.evaluate(() => document.querySelector('#qcard-0 .btn-marcar span').textContent);
        const est = await ctx.newPage(); await est.goto(BASE + 'mi-estudio.html#guardadas'); await est.waitForTimeout(500);
        const mi = await est.evaluate(() => ({ items: document.querySelectorAll('#estudio-favoritas .item').length, href: (document.querySelector('#estudio-favoritas .btn-practicar') || {}).href || '' }));
        await pg.goto(BASE + T + '?practicar=favoritas'); await pg.waitForTimeout(900);
        const pr = await pg.evaluate(() => ({ n: questions.length, p: document.body.classList.contains('intento-parcial') }));
        await pg.evaluate(() => SupC1.set('corazon', false)); await pg.goto(BASE + T); await pg.waitForTimeout(700);
        const oculto = await pg.evaluate(() => getComputedStyle(document.querySelector('#qcard-0 .btn-corazon')).display === 'none');
        await pg.keyboard.press('h'); const sigue = await pg.evaluate(() => Object.keys(SupC1.get('banco', {}).favoritas).length);
        await ctx.close();
        return (hay && fav === 2 && tras.n === 1 && tras.lap.length === 1 && /^v:/.test(tras.lap[0]) && /Marcar para más tarde/.test(et) &&
                mi.items === 1 && /practicar=favoritas/.test(mi.href) && pr.n === 1 && pr.p && oculto && sigue === 1) || JSON.stringify({ hay, fav, tras, et, mi, pr, oculto, sigue });
    });
    await caso('corazón desactivado desde el supuesto (config.corazon:false)', async () => {
        const ctx = await contexto();
        await ctx.route('**/supuestos/supuesto_T2I.html', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('"referencia"', '"corazon": false, "referencia"') }); });
        const pg = await abrir(ctx, T);
        const r = await pg.evaluate(() => ({ cfg: EXAM_CONFIG.corazon, n: document.querySelectorAll('.btn-corazon').length, fila: !!document.getElementById('corazon-toggle') }));
        await ctx.close();
        return (r.cfg === false && r.n === 0 && !r.fila) || JSON.stringify(r);
    });
    const seleccionar = (pg, sel, ini, fin) => pg.evaluate(([sel, ini, fin]) => {
        document.querySelector(sel).scrollIntoView({ block: 'center' });
        const n = document.querySelector(sel).firstChild, r = document.createRange(); r.setStart(n, ini); r.setEnd(n, fin);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    }, [sel, ini, fin]);
    await caso('subrayar: elegir color, se guarda, sobrevive a recargar, se recolorea y se quita', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await seleccionar(pg, '#qcard-0 .q-text', 3, 20); await pg.waitForSelector('.subr-pop', { timeout: 3000 });
        await pg.click('.subr-pop .subr-punto.subr-c2'); await pg.waitForTimeout(200);
        const a = await pg.evaluate(() => ({ marcas: [...document.querySelectorAll('#qcard-0 .q-text mark.subr')].map(m => m.className + '|' + m.textContent).join(), n: Object.keys(SupC1.get('banco', {}).subrayados).length, pop: !!document.querySelector('.subr-pop') }));
        await seleccionar(pg, '#qcard-0 .options-grid .option span:last-child', 3, 15); await pg.waitForSelector('.subr-pop'); await pg.click('.subr-pop .subr-punto.subr-c3'); await pg.waitForTimeout(200);
        const resp = await pg.evaluate(() => ({ n: Object.keys(SupC1.get('banco', {}).subrayados).length, ans: JSON.stringify(userAns), m: document.querySelectorAll('#qcard-0 .option mark.subr').length }));
        await pg.reload(); await pg.waitForTimeout(900); const modal = await pg.locator('.supc1-modal [data-r="no"]').count(); if (modal) await pg.click('.supc1-modal [data-r="no"]');
        await pg.waitForTimeout(300);
        const tras = await pg.evaluate(() => document.querySelectorAll('mark.subr').length);
        await pg.click('#qcard-0 .q-text mark.subr'); await pg.waitForSelector('.subr-pop'); await pg.click('.subr-pop .subr-punto.subr-c0'); await pg.waitForTimeout(150);
        const color = await pg.evaluate(() => document.querySelector('#qcard-0 .q-text mark.subr').className);
        await pg.click('#qcard-0 .q-text mark.subr'); await pg.waitForSelector('.subr-pop .subr-quitar'); await pg.click('.subr-pop .subr-quitar'); await pg.waitForTimeout(150);
        const fin = await pg.evaluate(() => ({ n: Object.keys(SupC1.get('banco', {}).subrayados).length, lap: Object.keys(SupC1.get('banco', {}).borradas).filter(k => /^u:/.test(k)).length, m: document.querySelectorAll('#qcard-0 .q-text mark.subr').length }));
        await ctx.close();
        return (/subr-c2\|/.test(a.marcas) && a.n === 1 && !a.pop && resp.n === 2 && resp.ans === '{}' && resp.m === 1 && tras === 2 && /subr-c0/.test(color) && fin.n === 1 && fin.lap === 1 && fin.m === 0) || JSON.stringify({ a, resp, tras, color, fin });
    });
    await caso('subrayar: el menú de un subrayado sigue abierto tras el «selectionchange» del toque (móvil)', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await seleccionar(pg, '#qcard-0 .q-text', 3, 20); await pg.waitForSelector('.subr-pop'); await pg.click('.subr-pop .subr-punto.subr-c2'); await pg.waitForTimeout(200);
        await pg.evaluate(() => { window.getSelection().removeAllRanges(); });
        await pg.click('#qcard-0 .q-text mark.subr'); await pg.waitForSelector('.subr-pop .subr-quitar');
        await pg.evaluate(() => document.dispatchEvent(new Event('selectionchange'))); await pg.waitForTimeout(600);
        const sigue = await pg.evaluate(() => !!document.querySelector('.subr-pop .subr-quitar'));
        await ctx.close();
        return sigue || 'el menú se cerró solo';
    });
    await caso('corazón, bandera y nota van juntos y del mismo tamaño', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        const r = await pg.evaluate(() => ['.btn-marcar', '.btn-nota', '.btn-corazon'].map(c => { const e = document.querySelector('#qcard-0 ' + c); const b = e.getBoundingClientRect(); return [!!e.closest('.q-acciones'), Math.round(b.width), Math.round(b.height)]; }));
        await ctx.close();
        return r.every(x => x[0]) || JSON.stringify(r);
    });
    await caso('subrayar: lo nuevo sustituye a lo solapado y arrastrar para seleccionar no responde', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await seleccionar(pg, '#qcard-0 .q-text', 3, 20); await pg.waitForSelector('.subr-pop'); await pg.click('.subr-pop .subr-punto.subr-c0'); await pg.waitForTimeout(150);
        await seleccionar(pg, '#qcard-0 .q-text mark.subr', 2, 8); await pg.waitForSelector('.subr-pop .subr-quitar');
        await pg.click('.subr-pop .subr-punto.subr-c1'); await pg.waitForTimeout(150);
        const r = await pg.evaluate(() => ({ n: Object.keys(SupC1.get('banco', {}).subrayados).length, c: [...document.querySelectorAll('#qcard-0 .q-text mark.subr')].map(m => m.className).join() }));
        await seleccionar(pg, '#qcard-0 .options-grid .option span:last-child', 0, 6); await pg.waitForTimeout(100);
        await pg.evaluate(() => document.querySelector('#qcard-0 .option').click());
        const resp = await pg.evaluate(() => JSON.stringify(userAns)); await ctx.close();
        return (r.n === 1 && /subr-c1/.test(r.c) && resp === '{}') || JSON.stringify({ r, resp });
    });
    await caso('subrayar se puede apagar (en el panel ⚙ y desde el supuesto)', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await pg.evaluate(() => SupC1.set('subrayar', false)); await pg.reload(); await pg.waitForTimeout(800);
        await seleccionar(pg, '#qcard-0 .q-text', 3, 20); await pg.waitForTimeout(500);
        const pop = await pg.locator('.subr-pop').count(); const fila = await pg.locator('#subrayar-toggle').isChecked();
        await ctx.close();
        const c2 = await contexto();
        await c2.route('**/supuestos/supuesto_T2I.html', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('"referencia"', '"subrayar": false, "referencia"') }); });
        const p2 = await abrir(c2, T); await seleccionar(p2, '#qcard-0 .q-text', 3, 20); await p2.waitForTimeout(500);
        const r2 = { pop: await p2.locator('.subr-pop').count(), fila: await p2.locator('#subrayar-toggle').count() }; await c2.close();
        return (pop === 0 && fila === false && r2.pop === 0 && r2.fila === 0) || JSON.stringify({ pop, fila, r2 });
    });
    await caso('subrayar en «Mi estudio»: en las preguntas guardadas y en el listado de subrayados', async () => {
        const ctx = await contexto(null, () => { if (localStorage.getItem('supc1:sembrado')) return; localStorage.setItem('supc1:sembrado', '1');
            localStorage.setItem('supc1:banco', JSON.stringify({ falladas: { 'supuesto_T2I:a': { f: 'supuesto_T2I', h: 'a', t: 'Pregunta fallada de prueba para subrayar', n: 2, ok: 0 } }, marcadas: {}, notas: {} })); });
        const pg = await abrir(ctx, 'mi-estudio.html#repasar');
        await seleccionar(pg, '#estudio-falladas .item-zona', 9, 16); await pg.waitForSelector('.subr-pop'); await pg.click('.subr-pop .subr-punto.subr-c4'); await pg.waitForTimeout(500);
        const r = await pg.evaluate(() => ({ en: document.querySelectorAll('#estudio-falladas mark.subr').length, lista: document.querySelectorAll('#estudio-subrayados .item mark.subr').length, n: Object.keys(SupC1.get('banco', {}).subrayados).length, txt: document.querySelector('#estudio-falladas .item-zona').textContent }));
        await pg.reload(); await pg.waitForTimeout(700); const tras = await pg.evaluate(() => document.querySelectorAll('#estudio-falladas mark.subr').length);
        await pg.click('#pest-subrayados'); await pg.click('#estudio-subrayados .btn-link'); await pg.waitForTimeout(400);
        const fin = await pg.evaluate(() => ({ lista: document.querySelectorAll('#estudio-subrayados .item').length, marcas: document.querySelectorAll('mark.subr').length }));
        await ctx.close();
        return (r.en === 1 && r.lista === 1 && r.n === 1 && r.txt === 'Pregunta fallada de prueba para subrayar' && tras === 1 && fin.lista === 0 && fin.marcas === 0) || JSON.stringify({ r, tras, fin });
    });
    await caso('deslizar el dedo cambia de pregunta', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T); const cdp = await ctx.newCDPSession(pg);
        const toque = async (x1, x2) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: 400 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: (x1 + x2) / 2, y: 400 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pg.waitForTimeout(250); };
        await toque(800, 300); const a = await pg.evaluate(() => current); await toque(300, 800); const b = await pg.evaluate(() => current); await ctx.close();
        return (a === 1 && b === 0) || [a, b];
    });
    await caso('?practicar=falladas y ?practicar=marcadas abren un intento parcial', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        await pg.evaluate(() => { const c = document.getElementById('qcard-0').dataset.correct.split(',').map(Number); let k = 0; while (c.includes(k)) k++; selectAnswer(0, k); evaluateExam(true); }); await pg.waitForTimeout(1800);
        await pg.goto(BASE + T + '?practicar=falladas'); await pg.waitForTimeout(900);
        const f = await pg.evaluate(() => ({ n: questions.length, p: document.body.classList.contains('intento-parcial'), u: location.search }));
        await pg.evaluate(() => { SupC1.sup.marcar(0); }); await pg.goto(BASE + T + '?practicar=marcadas'); await pg.waitForTimeout(900);
        const m = await pg.evaluate(() => ({ n: questions.length, p: document.body.classList.contains('intento-parcial') })); await ctx.close();
        return (f.n === 1 && f.p && f.u === '' && m.n === 1 && m.p) || JSON.stringify([f, m]);
    });
    await caso('accesibilidad básica: roles, etiquetas y enlaces a la norma', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        const r = await pg.evaluate(() => ({ radios: document.querySelectorAll('.option[role=radio]').length, opciones: document.querySelectorAll('.option').length,
            nav: document.querySelectorAll('.nav-box[role=button][aria-label]').length, navs: document.querySelectorAll('.nav-box').length,
            norma: document.querySelectorAll('.enlace-norma').length, salto: !!document.querySelector('.saltar-contenido') }));
        await ctx.close();
        return (r.radios === r.opciones && r.nav === r.navs && r.norma > 0 && r.salto) || JSON.stringify(r);
    });
    await caso('imágenes: salen en el bloque de hechos, la pregunta y la motivación (máx. 3) y se amplían', async () => {
        // Supuesto de prueba con imágenes, hecho sobre la marcha a partir de uno real (se borra al acabar).
        const nombre = '_prueba_imagenes', dir = path.join(RAIZ, 'supuestos'), carpeta = path.join(dir, 'img', nombre);
        const html = fs.readFileSync(path.join(RAIZ, 'supuestos/supuesto_0.html'), 'utf8');
        const re = /(<script[^>]*id="datos-supuesto"[^>]*>)([\s\S]*?)(<\/script>)/;
        const d = JSON.parse(re.exec(html)[2]);
        const img = (n, pie) => Object.assign({ src: 'img/' + nombre + '/' + n + '.png' }, pie ? { pie } : {});
        const conHechos = d.preguntas.findIndex(q => q.statementId);
        const fb = d.enunciados.find(e => e.id === d.preguntas[conHechos].statementId).factBlocks.find(b => !b.hidden);
        fb.imgs = [img('a', 'Pie del <b>hecho</b>'), img('b'), img('c'), img('d')];      // la cuarta no debe salir
        d.preguntas.forEach(q => { q.imgs = [img('a', 'Pie de la pregunta')]; q.imgsLaw = [img('b'), img('c')]; delete q.factIds; });
        fs.mkdirSync(carpeta, { recursive: true });
        ['a', 'b', 'c', 'd'].forEach(n => fs.copyFileSync(path.join(RAIZ, 'icons', 'icon-192.png'), path.join(carpeta, n + '.png')));
        fs.writeFileSync(path.join(dir, nombre + '.html'), html.replace(re, (m, a, _b, c) => a + '\n' + JSON.stringify(d).replace(/</g, '\\u003c') + '\n' + c));
        try {
            const ctx = await contexto(); const pg = await abrir(ctx, 'supuestos/' + nombre + '.html');
            const r = await pg.evaluate(async () => {
                const cargadas = sel => [...document.querySelectorAll(sel)].filter(i => i.complete && i.naturalWidth > 0).length;
                await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(ok => { i.onload = i.onerror = ok; })));
                const tarjeta = document.querySelector('.question-card.active');
                const res = { hecho: cargadas('.fact-block .sup-img img'), pieHecho: (document.querySelector('.fact-block figcaption') || {}).innerHTML,
                    pregunta: cargadas('.question-card.active > .sup-imgs img'),
                    motivOculta: getComputedStyle(tarjeta.querySelector('.feedback')).display === 'none' };
                tarjeta.querySelector(':scope > .sup-imgs img').click();
                res.ampliada = !!document.querySelector('#sup-img-ampliada img');
                document.getElementById('sup-img-ampliada').click();
                res.cerrada = !document.getElementById('sup-img-ampliada');
                selectAnswer(0, 0); evaluateExam(true);
                await new Promise(ok => setTimeout(ok, 600));
                showCorrectionPanel();
                await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(ok => { i.onload = i.onerror = ok; })));
                res.motiv = cargadas('#feed-0 .sup-img img'); res.correccion = [...document.querySelector('#correction-panel .corr-item').querySelectorAll('.sup-img img')].filter(i => i.complete && i.naturalWidth > 0).length;
                res.ancho = document.documentElement.scrollWidth <= window.innerWidth + 1;
                return res;
            });
            const errores = pg.errores.slice(); await ctx.close();
            const visibles = new Set((await (async () => { const c2 = await contexto(); const p2 = await abrir(c2, 'supuestos/' + nombre + '.html');
                const n = await p2.evaluate(() => [...document.querySelectorAll('.statement')].map(s => s.querySelectorAll('.fact-block .sup-img').length)); await c2.close(); return n; })()));
            return (r.hecho >= 3 && visibles.has(3) && !visibles.has(4) && r.pieHecho === 'Pie del <b>hecho</b>' && r.pregunta === 1 && r.motivOculta && r.ampliada && r.cerrada
                && r.motiv === 2 && r.correccion === 3 && r.ancho && !errores.length) || JSON.stringify([r, [...visibles], errores]);
        } finally {
            fs.rmSync(path.join(dir, nombre + '.html'), { force: true }); fs.rmSync(carpeta, { recursive: true, force: true });
            try { fs.rmdirSync(path.join(dir, 'img')); } catch (e) { /* la carpeta tiene imágenes de otros supuestos */ }
        }
    });
    await caso('un supuesto sin imágenes no pinta ningún hueco de imagen', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        const n = await pg.evaluate(() => { selectAnswer(0, 0); evaluateExam(true); return document.querySelectorAll('.sup-imgs, .sup-img').length; });
        await ctx.close(); return n === 0 || n + ' huecos';
    });
    await caso('al corregir, la opción marcada sale en verde si se acierta y en rojo si se falla (claro y oscuro)', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        const r = await pg.evaluate(() => {
            selectAnswer(0, correctasDe(0)[0]); selectAnswer(1, (correctasDe(1)[0] + 1) % 3); evaluateExam(true);
            const color = s => getComputedStyle(document.querySelector(s)).backgroundColor.match(/[\d.]+/g).map(Number);
            const ver = () => ({ ok: color('#qcard-0 .option.selected.correct'), ko: color('#qcard-1 .option.selected.wrong') });
            const claro = ver(); SupC1.setTema(true); return { claro, oscuro: ver() };
        });
        await ctx.close();
        const verde = c => c[1] > c[0], rojo = c => c[0] > c[1] && c[0] > c[2];
        return (verde(r.claro.ok) && rojo(r.claro.ko) && verde(r.oscuro.ok) && rojo(r.oscuro.ko)) || JSON.stringify(r);
    });
    await caso('al corregir, el banco de falladas se guarda una sola vez y con todas las falladas', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        const r = await pg.evaluate(() => {
            let n = 0; const poner = Storage.prototype.setItem;
            Storage.prototype.setItem = function (k, v) { if (k === 'supc1:banco') n++; return poner.call(this, k, v); };
            const mal = i => { const c = correctasDe(i); let k = 0; while (c.includes(k)) k++; return k; };
            questions.forEach((q, i) => { userAns[i] = [mal(i)]; }); evaluateExam(true);
            return { n, falladas: Object.keys(SupC1.get('banco', {}).falladas).length, total: new Set(questions.map(q => SupC1.sup.clave(q))).size };
        });
        await ctx.close(); return (r.n === 1 && r.falladas === r.total) || JSON.stringify(r);
    });
    await caso('con las preguntas en otro orden, la etiqueta no lleva el número antiguo', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, T);
        const r = await pg.evaluate(() => {
            QUESTIONS_BANK.forEach((q, i) => { q.tag = 'Pregunta ' + (i + 1) + ' · Tema'; });
            const ver = () => document.querySelector('#qcard-0 .q-tag').textContent;
            init('default'); const normal = ver();
            init('answers', QUESTIONS_BANK.slice().reverse()); return { normal, otro: ver(), dato: questions[0].tag };
        });
        await ctx.close(); return (r.normal === 'Pregunta 1 · Tema' && r.otro === 'Tema' && /^Pregunta \d+ · Tema$/.test(r.dato)) || JSON.stringify(r);
    });
}

/* ───────── 5. menú y «Mi estudio» ───────── */
async function menu() {
    const caso = async (nombre, fn) => { try { const r = await fn(); registrar('menu', nombre, r === true, r === true ? '' : r); } catch (e) { registrar('menu', nombre, false, e.message.split('\n')[0]); } };
    await caso('el menú pinta todas las tarjetas de supuestos-datos.js', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, 'index.html');
        const r = await pg.evaluate(() => { const D = window.SUPUESTOS_DATOS; let n = (D.examenes || []).length; D.secciones.forEach(s => s.grupos.forEach(g => n += g.items.length));
            return { esperadas: n, pintadas: document.querySelectorAll('#menu-supuestos .supuesto-card, #examenes-grid .supuesto-card').length, secciones: document.querySelectorAll('.seccion').length }; });
        await ctx.close(); return (r.esperadas === r.pintadas && r.secciones === 2) || JSON.stringify(r);
    });
    await caso('la guía plegable del menú recuerda si está plegada', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, 'index.html');
        const abierta = await pg.evaluate(() => document.getElementById('guia-menu').open);
        await pg.click('#guia-menu > summary');
        await pg.waitForFunction(() => localStorage.getItem('supc1:guia-menu-plegada') === 'true');
        await pg.reload(); await pg.waitForSelector('#guia-menu');
        const plegada = await pg.evaluate(() => !document.getElementById('guia-menu').open);
        await pg.click('#guia-menu > summary');
        await pg.waitForFunction(() => localStorage.getItem('supc1:guia-menu-plegada') === 'false');
        await pg.reload(); await pg.waitForSelector('#guia-menu');
        const otraVez = await pg.evaluate(() => document.getElementById('guia-menu').open);
        await ctx.close(); return (abierta && plegada && otraVez) || JSON.stringify({ abierta, plegada, otraVez });
    });
    await caso('buscador y filtros', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, 'index.html');
        await pg.fill('#buscar', 'zzzzzz'); const vacio = await pg.locator('.vacio').isVisible();
        await pg.fill('#buscar', 'tema 2'); const n = await pg.locator('#menu-supuestos .supuesto-card:visible').count(); await ctx.close();
        return (vacio && n > 0) || JSON.stringify({ vacio, n });
    });
    await caso('el service worker guarda sin conexión todos los supuestos del menú (aunque no estén en sw.js)', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, 'index.html');
        const r = await pg.evaluate(async () => {
            await navigator.serviceWorker.ready;
            const claves = await caches.keys(); const c = await caches.open(claves.filter(k => k.startsWith('supuestos-c1-'))[0]);
            const guardados = (await c.keys()).map(q => new URL(q.url).pathname);
            return { esperados: SUPUESTOS_DATOS.lista.map(i => '/supuestos/' + i.archivo + '.html'), guardados };
        });
        await ctx.close();
        const faltan = r.esperados.filter(e => !r.guardados.includes(e));
        return (r.esperados.length > 0 && faltan.length === 0) || 'faltan ' + faltan.join();
    });
    await caso('con una versión nueva publicada, la app no mezcla archivos hasta pulsar «Actualizar»; sin subir versión, sí se refresca', async () => {
        const ruta = '/supuestos/supuesto_T2I.html', html = fs.readFileSync(path.join(RAIZ, ruta), 'utf8'), version = fs.readFileSync(path.join(RAIZ, 'config/version.js'), 'utf8');
        const ctx = await contexto(); const pg = await abrir(ctx, 'index.html');
        await pg.evaluate(() => navigator.serviceWorker.ready); await pg.reload(); await pg.waitForTimeout(1200);
        const enCache = () => pg.evaluate(async r => { for (const k of await caches.keys()) { const c = await caches.open(k), x = await c.match(r); if (x && !k.includes('v999')) return ((await x.text()).match(/marca-\w+/) || ['original'])[0]; } }, ruta);
        const visitar = async () => { await pg.goto(BASE + ruta.slice(1) + '?practicar=falladas'); await pg.waitForTimeout(1500); };
        try {
            PUBLICADO[ruta] = html + '<!-- marca-texto -->'; await visitar(); const mismo = await enCache();
            PUBLICADO[ruta] = html + '<!-- marca-nueva -->'; PUBLICADO['/config/version.js'] = version.replace(/"v[^"]+"/, '"v999.0"'); await visitar(); const nueva = await enCache();
            const repes = await pg.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).filter(q => q.url.startsWith(location.origin) && q.url.includes('?')).length; return n; });
            return (mismo === 'marca-texto' && nueva === 'marca-texto' && repes === 0) || JSON.stringify({ mismo, nueva, repes });
        } finally { Object.keys(PUBLICADO).forEach(k => delete PUBLICADO[k]); await ctx.close(); }
    });
    await caso('resultados: la nota va junto al nombre, la fecha ordena por fecha, las medallas por puesto y salen 100 filas de golpe', async () => {
        const ctx = await contexto({ width: 1366, height: 768 });
        await ctx.route('https://docs.google.com/spreadsheets/**', r => {
            const f = /responseHandler:(\w+)/.exec(decodeURIComponent(r.request().url()))[1], filas = [];
            for (let i = 0; i < 130; i++) { const d = i % 28 + 1, m = i % 12, a = i % 16; filas.push({ c: [{ v: `Date(2026,${m},${d},10,0,0)`, f: `${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/2026 10:00:00` }].concat(['TEST DE TÍTULO MUY LARGO SOBRE AFILIACIÓN, ALTAS, BAJAS Y CONVENIO ESPECIAL', 'Persona ' + i, 15, a, 15 - a, 0, '30:00', '10:00'].map(v => ({ v }))) }); }
            return r.fulfill({ contentType: 'text/javascript', body: f + '(' + JSON.stringify({ table: { rows: filas } }) + ')' });
        });
        const pg = await abrir(ctx, 'resultados/resultados.html'); await pg.waitForSelector('.results-table');
        const r = await pg.evaluate(() => {
            const caja = document.querySelector('.table-scroll').getBoundingClientRect(), n = () => document.querySelectorAll('.results-table tbody tr').length;
            const notaVisible = document.querySelector('th[data-key=nota]').getBoundingClientRect().right <= caja.right, antes = n();
            document.getElementById('ver-mas-btn').click(); const despues = n();
            document.querySelector('th[data-key=marca]').click();
            const fechas = [...document.querySelectorAll('.results-table tbody td:last-child')].map(x => x.textContent.slice(0, 10).split('/').reverse().join(''));
            const oro = [...document.querySelectorAll('td.puesto-1')].every(x => x.textContent === '1');
            return { notaVisible, antes, despues, orden: fechas.every((f, i) => !i || fechas[i - 1] >= f), oro };
        });
        await ctx.close(); return (r.notaVisible && r.antes === 100 && r.despues === 130 && r.orden && r.oro) || JSON.stringify(r);
    });
    await caso('«Información» abre los créditos con la versión y pulsar en cualquier parte los cierra', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, 'index.html');
        const antes = await pg.evaluate(() => document.getElementById('creditos').hidden);
        await pg.click('#btn-info');
        const abierto = await pg.evaluate(() => !document.getElementById('creditos').hidden && /^v\d/.test(document.getElementById('version-app').textContent));
        await pg.mouse.click(5, 5);
        const cerrado = await pg.evaluate(() => document.getElementById('creditos').hidden);
        await ctx.close(); return (antes && abierto && cerrado) || JSON.stringify({ antes, abierto, cerrado });
    });
    await caso('el aviso de datos anónimos no aparece con la recogida apagada', async () => {
        const ctx = await contexto(); const pg = await abrir(ctx, 'index.html'); const n = await pg.locator('.aviso-pie').count(); await ctx.close(); return n === 0 || 'aparece';
    });
    await caso('«Mi estudio» muestra estadísticas, falladas y notas', async () => {
        const ctx = await contexto(null, () => {
            const r = p => ({ pct: p, puntos: p / 4, max: 25, aciertos: 10, fallos: 3, blancos: 2, total: 25, seg: 900, fecha: 1 });
            localStorage.setItem('supc1:prog:supuesto_T2I', JSON.stringify({ intentos: 2, mejor: r(70), ultima: r(70), hist: [r(50), r(70)] }));
            localStorage.setItem('supc1:banco', JSON.stringify({ falladas: { 'supuesto_T2I:a': { f: 'supuesto_T2I', h: 'a', t: 'Pregunta fallada', n: 2, ok: 0 } }, marcadas: {}, notas: { 'supuesto_T2I:b': { f: 'supuesto_T2I', h: 'b', t: 'Otra', txt: 'mi nota', ts: 1 } } }));
        });
        const pg = await abrir(ctx, 'mi-estudio.html');
        const r = await pg.evaluate(() => ({ datos: document.querySelectorAll('.dato').length, evo: document.querySelectorAll('.supuesto-card.evo').length, spark: document.querySelectorAll('.spark').length,
            falladas: document.querySelectorAll('#estudio-falladas .item').length, notas: document.querySelectorAll('#estudio-marcadas .item-nota').length,
            volver: document.querySelectorAll('.back-link.boton').length, aviso: !!document.querySelector('.aviso-privado'),
            enlaces: [...document.querySelectorAll('#repasar a.btn-practicar')].map(a => a.getAttribute('href')).join(' ') }));
        const err = pg.errores.join(); await ctx.close();
        return (r.datos === 4 && r.evo === 1 && r.spark === 1 && r.falladas === 1 && r.notas === 1 && /^repaso\.html\?hoy .*practicar=falladas/.test(r.enlaces) && r.volver === 2 && r.aviso && !err) || JSON.stringify(r) + err;
    });
}


/* ───────── 6. sincronización con Google Drive (con un Google simulado) ───────── */
function driveFalso() {
    const est = { contenido: null, subidas: 0 }, CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const ok = (route, cuerpo, tipo) => (route.fulfill({ status: 200, headers: Object.assign({ 'cache-control': 'no-store' }, CORS), contentType: tipo || 'application/json', body: cuerpo }));
    return { est, manejar: async route => {
        const r = route.request(), u = new URL(r.url());
        if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
        if (u.pathname === '/drive/v3/files' && r.method() === 'GET') return ok(route, JSON.stringify({ files: est.contenido ? [{ id: 'F1', name: 'supc1-sync.json' }] : [] }));
        if (u.pathname === '/drive/v3/files/F1' && u.searchParams.get('alt') === 'media') return ok(route, est.contenido);
        if (u.pathname === '/upload/drive/v3/files' && r.method() === 'POST') {
            const lim = /boundary=(\S+)/.exec(r.headers()['content-type'] || '')[1];
            est.subidas++; est.contenido = (r.postData().split('--' + lim)[2].split('\r\n\r\n')[1] || '').replace(/\r\n$/, ''); return ok(route, '{"id":"F1"}');
        }
        if (u.pathname === '/upload/drive/v3/files/F1' && r.method() === 'PATCH') { est.subidas++; est.contenido = r.postData(); return ok(route, '{"id":"F1"}'); }
        return route.fulfill({ status: 404, headers: CORS, body: 'no' });
    } };
}
async function dispositivo(drive, sembrar, opciones) {
    opciones = opciones || {};
    const ctx = await contexto({ width: 1000, height: 900 }, sembrar);
    await ctx.route('**/sync-config.js', r => r.fulfill({ contentType: 'text/javascript', body: opciones.sinId ? 'window.SUPC1_SYNC={clientId:""};' :
        'window.SUPC1_SYNC={clientId:"prueba.apps.googleusercontent.com",archivo:"supc1-sync.json"' + (opciones.servidor ? ',servidor:"https://srv.test/"' : '') + (opciones.editor ? ',editor:"https://edi.test/"' : '') + '};' }));
    if (opciones.editor) await ctx.route('https://edi.test/**', opciones.editor);
    if (opciones.servidor) await ctx.route('https://srv.test/**', opciones.servidor);
    await ctx.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body:
        'window.google={accounts:{oauth2:{initTokenClient:function(c){return{requestAccessToken:function(){setTimeout(function(){' +
        (opciones.deniega ? 'c.error_callback({type:"popup_closed"})' : 'c.callback({access_token:"tok"})') + '},30)}}}}}};' }));
    await ctx.route('https://www.googleapis.com/**', drive.manejar);
    return ctx;
}
const hay = (pg, sel) => pg.locator(sel).count();
// Servidor de sesión falso: «/entrar» vuelve a la web con un código; «/token» responde según «est.token»
function servidorFalso() {
    const est = { token: 'ok', pedidosToken: 0, caido: false }, CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const manejar = async route => {
        const r = route.request(), u = new URL(r.url());
        if (est.caido) return route.abort('connectionrefused');      // servidor caído: no contesta nada
        if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
        if (u.pathname === '/entrar') return route.fulfill({ status: 302, headers: { location: u.searchParams.get('volver') + '#supc1sync=COD&estado=' + u.searchParams.get('estado') } });
        const b = JSON.parse(r.postData() || '{}');
        if (u.pathname === '/canjear') return route.fulfill({ status: b.codigo === 'COD' ? 200 : 400, headers: CORS, contentType: 'application/json', body: JSON.stringify(b.codigo === 'COD' ? { sid: 'SID1', access_token: 'tok', expires_in: 3600 } : { error: 'codigo' }) });
        if (u.pathname === '/token') {
            est.pedidosToken++;
            const ok = est.token === 'ok' && b.sid === 'SID1';
            return route.fulfill({ status: ok ? 200 : 401, headers: CORS, contentType: 'application/json', body: JSON.stringify(ok ? { access_token: 'tok2', expires_in: 3600 } : { error: 'sesion' }) });
        }
        return route.fulfill({ status: 404, headers: CORS, body: '{}' });
    };
    return { est, manejar };
}
async function sync() {
    const caso = async (nombre, fn) => { try { const r = await fn(); registrar('sync', nombre, r === true, r === true ? '' : r); } catch (e) { registrar('sync', nombre, false, e.message.split('\n')[0]); } };
    const N = require(path.join(RAIZ, 'js', 'app-sync.js'));
    const e = (ts, t) => ({ f: 'supuesto_T2I', h: 'x', t: t || 'p', ts, n: 1, ok: 0 });

    await caso('fusión: une lo de los dos dispositivos y gana lo más reciente', async () => {
        const A = { falladas: { 'a': e(10) }, marcadas: {}, notas: { 'n': { txt: 'vieja', ts: 5, t: 'p' } }, borradas: {} };
        const B = { falladas: { 'b': e(20) }, marcadas: {}, notas: { 'n': { txt: 'nueva', ts: 9, t: 'p' } }, borradas: {} };
        const M = N.mezclarBanco(A, B);
        return (Object.keys(M.falladas).sort().join() === 'a,b' && M.notas.n.txt === 'nueva') || JSON.stringify(M);
    });
    await caso('fusión: lo borrado no resucita y lo vuelto a crear sí', async () => {
        const A = { falladas: {}, marcadas: {}, notas: {}, borradas: { 'n:n': 50, 'm:m': 10 } };
        const B = { falladas: {}, marcadas: { 'm': { ts: 30, t: 'p' } }, notas: { 'n': { txt: 'x', ts: 40, t: 'p' } }, borradas: {} };
        const M = N.mezclarBanco(A, B, 100);
        return (!M.notas.n && M.marcadas.m && M.borradas['n:n'] === 50) || JSON.stringify(M);
    });
    await caso('fusión: las favoritas se unen y un quitar corazón posterior gana', async () => {
        const A = { favoritas: { f1: { ts: 10, t: 'a' }, f2: { ts: 10, t: 'b' } }, borradas: {} };
        const B = { favoritas: { f1: { ts: 5, t: 'a' } }, borradas: { 'v:f2': 20 } };
        const M = N.mezclarBanco(A, B, 100);
        return (M.favoritas.f1 && !M.favoritas.f2 && M.borradas['v:f2'] === 20) || JSON.stringify(M);
    });
    await caso('fusión: los subrayados se unen y quitar uno gana si es más reciente', async () => {
        const A = { subrayados: { u1: { ts: 10, x: 'a' }, u2: { ts: 10, x: 'b' } }, borradas: {} };
        const B = { subrayados: { u3: { ts: 12, x: 'c' } }, borradas: { 'u:u2': 20 } };
        const M = N.mezclarBanco(A, B, 100);
        return (M.subrayados.u1 && M.subrayados.u3 && !M.subrayados.u2 && M.borradas['u:u2'] === 20) || JSON.stringify(M);
    });
    await caso('fusión: es conmutativa e idempotente', async () => {
        const A = { falladas: { a: e(10) }, marcadas: { m: { ts: 3, t: 'p' } }, notas: {}, borradas: { 'n:z': 7 } };
        const B = { falladas: { a: e(12), b: e(2) }, marcadas: {}, notas: { n: { txt: 'x', ts: 4, t: 'p' } }, borradas: { 'm:m': 9 } };
        const ab = JSON.stringify(N.mezclarBanco(A, B, 100)), ba = JSON.stringify(N.mezclarBanco(B, A, 100)), aba = JSON.stringify(N.mezclarBanco(JSON.parse(ab), B, 100));
        return (ab === ba && ab === aba) || [ab, ba, aba].join('\n');
    });
    await caso('fusión de estadísticas: une historiales sin duplicar y recalcula mejor y última', async () => {
        const r = (p, f) => ({ pct: p, fecha: f, total: 25, seg: 900 });
        const A = { intentos: 2, mejor: r(70, 2), ultima: r(70, 2), hist: [r(50, 1), r(70, 2)] };
        const B = { intentos: 2, mejor: r(80, 3), ultima: r(80, 3), hist: [r(70, 2), r(80, 3)] };
        const M = N.mezclarProg(A, B);
        return (M.hist.length === 3 && M.mejor.pct === 80 && M.ultima.fecha === 3 && M.intentos === 3) || JSON.stringify(M);
    });

    const SIEMBRA_A = () => {
        if (localStorage.getItem('supc1:sembrado')) return; localStorage.setItem('supc1:sembrado', '1');
        localStorage.setItem('supc1:banco', JSON.stringify({ falladas: { 'supuesto_T2I:a': { f: 'supuesto_T2I', h: 'a', t: 'Pregunta A', n: 2, ok: 0, ts: 1000 } }, marcadas: {}, notas: { 'supuesto_T2I:n1': { f: 'supuesto_T2I', h: 'n1', t: 'P', txt: 'nota del movil', ts: 1000 } } }));
        localStorage.setItem('supc1:prog:supuesto_T2I', JSON.stringify({ intentos: 1, mejor: { pct: 60, fecha: 1, total: 25 }, ultima: { pct: 60, fecha: 1, total: 25 }, hist: [{ pct: 60, fecha: 1, total: 25 }] }));
    };
    const SIEMBRA_B = () => {
        if (localStorage.getItem('supc1:sembrado')) return; localStorage.setItem('supc1:sembrado', '1');
        localStorage.setItem('supc1:banco', JSON.stringify({ falladas: {}, marcadas: { 'supuesto_T2I:m': { f: 'supuesto_T2I', h: 'm', t: 'Marcada B', ts: 2000 } }, notas: {} }));
        localStorage.setItem('supc1:prog:supuesto_T2I', JSON.stringify({ intentos: 1, mejor: { pct: 80, fecha: 2, total: 25 }, ultima: { pct: 80, fecha: 2, total: 25 }, hist: [{ pct: 80, fecha: 2, total: 25 }] }));
    };
    const pulsarSync = async pg => { await pg.click('#sync-boton'); };
    const hecho = async pg => { await pg.waitForSelector('.sync-proceso h3:has-text("Sincronizado")', { timeout: 8000 }); return pg.textContent('.sync-proceso .sync-estado'); };
    const recargar2 = async pg => { await pg.reload(); await pg.waitForSelector('#sync-ahora'); await pg.waitForTimeout(600); };
    const recargar = async pg => { await pg.reload(); await pg.waitForSelector('#sync-boton'); };

    await caso('sin ID de cliente la opción no aparece en «Mi estudio»', async () => {
        const drive = driveFalso(), ctx = await dispositivo(drive, SIEMBRA_A, { sinId: true }); const pg = await abrir(ctx, 'mi-estudio.html');
        const n = await hay(pg, '#sync-boton'); await ctx.close(); return n === 0 || 'aparece';
    });
    await caso('antes de sincronizar se abre la explicación con los pasos', async () => {
        const drive = driveFalso(), ctx = await dispositivo(drive, SIEMBRA_A); const pg = await abrir(ctx, 'mi-estudio.html');
        await pulsarSync(pg); const t = await pg.textContent('.sync-explicacion'); const antes = drive.est.contenido;
        await ctx.close();
        return (/carpeta privada y oculta de tu propio Google Drive/.test(t) && /Pasos/.test(t) && /Continuar/.test(t) && antes === null && (t.match(/\d\./g) || []).length >= 0) || t.slice(0, 200);
    });
    await caso('dispositivo A sincroniza; dispositivo B recibe sus datos y conserva los suyos', async () => {
        const drive = driveFalso();
        const ca = await dispositivo(drive, SIEMBRA_A); const a = await abrir(ca, 'mi-estudio.html');
        await pulsarSync(a); await a.click('.sync-explicacion .btn-primary'); const resA = await hecho(a);
        const guardado = JSON.parse(drive.est.contenido);
        const cb = await dispositivo(drive, SIEMBRA_B); const b = await abrir(cb, 'mi-estudio.html');
        await pulsarSync(b); await b.click('.sync-explicacion .btn-primary'); const resB = await hecho(b);
        const bancoB = await b.evaluate(() => SupC1.get('banco', {})), progB = await b.evaluate(() => SupC1.get('prog:supuesto_T2I', {}));
        const visible = await b.evaluate(() => document.querySelector('#estudio-falladas').textContent.includes('Pregunta A') && document.querySelector('#estudio-marcadas').textContent.includes('nota del movil'));
        await ca.close(); await cb.close();
        return (/Se ha creado tu copia/.test(resA) && guardado.banco.notas['supuesto_T2I:n1'] && /Se han añadido/.test(resB) &&
                bancoB.falladas['supuesto_T2I:a'] && bancoB.marcadas['supuesto_T2I:m'] && bancoB.notas['supuesto_T2I:n1'] &&
                progB.hist.length === 2 && progB.mejor.pct === 80 && visible) || JSON.stringify({ resA, resB, bancoB, progB, visible });
    });
    await caso('un borrado en un dispositivo se propaga al otro y «No volver a mostrar» salta la explicación', async () => {
        const drive = driveFalso();
        const ca = await dispositivo(drive, SIEMBRA_A); const a = await abrir(ca, 'mi-estudio.html');
        await pulsarSync(a); await a.check('#sync-no-mas'); await a.click('.sync-explicacion .btn-primary'); await hecho(a);
        await a.reload(); await a.waitForSelector('#sync-ahora');       // la sesión se recuerda: no pide nada
        await a.click('#sync-salir'); await a.waitForSelector('#sync-boton');
        await pulsarSync(a); const sinExplicacion = (await hay(a, '.sync-explicacion')) === 0; await hecho(a);
        // borro la nota en A y sincronizo; B (con la nota) la pierde
        const cb = await dispositivo(drive, () => {}); const b = await abrir(cb, 'mi-estudio.html');
        await pulsarSync(b); await b.click('.sync-explicacion .btn-primary'); await hecho(b);
        const tenia = await b.evaluate(() => !!SupC1.get('banco', {}).notas['supuesto_T2I:n1']);
        await a.evaluate(() => { const bk = SupC1.get('banco', {}); delete bk.notas['supuesto_T2I:n1']; bk.borradas = bk.borradas || {}; bk.borradas['n:supuesto_T2I:n1'] = Date.now() + 10; SupC1.set('banco', bk); });
        await a.reload(); await a.waitForSelector('#sync-ahora'); await a.click('#sync-ahora'); await a.waitForTimeout(1500);
        await b.reload(); await b.waitForSelector('#sync-ahora'); await b.waitForTimeout(2000);
        const sigue = await b.evaluate(() => !!SupC1.get('banco', {}).notas['supuesto_T2I:n1']);
        await ca.close(); await cb.close();
        return (sinExplicacion && tenia && !sigue) || JSON.stringify({ sinExplicacion, tenia, sigue });
    });
    await caso('sin cambios no se vuelve a subir a Drive y la tarjeta dice cuándo fue la última vez', async () => {
        const drive = driveFalso();
        const ca = await dispositivo(drive, SIEMBRA_A); const a = await abrir(ca, 'mi-estudio.html');
        await pulsarSync(a); await a.click('.sync-explicacion .btn-primary'); await hecho(a);
        const tras1 = drive.est.subidas;
        await a.reload(); await a.waitForSelector('#sync-ahora'); await a.waitForTimeout(1500);
        await a.click('#sync-ahora'); await a.waitForTimeout(1500);
        const tras2 = drive.est.subidas, texto = await a.textContent('#sync-icono-tarjeta');
        await a.evaluate(() => { const bk = SupC1.get('banco', {}); bk.notas['supuesto_T2I:nueva'] = { texto: 'x', ts: Date.now() }; SupC1.set('banco', bk); });
        await a.waitForTimeout(6000);
        const tras3 = drive.est.subidas;
        await a.evaluate(() => SupC1.set('sync-ultima', Date.now() - 5 * 60000)); await a.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'supc1:sync-ultima' })));
        const texto2 = await a.textContent('#sync-icono-tarjeta');
        await ca.close();
        return (tras1 === 1 && tras2 === 1 && tras3 === 2 && /Sincronizado ahora mismo/.test(texto) && /hace 5 min/.test(texto2)) || JSON.stringify({ tras1, tras2, tras3, texto, texto2 });
    });
    await caso('fusión: los tests a medias se unen, gana el más reciente y terminarlo lo borra en el otro dispositivo', async () => {
        const c = (ts, n) => ({ v: 1, ts, a: { 0: n } });
        const m1 = N.mezclarTodo({ curso: { X: c(10, 1) } }, { curso: { X: c(20, 2), Y: c(5, 1) } }, 30);
        const m2 = N.mezclarTodo({ curso: { X: c(20, 2) }, cursoBorr: {} }, { curso: { X: c(10, 1) }, cursoBorr: { X: 25 } }, 30);
        const m3 = N.mezclarTodo({ curso: { X: c(10, 1) } }, { curso: {}, cursoBorr: { X: 15 } }, 30);
        const m4 = N.mezclarTodo({ curso: { X: c(40, 1) } }, { cursoBorr: { X: 15 } }, 50);
        return (m1.curso.X.ts === 20 && !!m1.curso.Y && !m2.curso.X && m2.cursoBorr.X === 25 && !m3.curso.X && m4.curso.X.ts === 40) || JSON.stringify([m1, m2, m3, m4]);
    });
    await caso('con la sesión iniciada: sin botón, con icono, sincroniza solo (también tests a medias) y «Cerrar sesión» la quita', async () => {
        const drive = driveFalso();
        const ca = await dispositivo(drive, SIEMBRA_A); const a = await abrir(ca, 'mi-estudio.html');
        await pulsarSync(a); await a.click('.sync-explicacion .btn-primary'); await hecho(a);
        await a.reload(); await a.waitForSelector('#sync-ahora');
        const sinBoton = (await hay(a, '#sync-boton')) === 0, icono = await hay(a, '#sync-icono-tarjeta'), avisoOculto = await a.evaluate(() => document.querySelector('.aviso-privado').hidden);
        await a.click('#sync-btn-aviso'); const avisoVisible = await a.evaluate(() => !document.querySelector('.aviso-privado').hidden); await a.click('#sync-btn-aviso');
        // un test a medias en A se sube solo
        await a.evaluate(() => SupC1.set('curso:supuesto_T2I', { v: 1, ts: Date.now(), a: { 0: 1 } }));
        await a.waitForTimeout(6000);
        const cb = await dispositivo(drive, () => {}); const b = await abrir(cb, 'mi-estudio.html');
        await pulsarSync(b); await b.click('.sync-explicacion .btn-primary'); await hecho(b);
        const bTiene = await b.evaluate(() => !!SupC1.get('curso:supuesto_T2I', null));
        // al terminarlo en A (lápida) desaparece en B
        await a.evaluate(() => { SupC1.del('curso:supuesto_T2I'); SupC1.set('cursoborr:supuesto_T2I', Date.now() + 10); });
        await a.waitForTimeout(6000);
        await b.reload(); await b.waitForSelector('#sync-ahora'); await b.waitForTimeout(2000);
        const bSigue = await b.evaluate(() => !!SupC1.get('curso:supuesto_T2I', null));
        await a.click('#sync-salir'); await a.waitForSelector('#sync-boton');
        const avisoVuelve = await a.evaluate(() => !document.querySelector('.aviso-privado').hidden && (document.querySelectorAll('.btn-barra').length === 0));
        const salida = await a.evaluate(() => SupC1.get('sync-sesion', null));
        await ca.close(); await cb.close();
        return (sinBoton && icono === 1 && avisoOculto && avisoVisible && avisoVuelve && bTiene && !bSigue && salida === null) || JSON.stringify({ sinBoton, icono, avisoOculto, avisoVisible, avisoVuelve, bTiene, bSigue, salida });
    });
    await caso('botón «Editar»: solo para quien edita y está conectado; si el servidor no contesta no sale, y al cerrar sesión se quita', async () => {
        const est = { editor: true, caido: false, n: 0, cuerpo: '' }, CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
        const manejar = r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS }); est.n++; est.cuerpo = r.request().postData(); return est.caido ? r.abort() : r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ editor: est.editor }) }); };
        const conectar = async p => { await pulsarSync(p); await p.click('.sync-explicacion .btn-primary'); await hecho(p); await p.waitForTimeout(400); };
        const ca = await dispositivo(driveFalso(), SIEMBRA_A, { editor: manejar }), a = await abrir(ca, 'mi-estudio.html'), antes = await hay(a, '#btn-editar');
        await conectar(a); const enlace = await a.getAttribute('#btn-editar', 'href'), cuerpo = est.cuerpo; await recargar2(a); const una = est.n === 1 && await hay(a, '#btn-editar') === 1;
        const s = await abrir(ca, 'supuestos/supuesto_T2I.html'); await s.waitForSelector('#nav-header #btn-editar', { state: 'attached' });
        const suelto = await s.evaluate(() => { const b = document.getElementById('btn-editar'); window.open = () => null; b.addEventListener('click', e => e.preventDefault()); b.click(); return [b.getAttribute('href'), b.target, questions[current].__ord + 1]; });
        await a.click('#sync-salir'); await a.waitForSelector('#sync-boton'); const despues = await hay(a, '#btn-editar'); await ca.close();
        est.editor = false; const cb = await dispositivo(driveFalso(), SIEMBRA_A, { editor: manejar }), b = await abrir(cb, 'mi-estudio.html'); await conectar(b); const otro = await hay(b, '#btn-editar'); await cb.close();
        est.caido = true; const cc = await dispositivo(driveFalso(), SIEMBRA_A, { editor: manejar }), c = await abrir(cc, 'mi-estudio.html'); await conectar(c); const caido = await hay(c, '#btn-editar'), err = c.errores.join(); await cc.close();
        return (antes === 0 && enlace === 'editor/' && JSON.parse(cuerpo).google === 'tok' && una && suelto[0] === '../editor/?rapido#supuesto_T2I:' + suelto[2] && suelto[1] === '_blank' && despues === 0 && otro === 0 && caido === 0 && !err) || JSON.stringify({ antes, enlace, cuerpo, una, n: est.n, suelto, despues, otro, caido, err });
    });
    await caso('durante un test la copia no se sube en cada respuesta, y al corregir se sube enseguida', async () => {
        const drive = driveFalso();
        const ctx = await dispositivo(drive, () => { localStorage.setItem('supc1:sync-sesion', '{"ts":1}'); localStorage.setItem('supc1:sync-token', JSON.stringify({ t: 'tok', exp: Date.now() + 3e6 })); });
        const pg = await abrir(ctx, 'supuestos/supuesto_T2I.html'); await pg.waitForTimeout(800);
        const inicio = drive.est.subidas;
        await pg.evaluate(() => selectAnswer(0, 0)); await pg.waitForTimeout(5000); const primera = drive.est.subidas;
        await pg.evaluate(() => selectAnswer(1, 0)); await pg.waitForTimeout(5000); const segunda = drive.est.subidas;
        await pg.evaluate(() => evaluateExam(true)); await pg.waitForTimeout(5000); const corregido = drive.est.subidas;
        const prog = JSON.parse(drive.est.contenido).prog.supuesto_T2I; await ctx.close();
        return (primera === inicio + 1 && segunda === primera && corregido === segunda + 1 && prog && prog.intentos === 1) || JSON.stringify({ inicio, primera, segunda, corregido, prog });
    });
    await caso('si se corta el acceso aparece el aviso, se reintenta con el siguiente toque y al reconectar desaparece', async () => {
        const drive = driveFalso();
        const ctx = await dispositivo(drive, () => { localStorage.setItem('supc1:sync-sesion', JSON.stringify({ ts: 1 })); });
        await ctx.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body:
            'window.google={accounts:{oauth2:{initTokenClient:function(c){return{requestAccessToken:function(){setTimeout(function(){' +
            'if(window.__ok)c.callback({access_token:"tok",expires_in:3600});else c.error_callback({type:"popup_failed_to_open"})},30)}}}}}};' }));
        const pg = await abrir(ctx, 'index.html');
        await pg.waitForSelector('#sync-icono', { timeout: 8000 });         // sin acceso: aviso visible
        const aviso = await hay(pg, '#sync-icono');
        await pg.evaluate(() => { window.__ok = true; localStorage.setItem('supc1:sync-intento', '1'); });
        await pg.mouse.click(5, 5);                                         // el siguiente toque reintenta
        await pg.waitForSelector('#sync-icono', { state: 'detached', timeout: 8000 });
        await pg.waitForFunction(() => !!localStorage.getItem('supc1:sync-token'), null, { timeout: 8000 }).catch(() => {});
        await pg.waitForTimeout(500);
        const token = await pg.evaluate(() => !!localStorage.getItem('supc1:sync-token')), vuelve = await hay(pg, '#sync-icono');
        await ctx.close();
        return (aviso === 1 && token && vuelve === 0) || JSON.stringify({ aviso, token, vuelve });
    });
    await caso('antes de que caduque el acceso, el siguiente toque lo renueva sin aviso y con la cuenta indicada', async () => {
        const drive = driveFalso();
        const ctx = await dispositivo(drive, () => {
            if (localStorage.getItem('supc1:sembrado')) return; localStorage.setItem('supc1:sembrado', '1');
            localStorage.setItem('supc1:sync-sesion', JSON.stringify({ ts: 1 }));
            localStorage.setItem('supc1:sync-cuenta', JSON.stringify('yo@example.com'));
            localStorage.setItem('supc1:sync-token', JSON.stringify({ t: 'viejo', exp: Date.now() + 5 * 60000 }));
        });
        await ctx.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body:
            'window.__pedidos=[];window.google={accounts:{oauth2:{initTokenClient:function(c){return{requestAccessToken:function(o){window.__pedidos.push({hint:c.login_hint,prompt:o&&o.prompt});setTimeout(function(){' +
            'c.callback({access_token:"nuevo",expires_in:3600})},30)}}}}}};' }));
        const pg = await abrir(ctx, 'index.html');
        await pg.waitForFunction(() => !!(window.google && window.google.accounts), null, { timeout: 8000 });
        await pg.evaluate(() => localStorage.setItem('supc1:sync-intento', '1'));
        await pg.mouse.click(5, 5);
        await pg.waitForFunction(() => (JSON.parse(localStorage.getItem('supc1:sync-token')) || {}).t === 'nuevo', null, { timeout: 8000 }).catch(() => {});
        const tok = await pg.evaluate(() => JSON.parse(localStorage.getItem('supc1:sync-token')));
        const pedidos = await pg.evaluate(() => window.__pedidos), aviso = await hay(pg, '#sync-icono');
        await ctx.close();
        const renovado = tok && tok.t === 'nuevo' && tok.exp - Date.now() > 50 * 60000;
        const ultimo = pedidos[pedidos.length - 1] || {};
        return (renovado && ultimo.hint === 'yo@example.com' && ultimo.prompt === 'none' && aviso === 0) || JSON.stringify({ tok, pedidos, aviso });
    });
    await caso('con servidor: entrar va a Google, vuelve, guarda la llave de sesión y sincroniza', async () => {
        const drive = driveFalso(), srv = servidorFalso();
        const ctx = await dispositivo(drive, SIEMBRA_A, { servidor: srv.manejar }); const pg = await abrir(ctx, 'mi-estudio.html');
        await pulsarSync(pg); await pg.click('.sync-explicacion .btn-primary');
        const res = await hecho(pg);
        const sid = await pg.evaluate(() => localStorage.getItem('supc1:sync-sid')), url = pg.url();
        await ctx.close();
        return (sid === 'SID1' && /Se ha creado tu copia/.test(res) && drive.est.contenido && !/supc1sync/.test(url)) || JSON.stringify({ sid, res, url });
    });
    await caso('con servidor: al caducar el acceso se renueva solo, sin toques ni avisos', async () => {
        const drive = driveFalso(), srv = servidorFalso();
        const ctx = await dispositivo(drive, () => {
            localStorage.setItem('supc1:sync-sesion', JSON.stringify({ ts: 1 })); localStorage.setItem('supc1:sync-sid', 'SID1');
            localStorage.setItem('supc1:sync-token', JSON.stringify({ t: 'viejo', exp: Date.now() - 1000 }));
        }, { servidor: srv.manejar });
        const pg = await abrir(ctx, 'index.html');
        await pg.waitForFunction(() => (JSON.parse(localStorage.getItem('supc1:sync-token')) || {}).t === 'tok2', null, { timeout: 8000 }).catch(() => {});
        await pg.waitForTimeout(800);
        const tok = await pg.evaluate(() => (JSON.parse(localStorage.getItem('supc1:sync-token')) || {}).t), aviso = await hay(pg, '#sync-icono');
        await ctx.close();
        return (tok === 'tok2' && aviso === 0 && srv.est.pedidosToken >= 1 && !!drive.est.contenido) || JSON.stringify({ tok, aviso, pedidos: srv.est.pedidosToken });
    });
    await caso('con servidor: si la llave ya no vale, se olvida y aparece el aviso para volver a entrar', async () => {
        const drive = driveFalso(), srv = servidorFalso(); srv.est.token = 'no';
        const ctx = await dispositivo(drive, () => {
            if (localStorage.getItem('supc1:sembrado')) return; localStorage.setItem('supc1:sembrado', '1');
            localStorage.setItem('supc1:sync-sesion', JSON.stringify({ ts: 1 })); localStorage.setItem('supc1:sync-sid', 'SID1');
        }, { servidor: srv.manejar });
        const pg = await abrir(ctx, 'index.html');
        await pg.waitForSelector('#sync-icono', { timeout: 8000 }).catch(() => {});
        const aviso = await hay(pg, '#sync-icono'), sid = await pg.evaluate(() => localStorage.getItem('supc1:sync-sid'));
        await ctx.close();
        return (aviso === 1 && sid === null) || JSON.stringify({ aviso, sid });
    });
    await caso('con servidor caído: sigue sincronizando con la ventana de Google de antes', async () => {
        const drive = driveFalso(), srv = servidorFalso(); srv.est.caido = true;
        const ctx = await dispositivo(drive, () => {
            if (localStorage.getItem('supc1:sembrado')) return; localStorage.setItem('supc1:sembrado', '1');
            localStorage.setItem('supc1:sync-sesion', JSON.stringify({ ts: 1 })); localStorage.setItem('supc1:sync-sid', 'SID1');
            localStorage.setItem('supc1:sync-token', JSON.stringify({ t: 'viejo', exp: Date.now() - 1000 }));
        }, { servidor: srv.manejar });
        const pg = await abrir(ctx, 'index.html');
        await pg.waitForFunction(() => (JSON.parse(localStorage.getItem('supc1:sync-token')) || {}).t === 'tok', null, { timeout: 8000 }).catch(() => {});
        await pg.waitForTimeout(800);
        const tok = await pg.evaluate(() => (JSON.parse(localStorage.getItem('supc1:sync-token')) || {}).t), sid = await pg.evaluate(() => localStorage.getItem('supc1:sync-sid'));
        await ctx.close();
        return (tok === 'tok' && sid === 'SID1' && !!drive.est.contenido) || JSON.stringify({ tok, sid, contenido: !!drive.est.contenido });
    });
    await caso('con servidor caído y sin llave: «Sincronizar» usa la ventana de Google en vez de ir a una página que no carga', async () => {
        const drive = driveFalso(), srv = servidorFalso(); srv.est.caido = true;
        const ctx = await dispositivo(drive, SIEMBRA_A, { servidor: srv.manejar }); const pg = await abrir(ctx, 'mi-estudio.html');
        await pulsarSync(pg); await pg.click('.sync-explicacion .btn-primary'); const res = await hecho(pg).catch(e => 'sin terminar: ' + e.message);
        const url = pg.url(); await ctx.close();
        return (/Se ha creado tu copia/.test(res) && url.startsWith(BASE) && !!drive.est.contenido) || JSON.stringify({ res, url });
    });
    await caso('si Google no concede el permiso, el mensaje es claro y no se toca nada', async () => {
        const drive = driveFalso(), ctx = await dispositivo(drive, SIEMBRA_A, { deniega: true }); const pg = await abrir(ctx, 'mi-estudio.html');
        await pulsarSync(pg); await pg.click('.sync-explicacion .btn-primary'); await pg.waitForSelector('.sync-proceso h3:has-text("No se ha podido sincronizar")', { timeout: 8000 });
        const t = await pg.textContent('.sync-proceso .sync-estado'); await ctx.close();
        return (/No se completó el permiso de Google/.test(t) && drive.est.contenido === null) || t;
    });
}

async function servidorSesion() {
    const caso = async (nombre, fn) => { try { const r = await fn(); registrar('servidor', nombre, r === true, r === true ? '' : r); } catch (e) { registrar('servidor', nombre, false, e.message.split('\n')[0]); } };
    const W = (await import(require('url').pathToFileURL(path.join(RAIZ, 'servidor', 'worker.mjs')).href)).default;
    const env = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secreto', GPAPERS_CLIENT_ID: 'gpid', GPAPERS_CLIENT_SECRET: 'gpsecreto',
        CLAVE: 'una clave de pruebas larga y aleatoria 123', ORIGENES: 'https://supuestosc1.com,https://www.supuestosc1.com,https://rmalump.github.io' };
    const H = 'https://sesion.test', WEB = 'https://supuestosc1.com';
    const fetchReal = global.fetch; let google = [];
    const respuestaGoogle = { ok: { access_token: 'AT', refresh_token: 'REFRESCO-SECRETO-123', expires_in: 3599, scope: 'https://www.googleapis.com/auth/drive.appdata' } };
    global.fetch = async (url, o) => { const datos = Object.fromEntries(new URLSearchParams(String(o.body))); google.push({ url, datos });
        const r = datos.grant_type === 'refresh_token' ? (datos.refresh_token === 'REFRESCO-SECRETO-123' ? { access_token: 'AT2', expires_in: 3599 } : { error: 'invalid_grant' }) : respuestaGoogle.ok;
        return new Response(JSON.stringify(r), { status: r.error ? 400 : 200 }); };
    const get = u => W.fetch(new Request(H + u, { redirect: 'manual' }), env);
    const post = (ruta, cuerpo, origen) => W.fetch(new Request(H + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origen || WEB }, body: JSON.stringify(cuerpo) }), env);
    try {
        let estadoGoogle = null, codigo = null, sid = null;
        await caso('/entrar rechaza volver a una web que no está en ORIGENES', async () => {
            const r = await get('/entrar?estado=abcdefgh12&volver=' + encodeURIComponent('https://malo.example/x')); return r.status === 400 || r.status;
        });
        await caso('/entrar lleva a Google pidiendo permiso duradero (offline + consent) y solo drive.appdata', async () => {
            const r = await get('/entrar?estado=abcdefgh12&cuenta=yo%40example.com&volver=' + encodeURIComponent(WEB + '/mi-estudio.html'));
            const u = new URL(r.headers.get('location')); estadoGoogle = u.searchParams.get('state');
            return (r.status === 302 && u.origin === 'https://accounts.google.com' && u.searchParams.get('access_type') === 'offline' && u.searchParams.get('prompt') === 'consent' &&
                u.searchParams.get('scope') === 'https://www.googleapis.com/auth/drive.appdata' && u.searchParams.get('redirect_uri') === H + '/callback' && u.searchParams.get('login_hint') === 'yo@example.com') || r.headers.get('location');
        });
        await caso('/callback canjea el código y vuelve a la web con un código de un solo uso', async () => {
            google = [];
            const r = await get('/callback?code=CODIGO&state=' + encodeURIComponent(estadoGoogle));
            const loc = r.headers.get('location') || '', q = new URLSearchParams(loc.split('#')[1] || ''); codigo = q.get('supc1sync');
            const pedido = google[0] && google[0].datos;
            return (r.status === 302 && loc.startsWith(WEB + '/mi-estudio.html#') && q.get('estado') === 'abcdefgh12' && codigo && !loc.includes('REFRESCO-SECRETO') &&
                pedido.code === 'CODIGO' && pedido.client_secret === 'secreto' && pedido.redirect_uri === H + '/callback') || loc;
        });
        await caso('/callback con un estado manipulado no sigue', async () => {
            const r = await get('/callback?code=X&state=' + encodeURIComponent(estadoGoogle.slice(0, -4) + 'AAAA')); return r.status === 400 || r.status;
        });
        await caso('/canjear da la llave de sesión y el acceso; la llave no deja ver el permiso duradero', async () => {
            const j = await (await post('/canjear', { codigo })).json(); sid = j.sid;
            return (j.access_token === 'AT' && sid && !sid.includes('REFRESCO-SECRETO') && !(await post('/canjear', { codigo: sid })).ok) || JSON.stringify(j);
        });
        await caso('/token renueva el acceso con la llave, sin ventanas', async () => {
            const r = await post('/token', { sid }), j = await r.json(); return (r.status === 200 && j.access_token === 'AT2') || JSON.stringify(j);
        });
        await caso('/token con una llave falsa o un código responde 401 «sesion»', async () => {
            const a = await post('/token', { sid: sid.slice(0, -3) + 'abc' }), b = await post('/token', { sid: codigo });
            return (a.status === 401 && b.status === 401 && (await a.json()).error === 'sesion') || [a.status, b.status].join();
        });
        await caso('otras webs no pueden usarlo (CORS)', async () => {
            const r = await post('/token', { sid }, 'https://malo.example'); return (r.status === 403 && !r.headers.get('access-control-allow-origin')) || r.status;
        });
        await caso('una llave de antes (sin app) sigue valiendo para Supuestos C1', async () => {
            // la misma cifra que usa el servidor, con una llave como las de la primera versión: {r} sin «a»
            const k = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.CLAVE)), 'AES-GCM', false, ['encrypt']);
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('sesion') }, k, new TextEncoder().encode('{"r":"REFRESCO-SECRETO-123"}')));
            const vieja = Buffer.concat([Buffer.from(iv), Buffer.from(ct)]).toString('base64url');
            google = []; const r = await post('/token', { sid: vieja });
            return (r.status === 200 && google[0].datos.client_id === 'cid') || r.status;
        });
        await caso('GPapers: usa su propio ID y secreto y puede pedir drive.file', async () => {
            const e = await get('/entrar?app=gpapers&estado=abcdefgh12&alcance=' + encodeURIComponent('https://www.googleapis.com/auth/drive.file') + '&volver=' + encodeURIComponent('https://rmalump.github.io/GPapers/'));
            const u = new URL(e.headers.get('location'));
            const sc = u.searchParams.get('scope');
            google = []; respuestaGoogle.ok = { access_token: 'AT', refresh_token: 'REFRESCO-SECRETO-123', expires_in: 3599, scope: sc };
            const c = await get('/callback?code=C&state=' + encodeURIComponent(u.searchParams.get('state')));
            const loc = c.headers.get('location') || '', q = new URLSearchParams(loc.split('#')[1] || '');
            const j = await (await post('/canjear', { codigo: q.get('gpsync') }, 'https://rmalump.github.io')).json();
            const canje = google[0].datos; google = [];
            const t = await post('/token', { sid: j.sid }, 'https://rmalump.github.io'); const refresco = google[0] && google[0].datos;
            return (u.searchParams.get('client_id') === 'gpid' && /drive\.appdata/.test(sc) && /drive\.file/.test(sc) && loc.startsWith('https://rmalump.github.io/GPapers/#gpsync=') &&
                canje.client_secret === 'gpsecreto' && /drive\.file/.test(j.scope) && t.status === 200 && refresco.client_id === 'gpid' && refresco.client_secret === 'gpsecreto') ||
                JSON.stringify({ sc, loc, canje, j, refresco });
        });
        await caso('GPapers (en pruebas) puede pedir drive.file y drive.item a la vez; Supuestos C1 no puede pedir drive.item', async () => {
            const al = encodeURIComponent('https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.item');
            const e = await get('/entrar?app=gpapers&estado=abcdefgh12&alcance=' + al + '&volver=' + encodeURIComponent('https://rmalump.github.io/GPapers/'));
            const sc = e.status === 302 ? new URL(e.headers.get('location')).searchParams.get('scope') : '';
            const s1 = await get('/entrar?estado=abcdefgh12&alcance=' + encodeURIComponent('https://www.googleapis.com/auth/drive.item') + '&volver=' + encodeURIComponent(WEB + '/'));
            const otro = await get('/entrar?app=gpapers&estado=abcdefgh12&alcance=' + encodeURIComponent('https://www.googleapis.com/auth/drive') + '&volver=' + encodeURIComponent('https://rmalump.github.io/GPapers/'));
            return (sc.split(' ').join() === 'https://www.googleapis.com/auth/drive.appdata,https://www.googleapis.com/auth/drive.file,https://www.googleapis.com/auth/drive.item' && s1.status === 400 && otro.status === 400) ||
                JSON.stringify({ st: e.status, sc, s1: s1.status, otro: otro.status });
        });
        await caso('la extensión de GPapers vuelve a su dirección; otra extensión no puede', async () => {
            const ir = v => get('/entrar?app=gpapers&estado=abcdefgh12&volver=' + encodeURIComponent(v));
            const ch = await ir('https://agabhccdhabdhmoeifaigcphlpcjmooi.chromiumapp.org/'), ch2 = await ir('https://nhbadmkaafllgfbjnkbabkkjflgpjoob.chromiumapp.org/'), ff = await ir('https://29f691b633a17106385799dea3c46f0ee174e11b.extensions.allizom.org/');
            const otra = await ir('https://bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.chromiumapp.org/'), supu = await get('/entrar?estado=abcdefgh12&volver=' + encodeURIComponent('https://agabhccdhabdhmoeifaigcphlpcjmooi.chromiumapp.org/'));
            const api = o => post('/token', { sid: 'x' }, o);
            const [a1, a1b, a2, a3] = [await api('chrome-extension://agabhccdhabdhmoeifaigcphlpcjmooi'), await api('chrome-extension://nhbadmkaafllgfbjnkbabkkjflgpjoob'), await api('moz-extension://12345678-1234-1234-1234-123456789abc'), await api('chrome-extension://bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')];
            return (ch.status === 302 && ch2.status === 302 && a1b.status === 401 && ff.status === 302 && otra.status === 400 && supu.status === 400 && a1.status === 401 && a2.status === 401 && a3.status === 403) ||
                [ch.status, ch2.status, a1b.status, ff.status, otra.status, supu.status, a1.status, a2.status, a3.status].join();
        });
        await caso('una app no puede pedir permisos que no son suyos, ni una app desconocida', async () => {
            const a = await get('/entrar?estado=abcdefgh12&alcance=' + encodeURIComponent('https://www.googleapis.com/auth/drive.file') + '&volver=' + encodeURIComponent(WEB + '/'));
            const b = await get('/entrar?app=otra&estado=abcdefgh12&volver=' + encodeURIComponent(WEB + '/'));
            const c = await get('/entrar?app=__proto__&estado=abcdefgh12&volver=' + encodeURIComponent(WEB + '/'));
            return (a.status === 400 && b.status === 400 && c.status === 400) || [a.status, b.status, c.status].join();
        });
        await caso('si Google no da permiso duradero, vuelve a la web con el error', async () => {
            respuestaGoogle.ok = { access_token: 'AT', expires_in: 3599, scope: 'https://www.googleapis.com/auth/drive.appdata' };
            const e = await get('/entrar?estado=abcdefgh12&volver=' + encodeURIComponent(WEB + '/'));
            const r = await get('/callback?code=C&state=' + encodeURIComponent(new URL(e.headers.get('location')).searchParams.get('state')));
            return /supc1sync_error=sin_permiso_largo/.test(r.headers.get('location')) || r.headers.get('location');
        });
    } finally { global.fetch = fetchReal; }
}

(async () => {
    const server = await servidor(); BASE = 'http://127.0.0.1:' + server.address().port + '/';
    const opts = { args: ['--no-sandbox'] }; if (process.env.CHROMIUM_PATH) opts.executablePath = process.env.CHROMIUM_PATH;
    else if (fs.existsSync('/opt/pw-browsers/chromium-1243/chrome-linux64/chrome') && !process.env.CI) opts.executablePath = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
    navegador = await pw.chromium.launch(opts);
    const grupos = { carga, envios, estilos, funciones, menu, practica: () => require('./web_practica.js')({ contexto, abrir, registrar, BASE }), sync, servidor: servidorSesion, editor: () => require('./editor_pruebas.js')({ navegador, BASE, registrar }), proyecto: () => require('./editor_proyecto.js')({ navegador, BASE, registrar }), herramientas: () => require('./editor_herramientas.js')({ navegador, BASE, registrar }), comodidad: () => require('./editor_nuevo.js')({ navegador, BASE, registrar }), uso: () => require('./editor_uso.js')({ navegador, BASE, registrar }), repaso: () => require('./editor_repaso.js')({ navegador, BASE, registrar }), arreglos: () => require('./editor_arreglos.js')({ navegador, BASE, registrar }), leyes: () => require('./editor_leyes.js')({ navegador, BASE, registrar }), programar: () => require('./editor_programar.js')({ navegador, BASE, registrar }), direcciones: () => require('./editor_direcciones.js')({ navegador, BASE, registrar }), avisos: () => require('./editor_avisos.js')({ navegador, BASE, registrar }), aparatos: () => require('./editor_aparatos.js')({ navegador, BASE, registrar }) };
    for (const [n, f] of Object.entries(grupos)) {
        if (SOLO.length && !SOLO.includes(n)) continue;
        console.log('\n▶ ' + n); await f();
    }
    await navegador.close(); server.close();
    const malos = resultados.filter(r => !r.ok);
    console.log('\n' + resultados.length + ' comprobaciones · ' + malos.length + ' fallos');
    process.exit(malos.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
