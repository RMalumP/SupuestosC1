/* PRUEBAS DEL EDITOR DE LA WEB: escribir y repasar más deprisa (grupo «repaso» de tests/run.js)
   Repaso de estilo, reparto de las correctas, leer entero e imprimir, etiquetas propias, fechas dibujadas, solo la ficha y tamaño de letra. */
'use strict';
const { montar, proyectoCon, pagina, entrar, ayudas } = require('./editor_web.js');

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('repaso', registrar), { ver, probar, doc, abrir, pestana, menu, ventana, escribir } = a;
    const m = await montar(navegador, BASE, { gh: proyectoCon({}, true), contexto: { viewport: { width: 1366, height: 800 } } });
    /* aquí se parte de que ninguna pregunta tiene tema, para probar a ponerlos */
    const G = m.gh, P = G.o.principal; G.cambiar(P, Object.fromEntries(Object.keys(G.archivos(P)).filter(r => /^supuestos\/[^/]+\.html$/.test(r)).map(r => [r, G.leer(P, r).toString().replace(/,\s*"tema": "\w+"/g, '')])));
    const pg = a.pg = await pagina(m.ctx, BASE); await entrar(pg); await abrir(pg, 'supuesto_1');
    const preguntas = async () => (await doc(pg)).datos.preguntas, cerrar = () => pg.click('dialog[open]:last-of-type [aria-label=Cerrar]');

    await probar('repaso de estilo: enseña el antes y el después, y corrige solo lo marcado', async () => {
        await escribir(pg, 0, 'La empresa "Uno"  paga segun la ley.'); await menu(pg, 'Repaso de estilo'); await pg.waitForSelector('.estilo ins'); const mia = r => pg.locator('.estilo section:has-text("' + r + '") .fila-lista:has-text("P1 · pregunta")');
        await mia('Comillas').locator('input').uncheck(); await pg.click('dialog .v-pie .principal'); await pg.waitForFunction(() => /Nada marcado/.test(document.querySelector('dialog .v-pie .principal').textContent)); const q = (await preguntas())[0].q; if (await mia('Comillas').count() !== 1) return 'no queda lo desmarcado'; await cerrar();
        return q === 'La empresa "Uno" paga según la ley.' || q;
    });
    await probar('títulos en mayúsculas: se enseña cómo quedan y solo cambian si se marcan', async () => {
        const T = 'EL DESPIDO DE MIGUEL Y LA LGSS', titulo = async () => (await doc(pg)).datos.config.titulo, era = await titulo(); await a.titulo(pg, T); await menu(pg, 'Repaso de estilo'); const mia = pg.locator('.estilo section:has-text("Títulos todo en mayúsculas") .fila-lista:has-text("Título del supuesto")'), t = await mia.textContent(); if (!t.includes(T) || !t.includes('El despido de Miguel y la LGSS')) return t;
        if (await mia.locator('input').isChecked()) return 'viene marcado'; await mia.locator('input').check(); await pg.click('dialog .v-pie .principal'); await pg.waitForFunction(() => /Nada marcado/.test(document.querySelector('dialog .v-pie .principal').textContent)); await cerrar(); const q = await titulo(); await a.titulo(pg, era); await pestana(pg, 'preguntas'); return q === 'El despido de Miguel y la LGSS' || q;
    });
    await probar('repartir las correctas no cambia ninguna, y se deshace', async () => {
        const buenas = l => l.map(q => q.a[q.c]).join('|'), antes = await preguntas(), n = l => Math.max(...[0, 1, 2, 3].map(k => l.filter(q => q.c === k).length)); await menu(pg, 'Estadísticas'); await pg.click('text=Repartirlas mejor'); await pg.waitForFunction(() => /Cambiadas? /.test(document.getElementById('estado').textContent)); const l = await preguntas(); await pg.waitForSelector('dialog[open] .grafico'); await cerrar();
        if (buenas(l) !== buenas(antes) || n(l) >= n(antes)) return [n(antes), n(l)]; await pg.click('.cabecera [aria-label=Deshacer]'); await pg.waitForTimeout(400); return n(await preguntas()) === n(antes);
    });
    await probar('leer entero: con soluciones, al final o sin ellas, y lleva a la pregunta', async () => {
        await menu(pg, 'Leer entero'); const c = s => pg.locator('.documento ' + s).count(), total = (await preguntas()).length; await pg.click('.hoja-leer >> text=Con soluciones'); if (await c('.d-pregunta') !== total || await c('.d-respuestas li.buena') < total) return 'faltan preguntas o soluciones';
        await pg.click('.hoja-leer >> text=Sin soluciones'); if (await c('.buena') || await c('.d-motivo') || await c('.d-soluciones')) return 'se ven las soluciones'; await pg.click('.hoja-leer >> text=Soluciones al final'); if (await c('.d-soluciones li') < total || await c('.buena')) return 'no van al final';
        await pg.click('[aria-label="Ir a la pregunta 3"]'); await pg.waitForFunction(() => /^Pregunta 3 /.test((document.querySelector('.titulo-ficha') || document.body).textContent)); return !await pg.$('dialog[open]');
    });
    await probar('lo impreso es la hoja entera, sin el editor', async () => {
        await menu(pg, 'Leer entero'); await pg.evaluate(() => dispatchEvent(new Event('beforeprint'))); await pg.emulateMedia({ media: 'print' }); const r = await pg.evaluate(() => [...document.body.children].filter(x => x.getClientRects().length).map(x => x.className)), alto = await pg.evaluate(() => document.querySelector('.impresion').offsetHeight);
        await pg.emulateMedia({ media: null }); await pg.evaluate(() => dispatchEvent(new Event('afterprint'))); const queda = await pg.$('.impresion'); await cerrar(); return r.join() === 'impresion' && alto > 3000 && !queda || [r, alto];
    });
    await probar('etiquetas propias: no van en el supuesto, y se filtra por ellas aquí y en «Pendiente»', async () => {
        await pg.click('.derecha .cab-ficha >> text=Opciones'); await pg.click('.menu >> text=Etiquetas propias'); await pg.fill('dialog[open] input', 'Difícil, ver con Ana'); await ventana(pg, 'Guardar'); await pg.waitForSelector('.mias >> text=#ver-con-ana'); if (JSON.stringify((await doc(pg)).datos).includes('ver-con-ana')) return 'va en el supuesto';
        await pg.click('.derecha .cab-ficha >> text=Opciones'); await pg.click('.menu >> text=Poner nota'); await pg.fill('dialog[open] input', 'Mirarla'); await ventana(pg, 'Guardar nota'); await pg.waitForSelector('.problemas.nota >> text=/^✎ Mirarla$/'); if (await pg.locator('.mias .chip').count() !== 2) return 'la nota se lleva las etiquetas';
        await pg.selectOption('.filtro select', '#difícil'); await pg.waitForFunction(() => document.querySelectorAll('.izquierda .fila-lista').length === 1); await pg.selectOption('.filtro select', 'Todas'); await pg.click('.cab-volver'); await pg.click('.util >> text=Pendiente'); await pg.click('.filtro-chip >> text=#difícil'); await pg.click('.p-fila >> text=Pregunta 3'); await pg.waitForSelector('.mias');
    });
    await probar('las fechas del caso, dibujadas, y a la línea de tiempo', async () => {
        await pestana(pg, 'enunciados'); await pg.click('.izquierda .fila-lista >> nth=6'); await pg.click('.fechas summary'); const t = await pg.textContent('.eje'); if (!/1 de julio de 2026/.test(t) || !/28 de septiembre de 2026/.test(t) || !/\d+ días/.test(t)) return t; await pg.click('text=Pasar las de los hechos'); await pg.waitForSelector('.hito input'); return (await pg.inputValue('.hito input >> nth=0')) === '01/07/2026';
    });
    await probar('temas: en la ficha, a varias a la vez en todos los supuestos, y el interruptor de la web', async () => {
        await pestana(pg, 'preguntas'); await pg.click('.izquierda .fila-lista >> nth=0'); if (await pg.isHidden('[data-foco=tema]')) await pg.click('[data-foco=datos]'); await pg.selectOption('[data-foco=tema]', 'S7'); if ((await preguntas())[0].tema !== 'S7') return 'la ficha no lo pone';
        await menu(pg, 'Temas de las preguntas'); await pg.waitForSelector('.temas .fila-lista'); const cuenta = () => pg.textContent('.temas-cuenta'), n = async () => +/^\d+/.exec(await cuenta())[0], total = (await preguntas()).length, filas = () => pg.locator('.temas .fila-lista').count(), antes = [await n(), await filas()];
        await pg.click('.temas .filtros >> text=/^Sin tema/'); await pg.click('.temas .filtros >> text=/^Marcar estas/'); await pg.selectOption('.temas-poner select', 'S4'); await pg.click('.temas-poner .principal'); await pg.waitForFunction(k => document.querySelector('.temas-cuenta').textContent.startsWith(k + ' de'), total);
        const suyas = (await preguntas()).map(q => q.tema).join(); await pg.selectOption('.temas select[aria-label="De qué supuesto"]', 'supuestos/supuesto_2.html'); await pg.click('.temas .filtros >> text=Todas'); await pg.click('.temas .fila-lista >> nth=1'); await pg.click('.temas-poner .principal'); await pg.waitForFunction(k => document.querySelector('.temas-cuenta').textContent.startsWith(k + ' de'), total + 1);
        await pg.click('.temas-web >> text=Enseñarlos a todos'); await ventana(pg, 'Enseñarlos igual'); await pg.waitForSelector('.temas-web >> text=Dejar de enseñarlos'); await pg.selectOption('.temas-web select', 'todas'); await pg.waitForFunction(() => /Simulacro a medida cambiado/.test(document.body.textContent)); await cerrar(); const guardado = await pg.evaluate(async () => { const { p } = await import('/editor/js/proyecto.js'); return ['datos/temas-datos.js', 'supuestos/supuesto_2.html'].map(r => p.locales.has(r) ? new TextDecoder().decode(p.locales.get(r).bytes) : ''); });
        return (antes[0] === 1 && antes[1] === total && suyas === ['S7'].concat(Array(total - 1).fill('S4')).join() && /"activo": true,\s*"simulacro": "todas"/.test(guardado[0]) && (guardado[1].match(/"tema": "S4"/g) || []).length === 1) || JSON.stringify([antes, suyas, guardado[0].slice(300, 420), guardado[1].length]);
    });
    await probar('se aprueba sin leer: sale en «Estadísticas» y en «Pendiente», sin contar como tarea', async () => {
        await menu(pg, 'Estadísticas'); const e = await pg.textContent('.faltas'); await cerrar(); await menu(pg, 'Pendiente en todos'); const chip = pg.locator('.filtro-chip >> text=/aprueban sin leer/'); await chip.waitFor(); const antes = await pg.locator('.p-sinLeer').count(), todo = await pg.textContent('.filtro-chip >> text=/^Todo/'); await chip.click(); const t = await pg.textContent('.p-fila:has(.p-sinLeer)'), avisos = await pg.locator('.p-sinLeer').count(); await cerrar();
        return (/Marcando siempre la más larga se saca un \d+ %/.test(e) && /más larga se saca un \d+ %: es la correcta en \d+ de \d+/.test(t) && avisos > 5 && antes === 0 && todo === 'Todo (1)') || JSON.stringify([e, t, todo, antes, avisos]);
    });
    await probar('solo la ficha: sin lista ni vista, y se vuelve', async () => { await pg.keyboard.press('Alt+KeyC'); if (await pg.isVisible('.lado') || await pg.isVisible('.asi')) return 'se ve lo demás'; await pg.click('text=Salir de «Solo la ficha»'); return await pg.isVisible('.lado') && await pg.isVisible('.asi'); });
    await probar('la letra más grande se queda al volver', async () => { await menu(pg, 'Letra y espacio'); await pg.click('dialog >> text=Muy grande'); await cerrar(); await pg.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 12000 }); await pg.reload(); await pg.waitForSelector('.derecha', { timeout: 60000 }); const t = await pg.evaluate(() => [document.documentElement.style.fontSize, document.documentElement.scrollWidth <= innerWidth]); return t.join() === '130%,true' || t; });
    ver('sin errores de JavaScript', !pg.errores.filter(e => !/status of (4|501)|serviceWorker|from origin 'null'/.test(e)).length, pg.errores); await m.ctx.close();
};
