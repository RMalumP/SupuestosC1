/* PRUEBAS DEL EDITOR DE LA WEB: el menú Herramientas (grupo «herramientas» de tests/run.js)
   Buscar, importar, exportar, copiar, versiones, simulacros, impugnaciones, archivo suelto… */
'use strict';
const fs = require('fs');
const { montar, pagina, entrar, ayudas, datosDe } = require('./editor_web.js');

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/* «1. ¿De Word?» con tres opciones y la b) en negrita */
const WORD = Buffer.from('UEsDBBQAAAAIADSxlV2+uMQnogAAAFcBAAARAAAAd29yZC9kb2N1bWVudC54bWyVkE0KwjAQha8SuuumU124CLVuPEB3rtMktoUmE5Ip0dMJnsy0KiII6uY9hsc3f1XkCuVktCV2MqMNPG6znshxgCB7bUQo0GmbsiN6IyiVvoOIXjmPUocw2M6MsC7LDRgx2KyuIm9RnWd3s/hFmmTw8MipXhXsetlrdkiddnNC93xR9wUWOZus+IVKu8A72+ZMYfh3oswZef0Jg+e58HplfQNQSwECFAMUAAAACAA0sZVdvrjEJ6IAAABXAQAAEQAAAAAAAAAAAAAAgAEAAAAAd29yZC9kb2N1bWVudC54bWxQSwUGAAAAAAEAAQA/AAAA0QAAAAAA', 'base64');

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('herramientas', registrar), { ver, probar, doc, abrir, pestana, ventana, guardado } = a;
    const { ctx, gh, env } = await montar(navegador, BASE, { contexto: { acceptDownloads: true } }), principal = gh.o.principal, S3 = 'supuestos/supuesto_3.html', S1 = 'supuestos/supuesto_1.html';
    /* Al supuesto 1 se le pone una imagen, para ver que viaja con la pregunta */
    const s1 = gh.leer(principal, S1).toString(), con = datosDe(s1); con.preguntas[0].imgs = [{ src: 'img/supuesto_1/nomina.png' }];
    gh.cambiar(principal, { [S1]: s1.replace(/(id="datos-supuesto">)[\s\S]*?(<\/script>)/, (m, x, y) => x + JSON.stringify(con).replace(/</g, '\\u003c') + y), 'supuestos/img/supuesto_1/nomina.png': PIXEL });
    const pg = a.pg = await pagina(ctx, BASE); await entrar(pg);
    /* En la portada, lo de toda la web está a la vista; dentro de un supuesto, todo en el menú */
    const usar = texto => a.menu(pg, texto), util = async texto => { if (await pg.$('.derecha')) { await pg.click('.cab-volver'); await pg.waitForSelector('.utiles, dialog[open]'); if (await pg.$('dialog[open]')) await ventana(pg, 'No guardar'); } await pg.click('.util >> text=' + texto); }, anadir = async texto => { await pg.click('.izquierda [aria-label="Otras formas de añadir"]'); await pg.click('.menu >> text=' + texto); }, preguntas = async () => (await doc(pg)).datos.preguntas;
    const cuantas = n => pg.waitForFunction(k => document.querySelectorAll('.izquierda .fila-lista').length === k, n), bajar = async fn => { const [d] = await Promise.all([pg.waitForEvent('download'), fn()]); return { nombre: d.suggestedFilename(), texto: fs.readFileSync(await d.path(), 'utf8') }; };
    const deshacer = async n => { await pg.click('[aria-label=Deshacer]'); await cuantas(n); };

    await probar('buscar y cambiar solo en lo marcado, viendo cómo queda, ir al sitio y deshacer', async () => {
        await abrir(pg, 'supuesto_3'); await pestana(pg, 'preguntas'); const antes = JSON.stringify((await doc(pg)).datos); await pg.keyboard.press('Control+F'); await pg.fill('dialog input >> nth=0', 'PLAZO'); await pg.waitForSelector('.resultados .fila-lista:nth-child(3)'); const n = (await pg.$$('.resultados .fila-lista')).length;
        await pg.fill('dialog input >> nth=1', 'término'); if (!/Cambiar los \d+$/.test(await pg.textContent('dialog .v-pie'))) return 'el botón no dice cuántos'; await pg.click('dialog >> text=/^Todos$/'); if (await pg.isEnabled('dialog .v-pie .principal')) return 'deja cambiar sin nada marcado'; await pg.locator('.resultados input').first().check();
        const fila = pg.locator('.resultados .fila-lista').first(); if (!/plazo/i.test(await fila.locator('del').first().textContent()) || await fila.locator('ins').first().textContent() !== 'término') return 'no se ve el antes y el después'; await pg.click('dialog .v-pie .principal'); await pg.waitForFunction(k => document.querySelectorAll('.resultados .fila-lista').length === k, n - 1);
        await pg.locator('.resultados .fila-lista', { hasText: 'E5 · H5' }).locator('text=Ir').click(); await pg.waitForSelector('#tab-enunciados[aria-selected=true]'); const s = (await doc(pg)).sel; if (s.enunciado !== 4 || s.hecho !== 0) return s;                 // en este supuesto cada enunciado tiene un solo hecho: H5 es el primero de E5
        if (JSON.stringify((await doc(pg)).datos) === antes) return 'no ha cambiado nada'; await pg.click('[aria-label=Deshacer]'); await pg.waitForFunction(() => /Deshecho/.test(document.getElementById('estado').textContent)); return JSON.stringify((await doc(pg)).datos) === antes;
    });
    await probar('cambiar algo en todos los supuestos a la vez, y deshacerlo en todos', async () => {
        const cuantas = () => pg.evaluate(async () => { const { llamar } = await import('/editor/js/py.js'); return (await llamar('buscar', { texto: 'LGSS', entera: true })).reduce((n, x) => n + x.sitios.reduce((m, y) => m + y.veces, 0), 0); }), locales = () => pg.evaluate(async () => (await import('/editor/js/proyecto.js')).p.locales.size);
        const n = await cuantas(), l = await locales(), antes = JSON.stringify((await doc(pg)).datos); await pg.keyboard.press('Control+F'); await pg.fill('dialog input >> nth=0', 'LGSS'); await pg.fill('dialog input >> nth=1', 'TRLGSS'); await pg.click('dialog >> text=/^En todos$/'); await pg.check('dialog >> text=Solo palabras enteras');
        const [, veces, supuestos] = await (await pg.waitForFunction(() => /Cambiar los (\d+) en (\d+) supuestos/.exec(document.querySelector('dialog .v-pie').textContent))).jsonValue(); if (+veces !== n) return ['no salen todos', veces, n];
        await pg.uncheck('.en-todos .grupo-lista input >> nth=0'); await pg.click('dialog .v-pie .principal'); await pg.waitForSelector('.noticia >> text=Cambiado «LGSS» por «TRLGSS» en ' + (supuestos - 1) + ' supuestos'); const quedan = await cuantas(); if (!quedan || quedan >= n / 4 || await locales() < supuestos - 1) return ['quedan', quedan, await locales()];
        await pg.click('.noticia >> text=Deshacer'); await pg.waitForSelector('.noticia >> text=/^Deshecho\\.$/'); return await cuantas() === n && await locales() === l && JSON.stringify((await doc(pg)).datos) === antes || [await cuantas(), n, await locales(), l];
    });
    await probar('si se escribe otra cosa mientras busca, lo de antes no se puede cambiar', async () => {
        await pg.keyboard.press('Control+F'); await pg.fill('dialog input >> nth=0', 'plazo'); const uno = 'dialog .v-pie button:has-text("Ir de uno en uno")'; await pg.waitForSelector(uno + ':enabled');
        const vivo = await pg.evaluate(async () => {        // Intro (busca ya) y, sin esperar, otra palabra que no está en ningún sitio
            const e = document.querySelector('dialog input'), b = [...document.querySelectorAll('dialog .v-pie button')].find(x => /uno en uno/.test(x.textContent)); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); e.value = 'xyzzy'; e.dispatchEvent(new Event('input', { bubbles: true }));
            for (const t = Date.now(); Date.now() - t < 700; await new Promise(r => setTimeout(r, 5))) if (!b.disabled) return true; return false;
        });
        await pg.waitForSelector('dialog >> text=No está en ningún sitio'); await ventana(pg, 'Cerrar'); return !vivo;
    });
    await probar('ir de uno en uno, cambiando donde haga falta', async () => {
        await pg.keyboard.press('Control+F'); await pg.fill('dialog input >> nth=0', 'plazo'); await pg.fill('dialog input >> nth=1', 'término'); await pg.waitForFunction(() => /Cambiar los/.test(document.querySelector('dialog .v-pie').textContent)); await ventana(pg, 'Ir de uno en uno'); await pg.waitForSelector('#cadena >> text=/«plazo» en /'); const antes = JSON.stringify((await doc(pg)).datos);
        await pg.click('#cadena >> text=Siguiente ›'); await pg.waitForSelector('#cadena >> text=/^2 de/'); if (JSON.stringify((await doc(pg)).datos) !== antes) return 'cambia sin pedirlo'; await pg.click('#cadena >> text=Cambiar por «término»'); await pg.waitForSelector('#cadena >> text=✔ Cambiado'); const dice = (await pg.textContent('#cadena .crece')); await pg.click('#cadena [aria-label="Dejar la lista"]');
        if (JSON.stringify((await doc(pg)).datos) === antes) return 'no cambia'; await pg.click('[aria-label=Deshacer]'); await pg.waitForFunction(() => /Deshecho/.test(document.getElementById('estado').textContent)); return JSON.stringify((await doc(pg)).datos) === antes || dice;
    });
    await probar('importar pegando, de un CSV de Excel y de un Word', async () => {
        await pestana(pg, 'preguntas'); const n = (await preguntas()).length; await usar('Importar'); await ventana(pg, 'Importar'); await pg.waitForSelector('dialog .error:not([hidden])'); await pg.fill('dialog textarea', 'hola'); await ventana(pg, 'Importar'); await pg.waitForSelector('dialog .error >> text=ninguna pregunta');
        await pg.fill('dialog textarea', '1) ¿Una?\na) no\nb) *sí\nc) quizá\n\n2) ¿Dos?\na) x\nb) y\nc) z\nCorrecta: b, c'); await ventana(pg, 'Importar'); await pg.waitForSelector('dialog >> text=Se han colgado del enunciado'); await ventana(pg, 'Entendido'); await cuantas(n + 2);
        const archivo = async f => { await usar('Importar'); await pg.setInputFiles('dialog input[type=file]', f); await pg.waitForFunction(() => document.querySelector('dialog textarea').value); const t = await pg.inputValue('dialog textarea'); await ventana(pg, 'Importar'); await pg.waitForSelector('dialog >> text=Se han colgado'); await ventana(pg, 'Entendido'); return t; };
        await archivo({ name: 'mias.csv', mimeType: 'text/csv', buffer: Buffer.from('Pregunta;A;B;C;Correcta;Motivación\r\n¿Señal?;uno;dos;tres;C;Artículo 1\r\n', 'latin1') }); await cuantas(n + 3);
        const t = await archivo({ name: 'examen.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: WORD }); await cuantas(n + 4); const l = (await preguntas()).slice(n);
        return /b\) \*dos/.test(t) && l.map(q => q.q + q.correctas).join() === '¿Una?1,¿Dos?1,2,¿Señal?2,¿De Word?1' && l[2].law === 'Artículo 1' || l;
    });
    await probar('exportar las marcadas a CSV y todas a texto', async () => {
        const n = (await preguntas()).length; await pg.locator('.izquierda .fila-lista').nth(n - 2).click(); await pg.waitForFunction(k => document.querySelector('.titulo-ficha').textContent.startsWith('Pregunta ' + k + ' '), n - 1); await pg.locator('.izquierda .fila-lista').nth(n - 1).click({ modifiers: ['Control'] });
        await usar('Exportar'); const x = await bajar(() => ventana(pg, 'Descargar')); await usar('Exportar'); await pg.click('dialog >> text=/^Todas/'); await pg.click('dialog >> text=/^Texto/'); const y = await bajar(() => ventana(pg, 'Descargar'));
        return x.nombre === 'supuesto_3_marcadas.csv' && x.texto.charCodeAt(0) === 0xFEFF && x.texto.trim().split('\r\n').length === 3 && y.nombre === 'supuesto_3.txt' && y.texto.includes(n + ') ¿De Word?') || [x, y.nombre];
    });
    await probar('plantilla, copiar de otro supuesto con su imagen, y repetidas', async () => {
        const n = (await preguntas()).length; await anadir('Desde una plantilla'); await pg.click('dialog >> text=Plazo (días)'); await ventana(pg, 'Crear'); await cuantas(n + 1); if (!(await preguntas()).some(q => q.a[0] === '10 días hábiles')) return 'sin la de plantilla';
        await anadir('Copiar de otro'); await ventana(pg, 'Copiar'); await pg.waitForSelector('dialog .error:not([hidden])'); await pg.selectOption('dialog select >> nth=0', S1); await pg.locator('.resultados input').first().check(); await ventana(pg, 'Copiar'); await cuantas(n + 2); await pg.waitForSelector('.img img:not([hidden])');
        await usar('Preguntas repetidas'); await pg.waitForSelector('.resultados .fila-lista:has-text("100 %")', { timeout: 30000 }); await pg.click('.resultados .fila-lista:has-text("100 %")'); await pg.waitForFunction(() => !document.querySelector('dialog[open]')); const { sel, datos } = await doc(pg); if (datos.preguntas[sel.pregunta].q !== con.preguntas[0].q) return sel;
        await pg.keyboard.press('Control+S'); await pg.waitForSelector('dialog[open], #estado:has-text("Guardado")'); if (await pg.$('dialog[open]')) await ventana(pg, 'Guardar de todas formas'); await guardado(pg); return (await preguntas())[sel.pregunta].imgs[0].src === 'img/supuesto_3/nomina.png' || (await preguntas())[sel.pregunta].imgs;
    });
    await probar('versiones anteriores: comparar, cargar una y deshacer', async () => {
        gh.cambiar(principal, { [S3]: gh.leer(principal, S3).toString().replace('"minutos": ', '"minutos": 1') }, 'Más minutos'); const n = (await preguntas()).length; await usar('Versiones anteriores'); await pg.waitForSelector('.version li >> text=quitada'); const filas = await pg.$$eval('.versiones .fila-lista', l => l.map(x => x.textContent)); if (filas.length !== 2 || !/Más minutos/.test(filas[0])) return filas;
        await pg.locator('.versiones .fila-lista').nth(1).click(); await pg.waitForFunction(() => document.querySelectorAll('.version li').length && !/minutos/.test(document.querySelector('.version').textContent)); await ventana(pg, 'Cargar esta versión'); await ventana(pg, 'Cargarla'); await cuantas(15); const c = (await doc(pg)).datos.config.minutos; await deshacer(n); return c === 30 || c;
    });
    await probar('una versión con una imagen que ya se borró la trae de vuelta', async () => {
        const S2 = 'supuestos/supuesto_2.html', foto = 'supuestos/img/supuesto_2/vieja.png', sin = gh.leer(principal, S2).toString(), d = datosDe(sin); d.preguntas[0].imgs = [{ src: 'img/supuesto_2/vieja.png' }];
        gh.cambiar(principal, { [S2]: sin.replace(/(id="datos-supuesto">)[\s\S]*?(<\/script>)/, (m, x, y) => x + JSON.stringify(d).replace(/</g, '\\u003c') + y), [foto]: PIXEL }, 'Con foto'); gh.cambiar(principal, { [S2]: sin, [foto]: null }, 'Sin foto');
        await pg.keyboard.press('Control+S'); await pg.waitForSelector('dialog[open], #estado:has-text("Guardado")'); if (await pg.$('dialog[open]')) await ventana(pg, 'Guardar de todas formas'); await guardado(pg);
        await usar('Traer lo último publicado'); await pg.waitForFunction(() => !document.querySelector('dialog[open]') && /^(Traído|Abierto)/.test(document.getElementById('estado').textContent)); await abrir(pg, 'supuesto_2'); await pestana(pg, 'preguntas'); await usar('Versiones anteriores'); await pg.click('.versiones .fila-lista >> text=Con foto'); await pg.waitForSelector('.version h3'); await pg.waitForFunction(() => document.querySelectorAll('.version li').length);
        await ventana(pg, 'Cargar esta versión'); await ventana(pg, 'Cargarla'); await pg.waitForSelector('.img img:not([hidden])'); await pg.keyboard.press('Control+S'); await pg.waitForSelector('dialog[open], #estado:has-text("Guardado")'); if (await pg.$('dialog[open]')) await ventana(pg, 'Guardar de todas formas'); await guardado(pg);
        const im = (await preguntas())[0].imgs[0]; return im.src === 'img/supuesto_2/vieja.png' && !im.origen && await pg.$eval('.img img', i => i.naturalWidth) === 1 || im;
    });
    await probar('estadísticas y ayuda', async () => {
        await usar('Estadísticas'); await pg.waitForSelector('dialog .grafico .g-fila'); const barras = await pg.$$eval('dialog .grafico:first-of-type .g-valor', l => l.map(x => x.textContent)); if (!/%/.test(barras[0])) return barras; await pg.click('dialog summary'); await pg.waitForSelector('dialog pre >> text=Letra de la respuesta correcta'); await ventana(pg, 'Cerrar'); await pestana(pg, 'examen'); await pg.keyboard.press('F1'); await pg.waitForSelector('dialog pre >> text=/bloque/i'); const t = await pg.$eval('dialog select', s => s.selectedOptions[0].textContent); await pg.selectOption('dialog select', { label: 'EL MISMO EDITOR, EN LA WEB' }); await pg.waitForSelector('dialog pre >> text=EN QUÉ SE DIFERENCIA'); await ventana(pg, 'Cerrar'); return /COLORES DE LA P/.test(t) || t;
    });
    let f; await probar('el archivo suelto funciona sin la web', async () => {
        await pg.keyboard.press('Control+S'); await pg.waitForSelector('dialog[open], #estado:has-text("Guardado")'); if (await pg.$('dialog[open]')) await ventana(pg, 'Guardar de todas formas'); await guardado(pg); await abrir(pg, 'supuesto_1'); f = await bajar(() => usar('Bajar supuesto completo')); const p2 = await ctx.newPage(), pide = [], errores = []; p2.on('request', r => { if (!/^(data|blob|about):/.test(r.url())) pide.push(r.url()); }); p2.on('pageerror', e => errores.push(e.message));
        await p2.setContent(f.texto); await p2.waitForSelector('.question-card'); const v = await p2.evaluate(() => ({ n: document.querySelectorAll('.question-card').length, radio: getComputedStyle(document.querySelector('.question-card')).borderRadius, letra: document.fonts.size > 0 })); await p2.close();
        const sobra = pide.filter(u => !/academia\.ecap\.es/.test(u)); return f.nombre === 'supuesto_1_completo.html' && v.n === con.preguntas.length && v.radio === '14px' && v.letra && !sobra.length && !errores.filter(e => !/storage/i.test(e)).length || [f.nombre, v, sobra, errores];
    });
    await probar('duplicar: supuesto nuevo con lo mismo y sus imágenes', async () => {
        await usar('Duplicar'); await pg.waitForFunction(() => /\(copia\)/.test(document.querySelector('.cab-titulo').textContent)); const d = await doc(pg); if (d.ruta || !d.sucio || d.datos.preguntas.length !== con.preguntas.length) return d.ruta; await pg.keyboard.press('Control+S'); await pg.fill('dialog input.codigo', 'copia_1'); await ventana(pg, 'Guardar'); await guardado(pg);
        const e = await doc(pg); return e.ruta === 'supuestos/copia_1.html' && e.datos.preguntas[0].imgs[0].src === 'img/copia_1/nomina.png' || [e.ruta, e.datos.preguntas[0].imgs];
    });
    await probar('simulacro: casos enteros, teoría suelta y sin guardar todavía', async () => {
        await util('Pendiente'); await ventana(pg, 'Cerrar'); await pg.click('.inicio-cab >> text=Simulacro…'); await pg.waitForSelector('dialog .dato >> text=sortear'); await pg.click('dialog >> text=Ninguno'); await ventana(pg, 'Generar'); await pg.waitForSelector('dialog .error:not([hidden])'); await pg.click('dialog >> text=/^Todos$/'); await pg.fill('dialog input[type=number] >> nth=0', '6'); await pg.fill('dialog input[type=number] >> nth=1', '1'); await ventana(pg, 'Generar');
        await pg.waitForFunction(() => /^Simulacro/.test(document.querySelector('.cab-titulo').textContent)); const { datos: d, ruta, sucio } = await doc(pg); return !ruta && sucio && d.enunciados.length === 1 && d.preguntas.filter(q => !q.statementId).length === 6 && d.preguntas.some(q => q.statementId === 'E1') || [ruta, d.enunciados.length, d.preguntas.length];
    });
    await probar('impugnaciones: estado, nota y salto a la pregunta exacta', async () => {
        const d = datosDe(gh.leer(principal, S1).toString()); gh.hoja = 'Marca temporal,ID,Supuesto,Pegunta,Impugnacion del usuario\n1/2/2026 10:00:00,I-7,"' + d.config.titulo.replace(/"/g, '""') + '","9. ' + d.preguntas[4].q.replace(/<[^>]*>/g, '').replace(/"/g, '""') + ' ‖ a ‖ b",Es la B\n2/2/2026 10:00:00,I-8,No existe,"1. Nada",Otra cosa\n';
        await util('Pendiente'); await ventana(pg, 'Todas las impugnaciones'); await pg.waitForSelector('.impug >> text=Es la B'); await pg.click('.impug >> text=Es la B'); await pg.fill('.impug-ficha textarea', 'Sí, es la B.'); await pg.click('.impug-ficha >> text=Tiene razón: publicar'); await pg.waitForSelector('.impug-ficha .chip >> text=aceptada'); await pg.waitForFunction(() => /Respuestas a impugnaciones/.test(document.getElementById('noticia').textContent)); if (!/"Sí, es la B\."/.test(gh.leer(principal, 'datos/impugnaciones-datos.js').toString())) return 'no está en la web'; await pg.click('.impug-ficha >> text=Poner nota…'); await pg.fill('dialog[open]:last-of-type input', 'Cambiar la B'); await ventana(pg, 'Aceptar'); await pg.waitForSelector('.impug-ficha >> text=Cambiar la B');
        await pg.selectOption('.impug-arriba select', 'aceptada'); if ((await pg.$$('.impug')).length !== 1) return 'no filtra'; await pg.click('.impug-ficha >> text=Ir a la pregunta'); await pg.waitForFunction(() => location.hash === '#supuesto_1' && /^Pregunta 5 /.test((document.querySelector('.titulo-ficha') || {}).textContent)); const f = env.ALMACEN.fichas.get('i:I-7'); return f.estado === 'aceptada' && f.nota === 'Cambiar la B' || f;
    });
    await probar('poner todo al día: rehace las páginas de una plantilla anterior', async () => {
        await pg.click('.cab-volver'); await pg.waitForSelector('.utiles'); await pg.waitForTimeout(1500); if (await pg.$('.inicio >> text=plantilla anterior')) return 'había atrasados';
        gh.cambiar(principal, { [S1]: gh.leer(principal, S1).toString().replace(/(name="motor-plantilla" content=")\d+/, '$11') }); await usar('Traer lo último publicado'); await pg.waitForFunction(() => !document.querySelector('dialog[open]') && /^(Traído|Abierto)/.test(document.getElementById('estado').textContent)); await pg.click('.aviso-envios >> text=Poner al día…'); await pg.waitForSelector('dialog >> text=supuesto_1'); await ventana(pg, 'Ponerlas al día'); await pg.waitForSelector('dialog >> text=1 página rehecha'); await ventana(pg, 'Entendido');
        if (!/sin publicar/.test(await pg.textContent('.cab-info'))) return await pg.textContent('.cab-info'); await abrir(pg, 'supuesto_1'); return (await doc(pg)).datos.preguntas.length === con.preguntas.length;
    });

    await probar('el completo se cambia en el ordenador y se trae: se ve qué cambia y se puede deshacer', async () => {
        const traer = async texto => { await usar('Importar supuesto completo'); await pg.setInputFiles('dialog input[type=file]', { name: 'mio.html', mimeType: 'text/html', buffer: Buffer.from(texto) }); await pg.waitForSelector('dialog h3, dialog .error'); };
        await traer(f.texto); if (!/Es igual/.test(await pg.textContent('dialog')) || !await pg.isDisabled('dialog .v-pie .principal')) return 'sin tocar: ' + await pg.textContent('dialog'); await ventana(pg, 'Cancelar');
        await traer(f.texto.replace('"titulo": ', '"titulo" ')); if (!/en la línea \d+ del archivo/.test(await pg.textContent('dialog .error'))) return await pg.textContent('dialog .error'); await ventana(pg, 'Cancelar');
        const q = JSON.stringify((await preguntas())[1].q).replace(/</g, '\\u003c'); if (!f.texto.includes(q)) return 'no encuentro la pregunta'; await traer(f.texto.replace(q, '"¿Cambiada en casa?"').replace('</body>', '<p>mío</p></body>'));
        const t = await pg.textContent('dialog'); if (!/También ha cambiado la página/.test(t) || !await pg.locator('dialog ul.cambios li').count()) return t; await ventana(pg, 'Traer los cambios'); await pg.waitForSelector('#estado:has-text("Traído del archivo")');
        const d = (await doc(pg)); if (d.datos.preguntas[1].q !== '¿Cambiada en casa?' || d.ruta !== S1 || !d.datos.preguntas[0].imgs[0].src.startsWith('img/supuesto_1/')) return [d.ruta, d.datos.preguntas[1].q, d.datos.preguntas[0].imgs]; await pg.click('[aria-label=Deshacer]'); await pg.waitForFunction(() => /Deshecho/.test(document.getElementById('estado').textContent)); return (await preguntas())[1].q !== '¿Cambiada en casa?';
    });
    await probar('traído desde la portada, como supuesto nuevo; y la plantilla vacía', async () => {
        await guardado(pg).catch(() => {}); await pg.click('.cab-volver'); await pg.waitForSelector('.utiles, dialog[open]'); if (await pg.$('dialog[open]')) await ventana(pg, 'No guardar'); await pg.waitForSelector('.utiles');
        await pg.click('.inicio-cab >> text=Importar…'); const v = await bajar(() => pg.click('dialog >> text=Bajar una plantilla vacía')); if (v.nombre !== 'plantilla_completo.html') return v.nombre;
        await pg.setInputFiles('dialog input[type=file]', { name: 'mio.html', mimeType: 'text/html', buffer: Buffer.from(f.texto) }); await pg.click('dialog >> text=Hacer con él un supuesto nuevo'); await ventana(pg, 'Crear el supuesto'); await pg.waitForSelector('#estado:has-text("como supuesto nuevo")');
        const d = await doc(pg); if (d.ruta !== null || d.datos.preguntas.length !== con.preguntas.length) return [d.ruta, d.datos.preguntas.length]; await pg.click('.cab-volver'); await ventana(pg, 'No guardar'); await pg.waitForSelector('.utiles'); await abrir(pg, 'supuesto_1'); return true;
    });
    ver('sin errores de JavaScript en todo el recorrido', !pg.errores.filter(e => !/status of 4|serviceWorker|from origin 'null'/.test(e)).length, pg.errores);
    await ctx.close();
};
