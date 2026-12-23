/* PRUEBAS DEL EDITOR DE LA WEB: las leyes, dentro (grupo «leyes» de tests/run.js), con el BOE de mentira de falso_boe.js */
'use strict';
const { montar, pagina, entrar, ayudas } = require('./editor_web.js');

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('leyes', registrar), { ver, probar, doc, abrir, ventana, escribir } = a, LGSS = 'BOE-A-2015-11724';
    const m = await montar(navegador, BASE, { contexto: { viewport: { width: 1366, height: 800 } } }), pg = a.pg = await pagina(m.ctx, BASE), boe = m.boe; await entrar(pg);
    Object.assign(boe.cambios, { [LGSS + '/147']: ['20261020', 'El plazo será de quince días.'], [LGSS + '/305']: ['20260901', 'Cambió antes que casi todos.'] });
    const secciones = () => pg.$$eval('.leyes .cab-parte h3', l => l.map(x => x.textContent));

    await probar('un artículo se lee junto a la motivación, con su apartado resaltado, y se cita', async () => {
        await abrir(pg, 'supuesto_1'); await pg.click('.boe >> text=art. 147 LGSS'); await pg.waitForSelector('.parrafo.citado'); const citado = await pg.textContent('.parrafo.citado >> nth=0'), t = await pg.textContent('.articulo');
        if (!/^2\. El plazo será de quince días/.test(citado) || !/20 de octubre de 2026/.test(t) || !/después del 5 de septiembre de 2026/.test(t)) return t; await pg.click('.parrafo.citado >> text=Citar'); if (!/«2\. El plazo será de quince días\.» \(art\. 147\.2 LGSS\)$/.test((await doc(pg)).datos.preguntas[0].law)) return (await doc(pg)).datos.preguntas[0].law;
        await pg.click('.articulo >> text=Ver qué cambió'); return /diez/.test(await pg.textContent('.articulo del')) && /quince/.test(await pg.textContent('.articulo ins'));
    });
    await probar('otra cita cambia el artículo, y «✕» lo cierra', async () => { await pg.click('.boe >> text=art. 51 ET'); await pg.waitForSelector('.articulo >> text=Artículo 51 · ET'); if (!/sin cambios/.test(await pg.textContent('.articulo'))) return 'dice que cambió'; await pg.click('.articulo [aria-label="Cerrar el artículo"]'); return !await pg.isVisible('.panel-boe'); });
    await probar('ha cambiado una ley: solo lo cambiado después de la fecha del supuesto, y se da por visto', async () => {
        await pg.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 12000 }); await pg.click('.cab-volver'); await pg.click('.util >> text=Normas'); await ventana(pg, 'Ha cambiado una ley'); await pg.waitForSelector('.leyes .cab-parte'); const l = await secciones(); if (!l.includes('Art. 147 LGSS')) return l;
        const de305 = await pg.evaluate(() => { const s = [...document.querySelectorAll('.leyes section')].find(x => /Art\. 305 /.test(x.textContent)); return s ? s.textContent : ''; }); if (/11 de septiembre|10 de octubre/.test(de305)) return de305;      // esos ya son de después del cambio
        await pg.locator('.leyes section', { hasText: 'Art. 147 LGSS' }).locator('text=Mirado: siguen bien').click(); await pg.waitForFunction(() => ![...document.querySelectorAll('.leyes h3')].some(x => /147/.test(x.textContent))); await ventana(pg, 'Cerrar'); await pg.click('.util >> text=Normas'); await ventana(pg, 'Ha cambiado una ley'); await pg.waitForSelector('.leyes .menudo >> text=Se compara'); return !(await secciones()).includes('Art. 147 LGSS');
    });
    await probar('buscar quién cita un artículo, y se va a la pregunta', async () => { await pg.fill('.leyes input[aria-label="Artículo"]', '357'); await pg.click('.leyes section:last-of-type .fila-lista:has-text("Los otros Alcántara") >> nth=0'); await pg.waitForFunction(() => /^Pregunta 2 /.test((document.querySelector('.titulo-ficha') || document.body).textContent)); return /357/.test((await doc(pg)).datos.preguntas[1].law); });
    await probar('si el BOE no contesta, queda el enlace para abrirlo allí', async () => { boe.caido = true; await pg.click('.boe >> text=art. 359 LGSS'); await pg.waitForSelector('.articulo .error'); return /#a359$/.test(await pg.getAttribute('.articulo a', 'href')); });
    await probar('novedades legislativas: se añade con su dirección, se comenta, se oculta y sale en «Publicar»', async () => {
        await pg.click('.cab-volver'); await pg.click('.util >> text=Novedades legislativas'); await pg.waitForSelector('.novedades .lista'); const campo = '.novedades [aria-label="Dirección o código del BOE"]';
        await pg.fill(campo, 'no es nada'); await pg.click('.novedades >> text=Añadir'); await pg.waitForSelector('.novedades .error >> text=No encuentro un código');
        await pg.fill(campo, 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2099-77'); await pg.press(campo, 'Enter'); await pg.waitForSelector('.nov-ficha >> text=BOE-A-2099-77'); await pg.fill('.nov-ficha textarea', 'Cambia el plazo.'); await pg.click('.nov-ficha >> text=Ocultar en la web'); await pg.waitForSelector('.novedades .oculta >> text=BOE-A-2099-77');
        const t = await pg.evaluate(async () => { const { p } = await import('/editor/js/proyecto.js'); return [...p.locales.keys()].join() + '|' + new TextDecoder().decode(p.locales.get('datos/normas-datos.js').bytes); }); await ventana(pg, 'Cerrar');
        return t.includes('"BOE-A-2099-77": {"puesta": true, "texto": "Cambia el plazo.", "oculta": true}') || t.slice(-300);
    });
    await probar('apartados de la web: se oculta uno, se añade otro, se cambia y sale en «Publicar»', async () => {
        await pg.click('.util >> text=Apartados de la web'); await pg.waitForSelector('.apartado-fila'); await pg.click('.apartado-fila >> text=Pestaña Guardadas'); await pg.waitForSelector('.apartado-fila.oculto.dentro >> text=Favoritas');
        await pg.click('.apartados-web >> text=＋ Apartado propio…'); await pg.locator('dialog[open]').last().locator('select').selectOption('estudio:nueva'); const w = pg.locator('dialog[open]').last(); await w.getByLabel('Título', { exact: true }).fill('Consejos'); await w.locator('text=Añadir').click(); await w.locator('.error >> text=Escribe un texto').waitFor();
        await w.locator('textarea').fill('Duerme bien.'); await w.locator('text=Añadir').click(); await pg.waitForSelector('.apartado-fila >> text=Consejos'); await pg.locator('.apartado-fila', { hasText: 'Consejos' }).locator('text=Editar…').click(); const e = pg.locator('dialog[open]').last(); await e.locator('textarea').fill('Descansa.'); await e.locator('text=Guardar').click(); await pg.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 1);
        const t = await pg.evaluate(async () => { const { p } = await import('/editor/js/proyecto.js'); return new TextDecoder().decode(p.locales.get('datos/supuestos-datos.js').bytes); }); await ventana(pg, 'Cerrar');
        return (t.includes('G.SUPC1_APARTADOS = {"ocultos": ["estudio:guardadas"]') && t.includes('{"id": "consejos", "sitio": "estudio:nueva", "titulo": "Consejos", "texto": "Descansa."}')) || t.slice(0, 4000);
    });
    await probar('Normas: las citadas que faltan se añaden de una en una o todas, con el código que ya se sabe', async () => {
        /* se quitan tres para que falten */
        await pg.click('.util >> text=Normas'); await pg.waitForSelector('.normas .fila-lista'); const filas = () => pg.locator('.normas .fila-lista').count(), antes = await filas(), sin = '.normas-citadas li:has(a)';
        for (const [k, x] of ['RD 625/2014', 'LISOS', 'Ley 19/2021', 'RD 1299/2006'].entries()) { await pg.click('.normas .fila-lista:has-text("' + x + '")'); await pg.click('.normas >> text=Quitar'); await ventana(pg, 'Quitar'); await pg.waitForFunction(n => document.querySelectorAll('.normas .fila-lista').length === n, antes - k - 1); }
        await pg.waitForFunction(s => document.querySelectorAll(s).length === 3, sin); const t = await pg.textContent('.normas-citadas'); if (!/sin poner aquí \(\d+\)/.test(t) || !/RD 625\/2014La citan \d+ preguntas/.test(t)) return t;       // LISOS no se cita por su número
        const pedidas = boe.peticiones.length; await pg.click('.normas-citadas [aria-label="Añadir RD 625/2014"]'); await pg.waitForFunction(s => document.querySelectorAll(s).length === 2, sin); await pg.click('.normas-citadas >> text=Añadir todas'); await pg.waitForFunction(s => !document.querySelector(s), sin); if (boe.peticiones.length !== pedidas) return 'ha pedido algo al BOE';
        await pg.click('.normas-citadas [aria-label^="Escribir el código de"] >> nth=0'); const s = await pg.inputValue('.normas .grupo input >> nth=0'), texto = await pg.evaluate(async () => { const { p } = await import('/editor/js/proyecto.js'); return new TextDecoder().decode(p.locales.get('datos/normas-datos.js').bytes); }); await ventana(pg, 'Cerrar');
        return /\d/.test(s) && texto.includes('{ siglas: ["RD 625/2014", "Real Decreto 625/2014"], boe: "BOE-A-2014-7684" }') && texto.includes('boe: "BOE-A-2021-21007"') || [s, texto.slice(-900)];
    });
    await probar('una cita mal escrita avisa en la ficha, y el tema propuesto se pone con un botón, aquí y en «Temas de las preguntas»', async () => {
        await abrir(pg, 'supuesto_T8IT'); const q = async n => (await doc(pg)).datos.preguntas[n], tema = '[data-foco=tema]', propone = '.tema-propuesto button';
        await escribir(pg, 0, 'Según la Orden PJC7297/2026, ¿cuánto es?'); await pg.waitForSelector('.derecha .problemas >> text=¿Es «Orden PJC/297/2026»?'); if (await pg.isHidden(tema)) await pg.click('[data-foco=datos]');
        await pg.selectOption(tema, ''); await pg.waitForSelector(propone); const t = await pg.textContent('.tema-propuesto'); if (!/Poner .+ · Incapacidad temporal y permanente/.test(t) || !/\(.+ese tema/.test(t)) return t; await pg.click(propone); if ((await q(0)).tema !== 'S8' || await pg.inputValue(tema) !== 'S8' || await pg.isVisible(propone)) return 'no lo pone';
        await pg.selectOption(tema, ''); await pg.waitForSelector(propone); await a.menu(pg, 'Temas de las preguntas'); await pg.click('.temas .filtros >> text=/^Sin tema/'); await pg.click('.temas .fila-lista .propuesto'); await pg.waitForSelector('.temas .vacio >> text=ya tienen tema todas'); await ventana(pg, 'Cerrar'); return (await q(0)).tema === 'S8';
    });
    ver('sin errores de JavaScript', !pg.errores.filter(e => !/status of (4|50)|serviceWorker|from origin 'null'/.test(e)).length, pg.errores); await m.ctx.close();
};
