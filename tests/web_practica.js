/* PRUEBAS DE LA WEB: practicar entre supuestos (grupo «practica» de tests/run.js)
   Repaso de hoy, por artículo, por temas y simulacro a medida (ocultos), compararse con los demás, resultados por
   código, copia en un archivo, «Nuevo» en el menú, las pestañas de «Mi estudio» e imprimir sin hacer. */
'use strict';
const fs = require('fs'), { letras } = require('../js/app-cambios.js');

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
    const conTemas = await contexto(); await conTemas.route('**/supuestos/supuesto_*.html', async r => { const res = await r.fetch(); let n = 0; r.fulfill({ response: res, body: (await res.text()).replace(/,\s*"tema": "\w+"/g, '').replace(/"tip": "/g, x => '"tema": "' + (n++ % 2 ? 'S3' : 'S4') + '", ' + x) }); });
    await caso('temas ocultos: no salen en «Mi estudio» ni en «Practicar»; con el enlace del editor, sí', async () => {
        const p = await nueva('mi-estudio.html#temas', conTemas), a = [await p.isVisible('#pest-temas'), await p.isVisible('#temas')];
        await ir(p, 'mi-estudio.html?temas=ver#temas'); await p.waitForSelector('.tema-fila, #estudio-temas .item, #estudio-temas .aviso-prueba'); const b = await p.isVisible('#pest-temas'), t = await p.textContent('#estudio-temas'); await ir(p, 'practicar.html'); await p.waitForSelector('#sim-form .sim-temas'); const c = await p.isVisible('#simulacro');
        return (!a[0] && !a[1] && b && /Cotización/.test(t) && /no lo ve nadie más/.test(t) && c) || { a, b, t, c };
    });
    await caso('simulacro a medida: los temas, las preguntas y los minutos que se piden', async () => {
        const p = await nueva('practicar.html', conTemas); await p.waitForSelector('#sim-form .sim-temas'); await p.click('#sim-form .btn-link'); await p.check('#sim-form input[value=S4]'); const n = p.locator('#sim-form input[type=number]'); await n.nth(0).fill('12'); await n.nth(1).fill('25'); await p.click('#sim-form [type=submit]'); await examen(p);
        const r = await p.evaluate(() => ({ n: questions.length, temas: [...new Set(questions.map(q => q.tema))].join(), min: EXAM_CONFIG.minutos, alMomento: instantFeedback, repaso: document.body.classList.contains('es-repaso') })); return (r.n === 12 && r.temas === 'S4' && r.min === 25 && !r.alMomento && !r.repaso) || r;
    });
    await caso('el nivel, inicial o avanzado: cuenta, se elige y solo salen de esos supuestos', async () => {
        const p = await nueva('practicar.html', conTemas); await p.waitForSelector('#sim-form .sim-temas'); const cuantas = async () => parseInt(await p.textContent('#sim-form label:has(input[value=S4]) small'), 10), todas = await cuantas(); await p.selectOption('#sim-form select', 'iniciales'); const ini = await cuantas(); await p.selectOption('#sim-form select', 'avanzados'); const ava = await cuantas();
        await p.click('#sim-form [type=submit]'); await examen(p); const de = await p.evaluate(() => [...new Set(questions.map(q => q.origen))]), malos = await p.evaluate(l => l.filter(a => SUPUESTOS_DATOS.lista.find(i => i.archivo === a).grupo !== 'avanzados'), de);
        await ir(p, 'mi-estudio.html?temas=ver#temas'); await p.waitForSelector('.tema-fila'); await p.selectOption('.temas-nivel select', 'iniciales'); await p.waitForFunction(() => /nivel=iniciales/.test((document.querySelector('.tema-fila a') || {}).href)); await p.reload(); await p.waitForSelector('.tema-fila'); const queda = await p.inputValue('.temas-nivel select');
        return (ini > 0 && ava > 0 && ini < todas && ava < todas && de.length > 1 && !malos.length && queda === 'iniciales') || { todas, ini, ava, de, malos, queda };
    });
    await caso('los temas llevan su número, y el simulacro a medida es de la parte elegida en el editor', async () => {
        const v = []; let p;
        for (const parte of ['especifica', 'general', 'todas']) {
            const c = await contexto(); await c.route('**/datos/temas-datos.js*', async r => { const x = await r.fetch(); r.fulfill({ response: x, body: (await x.text()).replace(/("simulacro": ")\w+/, '$1' + parte) }); });
            p = await nueva('practicar.html?temas=ver', c); await p.waitForSelector('#sim-form .sim-temas'); const cuantos = l => p.locator('#sim-form input[value^=' + l + ']').count();
            v.push([await cuantos('S'), await cuantos('G') > 15, (await p.locator('.sim-parte').allTextContents()).join()]); if (parte !== 'todas') await c.close();
        }
        await ir(p, 'mi-estudio.html#temas'); await p.waitForSelector('.tema-fila'); v.push((await p.locator('.tema-cab strong').allTextContents()).filter(x => / 4 ·/.test(x)));
        return JSON.stringify(v) === JSON.stringify([[13, false, ''], [0, true, ''], [13, true, 'Parte específica,Parte general'], ['Tema 4 · Cotización', 'General 4 · La Corona']]) || v;
    });
    await conTemas.close();

    /* ── apartados de la web: ocultos y propios ── */
    await caso('apartados: lo ocultado no se ve, los propios salen en su sitio y un enlace raro no se pone', async () => {
        const c = await contexto(), A = { ocultos: ['portada:calculadora', 'portada:plazos', 'portada:sugerencias', 'portada:novedades', 'estudio:resumen', 'estudio:favoritas', 'practicar:hoy', 'impugnaciones:foro'], propios: [
            { id: 'canal', sitio: 'portada:nueva', seccion: 'La comunidad', titulo: 'Canal <b>', texto: 'Avisos', enlace: 'https://example.org/', letra: 'TG' }, { id: 'malo', sitio: 'portada:resultados-y-estudio', titulo: 'Malo', enlace: 'javascript:alert(1)' }, { id: 'no', sitio: 'portada:nueva', seccion: 'X', titulo: 'Oculto', texto: 'x', oculto: true },
            { id: 'consejos', sitio: 'estudio:nueva', titulo: 'Consejos', texto: 'Uno.\n\nDos.', enlace: 'practicar.html', boton: 'Ir' }, { id: 'abajo', sitio: 'estudio:repasar', titulo: 'Abajo', texto: 'x' }, { id: 'fin', sitio: 'impugnaciones:final', titulo: 'Normas del foro', texto: 'x', enlace: 'practicar.html' }] };
        await c.route('**/datos/supuestos-datos.js*', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: await res.text() + '\nself.SUPC1_APARTADOS = ' + JSON.stringify(A) + ';' }); });
        const p = await nueva('index.html', c), uno = await p.evaluate(() => { const v = [...document.querySelectorAll('.seccion-head h2, .supuestos-grid[data-sitio] .supuesto-card')].filter(e => e.offsetParent), t = v.map(e => e.textContent), a = [...document.querySelectorAll('.propio')];
            return { otras: t.includes('Otras herramientas'), com: t.includes('La comunidad'), tag: a.map(e => e.tagName + (e.getAttribute('href') || '')).join(), h2: a[0].querySelector('h2').textContent + a[1].querySelector('h2').textContent, nov: [...document.querySelectorAll('a[href="novedades.html"]')].some(e => e.offsetParent), x: t.includes('X') }; });
        await ir(p, 'mi-estudio.html'); const dos = await p.evaluate(() => ({ pest: [...document.querySelectorAll('#estudio-pestanas button')].map(b => b.firstChild.textContent).join(), abierta: document.querySelector('.pestana:not([hidden])').id, abajo: !!document.querySelector('#repasar .apartado-propio').offsetParent }));
        await p.click('#pest-propio-consejos'); const con = await p.innerText('#propio-consejos'); await p.click('#pest-guardadas'); const fav = await p.isVisible('#estudio-favoritas');
        await ir(p, 'practicar.html'); const hoy = await p.isVisible('#hoy'); await ir(p, 'impugnaciones/impugnaciones.html'); const imp = await p.evaluate(() => ({ foro: !!document.getElementById('tab-foro').offsetParent, a: document.querySelector('.apartado-propio a').getAttribute('href') })); await c.close();
        return (!uno.otras && uno.com && /^(DIV,Ahttps:\/\/example.org\/|Ahttps:\/\/example.org\/,DIV)$/.test(uno.tag) && uno.h2.includes('Canal <b>') && !uno.nov && !uno.x && dos.pest === 'Repasar,Guardadas,Subrayados,Impugnaciones,Consejos' && dos.abierta === 'repasar' && dos.abajo && /Uno\.[\s\S]*Dos\.[\s\S]*Ir/.test(con) && !fav && !hoy && !imp.foro && imp.a === '../practicar.html') || { uno, dos, con, fav, hoy, imp };
    });
    /* ── el foro ── */
    await caso('foro: hilos plegados con lo nuevo primero, se comenta, se busca y se llega desde una resuelta', async () => {
        const c = await contexto(), hace = h => new Date(Date.now() - h * 36e5).toISOString(), filas = [['ABCDEF1', 'Uno', '1. ¿Viudedad? ‖ A) Sí', 'Está mal', 'sí', 'Se mantiene'], ['ABCDEF2', 'Dos', '2. ¿Jubilación?', 'También mal', 'sí', '']]; let mandado = null;
        await c.route('https://docs.google.com/**/gviz/**', r => r.fulfill({ contentType: 'text/javascript', body: /responseHandler:(\w+)/.exec(decodeURIComponent(r.request().url()))[1] + '(' + JSON.stringify({ status: 'ok', table: { cols: ['Marca temporal', 'ID', 'Supuesto', 'Pegunta', 'Impugnacion del usuario', 'Resuelta', 'Respuesta'].map(label => ({ label })), rows: filas.map(f => ({ c: ['1/2/2026', ...f].map(v => ({ v })) })) } }) + ')' }));
        await c.route('https://script.google.com/**', r => { if (r.request().method() === 'POST') mandado = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, hilos: { ABCDEF1: { msgs: [{ b: '**Ana**\n\nHola <i>', u: 'x', t: hace(3) }, { b: 'Contesto yo', u: 'RMalumP', t: hace(1) }] }, ABCDEF2: { cerrado: true, msgs: [] } } }) }); });
        const p = await nueva('index.html', c); await p.evaluate(() => SupC1.set('impug-vistos', { desde: Date.now() - 2 * 36e5 })); await ir(p, 'impugnaciones/impugnaciones.html'); await p.waitForSelector('#imp-pub .imp-ficha');
        await p.click('#tab-foro'); const orden = await p.$$eval('.imp-hilo', l => l.map(x => x.id + (x.open ? '+' : '')).join()), nuevo = await p.textContent('#hilo-ABCDEF1 .imp-cuenta'); await p.click('#tab-pub'); await p.click('#imp-pub >> text=2 comentarios en el foro');
        await p.waitForSelector('#hilo-ABCDEF1 .admin >> text=Contesto yo'); const leido = await p.evaluate(() => SupC1.get('impug-vistos').ABCDEF1 > 0), literal = (await p.innerText('#msgs-ABCDEF1')).includes('Hola <i>');
        await p.fill('#hilo-ABCDEF1 textarea', 'Mi mensaje'); await p.click('#hilo-ABCDEF1 [type=submit]'); await p.waitForSelector('.mio >> text=enviado'); await p.click('#hilo-ABCDEF2 summary'); const cerrado = await p.waitForSelector('#hilo-ABCDEF2 >> text=Hilo cerrado').then(() => true);
        await p.fill('#imp-buscar', 'JUBILACION'); const quedan = await p.locator('.imp-hilo').count(); await p.fill('#imp-buscar', 'nada de nada'); const vacio = await p.isVisible('#imp-foro .imp-vacio'); await c.close();
        return (orden === 'hilo-ABCDEF1,hilo-ABCDEF2' && /1 nuevo/.test(nuevo) && leido && literal && mandado && mandado.hilo === 'ABCDEF1' && mandado.mensaje === 'Mi mensaje' && /^\[ABCDEF1\] Uno · pregunta 1$/.test(mandado.titulo) && cerrado && quedan === 1 && vacio) || { orden, nuevo, leido, literal, mandado, cerrado, quedan, vacio };
    });
    /* ── novedades legislativas ── */
    await caso('novedades: las del BOE con su enlace y sus preguntas, sin las ocultas, y dejan de ser nuevas al verlas', async () => {
        const c = await contexto(), d = n => { const x = new Date(Date.now() + n * 86400000); return String(x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate()); }, L = 'BOE-A-2015-11724', arts = Array.from({ length: 14 }, (_, i) => ['a' + (i + 1), 'Artículo ' + (i + 1), d(5), String(i + 1), 0]); arts[13] = ['a305', 'Artículo 305', d(5), '305', 7];
        const datos = { mirado: new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10), citadas: { 'RD 625/2014': 'BOE-A-2014-7684' }, novedades: { 'BOE-A-2099-1': { titulo: 'Ley <b>nueva</b>', fecha: d(-3), vigor: d(5), texto: 'Ojo al plazo.', cambia: [{ norma: L, sigla: 'LGSS', dice: 'Se modifica el art. 305', arts }] }, 'BOE-A-2099-2': { titulo: 'Oculta', fecha: d(-4), oculta: true, cambia: [{ norma: L, sigla: 'LGSS', arts: [] }] }, 'BOE-A-2099-3': { titulo: 'Otra', fecha: d(-90), vigor: d(-80), cambia: [{ norma: 'BOE-A-2014-7684', sigla: 'RD 625/2014', dice: 'Se corrigen errores', arts: [] }] } } };
        await c.route('**/datos/boe-datos.js', r => { r.fulfill({ contentType: 'text/javascript', body: 'self.SUPC1_BOE = ' + JSON.stringify(datos) + ';' }); });
        const p = await nueva('index.html', c); await p.waitForSelector('#tarjeta-novedades .chip.nuevo'); const chip = await p.textContent('#tarjeta-novedades .chip.nuevo'); await p.click('#tarjeta-novedades'); await p.waitForSelector('.nov');
        const a = await p.evaluate(() => ({ n: document.querySelectorAll('.nov').length, h: document.querySelector('.nov h3').textContent, t: document.querySelector('.nov').innerText, primero: document.querySelector('.nov-arts li').innerText, a: document.querySelector('.nov-arts a').href, pr: document.querySelector('.nov-practicar').getAttribute('href'), ven: [...document.querySelectorAll('.nov-arts li')].filter(x => !x.hidden).length, normas: document.getElementById('nov-normas').textContent, parado: !document.getElementById('nov-parado').hidden, nuevas: document.querySelectorAll('.nov .chip.nuevo').length }));
        await p.selectOption('#nov-norma', 'BOE-A-2014-7684'); const solo = await p.locator('.nov').count(); await p.check('#nov-citadas'); const nada = await p.locator('.nov').count(); await p.selectOption('#nov-norma', ''); const citada = await p.locator('.nov').count(); await ir(p, 'index.html'); await p.waitForTimeout(400); const queda = await p.locator('#tarjeta-novedades .chip.nuevo').count(); await c.close();
        return (chip === '1 nueva' && a.n === 2 && a.h === 'Ley <b>nueva</b>' && /Ojo al plazo/.test(a.t) && /Entra en vigor el/.test(a.t) && /Artículo 305\s+Practicar las 7/.test(a.primero) && a.a === 'https://www.boe.es/buscar/act.php?id=' + L + '#a305' && a.pr === 'repaso.html?norma=' + L + '&art=305' && a.ven === 12 && /RD 625\/2014/.test(a.normas) && a.parado && a.nuevas === 1 && solo === 1 && nada === 0 && citada === 1 && !queda) || { chip, a, solo, nada, citada, queda };
    });
    await caso('novedades: se abre con las recientes y las de antes salen por años', async () => {
        const c = await contexto(), L = 'BOE-A-2015-11724', E = 'BOE-A-2015-11430', una = (titulo, fecha, norma, mas) => Object.assign({ titulo, fecha, vigor: fecha, cambia: [{ norma, sigla: norma === L ? 'LGSS' : 'ET', dice: 'Se modifica el art. 1', arts: [] }] }, mas);
        const pon = (archivo, nombre, x) => c.route('**/datos/' + archivo + '.js', r => { r.fulfill({ contentType: 'text/javascript', body: 'self.' + nombre + ' = ' + JSON.stringify(x) + ';' }); });
        await pon('boe-datos', 'SUPC1_BOE', { mirado: '2026-12-01', desde: '20260601', citadas: {}, solo: [E], novedades: { 'BOE-A-2026-9': una('De junio', '20260601', L) } });
        await pon('boe-anteriores', 'SUPC1_BOE_ANTES', { novedades: { 'BOE-A-2026-1': una('De mayo', '20260531', L), 'BOE-A-2025-1': una('De 2025', '20250301', L), 'BOE-A-2025-2': una('Sin citar', '20250302', E), 'BOE-A-2024-1': una('De 2024', '20240102', E, { texto: 'Ojo.' }) } });
        const p = await nueva('novedades.html', c); await p.waitForSelector('.nov'); const ver = () => p.$$eval('.nov h3', l => l.map(x => x.textContent).join()), botones = await p.$$eval('.nov-epoca', l => l.map(x => x.textContent)), a = await ver();
        await p.click('.nov-epoca >> text=2025'); const b = await ver(), marcada = await p.textContent('.nov-epoca[aria-pressed=true]'); await p.selectOption('#nov-norma', L); await p.click('.nov-epoca >> text=2024'); const nada = await p.locator('.nov').count(); await p.selectOption('#nov-norma', ''); const d = await ver();
        await p.goto('about:blank'); await ir(p, 'novedades.html#BOE-A-2025-1'); await p.waitForSelector('.nov'); const directa = await ver(); await c.close();
        return (botones.join('|') === 'Desde junio de 20261|Antes, en 20261|20251|20241' && a === 'De junio' && b === 'De 2025' && marcada === '20251' && nada === 0 && d === 'De 2024' && directa === 'De 2025') || { botones, a, b, marcada, nada, d, directa };
    });
    await caso('novedades: de una ley marcada solo lo que citan las preguntas, y lo que el BOE aún no ha consolidado lo dice', async () => {
        const c = await contexto(), f = new Date(), hoy = String(f.getFullYear() * 10000 + (f.getMonth() + 1) * 100 + f.getDate()), L = 'BOE-A-2015-11724', R = 'BOE-A-2006-20764', renta = (n, veces) => ({ norma: R, sigla: 'LIRPF', arts: [['a' + n, 'Artículo ' + n, hoy, String(n), veces]] });
        const uno = (titulo, cambia, mas) => Object.assign({ titulo, fecha: hoy, vigor: hoy, cambia }, mas), datos = { mirado: '2026-12-01', citadas: {}, solo: [R], partes: 'todas', fuera: ['BOE-A-1978-31229'], novedades: { e: uno('De la otra parte', [{ norma: 'BOE-A-1978-31229', sigla: 'CE', nueva: true, arts: [] }]), a: uno('Renta sin citar', [renta(1, 0)]), b: uno('Renta citada', [renta(2, 3)]), c: uno('Renta comentada', [renta(3, 0)], { texto: 'Ojo.' }), d: uno('De todo', [renta(4, 0), { norma: L, sigla: 'LGSS', dice: 'Modifica el art. 5', pendiente: true, arts: [] }]) } };
        await c.route('**/datos/boe-datos.js', r => { r.fulfill({ contentType: 'text/javascript', body: 'self.SUPC1_BOE = ' + JSON.stringify(datos) + ';' }); });
        const p = await nueva('index.html', c); await p.waitForSelector('#tarjeta-novedades .chip.nuevo'); const chip = await p.textContent('#tarjeta-novedades .chip.nuevo'); await p.click('#tarjeta-novedades'); await p.waitForSelector('.nov');
        const partes = await p.textContent('#nov-partes'), t = await p.$$eval('.nov', l => l.map(x => x.innerText)), de = t.find(x => /De todo/.test(x)); await c.close();
        return (chip === '3 nuevas' && t.length === 3 && partes === 'que citan los supuestos' && !t.some(x => /sin citar|otra parte/.test(x)) && !/LIRPF/.test(de) && /Pendiente de consolidar/.test(de)) || { chip, t };
    });

    await caso('novedades: «desde el día» junta las de antes, se busca, y el antes y el ahora de un artículo sale marcado', async () => {
        const c = await contexto(), L = 'BOE-A-2015-11724', una = (titulo, fecha) => ({ titulo, fecha, vigor: fecha, cambia: [{ norma: L, sigla: 'CE', dice: 'Se modifica el art. 69.3', arts: [['a69', 'Artículo 69', fecha, '69', 0]] }] });
        const pon = (archivo, nombre, x) => c.route('**/datos/' + archivo + '.js', r => { r.fulfill({ contentType: 'text/javascript', body: 'self.' + nombre + ' = ' + JSON.stringify(x) + ';' }); });
        await pon('boe-datos', 'SUPC1_BOE', { mirado: '2026-12-01', desde: '20260601', citadas: {}, novedades: { 'BOE-A-2026-9': una('De junio', '20260610') } });
        await pon('boe-anteriores', 'SUPC1_BOE_ANTES', { novedades: { 'BOE-A-2026-1': una('Senado', '20260520'), 'BOE-A-2025-1': una('Vieja', '20250301') } });
        const v = (pub, txt) => '<version id_norma="' + L + '" fecha_publicacion="' + pub + '" fecha_vigencia="' + pub + '"><p class="parrafo">' + txt + '</p></version>';
        await c.route('https://www.boe.es/datosabiertos/**', r => r.fulfill({ contentType: 'application/xml', headers: { 'Access-Control-Allow-Origin': '*' }, body: '<response><data><bloque id="a69">' + v('19781229', 'Uno a Ibiza-Formentera.') + v('20260520', 'Uno a Ibiza, uno a Formentera.') + v('20260610', 'Uno a Ibiza, uno a Formentera y Cabrera.<script>alert(1)</script>') + '</bloque></data></response>' }));
        const p = await nueva('novedades.html', c); await p.waitForSelector('.nov'); const ver = () => p.$$eval('.nov h3', l => l.map(x => x.textContent).join());
        await p.fill('#nov-desde', '2026-05-01'); await p.dispatchEvent('#nov-desde', 'change'); const desde = await ver();
        await p.fill('#nov-buscar', 'senado'); await p.waitForTimeout(300); const buscada = await ver(); await p.fill('#nov-buscar', ''); await p.waitForTimeout(300);
        await p.locator('.nov', { hasText: 'Senado' }).locator('.nov-ver').click(); await p.waitForSelector('.nov-diff ins'); const conDesde = await p.$eval('.nov-diff-texto', e => e.innerHTML);
        await p.click('.nov-quitar'); await p.click('.nov-epoca >> text=Antes, en 2026'); await p.click('.nov-ver'); await p.waitForSelector('.nov-diff del'); const sola = await p.$eval('.nov-diff-texto', e => e.innerHTML); await c.close();
        const g = await (async () => { const c2 = await contexto(); await c2.route('**/datos/boe-datos.js', r => r.fulfill({ contentType: 'text/javascript', body: 'self.SUPC1_BOE = ' + JSON.stringify({ mirado: '2026-12-01', desde: '20260601', partes: 'especifica', fuera: ['BOE-A-1978-31229'], citadas: {}, novedades: { 'BOE-A-2026-8': { titulo: 'De la CE', fecha: '20260611', cambia: [{ norma: 'BOE-A-1978-31229', sigla: 'CE', arts: [] }] }, 'BOE-A-2026-9': una('De la LGSS', '20260610') } }) + ';' }));
            const q = await nueva('novedades.html', c2); await q.waitForSelector('.nov'); const ve = () => q.$$eval('.nov h3', l => l.map(x => x.textContent).join()), esp = await ve(); await q.click('.nov-parte-b >> text=General'); const gen = await ve(); await q.click('.nov-parte-b >> text=Las dos'); const dos = await ve(); await c2.close(); return esp + '|' + gen + '|' + dos; })();
        return (g === 'De la LGSS|De la CE|De la CE,De la LGSS' && desde === 'De junio,Senado' && buscada === 'Senado' && /<del>/.test(conDesde) && /Cabrera/.test(conDesde) && !/script/.test(conDesde) && /<del>/.test(sola) && !/Cabrera/.test(sola)) || { g, desde, buscada, conDesde, sola };
    });

    /* ── la ley ha cambiado después de la fecha del supuesto ── */
    await caso('ley cambiada: una línea al corregir, no antes; sin lo que aún no vale ni lo revisado', async () => {
        const c = await contexto(), L = 'BOE-A-2015-11724', a = (n, desde) => ['a' + n, 'Artículo ' + n, desde, String(n), 1];
        const boe = { mirado: '2026-12-01', citadas: {}, novedades: { x: { titulo: 'x', fecha: '20261021', vigor: '20261021', cambia: [{ norma: L, sigla: 'LGSS', arts: [a(221, '20261101'), a(61, '20261101'), a(147, '20990101')] }] } } };
        await c.route('**/datos/boe-datos.js', r => { r.fulfill({ contentType: 'text/javascript', body: 'self.SUPC1_BOE = ' + JSON.stringify(boe) + ';' }); });
        /* lo revisado de verdad no cuenta aquí: la fecha del cambio es de mentira */
        await c.route('**/datos/normas-datos.js', async r => { const x = await r.fetch(); r.fulfill({ response: x, body: (await x.text()) + '\nwindow.NOVEDADES = {};' }); });
        const p = await nueva('supuestos/supuesto_1.html', c), citan = n => p.evaluate(n => questions.map((q, i) => [i, [q.law, q.tip, q.q].concat(q.a).join(' ; ')]).filter(x => new RegExp('[Aa]rt[^;:]{0,12}\\b' + n + '\\b[^;:]*LGSS').test(x[1])).map(x => x[0]), n), i221 = await citan(221), i61 = await citan(61), i147 = await citan(147); if (!i221.length || !i61.length || !i147.length) return { i221, i61, i147 };
        const textos = (await p.evaluate(i => i.map(k => questions[k].q), i61)).map(letras);      // unas con la marca de ahora y otras con la de antes
        await p.evaluate(([i, t]) => { NOVEDADES['BOE-A-2015-11724'] = { revisadas: { a61: Object.fromEntries(i.map((k, n) => [n % 2 ? SupC1.sup.clave(questions[k]) : SupC1.sup.archivo(questions[k]) + ':' + SupC1.sup.huella(t[n]), '20261021'])) } }; toggleInstantFeedback(true); selectAnswer(0, 0); }, [i61, textos]); await p.waitForTimeout(500); if (await p.evaluate(() => !!window.SUPC1_BOE || !!SupC1.cambios || !!document.querySelector('.ley-cambiada'))) return 'se carga antes de corregir';
        await p.evaluate(() => evaluateExam(true)); await p.waitForSelector('.ley-cambiada', { state: 'attached' }); const r = await p.evaluate(() => [...document.querySelectorAll('.ley-cambiada')].map(x => ({ en: +x.closest('.feedback').id.slice(5), t: x.textContent, a: x.querySelector('a').href })));
        await ir(p, 'repaso.html?norma=' + L + '&art=221'); await examen(p); await p.evaluate(() => { questions.forEach((q, i) => selectAnswer(i, 0)); }); await p.waitForTimeout(300); const antes = await p.locator('.ley-cambiada').count(); await p.evaluate(() => evaluateExam(true)); await p.waitForSelector('.ley-cambiada', { state: 'attached' }); const rep = await p.evaluate(() => [...document.querySelectorAll('.ley-cambiada')].map(x => questions[+x.closest('.feedback').id.slice(5)].origen + x.textContent)); await c.close();
        return (r.map(x => x.en).join() === i221.join() && r.every(x => x.t === 'El art. 221 LGSS cambió el 1 de noviembre de 2026, después de la fecha de este supuesto.' && x.a === 'https://www.boe.es/buscar/act.php?id=' + L + '#a221') && !antes && rep.some(t => /^supuesto_1El art\. 221 LGSS .*de su supuesto\.$/.test(t))) || { r, i221, antes, rep };
    });
    await caso('ley cambiada: si no se puede traer lo del BOE, se corrige igual', async () => {
        const c = await contexto(); await c.route('**/datos/boe-datos.js', r => r.abort()); const p = await abrir(c, 'supuestos/supuesto_1.html'); await p.evaluate(() => evaluateExam(true)); await p.waitForTimeout(500);
        const r = await p.evaluate(() => ({ n: document.querySelectorAll('.ley-cambiada').length, nota: !!document.querySelector('.ml-veredicto') })), mal = p.errores.filter(e => !/ERR_FAILED/.test(e)); await c.close(); return (!r.n && r.nota && !mal.length) || { r, mal };
    });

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
