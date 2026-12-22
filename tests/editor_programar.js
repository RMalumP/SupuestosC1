/* PRUEBAS DEL EDITOR DE LA WEB: reutilizar y programar (grupo «programar» de tests/run.js) */
'use strict';
const { montar, pagina, entrar, ayudas, datosDe } = require('./editor_web.js');

/* Un dictado de mentira: «window.decir(texto)» hace como que se ha dicho eso */
const oido = () => { window.SpeechRecognition = class { start() { window.decir = t => this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] }); } stop() { window.decir = null; } }; };

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('programar', registrar), { ver, probar, doc, abrir, menu, ventana, titulo, pestana } = a, guardado = p => p.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 15000 });
    const m = await montar(navegador, BASE, { contexto: { viewport: { width: 1366, height: 800 } } }), { gh, env, servidor } = m; await m.ctx.addInitScript(oido);
    const pg = a.pg = await pagina(m.ctx, BASE); await entrar(pg); const PR = gh.o.principal, en = async t => pg.waitForFunction(x => document.getElementById('estado').textContent.includes(x), t);
    const preguntas = l => l.preguntas.map(q => q.q);

    await probar('banco: se busca en todos sin tildes, se ven las respuestas y se empieza un supuesto con las marcadas', async () => {
        await pg.click('.util >> text=Banco de preguntas'); await pg.waitForSelector('.banco .fila-lista'); await pg.fill('[aria-label="Buscar en el banco"]', 'cotizacion'); await pg.click('.filtro-chip >> text=De casos prácticos'); await pg.click('.banco .fila-lista >> nth=0');
        await pg.click('.banco >> text=Respuestas >> nth=0'); if (await pg.locator('.banco-respuestas:not([hidden]) .buena').count() < 1) return 'sin la correcta'; await pg.click('.filtro-chip >> text=De teoría'); await pg.click('.banco .fila-lista >> nth=1'); await ventana(pg, 'Supuesto nuevo'); await pg.waitForSelector('.derecha'); await pg.waitForFunction(() => !document.querySelector('dialog[open]'));
        const { datos } = await doc(pg); return datos.preguntas.length === 2 && datos.enunciados.length === 1 && datos.bloques.map(b => b.tipo).sort().join() === 'supuesto,test' || [datos.preguntas.length, datos.enunciados.length, datos.bloques];
    });
    await probar('banco: se añaden al que está abierto, sin su enunciado si no se quiere, y se deshace', async () => {
        await pg.click('.cab-volver'); await ventana(pg, 'No guardar'); await pg.waitForSelector('.inicio .tarjeta'); await abrir(pg, 'supuesto_1'); const antes = (await doc(pg)).datos; await menu(pg, 'Banco de preguntas'); await pg.waitForSelector('.banco .fila-lista'); await pg.selectOption('[aria-label="De qué supuesto"]', 'supuestos/supuesto_2.html'); await pg.click('.banco .fila-lista >> nth=0'); await pg.click('text=Las de un caso práctico, con su enunciado'); await ventana(pg, 'Añadir 1 a este');
        await en('Añadida 1 pregunta'); const { datos, sel } = await doc(pg); if (datos.preguntas.length !== antes.preguntas.length + 1 || datos.enunciados.length !== antes.enunciados.length || datos.preguntas[sel.pregunta].statementId) return [datos.preguntas.length, datos.enunciados.length];
        await pg.click('.cabecera [aria-label=Deshacer]'); await pg.waitForFunction(async n => (await import('/editor/js/documento.js')).doc.datos.preguntas.length === n, antes.preguntas.length);
    });
    await probar('plantillas propias: se guarda un enunciado, se pone en otro supuesto con sus preguntas y se quita', async () => {
        await pestana(pg, 'enunciados'); await pg.click('.izquierda .fila-lista >> nth=2'); const suyo = (await doc(pg)).datos, e = suyo.enunciados[2], n = suyo.preguntas.filter(q => q.statementId === e.id).length; await pg.click('.cab-ficha >> text=Opciones'); await pg.click('.menu >> text=Guardar como plantilla'); await pg.fill('dialog input', 'El bistrot'); await ventana(pg, 'Guardar'); await en('Plantilla guardada');
        await abrir(pg, 'supuesto_2'); const antes = (await doc(pg)).datos; await pestana(pg, 'enunciados'); await pg.click('.pie-lista >> text=De plantilla'); await pg.click('.plantillas >> text=Poner'); await en('puesto desde la plantilla'); const { datos } = await doc(pg), u = datos.enunciados[datos.enunciados.length - 1];
        if (u.title !== e.title || u.id === e.id && antes.enunciados.some(x => x.id === e.id) || datos.preguntas.length !== antes.preguntas.length + n) return [u.title, datos.preguntas.length, n];
        await menu(pg, 'Plantillas propias'); await pg.click('.plantillas >> text=Quitar'); await ventana(pg, 'Quitar'); await pg.waitForSelector('.plantillas .vacio'); await ventana(pg, 'Cerrar'); await pg.click('.cabecera [aria-label=Deshacer]');
    });
    await probar('dictar: la puntuación dicha se escribe, con sus mayúsculas, donde está el cursor', async () => {
        await pestana(pg, 'preguntas'); await pg.click('.derecha .escribir >> nth=0'); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Según la ley'); await pg.click('.cab-ficha [aria-label=Dictar]'); await pg.evaluate(() => decir('coma procede el alta punto y seguido abrir interrogación cuándo cerrar interrogación')); await pg.evaluate(() => decir('dos puntos hoy'));
        const q = (await doc(pg)).datos.preguntas[(await doc(pg)).sel.pregunta].q; await pg.click('.cab-ficha [aria-label=Dictar]'); if (await pg.evaluate(() => !!window.decir)) return 'sigue escuchando'; await pg.click('.cabecera [aria-label=Deshacer]'); return q === 'Según la ley, procede el alta. ¿Cuándo?: hoy' || q;
    });
    await probar('sin el reloj no se puede programar, y se dice qué falta', async () => {
        await abrir(pg, 'supuesto_1'); await titulo(pg, 'Alcántara para el viernes'); await guardado(pg); await pg.click('.cabecera >> text=/^Publicar/'); await pg.waitForSelector('dialog .archivo'); const r = pg.locator('dialog label', { hasText: 'Que salga solo a una hora' }); const t = await r.textContent(), no = await r.locator('input').isDisabled(); await ventana(pg, 'Cerrar'); return no && /reloj en Cloudflare/.test(t) || t;
    });
    await probar('publicar a una hora: queda en espera, se ve en el calendario y sale solo', async () => {
        await servidor.scheduled({}, env); await pg.evaluate(async () => (await import('/editor/js/proyecto.js')).mirarProgramadas()); await pg.click('.cabecera >> text=/^Publicar/'); await pg.waitForSelector('dialog .archivo'); await pg.click('text=Que salga solo a una hora'); await pg.waitForFunction(() => !document.querySelector('dialog .v-pie .principal').disabled); await pg.fill('.cuando input', '2020-01-01T09:00'); await ventana(pg, 'Programar'); if (!/no hayan pasado/.test(await pg.textContent('dialog .error'))) return 'deja programar para el pasado';
        const cuando = await pg.evaluate(() => { const d = new Date(Date.now() + 2 * 3600000); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }); await pg.fill('.cuando input', cuando); await ventana(pg, 'Programar'); await en('Programado: saldrá solo'); if (!/^Sale el /.test(await pg.textContent('.cab-estado')) || !await pg.isDisabled('.cabecera >> text=/^Publicar/')) return await pg.textContent('.cab-estado');
        await menu(pg, 'Calendario'); await pg.waitForSelector('.cal-una.espera'); await pg.waitForSelector('.cal-marca.espera'); await ventana(pg, 'Cerrar'); if (/viernes/.test(gh.leer(PR, 'supuestos/supuesto_1.html'))) return 'ha salido antes';
        const ahora = Date.now; Date.now = () => ahora() + 2.1 * 3600000; try { await servidor.scheduled({}, env); } finally { Date.now = ahora; } if (datosDe(gh.leer(PR, 'supuestos/supuesto_1.html').toString()).config.titulo !== 'Alcántara para el viernes') return 'no ha salido';
        await pg.click('.cab-volver'); await pg.click('.util >> text=Traer lo último publicado'); await pg.waitForFunction(async () => (await import('/editor/js/proyecto.js')).p.locales.size === 0);
    });
    await probar('si la web cambia en lo mismo no se pisa: la portada lo dice y lo escrito sigue sin publicar', async () => {
        await abrir(pg, 'supuesto_2'); await titulo(pg, 'El dos, a su hora'); await guardado(pg); await pg.click('.cabecera >> text=/^Publicar/'); await pg.click('text=Que salga solo a una hora'); await pg.waitForFunction(() => !document.querySelector('dialog .v-pie .principal').disabled); await ventana(pg, 'Programar'); await en('Programado: saldrá solo');
        gh.cambiar(PR, { 'supuestos/supuesto_2.html': gh.leer(PR, 'supuestos/supuesto_2.html').toString() + '\n<!-- otra -->' }); const ahora = Date.now; Date.now = () => ahora() + 48 * 3600000; try { await servidor.scheduled({}, env); } finally { Date.now = ahora; }
        await pg.click('.cab-volver'); await pg.waitForSelector('.aviso-envios.mal'); const t = await pg.textContent('.aviso-envios.mal'); if (!/supuesto_2/.test(t) || !/ha cambiado en la web/.test(t)) return t; if (!await pg.locator('.tarjeta[data-ruta="supuestos/supuesto_2.html"] .chip.pendiente').count()) return 'no dice que está sin publicar'; await pg.click('.aviso-envios.mal >> text=Entendido'); await pg.waitForFunction(() => !document.querySelector('.aviso-envios.mal'));
    });
    await probar('calendario: se cambia la hora y se quita, y lo publicado sale en su día', async () => {
        await abrir(pg, 'supuesto_3'); await titulo(pg, 'El tres'); await guardado(pg); await pg.click('.cabecera >> text=/^Publicar/'); await pg.click('text=Que salga solo a una hora'); await pg.waitForFunction(() => !document.querySelector('dialog .v-pie .principal').disabled); await ventana(pg, 'Programar'); await en('Programado: saldrá solo');
        await menu(pg, 'Calendario'); const antes = await pg.textContent('.cal-una.espera .cal-hora'); await pg.click('.cal-una.espera >> text=Cambiar la hora'); await pg.fill('dialog:last-of-type input', await pg.evaluate(() => { const d = new Date(Date.now() + 5 * 86400000); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); })); await pg.click('dialog:last-of-type .v-pie .principal'); await pg.waitForFunction(x => { const y = document.querySelector('.cal-una.espera .cal-hora'); return y && y.textContent !== x; }, antes);
        await pg.click('.cal-una.espera >> text=Quitar'); await pg.click('dialog:last-of-type >> text=Quitarlo'); await pg.waitForFunction(() => !document.querySelector('.cal-una.espera')); if (!/Sin publicar/.test(await pg.textContent('.cab-estado'))) return await pg.textContent('.cab-estado');
        for (let i = 0; i < 14 && !await pg.$('.cal-marca.hecha'); i++) { await pg.click('[aria-label="Mes anterior"]'); await pg.waitForTimeout(60); } await pg.click('.cal-casilla:has(.cal-marca.hecha) >> nth=0'); await pg.waitForSelector('.cal-dia .cal-una.hecha a'); await ventana(pg, 'Cerrar');
    });
    await m.ctx.close();

    /* Con el servidor de antes, que no conoce estas rutas, el editor sigue igual */
    const v = await montar(navegador, BASE, {}); await v.ctx.route(/editor-api.*\/(programadas|plantillas)/, r => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"error":"ruta","mensaje":"Esa dirección no existe."}' })); const pv = a.pg = await pagina(v.ctx, BASE); await entrar(pv);
    await probar('con un servidor sin poner al día no se ofrece programar, y las plantillas dicen por qué no', async () => {
        await abrir(pv, 'supuesto_1'); await titulo(pv, 'Otro'); await guardado(pv); await pv.click('.cabecera >> text=/^Publicar/'); await pv.waitForSelector('dialog .archivo'); if (await pv.locator('dialog >> text=a una hora').count()) return 'lo ofrece'; await ventana(pv, 'Cerrar'); await menu(pv, 'Plantillas propias'); await pv.waitForSelector('.plantillas .error'); return /ponerlo al día/.test(await pv.textContent('.plantillas .error'));
    });
    const errores = pg.errores.concat(pv.errores).filter(e => !/status of (4|50)|serviceWorker|from origin 'null'/.test(e)); ver('sin errores de JavaScript', !errores.length, errores); await v.ctx.close();
};
