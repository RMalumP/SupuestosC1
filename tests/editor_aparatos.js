/* PRUEBAS DEL EDITOR DE LA WEB: seguir en otro aparato lo que está sin publicar (grupo «aparatos» de tests/run.js)
   Dos navegadores con la misma cuenta y el mismo servidor: el ordenador y un móvil. */
'use strict';
const { montar, pagina, entrar, ayudas } = require('./editor_web.js');
const MOVIL = { viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', isMobile: true, hasTouch: true };

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('aparatos', registrar), { ver, probar, doc, abrir, ventana } = a, uno = await montar(navegador, BASE, { contexto: { viewport: { width: 1440, height: 900 } } }), { gh, env } = uno, principal = gh.o.principal, S = n => 'supuestos/' + n + '.html';
    const dos = await montar(navegador, BASE, { gh, env, contexto: MOVIL }), pc = a.pg = await pagina(uno.ctx, BASE), movil = await pagina(dos.ctx, BASE);
    const claves = letra => [...env.ALMACEN.m.keys()].filter(k => k.startsWith(letra + ':')), locales = pg => pg.evaluate(async () => [...(await import('/editor/js/proyecto.js')).p.locales.keys()].sort()), pregunta = async (pg, n = 0) => (await doc(pg)).datos.preguntas[n].q;
    /* Como waitForFunction, que no espera a las funciones «async» */
    const hasta = async (pg, fn, x, tope = 12000) => { const t = Date.now(); while (!await pg.evaluate(fn, x)) { if (Date.now() - t > tope) throw new Error('no llega a pasar: ' + String(fn).slice(0, 200)); await pg.waitForTimeout(60); } };
    const guardada = (pg, t = '') => hasta(pg, async x => { const { doc } = await import('/editor/js/documento.js'); return !doc.sucio && JSON.stringify(doc.datos.preguntas).includes(x); }, t);
    const anadir = async (pg, t) => { await pg.locator('.derecha .escribir').first().click(); await pg.keyboard.press('Control+End'); await pg.keyboard.type(t); await guardada(pg, t); };
    /* Irse a otra pestaña, y volver un rato después */
    const irse = async pg => { await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await hasta(pg, async () => { const p = await import('/editor/js/proyecto.js'), k = Object.keys(localStorage).find(x => x.startsWith('editor:dejado:')); const f = k ? JSON.parse(localStorage.getItem(k)).firma : ''; return f === p.aMedias().map(x => x.ruta + '=' + x.sha).sort().join('\n'); }); };
    let rato = 0; const volver = pg => pg.evaluate(mas => { delete document.hidden; const antes = Date.now; Date.now = () => antes() + mas; dispatchEvent(new Event('focus')); Date.now = antes; }, rato += 120000);
    const aviso = pg => pg.locator('.aviso-aparato'), aCasa = async pg => { await pg.click('.cab-volver'); await pg.waitForSelector('.inicio .tarjeta'); };

    await entrar(pc);
    await probar('al irse, lo guardado sin publicar se deja en el servidor; al descartarlo, se quita', async () => {
        if (claves('m').length) return 'deja algo sin que haya nada'; await abrir(pc, 'supuesto_3'); await anadir(pc, ' UNO'); await irse(pc); const m = JSON.parse(env.ALMACEN.m.get(claves('m')[0]));
        if (claves('m').length !== 1 || claves('w').length !== 1 || !m.archivos[S('supuesto_3')] || !/^el ordenador/.test(m.nombre)) return [claves('m'), claves('w'), m];
        await volver(pc); await aCasa(pc); await pc.evaluate(async r => (await import('/editor/js/proyecto.js')).descartarSupuesto(r), S('supuesto_3')); await irse(pc); return !claves('m').length && !claves('w').length || [claves('m'), claves('w')];
    });
    await probar('en el móvil se ofrece seguir, y al traerlo está todo, sin publicar', async () => {
        await volver(pc); await abrir(pc, 'supuesto_3'); await anadir(pc, ' DESDE EL PC'); await aCasa(pc); await irse(pc); a.pg = movil; await entrar(movil); await aviso(movil).waitFor(); const t = await aviso(movil).textContent(); if (!/Sin publicar en el ordenador.*, de ahora mismo: «Supuesto 3/.test(t)) return t;
        await aviso(movil).locator('text=Seguir aquí').click(); await movil.waitForFunction(() => /^Traído del ordenador/.test(document.getElementById('estado').textContent)); if (await aviso(movil).count()) return 'el aviso sigue'; if ((await locales(movil)).join() !== S('supuesto_3')) return await locales(movil);
        await abrir(movil, 'supuesto_3'); return / DESDE EL PC$/.test(await pregunta(movil)) || await pregunta(movil);
    });
    await probar('en el ordenador se suelta solo al volver, y se dice dónde se ha seguido', async () => {
        await anadir(movil, ' Y DEL MOVIL'); await irse(movil); a.pg = pc; await volver(pc); await pc.waitForSelector('#noticia >> text=lo has seguido en el móvil Android'); if ((await locales(pc)).length) return ['no lo suelta', await locales(pc)]; await aviso(pc).waitFor();
        return /Sin publicar en el móvil Android/.test(await aviso(pc).textContent()) && !claves('l').length || [await aviso(pc).textContent(), claves('l')];
    });
    await probar('al abrir uno que está a medias en otro, se pregunta antes de tocarlo', async () => {
        await pc.click('.inicio [data-ruta="' + S('supuesto_3') + '"]'); await pc.waitForSelector('dialog >> text=A medias en otro aparato'); await ventana(pc, 'Seguir con ellos'); await pc.waitForSelector('.derecha'); return / DESDE EL PC Y DEL MOVIL$/.test(await pregunta(pc)) || await pregunta(pc);
    });
    await probar('lo que está abierto en el otro se cierra y lo dice; lo que se ha tocado después, no', async () => {
        a.pg = movil; await volver(movil); await movil.waitForSelector('#noticia >> text=/«Supuesto 3.*» lo has seguido en el ordenador/'); await movil.waitForSelector('.inicio .tarjeta'); if ((await locales(movil)).length) return 'no lo suelta';
        await irse(pc); await volver(movil); await aviso(movil).waitFor(); await aviso(movil).locator('text=Ahora no').click(); return !await aviso(movil).count();
    });
    await probar('cambiado en los dos: se pregunta con cuál, y el otro va a la papelera', async () => {
        await movil.click('.inicio [data-ruta="' + S('supuesto_3') + '"]'); await ventana(movil, 'Abrir lo publicado'); await movil.waitForSelector('.derecha'); await anadir(movil, ' A LA VEZ'); await aCasa(movil); await volver(pc); await anadir(pc, ' MAS'); await irse(pc); await volver(movil); await aviso(movil).waitFor();
        await aviso(movil).locator('text=Seguir aquí').click(); await movil.waitForSelector('dialog >> text=Cambiado en los dos aparatos'); await ventana(movil, 'Con lo de allí'); await movil.waitForFunction(() => /^Traído/.test(document.getElementById('estado').textContent)); await abrir(movil, 'supuesto_3'); if (!/ MAS$/.test(await pregunta(movil))) return await pregunta(movil);
        await aCasa(movil); await movil.click('.util >> text=Más'); await movil.click('.menu >> text=Papelera'); await movil.waitForSelector('.papelera >> text=/Supuesto 3/i'); await ventana(movil, 'Cerrar');
    });
    const ocultar = async (pg, n) => { await pg.click('[data-mas="' + S(n) + '"]'); await pg.click('.menu >> text=Ocultar en la web'); await pg.waitForSelector('[data-mas="' + S(n) + '"]'); await hasta(pg, async r => (await import('/editor/js/proyecto.js')).p.locales.has(r), MENU); }, MENU = 'datos/supuestos-datos.js';
    const ocultos = t => { const w = {}; new Function('window', 'self', t.replace(/^\uFEFF/, ''))(w, w); const l = []; JSON.stringify(w, (k, v) => { if (v && v.oculto) l.push(v.archivo || v.id || v.href || v.titulo); return v; }); return l.join(' '); };
    await probar('el menú cambiado en los dos se junta', async () => {
        await aCasa(pc); await ocultar(pc, 'supuesto_1'); await ocultar(movil, 'supuesto_2'); await irse(pc); await volver(movil); await aviso(movil).waitFor(); if (!/cambios en el menú/.test(await aviso(movil).textContent())) return await aviso(movil).textContent();
        await aviso(movil).locator('text=Seguir aquí').click(); await movil.waitForFunction(() => /^Traído/.test(document.getElementById('estado').textContent)); const t = await movil.evaluate(async r => new TextDecoder().decode((await import('/editor/js/proyecto.js')).p.locales.get(r).bytes), MENU); return /supuesto_1\b/.test(ocultos(t)) && /supuesto_2\b/.test(ocultos(t)) || ocultos(t);
    });
    await probar('publicado en uno, no queda pendiente en ninguno', async () => {
        await movil.click('.publicar'); await hasta(movil, async () => !(await import('/editor/js/proyecto.js')).aMedias().length, null, 20000); await irse(movil); a.pg = pc; await volver(pc); await hasta(pc, async () => !(await import('/editor/js/proyecto.js')).p.locales.size); const t = gh.leer(principal, S('supuesto_3')).toString();
        return / MAS"/.test(t) && /supuesto_1\b/.test(ocultos(gh.leer(principal, MENU).toString())) && !await aviso(pc).count() && !['m', 'w'].flatMap(claves).length || [ocultos(gh.leer(principal, MENU).toString()), await aviso(pc).count(), ['m', 'w', 'l'].flatMap(claves)];
    });
    ver('sin errores de JavaScript en todo el recorrido', ![pc, movil].flatMap(p => p.errores).filter(e => !/status of (4|501)|serviceWorker|from origin 'null'/.test(e)).length, [pc.errores, movil.errores]);
    await uno.ctx.close(); await dos.ctx.close();
};
