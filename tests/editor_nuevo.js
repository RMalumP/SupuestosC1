/* PRUEBAS DEL EDITOR DE LA WEB: lo que solo tiene la web (grupo «comodidad» de tests/run.js)
   Atajos, arrastrar, pegar, cambiar varias, notas, impugnaciones, buscar en todos, vista al lado, tema oscuro… */
'use strict';
const { montar, pagina, entrar, ayudas, datosDe } = require('./editor_web.js');

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('comodidad', registrar), { ver, probar, doc, abrir, pestana, menu, ventana } = a;
    const { ctx, gh, env } = await montar(navegador, BASE, { contexto: { viewport: { width: 1366, height: 800 } } }), principal = gh.o.principal, S1 = 'supuestos/supuesto_1.html';
    const s1 = datosDe(gh.leer(principal, S1).toString()), plano = t => t.replace(/<[^>]*>/g, ''), csv = t => '"' + t.replace(/"/g, '""') + '"';
    gh.hoja = 'Marca temporal,ID,Supuesto,Pegunta,Impugnacion del usuario\n1/2/2026 10:00:00,I-7,' + csv(s1.config.titulo) + ',' + csv('3. ' + plano(s1.preguntas[2].q)) + ',Debería ser la B\n';
    const preguntas = async () => (await doc(pg)).datos.preguntas, enPregunta = n => pg.waitForFunction(k => document.querySelector('.titulo-ficha').textContent.startsWith('Pregunta ' + k + ' '), n), sinVentanas = () => pg.waitForFunction(() => !document.querySelector('dialog[open]'));
    const arrastrar = async (de, a_, abajo) => { await pg.waitForTimeout(600); const x = await pg.locator(de).boundingBox(), y = await pg.locator(a_).boundingBox(); await pg.mouse.move(x.x + x.width / 2, x.y + x.height / 2); await pg.mouse.down(); await pg.mouse.move(x.x + 20, x.y + 30, { steps: 3 }); await pg.mouse.move(y.x + 20, y.y + (abajo ? y.height - 3 : 3), { steps: 6 }); await pg.mouse.up(); };
    const pegar = datos => pg.evaluate(({ texto, png }) => { const d = new DataTransfer(); if (texto) d.setData('text/plain', texto); if (png) d.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'captura.png', { type: 'image/png' })); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, datos);

    let pg = a.pg = await pagina(ctx, BASE, '#supuesto_1:5');
    await probar('el botón «Editar» de la web abre el supuesto por su pregunta', async () => { await entrar(pg); await enPregunta(5); return new URL(pg.url()).hash === '#supuesto_1'; });
    await probar('atajos: siguiente, anterior, marcar la correcta y pregunta nueva', async () => {
        await pg.locator('.derecha .escribir').first().click(); await pg.keyboard.press('Control+Enter'); await enPregunta(6); if (!await pg.evaluate(() => document.activeElement.closest('.texto-q'))) return 'el cursor no se queda en la pregunta'; await pg.keyboard.press('Control+Shift+Enter'); await enPregunta(5); await pg.keyboard.press('Alt+PageDown'); await enPregunta(6);
        const c = (await preguntas())[5].c, k = c === 1 ? 2 : 1; await pg.keyboard.press('Alt+Digit' + (k + 1)); if ((await preguntas())[5].c !== k) return 'no marca'; await pg.keyboard.press('Alt+Digit' + (c + 1)); const n = (await preguntas()).length;
        await pg.keyboard.press('Alt+KeyP'); await enPregunta(7); await pg.waitForFunction(() => document.activeElement.closest('.texto-q')); return (await preguntas()).length === n + 1;
    });
    await probar('Tab pasa de casilla sin cambiar nada, y Alt+↑ no mueve la pregunta mientras se escribe', async () => {
        await pg.click('.izquierda [data-n="0"]'); await enPregunta(1); const q = (await preguntas())[0].q; await pg.locator('.derecha .escribir').nth(1).click(); for (let i = 0; i < 6 && !await pg.evaluate(() => document.activeElement === document.querySelectorAll('.derecha .escribir')[2]); i++) await pg.keyboard.press('Tab');
        if (!await pg.evaluate(() => document.activeElement === document.querySelectorAll('.derecha .escribir')[2])) return 'no llega a la respuesta siguiente'; await pg.keyboard.press('Alt+ArrowDown'); await pg.waitForTimeout(200); const l = await preguntas(); return l[0].q === q && !/class="sg-/.test(l[0].a.join('')) && (await doc(pg)).sel.pregunta === 0;
    });
    await probar('Ctrl+Z sigue con el historial general al volver a una pregunta', async () => {
        const antes = (await preguntas())[0].q; await pg.locator('.derecha .escribir').first().click(); await pg.keyboard.press('Control+End'); await pg.keyboard.type(' SOBRA'); await pg.keyboard.press('Control+Enter'); await enPregunta(2); await pg.keyboard.press('Control+Shift+Enter'); await enPregunta(1); await pg.keyboard.press('Control+Z'); await pg.waitForFunction(t => document.querySelector('.derecha .escribir').textContent === t, plano(antes)); return (await preguntas())[0].q === antes;
    });
    await probar('el contador de avisos cambia al escribir, sin pulsar «Revisar»', async () => {
        await pg.locator('.derecha .escribir').first().click(); await pg.keyboard.press('Control+A'); const n = await pg.textContent('.b-avisos'); await pg.keyboard.press('Delete'); await pg.waitForSelector('.izquierda [data-n="0"].error'); const con = await pg.textContent('.b-avisos'); await pg.keyboard.press('Control+Z'); await pg.waitForFunction(t => document.querySelector('.b-avisos').textContent === t, n); return /✗/.test(con) && con !== n || [n, con];
    });
    await probar('recién entrada, la cuenta maestra publica como maestra', async () => { await pg.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 12000 }); await pg.click('.publicar'); await pg.waitForSelector('dialog[open]'); const t = await pg.textContent('dialog[open]'); await pg.click('dialog[open] [aria-label=Cerrar]'); await pg.click('.izquierda [data-n="6"]'); await enPregunta(7); return !/quien la lleva/.test(t) || t; });
    await probar('pegar una pregunta entera en una vacía la reparte sola', async () => {
        await pg.locator('.derecha .escribir').first().click(); await pegar({ texto: '4. ¿Qué plazo hay?\na) Un mes\nb) Dos meses\nc) Tres meses\nCorrecta: b\nMotivación: art. 122 LPAC' }); await pg.waitForFunction(() => document.querySelectorAll('.respuesta').length === 3); const q = (await preguntas())[6];
        return q.q === '¿Qué plazo hay?' && q.a.join() === 'Un mes,Dos meses,Tres meses' && q.correctas.join() === '1' && q.law === 'art. 122 LPAC' || q;
    });
    await probar('pegar una captura la pone de imagen, y se guarda sola con su nombre', async () => {
        await pg.locator('.derecha .escribir').first().click(); await pegar({ png: PIXEL }); await pg.waitForSelector('.img img:not([hidden])'); await pg.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 12000 });
        const im = (await preguntas())[6].imgs; return im.length === 1 && /^img\/supuesto_1\/.+\.png$/.test(im[0].src) && !im[0].origen && /Sin publicar/.test(await pg.textContent('.cab-info')) && await pg.$eval('.img img', x => x.naturalWidth) === 1 || im;
    });
    await probar('deshacer después de guardarse solo vuelve atrás, imagen incluida', async () => {
        const n = (await preguntas()).length; for (let i = 0; i < 12 && (await preguntas()).length === n; i++) { await pg.click('[aria-label=Deshacer]'); await pg.waitForTimeout(120); } const l = await preguntas(); return l.length === n - 1 && !l.some(q => q.q === '¿Qué plazo hay?') || l.length;
    });
    await probar('arrastrar una pregunta a otro enunciado la mueve y la cambia de enunciado', async () => {
        const l = await preguntas(), q = l[0].q, meta = l[4]; if (l[0].statementId === meta.statementId) return 'los datos de la prueba no valen'; await arrastrar('.izquierda [data-n="0"] .asa', '.izquierda [data-n="4"]', true); await pg.waitForFunction(() => /Movida/.test(document.getElementById('estado').textContent));
        const m = await preguntas(), i = m.findIndex(x => x.q === q); return m[i - 1].q === meta.q && m[i].statementId === meta.statementId && (await doc(pg)).sel.pregunta === i || i;
    });
    await probar('arrastrar una respuesta: la correcta sigue siendo la misma', async () => {
        const n = (await doc(pg)).sel.pregunta, q = (await preguntas())[n], buena = q.a[q.c]; await arrastrar('.respuesta:nth-child(1) .letra', '.respuesta:nth-child(3)', true); await pg.waitForFunction(t => document.querySelectorAll('.respuesta .escribir')[2].textContent === t, plano(q.a[0])); const r = (await preguntas())[n]; return r.a[2] === q.a[0] && r.a[r.c] === buena || r;
    });
    await probar('cambiar varias a la vez, y volver a una', async () => {
        await pg.click('.izquierda [data-n="1"]'); await pg.click('.izquierda [data-n="3"]', { modifiers: ['Control'] }); await pg.waitForSelector('text=2 preguntas marcadas'); await pg.fill('.derecha input[type=text]', 'Repaso'); await pg.click('text=Ponerla en todas'); await pg.waitForFunction(() => /2 preguntas cambiadas/.test(document.getElementById('estado').textContent));
        const l = await preguntas(); await pg.click('text=Volver a una'); await enPregunta(2); return l.filter(q => q.tag === 'Repaso').length === 2 && l[1].tag === 'Repaso' && l[3].tag === 'Repaso' || l.map(q => q.tag);
    });
    await probar('nota de revisión: se guarda en el servidor, la ve otro y se quita', async () => {
        const accion = async t => { await pg.click('.derecha .cab-ficha >> text=Opciones'); await pg.click('.menu >> text=' + t); }; await accion('Poner nota'); await pg.fill('dialog[open] input', 'Mirar el plazo'); await ventana(pg, 'Guardar nota'); await pg.waitForSelector('.problemas.nota >> text=Mirar el plazo'); await pg.waitForSelector('.izquierda [data-n="1"] .s-nota');
        const m = await montar(navegador, BASE, { gh, env }), p2 = await pagina(m.ctx, BASE, '#supuesto_1'); await entrar(p2); const enOtro = await p2.waitForSelector('.izquierda .s-nota').then(() => true, () => false); await m.ctx.close();
        await pg.click('.problemas.nota >> text=Quitar'); await pg.waitForFunction(() => !document.querySelector('.s-nota')); return enOtro;
    });
    await probar('las impugnaciones pendientes se ven en su pregunta', async () => {
        const n = await pg.getAttribute('.fila-lista:has(.s-impug)', 'data-n'), l = await preguntas(); if (plano(l[n].q) !== plano(s1.preguntas[2].q)) return n; await pg.click('.fila-lista:has(.s-impug)'); await pg.waitForSelector('.problemas.impugnada >> text=Debería ser la B'); await pg.click('.impugnada >> text=Contestar'); await pg.fill('.contestar textarea', 'Era la B: corregida.'); await pg.click('.contestar >> text=Tiene razón: publicar'); await pg.waitForFunction(() => !document.querySelector('.s-impug') && !document.querySelector('.problemas.impugnada')); await pg.waitForSelector('#noticia >> text=Publicado');
        const suyo = datosDe(gh.leer(gh.o.principal, 'supuestos/supuesto_1.html').toString()), web = gh.leer(gh.o.principal, 'datos/impugnaciones-datos.js').toString(); return suyo.preguntas.length === l.length && web.includes('Era la B: corregida.') || [suyo.preguntas.length, l.length, web.slice(-200)];
    });
    await probar('«Así se ve» sigue lo que se escribe y la pregunta en que se está', async () => {
        await pg.click('.izquierda [data-n="7"]'); await enPregunta(8); await pg.locator('.derecha .escribir').first().click(); await pg.keyboard.press('Control+End'); await pg.keyboard.type(' ¡AHORA!'); const marco = async () => { for (let i = 0; i < 60; i++) { const f = await pg.$('.asi iframe:not(.preparando)'), m = f && await f.contentFrame(), t = m && await m.evaluate(() => (document.querySelector('.question-card.active .q-text') || {}).textContent).catch(() => ''); if (/¡AHORA!/.test(t || '')) return m; await pg.waitForTimeout(200); } return null; };
        const m = await marco(); if (!m) return 'no se pone al día'; const orden = await m.evaluate(() => [...document.querySelectorAll('.question-card.active .option')].map(o => o.textContent.replace(/\s+/g, ' ').trim())), q = (await preguntas())[7]; if (!orden.every((t, i) => t.includes(plano(q.a[i]).replace(/\s+/g, ' ').trim().slice(0, 30)))) return orden;
        if (!await pg.evaluate(() => document.activeElement.closest('.texto-q'))) return 'la vista se lleva el cursor';
        const n = (await preguntas()).length, antes = pg.errores.length; await pg.click('.izquierda .fila-lista >> nth=-1'); await enPregunta(n); await pg.click('.partido >> text=＋ Pregunta'); await enPregunta(n + 1); await pg.waitForFunction(() => document.querySelector('.asi iframe.preparando')); await pg.waitForFunction(() => !document.querySelector('.asi iframe.preparando')); await pg.waitForTimeout(300); if (pg.errores.length > antes) return pg.errores.slice(antes); await pg.click('[title*="Ctrl+Z"]'); await enPregunta(n);      // la página de antes aún no tiene la pregunta nueva
        await pg.click('.asi >> text=Ocultar'); await pg.waitForFunction(() => document.querySelector('.asi').hidden); if (!await pg.isVisible('.ver')) return 'sin botón Ver'; await pg.keyboard.press('F6'); await pg.waitForSelector('dialog iframe'); await pg.click('dialog[open] [aria-label=Cerrar]');
    });
    await probar('«Así se ve» acompaña a cada apartado: la portada, el enunciado elegido y las opciones, y se ve en claro o en oscuro', async () => {
        await pg.keyboard.press('Control+K'); await pg.waitForSelector('dialog .ordenes'); await pg.keyboard.press('Escape'); await pg.evaluate(async () => (await import('/editor/js/vista.js')).ponerModo('movil')); await pestana(pg, 'examen');
        const mira = async fn => { const f = await pg.$('.asi iframe:not(.preparando)'), m = f && await f.contentFrame(); return m ? m.evaluate(fn).catch(() => null) : null; }, espera = async (fn, bien) => { let r; for (let i = 0; i < 60; i++) { r = await mira(fn); if (r !== null && bien(r)) return true; await pg.waitForTimeout(150); } return [String(fn), r]; };
        const arriba = await espera(() => [document.getElementById('inst-title').getBoundingClientRect().top, document.getElementById('nav-header').offsetHeight, scrollY], ([y, cab, s]) => y > cab && y < 500 && s === 0); if (arriba !== true) return arriba;
        await pestana(pg, 'enunciados'); await pg.click('.izquierda .fila-lista >> nth=2'); const id = (await doc(pg)).datos.enunciados[2].id, enun = await espera(() => [...document.querySelectorAll('.stmt-panel.visible')].map(x => [x.dataset.stmt, x.getBoundingClientRect().top - document.getElementById('nav-header').offsetHeight]), l => l.some(([x, y]) => x === id && y >= 0 && y < 60)); if (enun !== true) return enun;
        await pestana(pg, 'ajustes'); await pg.click('.izquierda .fila-lista >> nth=0'); await pg.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 12000 }); const abierto = await espera(() => document.getElementById('settings-panel').classList.contains('open'), Boolean); if (abierto !== true) return abierto;
        const tema = () => document.documentElement.getAttribute('data-tema'), antes = JSON.stringify(await doc(pg)), suyo = await pg.evaluate(() => [localStorage.getItem('supc1:tema'), document.documentElement.dataset.tema]); await pg.click('.asi .b-sol'); const oscuro = await espera(tema, x => x === 'oscuro'); if (oscuro !== true) return oscuro;
        if (JSON.stringify(await doc(pg)) !== antes || (await pg.evaluate(() => [localStorage.getItem('supc1:tema'), document.documentElement.dataset.tema])).join() !== suyo.join()) return 'cambia algo más que la vista';
        await pestana(pg, 'preguntas'); const cerrado = await espera(() => !document.getElementById('settings-panel').classList.contains('open'), Boolean); await pg.click('.asi .b-sol'); return cerrado === true ? espera(() => String(document.documentElement.getAttribute('data-tema')), x => x !== 'oscuro') : cerrado;
    });
    await probar('un enunciado que no usa ninguna pregunta: se dice que aún no sale', async () => {
        await pestana(pg, 'enunciados'); await pg.click('.pie-lista >> text=＋ Enunciado'); await pg.waitForSelector('.asi > .menudo >> text=/Ninguna pregunta usa este enunciado/'); await pg.click('[aria-label=Deshacer]'); await pg.click('.izquierda .fila-lista >> nth=2'); await pg.waitForFunction(() => document.querySelector('.asi > .menudo').hidden); await pestana(pg, 'preguntas');
    });
    await probar('Ctrl+K: escribir, flechas, Intro y Escape; también lo de los grupos y lo de toda la web', async () => {
        const abre = async t => { await pg.keyboard.press('Control+K'); await pg.waitForSelector('dialog .ordenes'); await pg.keyboard.type(t); }, filas = () => pg.$$eval('.ordenes .fila-lista', l => l.map(x => x.querySelector('span span').textContent)), elegida = () => pg.$eval('.ordenes .elegida span span', x => x.textContent);
        await abre(''); const todas = await filas(), menu_ = await pg.evaluate(() => { document.querySelector('.b-menu').click(); const l = [...document.querySelectorAll('.menu [role^=menuitem]:not(.menu-grupo):not(:disabled) > span:first-child')].map(x => x.textContent); document.querySelector('.b-menu').click(); return l; }), faltan = menu_.concat('Normas', 'Menú de inicio', 'Editores').filter(t => t !== 'Buscar una orden…' && !todas.includes(t)); if (menu_.length < 35 || faltan.length || new Set(todas).size !== todas.length) return [menu_.length, faltan];
        await pg.keyboard.press('ArrowDown'); if (await elegida() !== todas[1]) return 'la flecha no baja'; await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('ArrowUp'); if (await elegida() !== todas[todas.length - 1]) return 'no da la vuelta'; await pg.keyboard.press('Escape'); await sinVentanas();
        await abre('estadist'); if ((await filas()).join() !== 'Estadísticas…') return await filas(); await pg.keyboard.press('Enter'); await pg.waitForSelector('dialog[open] .grafico'); await pg.keyboard.press('Escape'); await sinVentanas(); await abre('enlaces boe'); await pg.keyboard.press('Enter'); await pg.waitForSelector('dialog[open].con-normas'); await pg.keyboard.press('Escape'); await sinVentanas();
        await abre('zzz'); if (await pg.locator('.ordenes .vacio').count() !== 1) return 'no dice que no hay'; await pg.keyboard.press('Enter'); await pg.keyboard.press('Escape'); await sinVentanas();
    });
    await probar('buscar en todos los supuestos y saltar al sitio', async () => {
        await pg.keyboard.press('Control+F'); await pg.fill('dialog input >> nth=0', 'LGSS'); await ventana(pg, 'En todos los supuestos…'); await pg.waitForFunction(() => document.querySelectorAll('.en-todos .grupo-lista').length > 2, null, { timeout: 20000 }); const otro = pg.locator('.en-todos .fila-lista', { hasText: /^P\d+ · / }).last(), donde = await otro.textContent(); await otro.click(); await sinVentanas(); await pg.waitForFunction(() => location.hash !== '#supuesto_1'); await enPregunta(+/^P(\d+)/.exec(donde)[1]);
    });
    await probar('estadísticas dibujadas, y más falladas con salto a la pregunta', async () => {
        await abrir(pg, 'supuesto_1'); const t = csv((await doc(pg)).datos.config.titulo); gh.hoja = 'Marca temporal,Nombre supuesto,Pregunta 1,Pregunta 2\n1/1/2026,' + t + ',Correcta,Incorrecta: la c\n2/1/2026,' + t + ',Correcta,Incorrecta: la c\n';
        await menu(pg, 'Qué preguntas se fallan más'); await pg.waitForSelector('.falladas .g-fila, dialog[open]'); if (!await pg.$('.falladas')) { const x = await pg.textContent('dialog[open]'); await pg.click('dialog[open] [aria-label=Cerrar]'); return /hojaDetalle/.test(x) || x; }
        if (!/2 exámenes corregidos/.test(await pg.textContent('.falladas'))) return await pg.textContent('.falladas'); await pg.locator('.falladas .g-fila').first().click(); await sinVentanas(); await enPregunta(2);
    });
    await probar('se vuelve por donde se dejó, y el tema oscuro se recuerda', async () => {
        await pestana(pg, 'enunciados'); await abrir(pg, 'supuesto_2'); if (!await pg.$('.derecha.a-preguntas')) return 'uno nuevo se abre por las preguntas'; await abrir(pg, 'supuesto_1'); if (!await pg.$('.derecha.a-enunciados')) return 'no se acuerda';
        await menu(pg, 'Tema oscuro'); const color = () => pg.evaluate(() => [document.documentElement.dataset.tema, getComputedStyle(document.body).backgroundColor].join()); const c = await color(); await pg.reload(); await pg.waitForSelector('.derecha', { timeout: 60000 }); const d = await color(); await menu(pg, 'Tema oscuro'); return c === d && c.startsWith('oscuro') && (await color()).startsWith('claro') || [c, d];
    });
    await probar('si otro publica, se trae solo al volver a la ventana; con algo a medias, se avisa', async () => {
        let dentro = 0; const volver = () => pg.evaluate(mas => { const antes = Date.now; Date.now = () => antes() + mas; dispatchEvent(new Event('focus')); Date.now = antes; }, dentro += 120000), tocar = t => gh.cambiar(principal, { 'supuestos/supuesto_2.html': gh.leer(principal, 'supuestos/supuesto_2.html').toString().replace(/"titulo": "[^"]*"/, '"titulo": "' + t + '"') }, t);
        await pg.click('.cab-volver'); await pg.waitForSelector('.inicio .tarjeta'); tocar('PUBLICADO POR OTRO'); await volver(); await pg.waitForFunction(() => /Traído/.test(document.getElementById('estado').textContent)); await abrir(pg, 'supuesto_2'); if ((await doc(pg)).datos.config.titulo !== 'PUBLICADO POR OTRO') return 'no lo ha traído';
        tocar('Y OTRA VEZ'); await volver(); await pg.waitForSelector('.aviso-cambio >> text=Alguien ha publicado'); await pg.click('.aviso-cambio >> text=Traerlos'); await pg.waitForFunction(() => document.querySelector('.cab-titulo').textContent === 'Y OTRA VEZ');
    });
    await probar('una cita sin norma se añade a Normas desde el aviso', async () => {
        await abrir(pg, 'supuesto_1'); await pestana(pg, 'preguntas'); await pg.evaluate(async () => { const { doc, tocar } = await import('/editor/js/documento.js'); doc.datos.preguntas[0].law = 'Art. 5 de la Ley Inventada.'; tocar(); });
        await pg.click('.b-avisos'); await pg.waitForSelector('dialog .hallazgos'); await pg.click('dialog >> text=Añadir a Normas >> nth=0'); await pg.waitForSelector('.con-normas .problemas, .normas .problemas'); const t = await pg.textContent('.normas .problemas'); await pg.click('dialog[open] .v-pie >> text=Cerrar'); return /Pon con qué nombre sale la norma en «/.test(t) || t;
    });
    ver('sin errores de JavaScript en todo el recorrido', !pg.errores.filter(e => !/status of (4|501)|serviceWorker|from origin 'null'/.test(e)).length, pg.errores);
    await ctx.close();

    /* ── el servidor de antes: sin notas ni detalle, y sin sitio para el arrastre con el dedo ── */
    await probar('con un servidor sin poner al día, las notas se quedan en este navegador', async () => {
        const m = await montar(navegador, BASE, { contexto: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }), p = a.pg = await pagina(m.ctx, BASE); await m.ctx.route(/editor-api.*\/(notas|detalle)/, r => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': new URL(BASE).origin }, body: '{"error":"no_existe"}' }));
        await entrar(p); await abrir(p, 'supuesto_1'); await p.click('.derecha .cab-ficha >> text=Opciones'); await p.click('.menu >> text=Poner nota'); await p.fill('dialog[open] input', 'Solo aquí'); await ventana(p, 'Guardar nota'); await p.waitForSelector('.problemas.nota >> text=Solo aquí'); const t = await a.estado(p); await p.reload(); await p.waitForSelector('.problemas.nota >> text=Solo aquí', { timeout: 60000 });
        await menu(p, 'Qué preguntas se fallan más'); await p.waitForSelector('dialog[open] >> text=ponerlo al día'); await ventana(p, 'Entendido'); await m.ctx.close(); return /Solo en este navegador/.test(t) || t;
    });
};
