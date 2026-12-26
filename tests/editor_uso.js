/* PRUEBAS DEL EDITOR DE LA WEB: que se use sin explicaciones (grupo «uso» de tests/run.js)
   En el móvil, arreglar una errata y publicarla en cinco toques, volver atrás, y botones que se aciertan con el dedo;
   en el ordenador, los avisos llevan a su sitio, el menú por grupos y el formato junto a lo seleccionado. */
'use strict';
const { montar, proyectoCon, pagina, entrar, ayudas, datosDe } = require('./editor_web.js');

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('uso', registrar), { ver, probar, doc, abrir, pestana, menu, ventana } = a;
    const enPregunta = (pg, n) => pg.waitForFunction(k => (document.querySelector('.titulo-ficha') || document.body).textContent.startsWith('Pregunta ' + k + ' '), n), S1 = 'supuestos/supuesto_1.html';
    const mas = async (pg, ruta) => { const b = pg.locator('[data-mas="' + ruta + '"]').first(); await b.scrollIntoViewIfNeeded(); await pg.waitForTimeout(250); await b.click(); await pg.waitForSelector('.menu'); };      // el menú se cierra si la página se mueve
    const limpios = pg => !pg.errores.filter(e => !/status of (4|501)|serviceWorker|from origin 'null'/.test(e)).length;

    /* ── móvil ── */
    const m = await montar(navegador, BASE, { contexto: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }), p = a.pg = await pagina(m.ctx, BASE), principal = m.gh.o.principal, S = r => datosDe(m.gh.leer(principal, r).toString());
    const antes = m.gh.leer(principal, S1).toString();
    await entrar(p);
    await probar('móvil: el título y los botones en una fila, y enseguida el buscador', async () => {
        const c = s => p.locator(s).first().boundingBox(), t = await c('.inicio-cab h1'), b = await c('.inicio-cab .principal'), m_ = await c('[aria-label="Otras formas de empezar"]'), q = await c('.inicio .buscador'), u = await c('.utiles .util'); if (Math.abs(t.y + t.height / 2 - b.y - b.height / 2) > 12 || Math.abs(b.y - m_.y) > 2 || m_.x + m_.width > 391 || q.y > 140 || q.y > u.y) return [t, b, m_, q, u];
        const b3 = await c('.mas-de'); if (b3.width < 40 || b3.height < 40) return ['«⋯» es pequeño', b3]; await p.locator('.mas-de').first().click(); await p.waitForSelector('.menu >> text=/en la web$/'); await p.keyboard.press('Escape'); await p.click('[aria-label="Otras formas de empezar"]'); await p.waitForSelector('.menu >> text=Simulacro…'); await p.keyboard.press('Escape'); return !await p.$('.menu');
    });
    await probar('móvil: una errata, publicada en cinco toques', async () => {
        if (!await p.isDisabled('.publicar')) return 'se puede publicar sin haber cambiado nada'; let n = 0; const toca = async s => { await p.click(s); n++; };
        await toca('[data-ruta="' + S1 + '"]'); await p.waitForSelector('.derecha'); if (!/Preguntas/.test(await p.textContent('.barra-movil .abrir-lado')) || !/1 de \d+/.test(await p.textContent('.barra-movil .abrir-lado small'))) return 'el botón de abajo no dice dónde está';
        await toca('.barra-movil .abrir-lado'); await toca('.fila-lista[data-n="4"]'); await enPregunta(p, 5); await toca('.derecha .escribir >> nth=0'); await p.keyboard.type('ERRATA '); await p.waitForFunction(() => /\(1\)/.test(document.querySelector('.publicar').textContent), null, { timeout: 15000 });
        await toca('.publicar'); await p.waitForSelector('#noticia >> text=Se ve en la web'); if (await p.$('dialog[open]')) return 'sale una ventana';
        return n === 5 && S(S1).preguntas[4].q.includes('ERRATA') || n;
    });
    await probar('volver atrás: la web queda como estaba y el cambio no se pierde', async () => {
        await p.click('#noticia >> text=Volver atrás'); await p.waitForFunction(() => document.getElementById('noticia').hidden && /sin publicar/.test(document.getElementById('estado').textContent));
        return m.gh.leer(principal, S1).toString() === antes && (await doc(p)).datos.preguntas[4].q.includes('ERRATA') && /\(1\)/.test(await p.textContent('.publicar')) || await p.textContent('.publicar');
    });
    await probar('móvil: los botones se aciertan con el dedo y los mensajes no tapan la cabecera', async () => {
        const mal = await p.evaluate(() => [...document.querySelectorAll('.cabecera button, .barra-movil button, .derecha .cab-ficha button')].filter(b => b.offsetParent).map(b => [b.textContent, b.getBoundingClientRect()]).filter(x => x[1].width < 41 || x[1].height < 41).map(x => x[0] + ' ' + Math.round(x[1].width) + '×' + Math.round(x[1].height))), e = await p.locator('#estado').boundingBox();
        return !mal.length && e.y > 600 || [mal, e];
    });
    await probar('móvil: «Deshacer» está en la barra de abajo', async () => { await p.click('.barra-movil [aria-label=Deshacer]'); await p.waitForFunction(() => !document.querySelector('.derecha .escribir').textContent.includes('ERRATA')); });
    await probar('móvil: la barra de formato sale abajo y no tapa la casilla en la que se escribe', async () => {
        await p.click('.derecha .escribir >> nth=0'); const b = await p.locator('.cab-ficha .barra').boundingBox(), c = await p.locator('.derecha .escribir >> nth=0').boundingBox(); return b && b.y > 780 && b.width > 380 && c.y + c.height < b.y || [b, c];
    });
    await probar('móvil: lo de toda la web, en la primera fila de la portada', async () => { await p.click('.cab-volver'); const y = async s => (await p.locator(s).first().boundingBox()).y; return await y('.utiles .util') < await y('.tarjeta'); });
    ver('móvil: sin errores de JavaScript', limpios(p), p.errores); await m.ctx.close();

    /* ── ordenador ── */
    const o = await montar(navegador, BASE, { contexto: { viewport: { width: 1366, height: 800 } } }), pg = a.pg = await pagina(o.ctx, BASE); await entrar(pg);
    await probar('la portada va en líneas: título, fecha y preguntas, cada grupo dice cuántos, y lo de cada uno está en «⋯»', async () => {
        const F = '.con-fijar:has([data-ruta="supuestos/supuesto_tema6.html"])', t = await pg.$$eval(F + ' .menudo', l => l.map(x => x.textContent)); if (t.join('|') !== '7 dic|15 preguntas') return t;
        const alto = await pg.$$eval('.con-fijar', l => Math.max(...l.map(x => x.getBoundingClientRect().height))), caben = await pg.$$eval('.con-fijar', l => l.filter(x => x.getBoundingClientRect().bottom <= innerHeight).length); if (alto > 48 || caben < 12) return [alto, caben];
        const g = await pg.$$eval('.supuestos h3', l => l.map(x => x.textContent)); if (!g.some(x => /\d+ supuestos · \d+ ocultos?$/.test(x))) return g; if (await pg.locator('.tarjeta .chip >> text=/ley cambiada|sin leer/').count()) { const c = await pg.textContent('.tarjeta .chip >> text=/sin leer/').catch(() => ''); if (c) return c; }
        await pg.focus(F + ' .tarjeta'); await pg.keyboard.press('Tab'); if (!await pg.evaluate(() => document.activeElement.matches('.mas-de'))) return 'no se llega con el teclado'; await pg.keyboard.press('Enter'); await pg.waitForSelector('.menu >> text=Ocultar en la web'); const n = await pg.$$eval('.menu button', l => l.map(x => x.textContent)); await pg.keyboard.press('Escape'); return n.join('|') === 'Ocultar en la web|Fijar arriba' && !await pg.$('.menu') || n;
    });
    await probar('lo de toda la web, en tres grupos, y queda a la vista al bajar', async () => {
        const g = await pg.$$eval('.utiles h2', l => l.map(x => x.textContent)); if (g.join() !== 'Cada día,La web,De vez en cuando') return g; await pg.mouse.move(400, 500); await pg.mouse.wheel(0, 700); await pg.waitForTimeout(300); const y = (await pg.locator('.utiles').boundingBox()).y; await pg.evaluate(() => scrollTo(0, 0)); await pg.locator('.tarjeta').first().scrollIntoViewIfNeeded(); return y >= 0 && y < 200 || y;
    });
    await probar('un solo buscador: por título en la lista, y dentro de todos con Intro', async () => {
        await pg.fill('.inicio .buscador', 'viudedad'); await pg.waitForSelector('.en-textos >> text=/^Ver «viudedad» dentro de los supuestos: \\d+ sitios en \\d+$/', { timeout: 15000 }); await pg.keyboard.press('Enter'); await pg.waitForSelector('dialog[open] input >> nth=0'); const v = await pg.$$eval('dialog[open] input', l => l.map(x => x.value)); await pg.click('dialog[open] [aria-label=Cerrar]');
        await pg.fill('.inicio .buscador', 'qwxz'); await pg.waitForSelector('.en-textos:disabled >> text=no sale «qwxz»', { timeout: 15000 }); await pg.fill('.inicio .buscador', ''); return v.includes('viudedad') && !await pg.isVisible('.en-textos') || v;
    });
    await abrir(pg, 'supuesto_1');
    await probar('todos los apartados empiezan a la misma altura, sin nada cortado', async () => {
        const l = []; for (const k of ['examen', 'enunciados', 'ajustes', 'preguntas']) { await pestana(pg, k); l.push(await pg.evaluate(() => { const t = document.querySelector('.titulo-ficha').getBoundingClientRect(), c = document.querySelector('.cabecera').getBoundingClientRect(); return Math.round((t.top + t.bottom) / 2 - c.bottom); })); } return Math.max(...l) - Math.min(...l) <= 2 && l[0] > 20 || l;
    });
    await probar('las partes de la pregunta, siempre a la vista: llevan a cada una', async () => {
        const dentro = () => pg.evaluate(() => { const c = document.querySelector('#cuerpo').getBoundingClientRect(), i = document.querySelector('.indice').getBoundingClientRect(), f = document.activeElement.closest('.caja').getBoundingClientRect(); return i.top >= c.top && f.top >= i.bottom && f.top < c.bottom; }), en = () => pg.evaluate(() => document.activeElement.closest('.caja').dataset.campo), l = [];
        for (const t of ['Consejo', 'Pregunta', 'Motivación', 'Respuestas']) { await pg.click('.indice >> text=' + t); await pg.waitForTimeout(200); l.push(await en(), await dentro()); } return l.join() === 'tip,true,q,true,law,true,a0,true' || l;
    });
    await probar('un aviso lleva a su pregunta', async () => {
        await pg.evaluate(async () => { const { doc, tocar } = await import('/editor/js/documento.js'); doc.datos.preguntas[8].law = 'Art. 5 de la Ley Inventada.'; tocar(); });      // el supuesto ya no trae ninguno
        await pg.click('.b-avisos'); const f = pg.locator('dialog .hallazgo:has-text("Ir a la pregunta")').last(), n = +/Ir a la pregunta (\d+)/.exec(await f.textContent())[1]; await f.click(); await enPregunta(pg, n); return !await pg.$('dialog[open]') && n > 1 || n;
    });
    await probar('lo del bloque y el enunciado, en una línea; se cambia con «Cambiar»', async () => {
        if (await pg.isVisible('.fichitas')) return 'salen sin pedirlos'; if (!/todos los hechos|hechos? /.test(await pg.textContent('.caso-datos'))) return await pg.textContent('.caso-datos');
        await pg.click('.caso-datos >> text=Cambiar'); await pg.waitForSelector('.fichitas select'); await pg.click('.izquierda [data-n="0"]'); await enPregunta(pg, 1); if (!await pg.isVisible('.fichitas')) return 'se cierra al pasar de pregunta'; await pg.click('.caso-datos >> text=Cerrar'); return !await pg.isVisible('.fichitas');
    });
    await probar('el menú, por grupos: lo de cada día a la vista y lo demás se abre ahí mismo', async () => {
        await pg.click('.b-menu'); const n = (await pg.$$('.menu button:visible')).length; if (await pg.isVisible('.menu >> text=Estadísticas…')) return 'está todo abierto'; await pg.click('.menu-grupo >> text=Herramientas'); await pg.waitForSelector('.menu >> text=Estadísticas…'); await pg.keyboard.press('Escape'); return !await pg.$('.menu') && n <= 14 || n;
    });
    await probar('el formato sale junto a lo seleccionado, y pone negrita', async () => {
        await pg.locator('.derecha .escribir').nth(1).dblclick(); await pg.waitForSelector('.burbuja:not([hidden])'); const b = await pg.locator('.burbuja').boundingBox(), s = await pg.evaluate(() => { const r = getSelection().getRangeAt(0).getBoundingClientRect(); return { x: r.x, y: r.y, b: r.bottom }; });
        if (Math.min(Math.abs(b.y + b.height - s.y), Math.abs(b.y - s.b)) > 24) return ['lejos', b, s]; await pg.locator('.burbuja button').first().click(); const l = (await doc(pg)).datos.preguntas[0].a[0]; await pg.keyboard.press('ArrowRight'); await pg.waitForFunction(() => { const x = document.querySelector('.burbuja'); return !x || x.hidden; }); return /<(b|strong)>|sg-/.test(l) || l;
    });
    await probar('arriba, el nombre con que sale en la portada; los mensajes van detrás, sin tapar ningún botón ni «‹ Supuestos»', async () => {
        const t = await pg.textContent('.cab-titulo'); if (!/^Supuesto 1 · Los otros Alcántara$/.test(t)) return t; const mal = [];
        for (const [ancho, texto] of [[1366, 'Guardado en este navegador.'], [1366, 'Un mensaje bastante largo, de los que no caben detrás del título, que explica lo que ha pasado con el supuesto y lo que se puede hacer ahora.'], [1920, 'Guardado en este navegador.'], [1000, 'Guardado en este navegador.']]) {
            await pg.setViewportSize({ width: ancho, height: 800 }); mal.push(...await pg.evaluate(async t => { const { estado } = await import('/editor/js/ui.js'); estado(t); const c = e => e.getBoundingClientRect(), m = c(document.getElementById('estado')), pisa = e => { const b = c(e); return b.width && b.left < m.right - 1 && b.right > m.left + 1 && b.top < m.bottom && b.bottom > m.top; }; return [...document.querySelectorAll('.cabecera button')].filter(pisa).concat(t.length < 60 && innerWidth > 1100 ? [...document.querySelectorAll('.cab-titulo')].filter(pisa) : []).map(e => innerWidth + ': ' + e.textContent); }, texto));
        }
        await pg.setViewportSize({ width: 1366, height: 800 }); return !mal.length || mal;
    });
    await probar('lo publicado y la lista que se mira, en la misma fila; «Cerrar» nunca es el botón principal', async () => {
        const [c, n] = await pg.evaluate(async () => { const { noticia, boton } = await import('/editor/js/ui.js'), cadena = await import('/editor/js/cadena.js'), { doc } = await import('/editor/js/documento.js'), l = ['uno', 'dos'].map(texto => ({ ruta: doc.ruta, sitio: {}, texto })); await cadena.empezar(l, 0, () => {}); noticia('Publicado: «Los otros Alcántara». Se ve en la web en uno o dos minutos.', [boton('Volver atrás', () => {})]); const r = ['#cadena', '#noticia'].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.top, b.left, b.right, b.height]; }); cadena.cerrar(); document.querySelector('#noticia .b-icono').click(); return r; });
        if (Math.abs(c[0] - n[0]) > 1 || n[1] < c[2] - 1 || n[3] > 60) return [c, n]; await pg.evaluate(async () => { const { ventana } = await import('/editor/js/ui.js'); ventana({ titulo: 'Prueba', cuerpo: 'Nada', botones: [{ texto: 'Cerrar', clase: 'principal' }] }); }); const b = pg.locator('dialog[open] .v-pie button'), r = [await b.getAttribute('class'), await b.evaluate(x => x === document.activeElement)]; await b.click(); return !/principal/.test(r[0]) && r[1] || r;
    });
    await probar('«Así se ve» va al enunciado que se está editando', async () => {
        await pestana(pg, 'enunciados'); await pg.click('.izquierda .fila-lista >> nth=2'); const quiero = (await doc(pg)).datos, id = quiero.enunciados[2].id, n = quiero.preguntas.findIndex(q => q.statementId === id) + 1;
        const marco = () => pg.frames().find(f => f !== pg.mainFrame()); const lee = async () => { try { return await marco().evaluate(() => document.body.innerText.slice(0, 200)); } catch (e) { return ''; } }; for (let i = 0; i < 50 && !(await lee()).includes(n + '/'); i++) await pg.waitForTimeout(150); return n > 0 && (await lee()).includes(n + '/') || [n, await lee()];
    });
    ver('ordenador: sin errores de JavaScript', limpios(pg), pg.errores); await o.ctx.close();

    /* ── lo que hay que arreglar: dudosas, impugnaciones, notas y errores de todos los supuestos ── */
    const z = await montar(navegador, BASE, { gh: proyectoCon({}, true), contexto: { viewport: { width: 1366, height: 800 } } }), s1 = datosDe(antes), plano = t => t.replace(/<[^>]*>/g, ''), csv = t => '"' + t.replace(/"/g, '""') + '"', q3 = s1.preguntas[2], mala = q3.a.findIndex((_, k) => !q3.correctas.includes(k));
    z.gh.hoja = 'Marca temporal,ID,Supuesto,Pegunta,Impugnacion del usuario\n1/2/2026 10:00:00,I-7,' + csv(s1.config.titulo) + ',' + csv('2. ' + plano(s1.preguntas[1].q)) + ',Debería ser la B\n';
    z.gh.detalle = 'Marca temporal,Nombre supuesto,Pregunta 1,Pregunta 3\n' + ('1/1/2026,' + csv(s1.config.titulo) + ',' + csv('Correcta: ' + plano(s1.preguntas[0].a[s1.preguntas[0].correctas[0]])) + ',' + csv('Incorrecta: ' + plano(q3.a[mala])) + '\n').repeat(9);
    const y = a.pg = await pagina(z.ctx, BASE); await entrar(y);
    await probar('la portada dice qué hay que mirar en cada supuesto, y se puede ver solo eso', async () => {
        await y.waitForSelector('.util:has-text("Pendiente") .cifra-util >> text="2"', { timeout: 20000 }); const t = await y.textContent('[data-ruta="' + S1 + '"]'); await y.click('.filtro-chip >> text=Con algo que mirar (1)'); const n = await y.locator('.tarjeta').count(); await y.click('.filtro-chip >> text=Todos'); return /1 impugnación/.test(t) && /1 pregunta dudosa/.test(t) && n === 1 || [t, n];
    });
    await probar('los pendientes se miran en cadena: «Siguiente» lleva al otro sin volver a la lista', async () => {
        await y.click('.util >> text=Pendiente'); await y.click('.p-fila >> nth=0'); await y.waitForSelector('#cadena >> text=1 de 2'); const en = async () => (await y.textContent('.titulo-ficha')).replace(/\s+/g, ' '), uno = await en(); await y.click('#cadena >> text=Siguiente'); await y.waitForSelector('#cadena >> text=2 de 2'); const dos = await en();
        await y.click('#cadena >> text=Terminar'); if (await y.isVisible('#cadena')) return 'la barra no se quita'; await y.click('.cab-volver'); await y.waitForSelector('.util'); return /^Pregunta 2 /.test(uno) && /^Pregunta 3 /.test(dos) || [uno, dos];
    });
    await probar('un supuesto se fija arriba, y ahí sigue al volver a entrar', async () => {
        const R = 'supuestos/supuesto_2.html'; const fija = async t => { await mas(y, R); await y.click('.menu >> text=' + t); }; await fija('Fijar arriba'); const primero = () => y.locator('.supuestos section').first().textContent(); if (!/^Fijados/.test(await primero())) return await primero(); await y.reload(); await y.waitForSelector('.tarjeta', { timeout: 60000 }); if (!/^Fijados/.test(await primero())) return 'no se recuerda'; await fija('Quitar de arriba'); return !/^Fijados/.test(await primero());
    });
    await probar('mostrar un supuesto oculto desde su tarjeta, y publicarlo desde la portada', async () => {
        const M = 'datos/supuestos-datos.js', R = await y.$eval('.escondido .tarjeta', b => b.dataset.ruta), n = await y.locator('.escondido').count(); await mas(y, R); await y.click('.menu >> text=Mostrar en la web'); await y.waitForFunction(k => document.querySelectorAll('.escondido').length < k, n);
        await mas(y, R); await y.waitForSelector('.menu >> text=Ocultar en la web'); await y.keyboard.press('Escape'); const era = (z.gh.leer(z.gh.o.principal, M).toString().match(/"oculto"/g) || []).length; await y.click('.publicar'); await y.waitForSelector('#noticia >> text=Publicado: Menú de inicio'); return (z.gh.leer(z.gh.o.principal, M).toString().match(/"oculto"/g) || []).length === era - 1;
    });
    await probar('un supuesto abierto se publica solo, y lo demás se ofrece después', async () => {
        const R2 = 'supuestos/supuesto_2.html', R3 = 'supuestos/supuesto_3.html', t = r => datosDe(z.gh.leer(z.gh.o.principal, r).toString()).config.titulo; await abrir(y, 'supuesto_2'); await a.titulo(y, 'El dos nuevo'); await y.waitForFunction(() => /\(1\)|\(2\)/.test(document.querySelector('.publicar').textContent), null, { timeout: 15000 });
        await abrir(y, 'supuesto_3'); await a.titulo(y, 'El tres nuevo'); await y.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 15000 }); await y.click('.publicar'); await y.waitForSelector('#noticia >> text=Publicado: «El tres nuevo»'); if (t(R3) !== 'El tres nuevo' || t(R2) === 'El dos nuevo') return [t(R2), t(R3)];
        await y.click('#noticia >> text=/Publicar lo demás/'); await y.waitForSelector('#noticia >> text=Publicado: «supuesto_2»'); await y.click('.cab-volver'); return t(R2) === 'El dos nuevo' && !/lo demás/.test(await y.textContent('#noticia'));
    });
    await probar('se edita, se deja oculto y se publica: lo cambiado está en la web y no sale en el menú; al publicar se puede volver a enseñar', async () => {
        const linea = () => z.gh.leer(z.gh.o.principal, 'datos/supuestos-datos.js').toString().split('\n').find(x => x.includes('"archivo": "supuesto_3"')), chip = '.cab-linea >> text=oculto en la web', v = [];
        await abrir(y, 'supuesto_3'); v.push(await y.isVisible(chip)); await a.menu(y, 'Oculto en la web'); await y.waitForSelector(chip); await a.titulo(y, 'El tres a escondidas'); await y.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 15000 });
        await y.click('.publicar'); await y.waitForSelector('#noticia >> text=Está oculto'); v.push(/"oculto": true/.test(linea()), /a escondidas/.test(linea()), datosDe(z.gh.leer(z.gh.o.principal, 'supuestos/supuesto_3.html').toString()).config.titulo);
        await a.titulo(y, 'El tres nuevo'); await y.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 15000 }); await y.click('.publicar-mas'); const c = y.locator('dialog[open] label:has-text("Dejarlo oculto") input'); await c.waitFor(); v.push(await c.isChecked()); await c.click(); await y.waitForSelector(chip, { state: 'hidden' });
        await y.waitForFunction(() => { const b = document.querySelector('dialog[open] .v-pie .principal'); return b && !b.disabled; }); await y.check('dialog[open] label:has-text("Que salga en la web") input'); await y.waitForFunction(() => !document.querySelector('dialog[open] .v-pie .principal').disabled); await y.click('dialog[open] .v-pie .principal'); await y.waitForSelector('#noticia >> text=Se ve en la web'); v.push(/oculto/.test(linea())); await y.click('.cab-volver');
        return v.join() === 'false,true,true,El tres a escondidas,true,false' || v;
    });
    await probar('«Pendiente» lo junta todo y lleva a la pregunta', async () => { await y.waitForSelector('.util:has-text("Pendiente") .cifra-util >> text="2"', { timeout: 20000 }); await y.click('.util >> text=Pendiente'); if (await y.locator('.p-fila').count() !== 2) return await y.textContent('.pendiente'); await y.click('.p-fila >> text=/marcan/'); await enPregunta(y, 3); await y.waitForSelector('.problemas.dudosa >> text=/9 marcan la ' + 'ABCDEFG'[mala] + '/'); });
    await probar('cada pregunta dice cuántos la aciertan, y la lista se puede filtrar', async () => {
        const c = async n => (await y.textContent('.izquierda [data-n="' + n + '"] .acierto')).replace(/\s/g, ''); if (await c(0) !== '100%' || await c(2) !== '0%') return [await c(0), await c(2)]; if (!/0 % de 9 exámenes/.test(await y.textContent('.aciertos'))) return await y.textContent('.aciertos');
        await y.selectOption('.filtro select', 'Dudosas'); await y.waitForFunction(() => document.querySelectorAll('.izquierda .fila-lista').length === 1); await y.selectOption('.filtro select', 'Todas'); await y.waitForFunction(() => document.querySelectorAll('.izquierda .fila-lista').length > 9);
    });
    await probar('darla por buena se guarda para todos y no vuelve a avisar', async () => { await y.click('text=La he mirado: está bien'); await y.waitForFunction(() => !document.querySelector('.problemas.dudosa')); await y.click('.cab-volver'); await y.waitForSelector('.util:has-text("Pendiente") .cifra-util >> text="1"', { timeout: 20000 }); return [...z.env.ALMACEN.m.keys()].some(k => /^i:dudosa:/.test(k)); });
    ver('pendiente: sin errores de JavaScript', limpios(y), y.errores); await z.ctx.close();
};
