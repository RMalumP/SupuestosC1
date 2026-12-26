/* PRUEBAS DEL EDITOR DE LA WEB: los avisos juntos, la fecha de la legislación y cuándo sale en la web (grupo «avisos» de tests/run.js) */
'use strict';
const { montar, pagina, entrar, ayudas, datosDe } = require('./editor_web.js');

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('avisos', registrar), { ver, probar, doc, abrir, estado, ventana } = a, m = await montar(navegador, BASE, { contexto: { viewport: { width: 1440, height: 900 } } }), pg = a.pg = await pagina(m.ctx, BASE), principal = m.gh.o.principal;
    const plano = d => d.preguntas.map(q => q.law.replace(/<[^>]*>/g, '')).join('\n'), locales = () => pg.evaluate(async () => [...(await import('/editor/js/proyecto.js')).p.locales.keys()]), dice = t => pg.waitForFunction(x => new RegExp(x).test(document.getElementById('estado').textContent), t);
    const enPregunta = n => pg.waitForFunction(k => (document.querySelector('.titulo-ficha') || document.body).textContent.startsWith('Pregunta ' + k + ' '), n), grupo = t => pg.locator('.avisos .de-grupo', { hasText: t }), cosas = async () => +(/\d+/.exec(await pg.textContent('.b-avisos')) || [0])[0];
    const mirar = async () => { await pg.click('.b-avisos'); await pg.waitForSelector('.avisos details'); };
    await entrar(pg); await abrir(pg, 'supuesto_EX01E'); await pg.waitForSelector('.b-avisos.aviso');

    /* ── los avisos ── */
    await probar('las citas sin enlace salen por grupos, y el número de la cabecera cuenta grupos', async () => {
        const n = await cosas(); await mirar(); const t = await pg.textContent('.avisos'); return n >= 2 && n < 9 && /\d+ citas sin enlace al BOE, en \d+ preguntas/.test(t) && await grupo('solo nombra una').count() === 1 && await grupo('normas europeas').count() === 1 && await grupo('varias leyes').count() === 1 || [n, t.slice(0, 400)];
    });
    let quedaban;
    await probar('las que solo pueden ser de una ley se enlazan juntas; la que se quita se queda, y el texto no cambia', async () => {
        const antes = plano((await doc(pg)).datos), n = quedaban = +/Enlazar las (\d+)/.exec(await grupo('solo nombra una').textContent())[1]; await grupo('solo nombra una').locator('button.accion').click();
        const casillas = pg.locator('.citas input[type=checkbox]'); if (await casillas.count() !== n) return ['no están todas', await casillas.count(), n]; await casillas.nth(1).uncheck(); await pg.click('dialog:last-of-type >> text=Enlazar las ' + (n - 1));
        await grupo('Una no dice la ley').waitFor(); const d = (await doc(pg)).datos, l = d.preguntas.map(q => q.law).join('\n'); return plano(d) === antes && (l.match(/<span class="ley-BOE-A-\d+-\d+">/g) || []).length === n - 1 || 'ha cambiado el texto, o no las ha marcado';
    });
    await probar('se deshace de una vez', async () => { await pg.click('.avisos .v-pie >> text=Cerrar'); await pg.click('.cabecera [aria-label^=Deshacer]'); await dice('Deshecho'); const l = (await doc(pg)).datos.preguntas.map(q => q.law).join(); await pg.click('.cabecera [aria-label^=Rehacer]'); await dice('Rehecho'); return !l.includes('ley-BOE'); });
    await probar('«Están bien así»: ese grupo ya no sale, tampoco al volver a abrir el supuesto', async () => {
        const n = await cosas(); await mirar(); await grupo('normas europeas').locator('text=Están bien así').click(); await grupo('normas europeas').waitFor({ state: 'detached' }); if (!/ya dados? por buenos?/.test(await pg.textContent('.callados'))) return 'no dice que hay callados';
        await pg.click('.avisos .v-pie >> text=Cerrar'); await pg.waitForFunction(k => +/\d+/.exec(document.querySelector('.b-avisos').textContent)[0] === k, n - 1); await pg.waitForFunction(() => /Sin publicar|Publicar/.test(document.querySelector('.cabecera').textContent)); await abrir(pg, 'supuesto_EX01E'); await pg.waitForFunction(k => +(/\d+/.exec(document.querySelector('.b-avisos').textContent) || [])[0] === k, n - 1);
    });
    await probar('y se pueden volver a ver', async () => { await mirar(); await pg.click('.callados button'); await grupo('normas europeas').waitFor(); });
    await probar('dos preguntas parecidas, una al lado de la otra; si son distintas, no vuelve a salir', async () => {
        await pg.locator('.avisos >> text=Comparar las dos ›').first().click(); await pg.waitForSelector('.dos-preguntas'); const [x, y] = await pg.locator('.dos-preguntas section').evaluateAll(l => l.map(s => s.getBoundingClientRect().left)), r = await pg.locator('.dos-preguntas ins').count(), n = await pg.locator('.avisos .hallazgo').count();
        await ventana(pg, 'Son distintas'); await pg.waitForFunction(k => document.querySelectorAll('.avisos .hallazgo').length === k, n - 1); return y > x + 300 && r > 0 || [x, y, r];
    });
    await probar('«Mirarlas» las recorre de pregunta en pregunta, y desde allí se dice de qué ley es', async () => {
        await grupo('varias leyes').locator('text=Mirarlas').click(); await pg.waitForSelector('#cadena >> text=1 de '); const n = +/Pregunta (\d+)/.exec(await pg.textContent('#cadena'))[1]; await enPregunta(n); const b = pg.locator('.problemas .de-que-ley').first(), ley = await b.locator('.filtro-chip').first().textContent(), cuantas = await pg.locator('.problemas .de-que-ley').count();
        await b.locator('.filtro-chip').first().click(); await pg.waitForFunction(k => document.querySelectorAll('.problemas .de-que-ley').length === k, cuantas - 1); const l = (await doc(pg)).datos.preguntas[n - 1].law; await pg.click('#cadena >> text=Siguiente'); await pg.waitForSelector('#cadena >> text=2 de '); return ley.length > 1 && /ley-BOE-A-/.test(l) || [ley, l];
    });
    await probar('«Otra…»: de cualquiera de Normas, buscándola por su nombre', async () => {
        await pg.locator('.problemas .de-que-ley .enlace').first().click(); await pg.fill('dialog input[type=search]', 'autón'); const t = await pg.textContent('dialog .fila-lista >> nth=0'); await pg.press('dialog input[type=search]', 'Enter'); await pg.waitForFunction(async () => { const { doc } = await import('/editor/js/documento.js'); return /ley-BOE-A-2007-13409/.test(doc.datos.preguntas[doc.sel.pregunta].law); }); return /LETA/.test(t) || t;
    });

    /* ── la fecha de la legislación ── */
    const EX = 'supuestos/supuesto_EX02E.html', ambito = async r => pg.evaluate(async x => (await (await import('/editor/js/py.js')).llamar('citas_de_todos')).preguntas.find(q => q.ruta === x).fecha, r), aPendiente = async () => { await pg.click('.util >> text=Pendiente'); await pg.click('dialog .filtros >> text=sin fecha'); await pg.waitForSelector('.fechas input'); };
    await probar('desde «Pendiente», la fecha de varios supuestos de una vez; a un examen le propone la suya', async () => {
        await pg.click('.cab-volver'); await pg.waitForFunction(() => /\d/.test((document.querySelector('.util .numero, .util b, .util span') || document.body).textContent)); await pg.waitForTimeout(1500); await aPendiente(); const n = await pg.locator('.fechas input').count(), v = await pg.locator('.fechas input').evaluateAll(l => l.map(x => x.value)), vacias = v.filter(x => !x).length; if (!v.includes('2025-01-25') || !vacias) return v;
        await pg.locator('.fechas input').nth(v.indexOf('')).fill('2026-12-21'); await pg.click('dialog >> text=Repetir el 21 de diciembre de 2026'); await pg.click('dialog >> text=Poner la fecha en ' + n + ' supuestos'); await pg.waitForSelector('#noticia >> text=Fecha puesta en ' + n); const l = await locales();
        return l.filter(x => /^supuestos\//.test(x)).length >= n && await ambito(EX) === '20250125' || [n, l, await ambito(EX)];
    });
    await probar('y se deshace en todos', async () => { await pg.waitForFunction(() => !document.querySelector('.fechas')); await ventana(pg, 'Cerrar'); await pg.click('#noticia >> text=Deshacer'); await pg.waitForSelector('#noticia >> text=Deshecho'); const l = await locales(); return !l.includes(EX) && await ambito(EX) === '' || l; });
    await probar('en el supuesto abierto se pone sin perder lo que se está escribiendo', async () => {
        await abrir(pg, 'supuesto_EX02E'); await a.escribir(pg, 0, 'A medio escribir'); await a.menu(pg, 'Pendiente en todos los supuestos'); await pg.click('dialog .filtros >> text=sin fecha'); const f = pg.locator('.fechas input'), v = await f.evaluateAll(l => l.map(x => x.value)); for (let i = 0; i < v.length; i++) if (v[i] && v[i] !== '2025-01-25') await f.nth(i).fill('');
        await pg.click('dialog >> text=Poner la fecha en un supuesto'); await pg.waitForFunction(async () => /Legislación a 25 de enero de 2025$/.test((await import('/editor/js/documento.js')).doc.datos.config.ambito)); await ventana(pg, 'Cerrar'); return /A medio escribir/.test((await doc(pg)).datos.preguntas[0].q);
    });

    /* ── cuándo sale en la web ── */
    let enLaWeb = 'v0.1'; await m.ctx.route('**/config/version.js', r => r.fulfill({ contentType: 'text/javascript', body: 'self.SUPC1_VERSION = "' + enLaWeb + '";' })); await pg.evaluate(async () => Object.assign((await import('/editor/js/salida.js')).tiempos, { primera: 200, cada: 200, tarde: 700 }));
    await probar('al publicar dice que está saliendo, y «Ya se ve en la web» cuando la web da la versión nueva', async () => {
        await pg.click('.publicar'); await pg.waitForSelector('#noticia >> text=Saliendo en la web'); if (await pg.isVisible('#noticia >> text=Verlo en la web')) return 'deja verlo antes de tiempo'; const v = /v\d+\.\d+/.exec(await pg.textContent('#noticia'))[0];
        await pg.waitForSelector('#noticia >> text=tardando más de lo normal'); enLaWeb = v; await pg.waitForSelector('#noticia >> text=Ya se ve en la web'); const u = await pg.getAttribute('#noticia a', 'href'); return u.endsWith('/' + EX) && /Legislación a 25 de enero de 2025/.test(datosDe(m.gh.leer(principal, EX).toString()).config.ambito) || u;
    });
    await probar('si el aviso ya se ha cerrado, lo dice abajo', async () => {
        await a.escribir(pg, 0, 'Otra vez'); await pg.waitForFunction(() => !document.querySelector('.publicar').disabled); await pg.click('.publicar'); await pg.waitForSelector('#noticia >> text=Saliendo en la web'); const v = /v\d+\.\d+/.exec(await pg.textContent('#noticia'))[0]; await pg.click('#noticia [aria-label="Cerrar el aviso"]'); enLaWeb = v; await dice('Ya se ve en la web'); return /Examen extraordinario/i.test(await estado(pg)) || await estado(pg);
    });
    ver('sin errores de JavaScript', !pg.errores.filter(e => !/status of (4|501)|serviceWorker|from origin 'null'/.test(e)).length, pg.errores); await m.ctx.close();
};
