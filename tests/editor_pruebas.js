/* PRUEBAS DEL EDITOR DE LA WEB (grupo «editor» de tests/run.js)
   Python, el servidor y la página son los de verdad; solo GitHub es de mentira (tests/falso_github.js). */
'use strict';
const { montar, pagina, entrar, ayudas, datosDe } = require('./editor_web.js');

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('editor', registrar), { ver, probar, doc, estado, abrir, pestana, titulo, menu, escribir, ventana, guardado } = a; let pg;
    const { ctx, gh, env } = await montar(navegador, BASE), principal = gh.o.principal;
    const antes = gh.leer(principal, 'supuestos/supuesto_3.html').toString(); pg = a.pg = await pagina(ctx, BASE);

    await probar('sin contraseña no se baja Python ni ningún supuesto', async () => {
        const urls = []; pg.on('request', r => urls.push(r.url())); await pg.reload(); await pg.waitForSelector('input[type=password]'); await pg.waitForTimeout(300);
        const malas = urls.filter(u => /pyodide|\.py$|editor-api/.test(u)); return malas.length ? malas : true;
    });
    await probar('contraseña equivocada: se dice y no se entra', async () => {
        await entrar(pg, 'no es esta'); await pg.waitForSelector('.entrar .error:not([hidden])'); return !await pg.$('.tarjeta') && /contraseña/i.test(await pg.textContent('.entrar .error'));
    });
    await probar('se entra y salen todos los supuestos', async () => { await entrar(pg); return (await pg.$$('.tarjeta')).length === Object.keys(gh.archivos(principal)).filter(r => /^supuestos\/[^/]+\.html$/.test(r)).length; });
    await probar('buscar en la lista', async () => { await pg.fill('.buscador', 'recaudatoria'); const n = (await pg.$$('.tarjeta')).length; await pg.fill('.buscador', ''); return n > 0 && n < 6 || n; });

    await probar('abrir y guardar sin tocar nada deja el archivo igual', async () => {
        await abrir(pg, 'supuesto_T8IT'); await pg.keyboard.press('Control+S'); await guardado(pg); const r = /igual que lo publicado/.test(await estado(pg)) && !/\(/.test(await pg.textContent('.publicar')) || await estado(pg) + await pg.textContent('.publicar'); await abrir(pg, 'supuesto_3'); return r;
    });
    await probar('recorrer todos los apartados y preguntas no cambia los datos', async () => {
        const a = JSON.stringify((await doc(pg)).datos);
        for (const k of ['examen', 'enunciados', 'ajustes', 'preguntas']) { await pestana(pg, k); await pg.waitForSelector('.derecha.a-' + k); }
        for (let i = 0; i < 4; i++) { await pg.locator('.derecha .escribir').nth(i % 3).click(); await pg.click('.derecha [aria-label=Siguiente]'); }
        const d = await doc(pg); return JSON.stringify(d.datos) === a && !d.sucio && d.sel.pregunta === 4;
    });

    await probar('escribir con formato: negrita, párrafos y sangría', async () => {
        await escribir(pg, 0, 'Hola '); await pg.keyboard.press('Control+B'); await pg.keyboard.type('fuerte'); await pg.keyboard.press('Control+B'); await pg.keyboard.type(' y sigue'); await pg.keyboard.press('Enter'); await pg.keyboard.type('dentro'); await pg.click('.derecha .barra:visible >> text=Más'); await pg.click('.menu >> text=/^Más sangría/');
        const q = (await doc(pg)).datos.preguntas[4].q; return q === 'Hola <b>fuerte</b> y sigue\n<span class="sg-1">dentro</span>' || q;
    });
    await probar('la sangría se pone solo en el párrafo del cursor, también con saltos de Mayús+Intro', async () => {
        const mal = [], sangrar = async cual => { await pg.click('.derecha .barra:visible >> text=Más'); await pg.click('.menu >> text=/^' + cual + ' sangría/'); return (await doc(pg)).datos.preguntas[4].q; };
        await escribir(pg, 0, 'uno'); await sangrar('Menos');                        // la prueba anterior deja sangría
        for (const salto of ['Enter', 'Shift+Enter']) {
            await escribir(pg, 0, 'uno'); await pg.keyboard.press(salto); await pg.keyboard.type('dos'); await pg.keyboard.press(salto); await pg.keyboard.type('tres'); await pg.keyboard.press('ArrowUp');
            const mas = await sangrar('Más'); if (mas !== 'uno\n<span class="sg-1">dos</span>\ntres') mal.push([salto, mas]);
            const menos = await sangrar('Menos'); if (menos !== 'uno\ndos\ntres') mal.push([salto, menos]);
        }
        return !mal.length || mal;
    });
    await probar('una lista pegada de Word se arregla y sigue sola con Intro', async () => {
        const z = pg.locator('.derecha .escribir').first(); await z.click(); await pg.keyboard.press('Control+A');
        await pg.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', '1.\tuno\n2.\tdos'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
        await pg.locator('.derecha .escribir').nth(1).click(); await pg.waitForSelector('.derecha .escribir .vi'); await z.click(); await pg.keyboard.press('Control+End'); await pg.keyboard.press('Enter'); await pg.keyboard.type('tres');
        const l = (await doc(pg)).datos.preguntas[4].q.split('\n'); return l.length === 3 && l[2] === '<span class="cg"><span class="vi">3.\t</span>tres</span>' || l;
    });
    await probar('pegar HTML ajeno no mete marcas raras', async () => {
        await escribir(pg, 0, 'x'); await pg.evaluate(() => { const d = new DataTransfer(); d.setData('text/html', '<img src=x onerror=alert(1)><h1>Hola</h1>'); d.setData('text/plain', '<img src=x onerror=alert(1)> Hola'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
        const q = (await doc(pg)).datos.preguntas[4].q; return !await pg.$('.derecha .escribir img') && q.startsWith('x') || q;
    });
    await probar('deshacer dentro del texto y deshacer general', async () => {
        await escribir(pg, 0, 'Pregunta de prueba'); await pg.keyboard.press('Control+Z'); const a = (await doc(pg)).datos.preguntas[4].q; await pg.keyboard.press('Control+Y'); const b = (await doc(pg)).datos.preguntas[4].q;
        return a !== 'Pregunta de prueba' && b === 'Pregunta de prueba' || [a, b];
    });
    await probar('respuestas: marcar la correcta, añadir y quitar', async () => {
        await pg.locator('.respuesta .letra').nth(2).click(); await pg.click('text=＋ Respuesta'); await pg.keyboard.type('Quinta'); let q = (await doc(pg)).datos.preguntas[4];
        if (q.correctas.join() !== '2' || q.c !== 2 || q.a.length !== 5 || q.a[4] !== 'Quinta') return q;
        await pg.locator('.respuesta').first().hover(); await pg.locator('.respuesta .quitar').first().click(); await ventana(pg, 'Quitarla'); await pg.waitForFunction(() => document.querySelectorAll('.respuesta').length === 4); q = (await doc(pg)).datos.preguntas[4]; return q.correctas.join() === '1' && q.a[3] === 'Quinta' || q;
    });
    await probar('respuesta múltiple: varias correctas y vuelta a una', async () => {
        await pg.click('label:has-text("Varias correctas")'); await pg.locator('.respuesta .letra').nth(3).click(); let q = (await doc(pg)).datos.preguntas[4]; if (q.correctas.join() !== '1,3' || !q.multiple) return q;
        await pg.click('label:has-text("Varias correctas")'); q = (await doc(pg)).datos.preguntas[4]; return q.correctas.join() === '1' && !q.multiple || q;
    });
    await probar('añadir, mover, duplicar y borrar preguntas', async () => {
        const n = (await doc(pg)).datos.preguntas.length; await pg.click('.izquierda >> text=＋ Pregunta'); await pg.waitForFunction(() => document.activeElement.classList.contains('escribir')); await pg.keyboard.type('Nueva');
        let d = await doc(pg); if (d.datos.preguntas.length !== n + 1 || d.datos.preguntas[5].q !== 'Nueva' || d.sel.pregunta !== 5) return [d.datos.preguntas.length, d.sel];
        await pg.focus('.izquierda .lista'); await pg.keyboard.press('Alt+ArrowUp'); await pg.waitForFunction(() => /Pregunta 5/.test(document.querySelector('.titulo-ficha').textContent)); await pg.click('.derecha .cab-ficha >> text=Opciones'); await pg.click('.menu >> text=Duplicar'); await pg.waitForFunction(k => document.querySelectorAll('.izquierda .fila-lista').length === k, n + 2);
        await pg.locator('.izquierda .fila-lista').nth(4).click({ modifiers: ['Control'] }); await pg.click('.derecha .botones >> text=Borrar'); await ventana(pg, 'Borrar'); await pg.waitForFunction(k => document.querySelectorAll('.izquierda .fila-lista').length === k, n);
        d = await doc(pg); return d.datos.preguntas.length === n && !d.datos.preguntas.some(q => q.q === 'Nueva') || d.sel;
    });
    await probar('deshacer un borrado con el botón', async () => { const n = (await doc(pg)).datos.preguntas.length; await pg.click('[aria-label=Deshacer]'); await pg.waitForFunction(k => document.querySelectorAll('.izquierda .fila-lista').length === k, n + 2); await pg.click('[aria-label=Rehacer]'); await pg.waitForFunction(k => document.querySelectorAll('.izquierda .fila-lista').length === k, n); });
    await probar('la lista señala los errores y se puede filtrar', async () => {
        const n = (await doc(pg)).sel.pregunta + 2; await pg.click('.izquierda >> text=＋ Pregunta'); await pg.waitForFunction(k => document.querySelector('.titulo-ficha').textContent.startsWith('Pregunta ' + k + ' '), n); await pg.waitForTimeout(600); if (await pg.$('.izquierda .fila-lista.error') || await pg.$('.problemas .error') || !/Sin avisos|aviso/.test(await pg.textContent('.b-avisos'))) return 'la recién añadida ya sale en rojo';
        await pg.click('[data-n="' + (n - 2) + '"]'); await pg.waitForSelector('.izquierda .fila-lista.error'); await pg.click('[data-n="' + (n - 1) + '"]'); await pg.selectOption('.izquierda select', 'Con errores'); await pg.waitForFunction(() => /Se ven 1 de/.test(document.querySelector('.izquierda').textContent));
        await pg.waitForSelector('.problemas .error'); await pg.selectOption('.izquierda select', 'Todas'); await pg.waitForFunction(() => document.querySelector('.cuenta-lista').hidden); await pg.focus('.izquierda .lista'); await pg.keyboard.press('Delete'); await ventana(pg, 'Borrar'); await pg.waitForFunction(() => !document.querySelector('.izquierda .fila-lista.error'));
    });
    await probar('bloques: teoría nueva, renombrar y volver atrás', async () => {
        await pestana(pg, 'examen'); await pg.click('text=＋ Teoría'); await pg.waitForFunction(() => document.querySelectorAll('.izquierda .bloque').length === 2); await pg.fill('.derecha input.codigo.corto', 'TEO'); await pg.keyboard.press('Enter'); await pg.waitForFunction(() => /^TEO/.test(document.querySelector('.titulo-ficha').textContent));
        const b = (await doc(pg)).datos.bloques[1]; if (b.id !== 'TEO' || b.tipo !== 'test') return b; await pg.click('.derecha .cab-ficha >> text=Opciones'); await pg.click('.menu >> text=Borrar…'); await ventana(pg, 'Borrar'); await pg.waitForFunction(() => document.querySelectorAll('.izquierda .bloque').length === 1);
    });
    await probar('todos los bloques a la vez: puntos, cuántas preguntas lleva cada uno y copiar las opciones, sin ir de uno en uno', async () => {
        await pestana(pg, 'examen'); await pg.click('.todos-bloques'); const n = (await doc(pg)).datos.preguntas.length, uno = '.bloque-abierto >> nth=0', dos = '.bloque-abierto >> nth=1'; await pg.click('.derecha >> text=＋ Supuesto'); await pg.waitForSelector(dos);
        const de = async () => { const d = (await doc(pg)).datos; return d.bloques.map(b => d.preguntas.filter(q => q.bloqueId === b.id).length); }, cuenta = pg.locator(uno).getByLabel(/^Cuántas preguntas/); await cuenta.fill(String(n - 2)); await cuenta.press('Tab'); await pg.waitForFunction(() => /2 preg/.test(document.querySelectorAll('.izquierda .bloque')[1].textContent)); const v = [await de()];
        await pg.locator(uno).getByLabel(/^Una pregunta más/).click(); await pg.waitForFunction(() => /1 preg/.test(document.querySelectorAll('.izquierda .bloque')[1].textContent)); v.push(await de()); await pg.locator(uno).getByLabel(/^Fallo/).fill('0,33'); await pg.locator(dos).getByLabel('Nombre del bloque 2').fill('Segunda parte');
        await pg.click(uno + ' >> [aria-label^="Opciones"]'); await pg.click('.menu >> text=Poner sus puntos'); await pg.waitForFunction(() => document.querySelectorAll('.bloque-abierto')[1].querySelector('[aria-label^="Fallo"]').value === '0,33'); const d = (await doc(pg)).datos; v.push(d.bloques.map(b => b.fallo), d.bloques[1].titulo, d.preguntas.length);
        await pg.locator(dos).getByLabel(/^Cuántas preguntas/).fill('0'); await pg.keyboard.press('Tab'); await pg.waitForFunction(() => /0 preg/.test(document.querySelectorAll('.izquierda .bloque')[1].textContent)); await pg.click(dos + ' >> [aria-label^="Opciones"]'); await pg.click('.menu >> text=Borrar…'); await ventana(pg, 'Borrar'); await pg.waitForFunction(() => document.querySelectorAll('.bloque-abierto').length === 1); v.push(await de());
        return JSON.stringify(v) === JSON.stringify([[n - 2, 2], [n - 1, 1], [0.33, 0.33], 'Segunda parte', n, [n]]) || v;
    });
    await probar('enunciados: párrafos de los hechos y línea de tiempo', async () => {
        await pestana(pg, 'enunciados'); await escribir(pg, 0, 'Uno'); await pg.keyboard.press('Enter'); await pg.keyboard.press('Enter'); await pg.keyboard.type('Dos'); const p = (await doc(pg)).datos.enunciados[0].factBlocks[0].paragraphs; if (p.join('|') !== 'Uno|Dos') return p;
        await pg.click('.derecha >> text=＋ Fecha'); await pg.waitForFunction(() => document.activeElement.closest('.hito')); await pg.locator('.hito .escribir').click(); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Presenta el alta'); const t = (await doc(pg)).datos.enunciados[0].timeline; return t.length === 1 && t[0].text === 'Presenta el alta' || t;
    });
    await probar('datos generales: título, minutos y color', async () => {
        await titulo(pg, 'TÍTULO DE PRUEBA'); await pg.fill('.derecha input[type=number]', '45'); await pestana(pg, 'ajustes'); await pg.click('.izquierda >> text=Colores'); await pg.fill('.paleta .codigo >> nth=0', '#123456');
        const d = (await doc(pg)).datos; return d.config.titulo === 'TÍTULO DE PRUEBA' && d.config.minutos === 45 && Object.values(d.tema).includes('#123456') || d.config;
    });
    await probar('botones y envío: ocultar, textos, casillas y dirección mal copiada', async () => {
        await pestana(pg, 'ajustes'); await pg.click('.izquierda >> text=Qué puede usar'); await pg.click('text=Desactivar todas'); let d = (await doc(pg)).datos; if (Object.values(d.interfaz).some(o => o.visible) || d.config.corazon || d.config.panel.tema.visible || d.config.justificar.pregunta) return 'no se han desactivado todas';
        await pg.click('text=Activar todas'); await pg.click('.izquierda >> text=Botones y sus textos'); const b = pg.locator('.boton-ui', { hasText: 'Corregir el examen' }); await b.locator('input[type=checkbox]').first().uncheck(); await b.locator('input[type=text]').fill('Terminar');
        await pg.click('.izquierda >> text=Envío de resultados'); await pg.getByRole('textbox', { name: 'Dirección a la que se envían' }).fill('https://docs.google.com/forms/d/e/XYZ/viewform?usp=sf_link'); await pg.keyboard.press('Tab'); d = (await doc(pg)).datos;
        const r = [d.interfaz.btnCorregir, d.interfaz.btnAnterior.visible, d.envio.url]; await pg.click('.izquierda >> text=Qué puede usar'); await pg.click('text=Restablecer'); d = (await doc(pg)).datos; if (!d.interfaz.btnCorregir.visible || d.interfaz.btnCorregir.texto !== 'Terminar') return d.interfaz.btnCorregir;
        return !r[0].visible && r[0].texto === 'Terminar' && r[1] && r[2] === 'https://docs.google.com/forms/d/e/XYZ/formResponse' || r;
    });
    await probar('los avisos se abren desde la cabecera y llevan a la pregunta', async () => {
        await pestana(pg, 'preguntas'); await pg.locator('.izquierda .fila-lista').nth(1).click(); await pg.waitForFunction(() => /Pregunta 2/.test(document.querySelector('.titulo-ficha').textContent)); await escribir(pg, 0, 'a'); await pg.keyboard.press('Backspace');
        await pg.waitForSelector('.b-avisos.error'); await pg.click('.b-avisos'); await pg.click('.hallazgos >> text=Ir a la pregunta 2 >> nth=0'); await pg.waitForFunction(() => !document.querySelector('dialog[open]')); if ((await doc(pg)).sel.pregunta !== 1) return false; await escribir(pg, 0, 'Segunda pregunta');
    });

    await probar('vista previa con los cambios sin guardar y sin mandar nada fuera', async () => {
        const fuera = []; const oir = r => { if (!r.url().startsWith(BASE) && !/^(data|blob|about):/.test(r.url())) fuera.push(r.url()); }; pg.on('request', oir);
        await pg.keyboard.press('F6'); const m = await (await pg.waitForSelector('dialog iframe')).contentFrame(); await m.waitForSelector('.question-card.active', { timeout: 15000 }); await pg.waitForTimeout(400);
        const v = await m.evaluate(() => ({ origen: self.origin, titulo: document.body.textContent.includes('TÍTULO DE PRUEBA'), actual: document.querySelector('.question-card.active .q-text').textContent.trim(), estilo: getComputedStyle(document.querySelector('.question-card')).borderRadius }));
        pg.off('request', oir); await pg.click('dialog[open] [aria-label=Cerrar]'); const sobra = fuera.filter(u => !/academia\.ecap\.es/.test(u));
        return v.origen === 'null' && v.titulo && v.actual === 'Segunda pregunta' && v.estilo === '14px' && !sobra.length || [v, sobra];
    });
    await probar('el marco de la vista previa no obedece a nadie fuera del editor', async () => {
        const p2 = await ctx.newPage(); await p2.goto(BASE + 'editor/vista.html'); await p2.evaluate(() => postMessage({ html: '<body>colado' }, '*')); await p2.waitForTimeout(200); const t = await p2.textContent('body'); await p2.close(); return !/colado/.test(t);
    });

    await probar('se guarda solo al parar, y al recargar sigue ahí por la misma pregunta', async () => {
        await pg.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 12000 }); if (!/Sin publicar/.test(await pg.textContent('.cab-info')) || await pg.isVisible('.guardar')) return await pg.textContent('.cab-info'); pg.on('dialog', d => d.accept());
        await pg.reload(); await pg.waitForSelector('.derecha', { timeout: 60000 }); const d = await doc(pg); return d.datos.config.titulo === 'TÍTULO DE PRUEBA' && !d.sucio && d.sel.pregunta === 1 && !await pg.$('dialog[open]') || d.sel;
    });
    await probar('si se cierra antes de que se guarde solo, queda el borrador', async () => {
        await titulo(pg, 'A MEDIAS'); await pg.evaluate(async () => { const m = await import('/editor/js/documento.js'); await m.borrador(); }); await pg.reload(); await pg.waitForSelector('dialog[open] >> text=Hay un borrador', { timeout: 60000 }); await ventana(pg, 'Recuperar'); await pg.waitForFunction(() => document.title.startsWith('●')); if ((await doc(pg)).datos.config.titulo !== 'A MEDIAS') return false; await titulo(pg, 'TÍTULO DE PRUEBA');
    });
    await probar('una imagen añadida se guarda en su carpeta', async () => {
        await pestana(pg, 'preguntas'); await pg.locator('.izquierda .fila-lista').first().click(); await pg.waitForFunction(() => /Pregunta 1 /.test(document.querySelector('.titulo-ficha').textContent)); await pg.locator('.derecha input[type=file]').first().setInputFiles({ name: 'Nómina de marzo.png', mimeType: 'image/png', buffer: PIXEL }); await pg.waitForSelector('.img img:not([hidden])'); await pg.fill('.img input', 'Pie de foto'); await pg.keyboard.press('Control+S'); await guardado(pg);
        const im = (await doc(pg)).datos.preguntas[0].imgs; return im.length === 1 && im[0].src === 'img/supuesto_3/nomina-de-marzo.png' && im[0].pie === 'Pie de foto' && !im[0].origen || im;
    });
    await probar('guardar no toca GitHub y avisa de lo que falta por publicar', async () => gh.leer(principal, 'supuestos/supuesto_3.html').toString() === antes && /\(3\)/.test(await pg.textContent('.publicar')) || await pg.textContent('.publicar'));
    await probar('lo guardado sigue ahí al volver a entrar', async () => { await pg.reload(); await pg.waitForSelector('.derecha', { timeout: 60000 }); const d = await doc(pg); return d.datos.config.titulo === 'TÍTULO DE PRUEBA' && !d.sucio; });

    let rama = '';
    await probar('publicar en una rama aparte: archivos, versión y web intacta', async () => {
        await pg.click('.publicar-mas'); await pg.click('dialog >> text=Dejarlo para revisar'); await pg.waitForFunction(() => document.querySelectorAll('.archivo input:checked').length === 3); await ventana(pg, 'Dejar para revisar'); await pg.waitForSelector('#noticia >> text=Ver el cambio en GitHub');
        rama = [...gh.refs.keys()].find(r => /^editor-\d{4}-\d\d-\d\d$/.test(r)); const d = datosDe(gh.leer(rama, 'supuestos/supuesto_3.html').toString()), v = r => /"v([\d.]+)"/.exec(gh.leer(r, 'config/version.js').toString())[1];
        const menu = gh.leer(rama, 'datos/supuestos-datos.js').toString(), uno = Object.keys(gh.archivos(rama)).filter(r => gh.archivos(rama)[r] !== gh.archivos(principal)[r]);
        return d.config.titulo === 'TÍTULO DE PRUEBA' && d.config.minutos === 45 && d.preguntas[0].imgs.length === 1 && menu.includes('TÍTULO DE PRUEBA') && gh.leer(rama, 'supuestos/img/supuesto_3/nomina-de-marzo.png').equals(PIXEL) && v(rama) !== v(principal) && uno.length === 4 && menu.charCodeAt(0) === 0xFEFF && gh.leer(principal, 'supuestos/supuesto_3.html').toString() === antes || uno;
    });
    await probar('tras publicar, el supuesto figura como subido a su rama', async () => /para revisar/.test(await pg.textContent('.cab-info')) && (await pg.textContent('.publicar')).trim() === 'Publicar');
    await probar('si en la rama ha cambiado lo mismo, no se pisa sin preguntar', async () => {
        await titulo(pg, 'OTRO TÍTULO'); await pg.keyboard.press('Control+S'); await guardado(pg); gh.cambiar(rama, { 'supuestos/supuesto_3.html': gh.leer(rama, 'supuestos/supuesto_3.html').toString().replace('TÍTULO DE PRUEBA', 'DE OTRA PERSONA') });
        await pg.click('.publicar-mas'); await pg.waitForSelector('.archivo.choca'); const marcado = await pg.isChecked('.archivo.choca input'); if (marcado) return 'venía marcado';
        await pg.check('.archivo.choca input'); await ventana(pg, 'Dejar para revisar'); await pg.waitForSelector('dialog[open] >> text=Se van a sustituir cambios'); await ventana(pg, 'Cancelar'); await pg.click('dialog[open] .v-pie >> text=Cerrar'); return gh.leer(rama, 'supuestos/supuesto_3.html').toString().includes('DE OTRA PERSONA');
    });
    await probar('fusionado en GitHub, deja de contar como pendiente', async () => {
        await pg.click('.publicar-mas'); await pg.waitForSelector('.archivo.choca'); await pg.check('.archivo.choca input'); await ventana(pg, 'Dejar para revisar'); await ventana(pg, 'Publicar lo mío'); await pg.waitForSelector('#noticia >> text=Ver el cambio en GitHub');
        gh.refs.set(principal, gh.refs.get(rama)); await menu(pg, 'Traer lo último publicado'); await pg.waitForFunction(() => /Publicado/.test(document.querySelector('.cab-info').textContent)); return (await doc(pg)).datos.config.titulo === 'OTRO TÍTULO';
    });
    await probar('directo a la web de un toque: no pregunta nada, no crea otra rama y dice cómo volver atrás', async () => {
        await titulo(pg, 'DIRECTO'); await pg.keyboard.press('Control+S'); await guardado(pg); const n = gh.refs.size; await pg.click('.publicar'); await pg.waitForSelector('#noticia >> text=Publicado: «DIRECTO»'); await pg.waitForSelector('#noticia >> text=Volver atrás'); if (await pg.$('dialog[open]')) return 'sale una ventana';
        return gh.refs.size === n && datosDe(gh.leer(principal, 'supuestos/supuesto_3.html').toString()).config.titulo === 'DIRECTO' && /Publicado/.test(await pg.textContent('.cab-info'));
    });

    await probar('supuesto nuevo: nombre, alta en el menú y lista', async () => {
        const v = 'dialog[open] ', nombre = () => pg.inputValue(v + 'input.codigo'); await menu(pg, '/^Supuesto nuevo/'); await pg.waitForSelector(v + 'textarea'); await ventana(pg, 'Crear'); await pg.waitForSelector(v + '.error >> text=Ponle un título');
        await pg.fill(v + 'input >> nth=0', 'Tema 9 inicial. Autónomos'); await pg.waitForFunction(() => document.querySelector('dialog[open] input.codigo').value === 'supuesto_tema9I'); const propone = [await pg.inputValue(v + 'input.corto'), await pg.$eval(v + '[aria-label^="Dónde va"]', s => s.selectedOptions[0].textContent)];
        await pg.fill(v + 'input >> nth=0', 'Régimen de Autónomos (prueba)'); await pg.waitForFunction(() => /autonomos/.test(document.querySelector('dialog[open] input.codigo').value)); const sugerido = await nombre(); await pg.fill(v + 'textarea', '1) ¿Una?\na) no\nb) *sí\nc) tal vez\nd) nunca\n\n2) ¿Otra?\na) *a\nb) b\nc) c\nd) d');
        await ventana(pg, 'Crear'); await pg.waitForFunction(() => !document.querySelector('dialog[open]') && /Régimen/.test(document.querySelector('.cab-titulo').textContent)); await pg.waitForFunction(() => /^Creado con 2 preguntas/.test(document.getElementById('estado').textContent)); const d = await doc(pg); if (d.sucio || d.datos.preguntas.length !== 2 || propone[0] !== 'T9I' || !/Iniciales/.test(propone[1])) return [d.sucio, d.datos.preguntas.length, propone];
        await pg.keyboard.press('Control+O'); await pg.waitForSelector('dialog .tarjeta'); const esta = await pg.$('dialog [data-ruta="supuestos/' + sugerido + '.html"]'), grupo = esta && await esta.evaluate(e => e.closest('section').querySelector('h3').textContent); await pg.click('dialog[open] [aria-label=Cerrar]');
        return sugerido === 'regimen_de_autonomos_prueba' && !!grupo && !/Sin poner/.test(grupo) || [sugerido, grupo];
    });
    await probar('descartar deja el proyecto como en GitHub, también su tarjeta del menú', async () => { await menu(pg, '/^Descartar cambios/'); await ventana(pg, 'Descartar'); await pg.waitForSelector('.inicio'); return !await pg.$('[data-ruta*=autonomos]') && (await pg.textContent('.publicar')).trim() === 'Publicar'; });

    await probar('otra pestaña a la vez no puede editar, y se puede pasar a ella', async () => {
        const p2 = await pagina(ctx, BASE); await p2.fill('input[type=email]', env.EDITOR_CORREO); await p2.fill('input[type=password]', env.EDITOR_CLAVE); await p2.click('form button[type=submit]'); await p2.click('text=Usarlo aquí'); await p2.waitForSelector('.tarjeta', { timeout: 60000 }); await pg.waitForSelector('text=se ha abierto en otra pestaña'); await p2.close(); await pg.reload(); await pg.waitForSelector('.tarjeta', { timeout: 60000 });
    });
    await probar('si caduca la sesión, se pide la contraseña sin perder lo abierto', async () => {
        await abrir(pg, 'supuesto_1'); await titulo(pg, 'SIGO AQUÍ'); await pg.keyboard.press('Control+S'); await guardado(pg); env.FIRMA = 'g'.repeat(48); await pg.click('.publicar-mas'); await pg.waitForSelector('dialog[open] input[type=password]');
        await pg.fill('dialog[open] input[type=password]', env.EDITOR_CLAVE); await pg.click('dialog[open] form button[type=submit]'); await pg.waitForSelector('.archivo input:checked'); await pg.click('dialog[open] .v-pie >> text=Cerrar'); return (await doc(pg)).datos.config.titulo === 'SIGO AQUÍ';
    });
    ver('sin errores de JavaScript en todo el recorrido', !pg.errores.filter(e => !/status of 40[139]|serviceWorker/.test(e)).length, pg.errores.filter(e => !/status of 40[139]|serviceWorker/.test(e)));
    await ctx.close();

    /* ── justo después de publicar una versión nueva ── */
    for (const [caso, viejo] of [['mezcla con un archivo de la versión anterior', 'export const nada = 1;'], ['le falta un archivo nuevo', null]]) await probar('el editor arranca solo aunque el navegador ' + caso, async () => {
        const m = await montar(navegador, BASE); let veces = 0; await m.ctx.route('**/editor/js/google.js', r => ++veces > 1 ? r.fallback() : viejo ? r.fulfill({ contentType: 'text/javascript', body: viejo }) : r.fulfill({ status: 404, body: '' }));
        const p = await m.ctx.newPage(); await p.goto(BASE + 'editor/#supuesto_3'); await p.waitForSelector('.entrar input[type=password]', { timeout: 8000 }); const h = new URL(p.url()).hash; await m.ctx.close(); return veces > 1 && h === '#supuesto_3' || [veces, h];
    });
    await probar('si sigue sin arrancar lo dice, y no se queda recargando sin parar', async () => {
        const m = await montar(navegador, BASE); let paginas = 0; await m.ctx.route('**/editor/js/google.js', r => r.fulfill({ status: 404, body: '' })); const p = await m.ctx.newPage(); p.on('framenavigated', () => { paginas++; }); await p.goto(BASE + 'editor/'); await p.waitForSelector('text=no ha podido abrirse'); await p.waitForTimeout(800); await m.ctx.close(); return paginas === 2 || paginas;
    });

    /* ── móvil ── (Playwright toca «serviceWorker» dentro de la vista previa: ese aviso no es de la página) */
    const m = await montar(navegador, BASE, { contexto: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }), pm = await pagina(m.ctx, BASE);
    await probar('en el móvil nada se sale de ancho y se va de la lista a la ficha', async () => {
        await entrar(pm); const malas = [], mira = async n => { const w = await pm.evaluate(() => document.documentElement.scrollWidth); if (w > 391) malas.push(n + ': ' + w); };
        await mira('lista'); await abrir(pm, 'supuesto_3'); for (const k of ['examen', 'enunciados', 'preguntas', 'ajustes']) { await pestana(pm, k); await pm.waitForTimeout(150); await mira(k); }
        await pm.click('.barra-movil .abrir-lado').catch(() => {}); await pestana(pm, 'preguntas'); if (!await pm.isVisible('.izquierda')) return 'no se ve la lista'; await mira('lista de preguntas'); await pm.locator('.fila-lista').nth(3).click(); await pm.waitForFunction(() => /Pregunta 4/.test(document.querySelector('.titulo-ficha').textContent)); if (await pm.isVisible('.izquierda')) return 'sigue la lista';
        await pm.locator('.derecha .escribir').first().tap(); await pm.keyboard.type('Z'); return malas.length ? malas : (await doc(pm)).datos.preguntas[3].q.includes('Z');
    });
    ver('móvil sin errores de JavaScript', !pm.errores.filter(e => !/status of 403/.test(e)).length, pm.errores);      // el 403 es el servidor pidiendo la cuenta de Google
    await m.ctx.close();
};
