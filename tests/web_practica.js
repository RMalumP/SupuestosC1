/* PRUEBAS DE LA WEB: practicar entre supuestos (grupo «practica» de tests/run.js)
   Repaso de hoy, por artículo, por temas y simulacro a medida (ocultos), compararse con los demás, resultados por
   código, copia en un archivo, «Nuevo» en el menú, las pestañas de «Mi estudio» e imprimir sin hacer. */
'use strict';
const fs = require('fs');

module.exports = async function ({ contexto, abrir, registrar, BASE }) {
    const caso = async (nombre, fn) => { try { const r = await fn(); registrar('practica', nombre, r === true, r === true ? '' : typeof r === 'string' ? r : JSON.stringify(r)); } catch (e) { registrar('practica', nombre, false, e.message.split('\n')[0]); } };
    const ctx = await contexto(), errores = [], nueva = async (url, c) => { const pg = await abrir(c || ctx, url); errores.push(() => pg.errores.map(e => url + ': ' + e)); return pg; };
    const ir = async (pg, url) => { await pg.goto('about:blank'); await pg.goto(BASE + url); await pg.waitForTimeout(500); };
    const examen = pg => pg.waitForFunction(() => typeof questions !== 'undefined' && window.SupC1 && SupC1.sup && document.querySelector('.question-card'));
    const pg = await nueva('supuestos/supuesto_T2I.html');
    const fallar = n => pg.evaluate(n => { for (let i = 0; i < n; i++) { const c = correctasDe(i); selectAnswer(i, (c[0] + 1) % 4); } evaluateExam(true); }, n);
    const tocan = () => pg.evaluate(() => { const b = SupC1.get('banco'); Object.values(b.falladas).forEach(f => { f.prox = Date.now() - 1000; }); SupC1.set('banco', b); });

    await caso('repaso de hoy: junta falladas de dos supuestos y no envía nada', async () => {
        await fallar(2); await pg.waitForTimeout(700); await ir(pg, 'supuestos/supuesto_1.html'); await fallar(1); await pg.waitForTimeout(700);
        await ir(pg, 'index.html'); if (await pg.isVisible('#menu-hoy')) return 'avisa antes de que toquen'; await tocan(); await pg.reload(); await pg.waitForTimeout(400);
        const aviso = await pg.textContent('#menu-hoy strong'), antes = ctx.google.length, prog = await pg.evaluate(() => JSON.stringify([SupC1.get('prog:supuesto_1'), SupC1.get('prog:supuesto_T2I')]));
        await pg.click('#menu-hoy a'); await examen(pg);
        const a = await pg.evaluate(() => ({ n: questions.length, de: [...new Set(questions.map(q => q.origen))].sort().join(), titulo: document.title, casos: [...document.querySelectorAll('.statement-card, .enunciado')].length }));
        await pg.evaluate(() => questions.forEach((q, i) => selectAnswer(i, correctasDe(i)[0]))); await pg.waitForTimeout(300); await pg.evaluate(() => evaluateExam(true)); await pg.waitForTimeout(900);
        const b = await pg.evaluate(() => ({ ok: Object.values(SupC1.get('banco').falladas).map(f => f.ok).join(), prog: JSON.stringify([SupC1.get('prog:supuesto_1'), SupC1.get('prog:supuesto_T2I')]), raro: Object.keys(localStorage).filter(k => /repaso/.test(k)), envia: getComputedStyle(document.getElementById('send-btn')).display, veredicto: getComputedStyle(document.querySelector('.ml-veredicto')).display }));
        return (/3 preguntas/.test(aviso) && a.n === 3 && a.de === 'supuesto_1,supuesto_T2I' && a.titulo === 'Repaso de hoy' && b.ok === '1,1,1' && b.prog === prog && !b.raro.length && b.envia === 'none' && b.veredicto === 'none' && ctx.google.length === antes) || { aviso, a, b, antes, ahora: ctx.google.length };
    });
    await caso('repaso de hoy: sin ninguna lo dice, y una pregunta que ya no existe se olvida', async () => {
        await ir(pg, 'repaso.html?hoy'); const t = await pg.textContent('#repaso-espera');
        await pg.evaluate(() => { const b = SupC1.get('banco'); b.falladas['supuesto_1:nada'] = { f: 'supuesto_1', h: 'nada', t: 'x', n: 1, ok: 0 }; SupC1.set('banco', b); });
        await ir(pg, 'repaso.html?hoy'); await pg.waitForFunction(() => /ya no están/.test(document.body.innerText)); return /no te toca/.test(t) && await pg.evaluate(() => !SupC1.get('banco').falladas['supuesto_1:nada'] && !!SupC1.get('banco').borradas['f:supuesto_1:nada']) || t;
    });
    await caso('por artículo: enseña cuántas lo citan y las practica', async () => {
        await ir(pg, 'practicar.html'); await pg.waitForSelector('.art-chip'); await pg.fill('#art-num', '305'); await pg.click('.art-chip >> text=Art. 305'); const dice = parseInt((await pg.textContent('#art-resultado span')), 10), items = await pg.locator('#art-resultado .item').count(), sim = await pg.isVisible('#simulacro');
        await pg.click('#art-resultado a'); await examen(pg); const r = await pg.evaluate(() => ({ n: questions.length, t: document.title, cita: questions.every(q => /305/.test(q.law + q.tip + q.q + q.a.join())) }));
        return (dice > 3 && items === dice && r.n === dice && /^Artículo 305 · LGSS/.test(r.t) && r.cita && !sim) || { dice, items, r, sim };
    });

    /* ── los temas: nadie los ve hasta activarlos ── */
    const conTemas = await contexto(); await conTemas.route('**/supuestos/supuesto_*.html', async r => { const res = await r.fetch(); let n = 0; r.fulfill({ response: res, body: (await res.text()).replace(/"tip": "/g, x => '"tema": "' + (n++ % 2 ? 'S3' : 'S4') + '", ' + x) }); });
    await caso('temas ocultos: no salen en «Mi estudio» ni en «Practicar»; con el enlace del editor, sí', async () => {
        const p = await nueva('mi-estudio.html#temas', conTemas), a = [await p.isVisible('#pest-temas'), await p.isVisible('#temas')];
        await ir(p, 'mi-estudio.html?temas=ver#temas'); await p.waitForSelector('.tema-fila, #estudio-temas .item, #estudio-temas .aviso-prueba'); const b = await p.isVisible('#pest-temas'), t = await p.textContent('#estudio-temas'); await ir(p, 'practicar.html'); await p.waitForSelector('#sim-form .sim-temas'); const c = await p.isVisible('#simulacro');
        return (!a[0] && !a[1] && b && /Cotización/.test(t) && /no lo ve nadie más/.test(t) && c) || { a, b, t, c };
    });
    await caso('simulacro a medida: los temas, las preguntas y los minutos que se piden', async () => {
        const p = await nueva('practicar.html', conTemas); await p.waitForSelector('#sim-form .sim-temas'); await p.click('#sim-form .btn-link'); await p.check('#sim-form input[value=S4]'); const n = p.locator('#sim-form input[type=number]'); await n.nth(0).fill('12'); await n.nth(1).fill('25'); await p.click('#sim-form [type=submit]'); await examen(p);
        const r = await p.evaluate(() => ({ n: questions.length, temas: [...new Set(questions.map(q => q.tema))].join(), min: EXAM_CONFIG.minutos, alMomento: instantFeedback, repaso: document.body.classList.contains('es-repaso') })); return (r.n === 12 && r.temas === 'S4' && r.min === 25 && !r.alMomento && !r.repaso) || r;
    });
    await conTemas.close();

    /* ── compararse ── */
    await caso('compararse: solo al corregir, por pregunta y con la nota; en una práctica, sin nota', async () => {
        await ir(pg, 'supuestos/supuesto_T2I.html'); const h = await pg.evaluate(() => SupC1.sup.clave(questions[0]).split(':')[1]), c = await contexto(); await c.route('**/datos/comparar-datos.js', r => { r.fulfill({ contentType: 'text/javascript', body: 'self.SUPC1_COMPARAR = ' + JSON.stringify({ supuesto_T2I: { n: 40, notas: { 0: 10, 50: 20, 100: 10 }, preguntas: { [h]: [17, 40] } } }) + ';' }); });
        const p = await nueva('supuestos/supuesto_T2I.html', c); if (await p.evaluate(() => !!window.SUPC1_COMPARAR)) return 'se carga antes de corregir';
        await p.evaluate(() => { for (let i = 0; i < 20; i++) selectAnswer(i, correctasDe(i)[0]); evaluateExam(true); }); await p.waitForSelector('.comparar-nota', { state: 'attached' });
        const r = await p.evaluate(() => ({ nota: document.querySelector('.comparar-nota').textContent, preg: [...document.querySelectorAll('.comparar')].map(x => x.closest('.feedback').id + ' ' + x.textContent) }));
        await p.waitForTimeout(700); await p.evaluate(() => { const b = SupC1.get('banco') || {}; b.marcadas = { [SupC1.sup.clave(questions[0])]: { f: 'supuesto_T2I', h: 'x', t: 'x', ts: 1 } }; SupC1.set('banco', Object.assign({ falladas: {}, notas: {}, favoritas: {}, borradas: {} }, b)); });
        await ir(p, 'supuestos/supuesto_T2I.html?practicar=marcadas'); await p.evaluate(() => { selectAnswer(0, 0); evaluateExam(true); }); await p.waitForSelector('.comparar', { state: 'attached' }); const enPractica = await p.locator('.comparar-nota').count(); await c.close();
        return (r.nota === 'La nota media de los 40 exámenes corregidos es un 50 %. Has superado a 7 de cada 10.' && r.preg.join() === 'feed-0 Esta la acertó el 43 % de quienes la contestaron.' && enPractica === 0) || { r, enPractica };
    });
    await caso('los datos de compararse son de preguntas que existen, y solo cuentas', async () => {
        const p = await nueva('practicar.html'), r = await p.evaluate(async () => {
            await new Promise(ok => { const s = document.createElement('script'); s.src = 'datos/comparar-datos.js'; s.onload = ok; document.head.appendChild(s); });
            const D = SUPC1_COMPARAR, P = SupC1.practica, l = await P.leerVarios(Object.keys(D)), hay = new Set(P.preguntas(l).map(x => x.clave)), mal = [];
            Object.keys(D).forEach(a => { const x = D[a], suma = Object.values(x.notas).reduce((s, n) => s + n, 0); if (x.n < 20 || suma !== x.n) mal.push(a + ' ' + x.n + ' ' + suma); const h = Object.keys(x.preguntas); if (h.filter(k => hay.has(a + ':' + k)).length < h.length / 2) mal.push(a + ': las huellas no coinciden'); }); return { n: Object.keys(D).length, mal };
        }); return (r.n > 0 && !r.mal.length) || r;
    });

    /* ── resultados ── */
    await caso('resultados: se juntan por el archivo aunque cambie el título, y salen con el del menú', async () => {
        const c = await contexto(), filas = ['Los otros Alcántara.', 'Los otros Alcántara. [supuesto_1]', 'Un título nuevo [supuesto_1]', 'SUPUESTO TEMA 2. Encuadramientos y mas encuadramietos', 'Uno que ya no existe'];
        await c.route('https://docs.google.com/**/gviz/**', r => { const u = decodeURIComponent(r.request().url()); r.fulfill({ contentType: 'text/javascript', body: /responseHandler:(\w+)/.exec(u)[1] + '(' + JSON.stringify({ status: 'ok', table: { cols: [], rows: /gid=408413850/.test(u) ? filas.map(t => ({ c: ['1/12/2026', t, 'Ana', 15, 10, 2, 3, '30:00', '20:00'].map(v => ({ v })) })) : [] } }) + ')' }); });
        const p = await nueva('resultados/resultados.html', c), t = await p.evaluate(() => [...document.querySelectorAll('.test-card')].map(x => x.querySelector('h3').textContent + ' ' + x.querySelector('strong').textContent)); await p.click('.category-btn >> text=Test'); await p.waitForTimeout(300); const enTest = await p.locator('.test-card').count(); await c.close();
        return (t.includes('Supuesto 1 · Los otros Alcántara 3') && t.includes('SUPUESTO TEMA 2. Encuadramientos y dolores de cabeza 1') && t.includes('Uno que ya no existe 1') && t.length === 4 && enTest === 1) || { t, enTest };
    });

    /* ── copia en un archivo ── */
    await caso('copia en un archivo: se guarda, se recupera en otro navegador y no pisa lo que había', async () => {
        await ir(pg, 'mi-estudio.html'); const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('text=Guardar una copia')]), ruta = await d.path(), nombre = d.suggestedFilename(), suyo = await pg.evaluate(() => ({ f: Object.keys(SupC1.get('banco').falladas).sort().join(), p: SupC1.get('prog:supuesto_T2I').intentos }));
        const c = await contexto(null, () => { if (!localStorage.getItem('supc1:banco')) localStorage.setItem('supc1:banco', JSON.stringify({ falladas: {}, marcadas: {}, notas: { 'supuesto_3:z': { f: 'supuesto_3', h: 'z', t: 'Otra', txt: 'de aquí', ts: 1 } } })); }), p = await nueva('mi-estudio.html', c);
        await p.setInputFiles('#copia-archivo', { name: 'otra.json', mimeType: 'application/json', buffer: Buffer.from('{"x":1}') }); await p.waitForFunction(() => /no es una copia/.test(document.getElementById('estudio-copia').textContent));
        await p.setInputFiles('#copia-archivo', { name: nombre, mimeType: 'application/json', buffer: fs.readFileSync(ruta) }); await p.waitForFunction(() => /Copia recuperada/.test(document.getElementById('estudio-copia').textContent));
        const r = await p.evaluate(() => ({ f: Object.keys(SupC1.get('banco').falladas).sort().join(), n: Object.keys(SupC1.get('banco').notas).length, p: SupC1.get('prog:supuesto_T2I').intentos, resp: !!SupC1.get('resp:supuesto_T2I') })); await c.close();
        return (/^supuestosc1-copia-\d{4}-\d\d-\d\d\.json$/.test(nombre) && r.f === suyo.f && suyo.f && r.p === suyo.p && r.n === 1 && r.resp) || { nombre, r, suyo };
    });

    /* ── menú, pestañas e impresión ── */
    await caso('«Nuevo» en el menú: 15 días desde que sale, y se quita al hacerlo', async () => {
        const c = await contexto(), hace = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
        await c.route('**/datos/supuestos-datos.js*', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace(/, "publicado": "[^"]*"/g, '').replace('"archivo": "supuesto_1",', '"archivo": "supuesto_1", "publicado": "' + hace(15) + '",').replace('"archivo": "supuesto_2",', '"archivo": "supuesto_2", "publicado": "' + hace(17) + '",').replace('"archivo": "supuesto_3",', '"archivo": "supuesto_3", "publicado": "' + hace(0) + '",') }); });
        const p = await nueva('index.html', c), nuevos = () => p.evaluate(() => [...document.querySelectorAll('.chip.nuevo')].map(x => x.closest('.supuesto-card').getAttribute('href')).join()), a = await nuevos();
        await p.evaluate(() => { const r = { pct: 70, puntos: 10, max: 15, fecha: 1 }; SupC1.set('prog:supuesto_3', { intentos: 1, mejor: r, ultima: r, hist: [r] }); }); await p.reload(); await p.waitForTimeout(400); const b = await nuevos(); await c.close();
        return (/supuesto_1\.html.*supuesto_3\.html/.test(a) && !/supuesto_2\.html/.test(a) && /supuesto_1\.html/.test(b) && !/supuesto_3/.test(b)) || { a, b };
    });
    await caso('«Mi estudio» por pestañas: una a la vista, con teclado y con su dirección', async () => {
        await ir(pg, 'mi-estudio.html'); const ver = () => pg.evaluate(() => [...document.querySelectorAll('.pestana')].filter(x => x.getClientRects().length).map(x => x.id).join() + ' ' + location.hash + ' ' + document.querySelector('[role=tab][aria-selected=true]').id), a = await ver();
        await pg.click('#pest-guardadas'); const b = await ver(); await pg.keyboard.press('ArrowRight'); const c = await ver(); await pg.reload(); await pg.waitForTimeout(400); const d = await ver();
        return (a === 'resumen  pest-resumen' && b === 'guardadas #guardadas pest-guardadas' && c === 'subrayados #subrayados pest-subrayados' && d === c) || { a, b, c, d };
    });
    await caso('imprimir sin hacer: sin nada marcado ni soluciones, con hoja de respuestas, y se queda como estaba', async () => {
        const p = await nueva('supuestos/supuesto_2.html'); await p.evaluate(() => { const c = correctasDe(0)[0]; selectAnswer(0, (c + 1) % 4); evaluateExam(true); window.print = () => { window.impreso = true; }; document.getElementById('imprimir-blanco-btn').click(); }); await p.waitForTimeout(500); await p.emulateMedia({ media: 'print' });
        const r = await p.evaluate(() => { const v = e => e.getClientRects().length > 0, op = [...document.querySelectorAll('#qcard-0 .option')].map(o => getComputedStyle(o).backgroundColor + getComputedStyle(o).borderTopColor); return { impreso: window.impreso, preguntas: [...document.querySelectorAll('.question-card')].filter(v).length === questions.length, iguales: new Set(op).size === 1, motivos: [...document.querySelectorAll('.feedback')].filter(v).length, nota: [...document.querySelectorAll('.marcador-linea')].filter(v).length, hoja: document.querySelectorAll('#hoja-respuestas li').length === questions.length && v(document.getElementById('hoja-respuestas')) }; });
        await p.emulateMedia({ media: null }); await p.evaluate(() => dispatchEvent(new Event('afterprint'))); const luego = await p.evaluate(() => ({ hoja: !!document.getElementById('hoja-respuestas'), blanco: document.body.classList.contains('imprimir-blanco'), motivo: document.getElementById('feed-0').style.display }));
        return (r.impreso && r.preguntas && r.iguales && !r.motivos && !r.nota && r.hoja && !luego.hoja && !luego.blanco && luego.motivo === 'block') || { r, luego };
    });
    await caso('examen por partes: hay que aprobar cada una, y las de reserva no cuentan', async () => {
        const p = await nueva('supuestos/supuesto_EX03E.html'); await p.evaluate(() => { questions.forEach((q, i) => { if (getBlock(q.bloqueId).tipo === 'test') selectAnswer(i, correctasDe(i)[0]); }); evaluateExam(true); }); await p.waitForTimeout(400);
        const r = await p.evaluate(() => { const x = calcResultados(); return { puntos: x.puntos, max: x.max, apto: x.apto, partes: x.partes.map(y => y.nota).join(), t: document.querySelector('.ml-veredicto').textContent }; }); return (r.puntos === 50 && r.max === 100 && !r.apto && r.partes === '50,0' && /segunda parte/.test(r.t)) || r;
    });
    const l = errores.flatMap(f => f()); registrar('practica', 'sin errores de JavaScript', !l.length, l.join('\n')); await ctx.close();
};
