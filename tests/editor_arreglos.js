/* PRUEBAS DEL EDITOR DE LA WEB: corregir sin miedo (grupo «arreglos» de tests/run.js)
   Papelera, versiones de una pregunta, hacerlo como un alumno y arreglo rápido desde la web. */
'use strict';
const { montar, pagina, entrar, ayudas, datosDe } = require('./editor_web.js');

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('arreglos', registrar), { ver, probar, doc, abrir, menu, ventana, escribir } = a, S1 = 'supuestos/supuesto_1.html', S2 = 'supuestos/supuesto_2.html';
    const m = await montar(navegador, BASE, { contexto: { viewport: { width: 1366, height: 800 } } }), pg = a.pg = await pagina(m.ctx, BASE), gh = m.gh, principal = gh.o.principal; await entrar(pg);
    const q = async n => (await doc(pg)).datos.preguntas[n], total = async () => (await doc(pg)).datos.preguntas.length, opcion = async t => { await pg.click('.derecha .cab-ficha >> text=Opciones'); await pg.click('.menu >> text=' + t); }, cerrar = () => pg.click('dialog[open]:last-of-type [aria-label=Cerrar]');
    const enPregunta = n => pg.waitForFunction(k => (document.querySelector('.titulo-ficha') || document.body).textContent.startsWith('Pregunta ' + k + ' '), n);

    await probar('versiones de una pregunta: solo cuando cambió, y se recupera ella sola', async () => {
        const html = gh.leer(principal, S1).toString(), p = datosDe(html).preguntas[1], cambia = (v, n, x) => v.replace(JSON.stringify(n).slice(1, -1), JSON.stringify(x).slice(1, -1));
        const v2 = cambia(html, p.q, 'Ahora se pregunta otra cosa: ' + p.q); gh.cambiar(principal, { [S1]: v2 }, 'Otra redacción'); gh.cambiar(principal, { [S1]: v2.replace('"minutos": ', '"minutos": 1') }, 'Solo los minutos');
        await pg.click('.b-menu'); await pg.click('.menu >> text=Traer lo último'); await pg.waitForFunction(() => /^Traído/.test(document.getElementById('estado').textContent)); await abrir(pg, 'supuesto_1'); await pg.click('.fila-lista[data-n="1"]'); await enPregunta(2); await opcion('Versiones de esta pregunta');
        await pg.waitForSelector('.versiones .menudo >> text=No hay más antiguas'); const filas = await pg.$$eval('.versiones .fila-lista', l => l.map(x => x.textContent)); if (filas.length !== 2 || !/Otra redacción/.test(filas[0]) || !/Inicio/.test(filas[1])) return filas;
        await pg.click('.versiones .fila-lista >> nth=1'); if (!/Ahora se pregunta otra cosa/.test(await pg.textContent('.version .con-cambios del'))) return 'no enseña lo que cambia'; await ventana(pg, 'Recuperar esta'); await pg.waitForFunction(() => !document.querySelector('dialog[open]'));
        return (await q(1)).q === p.q && (await doc(pg)).datos.config.minutos > 100;
    });
    await probar('papelera: una pregunta borrada vuelve a su sitio, aunque se haya cerrado el supuesto', async () => {
        const n = await total(), era = (await q(2)).q; await pg.click('.fila-lista[data-n="2"]'); await enPregunta(3); await opcion('Borrar'); await ventana(pg, 'Borrar'); await pg.waitForFunction(() => /borrada/.test(document.getElementById('estado').textContent)); if (await total() !== n - 1) return 'no se borra';
        await pg.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 12000 }); await pg.click('.cab-volver'); await pg.click('.util >> text=Papelera'); await pg.click('.papelera >> text=Recuperar'); await enPregunta(3); if (await total() !== n || (await q(2)).q !== era) return 'no vuelve igual';
        await menu(pg, 'Papelera'); await pg.waitForSelector('.papelera .vacio'); await cerrar();
    });
    await probar('papelera: una pregunta de otro supuesto se trae al abierto', async () => {
        const era = (await q(4)).q; await pg.click('.fila-lista[data-n="4"]'); await enPregunta(5); await opcion('Borrar'); await ventana(pg, 'Borrar'); await pg.waitForFunction(() => /borrada/.test(document.getElementById('estado').textContent)); await pg.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 12000 });
        await abrir(pg, 'supuesto_2'); const n = await total(); await menu(pg, 'Papelera'); await pg.click('.papelera >> text=Traer a este'); await pg.waitForFunction(() => /^Recuperada/.test(document.getElementById('estado').textContent)); return await total() === n + 1 && (await doc(pg)).datos.preguntas.some(x => x.q === era) && (await doc(pg)).ruta === S2;
    });
    await probar('papelera: un supuesto entero vuelve con su nombre', async () => {
        const n = await total(); await menu(pg, 'Borrar este supuesto'); await ventana(pg, 'Borrar'); await pg.waitForSelector('.inicio .tarjeta'); if (await pg.$('.inicio [data-ruta="' + S2 + '"]')) return 'sigue en la lista'; await pg.click('.util >> text=Papelera'); await pg.click('.papelera .fila-lista:has-text("Supuesto entero") >> text=Recuperar'); await pg.waitForSelector('.derecha');
        if (await total() !== n) return 'faltan preguntas'; await pg.click('.cabecera .guardar'); await pg.waitForSelector('dialog input.codigo'); const nombre = await pg.inputValue('dialog input.codigo'); await ventana(pg, 'Cancelar'); return nombre === 'supuesto_2' || nombre;
    });
    await probar('hacerlo como un alumno: barajado, y los fallos apuntados quedan en su pregunta', async () => {
        await pg.click('.cab-volver'); await ventana(pg, 'No guardar').catch(() => {}); await pg.waitForSelector('.inicio .tarjeta'); await abrir(pg, 'supuesto_1'); await menu(pg, 'Hacerlo como un alumno'); const f = pg.frameLocator('.vista iframe'); await f.locator('#nav-header').waitFor(); await pg.waitForTimeout(600);
        const marco = pg.frames().find(x => x.parentFrame() && /vista\.html/.test(x.url()) && x !== pg.mainFrame()), suya = await (await pg.locator('.vista iframe').elementHandle()).contentFrame().then(x => x.evaluate(() => { jump(5); return questions[current].__ord; })); if (!marco) return 'sin marco';
        await pg.click('text=Apuntar un fallo'); await pg.waitForSelector('dialog textarea'); const n = await pg.$eval('dialog[open]:last-of-type select', s => +s.value); await pg.fill('dialog textarea', 'La B también vale'); await ventana(pg, 'Apuntar'); await pg.waitForSelector('.vista-barra >> text=Un fallo apuntado'); await cerrar(); await enPregunta(suya + 1);
        await pg.waitForFunction(() => document.querySelectorAll('.izquierda .fila-lista').length === 1); return n === suya && /La B también vale/.test(await pg.textContent('.problemas.nota')) || [n, suya];
    });
    await probar('arreglo rápido: solo la pregunta; se corrige, se publica y se pasa al editor entero', async () => {
        await pg.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 12000 }); await pg.goto('about:blank'); await pg.goto(BASE + 'editor/?rapido#supuesto_3:2'); await pg.waitForSelector('.derecha .escribir', { timeout: 60000 }); await enPregunta(2);
        for (const s of ['.lado', '.asi', '.b-menu', '.cab-volver']) if (await pg.isVisible(s)) return 'se ve ' + s; await escribir(pg, 0, 'Corregida deprisa'); await pg.click('.publicar'); await pg.waitForSelector('.archivo input:checked'); await ventana(pg, 'Publicar en la web'); await pg.waitForSelector('dialog >> text=Los cambios están en camino', { timeout: 20000 });
        if (datosDe(gh.leer(principal, 'supuestos/supuesto_3.html').toString()).preguntas[1].q !== 'Corregida deprisa') return 'no se publica'; await cerrar(); await pg.click('text=Editor entero'); return await pg.isVisible('.lado') && await pg.isVisible('.b-menu') && !/rapido/.test(pg.url()) || pg.url();
    });
    ver('sin errores de JavaScript', !pg.errores.filter(e => !/status of (4|501)|serviceWorker|from origin 'null'/.test(e)).length, pg.errores); await m.ctx.close();
};
