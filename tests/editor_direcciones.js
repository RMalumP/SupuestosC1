/* PRUEBAS DEL EDITOR DE LA WEB: las direcciones de prueba, /prueba1 a /prueba5 (grupo «direcciones» de tests/run.js) */
'use strict';
const path = require('path');
const { montar, pagina, entrar, ayudas } = require('./editor_web.js');
const { crearGitHub, archivosDelProyecto } = require('./falso_github.js');
const API = 'https://editor-api.supuestosc1.com';

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('direcciones', registrar), { ver, probar, abrir, menu, ventana, titulo } = a, guardado = p => p.waitForFunction(() => !document.title.startsWith('●'), null, { timeout: 15000 });
    const RAIZ = path.resolve(__dirname, '..'), toda = Object.assign(archivosDelProyecto(RAIZ, ['supuestos', 'datos', 'config', 'js', 'css', 'fuentes', 'icons', 'resultados', 'impugnaciones']), Object.fromEntries(['index.html', 'mi-estudio.html', 'practicar.html'].map(f => [f, require('fs').readFileSync(path.join(RAIZ, f))])));
    /* Dos supuestos ocultos, siempre los mismos: los que lo estén de verdad cambian al publicarlos */
    const MENU = 'datos/supuestos-datos.js'; toda[MENU] = toda[MENU].toString().replace(/^.*"archivo": "supuesto_T8ITI{1,2}".*$/gm, l => l.replace(/, "publicado": "[^"]*"|, "oculto": true/g, '').replace(/\}(,?)\s*$/, ', "oculto": true}$1'));
    const gh = crearGitHub({ archivos: toda }), m = await montar(navegador, BASE, { gh, contexto: { viewport: { width: 1366, height: 800 } } }), pg = a.pg = await pagina(m.ctx, BASE); await entrar(pg);
    await m.ctx.route(u => u.href.split('?')[0] === BASE + MENU, r => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: toda[MENU] }));      // la web normal, con el mismo menú
    const fuera = []; m.ctx.on('request', r => { if (/docs\.google\.com\/forms/.test(r.url())) fuera.push(r.url()); });
    const alumno = async (ctx, ruta) => { const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errores = []; p.on('pageerror', e => p.errores.push(e.message)); await p.goto(BASE + ruta); return p; }, tarjetas = p => p.locator('#menu-supuestos .supuesto-card').count();
    const fila = n => '.pruebas [data-prueba="' + n + '"]', ventana2 = t => pg.click('dialog:last-of-type .v-pie button:has-text("' + t + '")'); let normales = 0;

    await probar('se prepara la primera, con su PIN y un supuesto oculto elegido, y queda encendida', async () => {
        await pg.click('.util >> text=Direcciones de prueba'); await pg.waitForSelector(fila(5)); await pg.click(fila(1) + ' >> text=Preparar…'); await pg.fill('dialog:last-of-type input >> nth=0', 'Tema 8');
        await pg.fill('dialog:last-of-type input.codigo', '12'); await pg.click('dialog:last-of-type >> text=Guardar y encender'); if (!/entre 4 y 8/.test(await pg.textContent('dialog:last-of-type .error:not([hidden])'))) return 'admite un PIN corto';
        await pg.fill('dialog:last-of-type input.codigo', '4812'); await pg.click('.pruebas-ocultos label >> nth=0'); await pg.click('dialog:last-of-type >> text=Guardar y encender'); await pg.waitForSelector(fila(1) + ' >> text=encendida');
        const t = await pg.textContent(fila(1)); return /Tema 8/.test(t) && /PIN 4812/.test(t) && /1 supuesto oculto/.test(t) || t;
    });
    await probar('en su dirección pide el PIN, y con él se ve el menú con ese supuesto de más', async () => {
        const w = await alumno(m.ctx, ''); normales = await tarjetas(w); await w.close(); const p = await alumno(m.ctx, 'Prueba1'); await p.waitForSelector('#pin'); if (p.url() !== API + '/prueba1/') return p.url();
        await p.fill('#pin', '1111'); await p.click('button'); await p.waitForSelector('.mal'); await p.fill('#pin', '4812'); await p.click('button'); await p.waitForSelector('#menu-supuestos .supuesto-card'); const n = await tarjetas(p); if (n !== normales + 1) return [n, normales];
        if (!/Prueba 1 · Tema 8/.test(await p.textContent('#barra-prueba'))) return 'sin la barra'; if (p.errores.length) return p.errores; await p.close();
    });
    await probar('un examen de prueba se corrige pero no se manda a ninguna parte, y el progreso no se mezcla', async () => {
        const p = await alumno(m.ctx, 'prueba1/supuestos/supuesto_1.html'), bloqueos = []; p.on('console', c => { if (/form-action/.test(c.text())) bloqueos.push(c.text()); }); await p.waitForFunction(() => typeof evaluateExam === 'function' && window.SupC1);
        await p.evaluate(() => { selectAnswer(0, 0); evaluateExam(true); }); await p.waitForFunction(() => evaluated); await p.waitForTimeout(1800); const fallo = p.errores.length ? p.errores : fuera.length ? fuera : !bloqueos.length ? 'no ha intentado mandarlo' : null, suyo = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('supc1:prog:')).join()); await p.close();
        if (fallo) return fallo; const w = await alumno(m.ctx, ''), x = await w.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('supc1:prog:')).join()); await w.close(); return suyo !== '' && x === '' || [suyo, x];
    });
    await probar('sin PIN y con lo que hay sin publicar: se ve ahí y no en la web ni en GitHub', async () => {
        await ventana(pg, 'Cerrar'); await abrir(pg, 'supuesto_1'); await titulo(pg, 'Alcántara en pruebas'); await guardado(pg); const antes = gh.refs.get(gh.o.principal); await menu(pg, 'Direcciones de prueba'); await pg.click(fila(2) + ' >> text=Preparar…'); await pg.click('dialog:last-of-type >> text=Todos, también los que ocultes'); await pg.click('dialog:last-of-type label:has(input[value=ahora])'); await pg.click('dialog:last-of-type >> text=Guardar y encender'); await pg.waitForSelector(fila(2) + ' >> text=sin PIN');
        if (!/todos los ocultos \+ \d+ cambios? sin publicar/.test(await pg.textContent(fila(2)))) return await pg.textContent(fila(2)); const p = await alumno(m.ctx, 'prueba2/supuestos/supuesto_1.html'); await p.waitForSelector('#barra-prueba'); const t = await p.content(); await p.goto(BASE + 'prueba2'); await p.waitForSelector('#menu-supuestos .supuesto-card'); const n = await tarjetas(p); await p.close();
        return /Alcántara en pruebas/.test(t) && n > normales + 1 && gh.refs.get(gh.o.principal) === antes || [t.length, n, normales];
    });
    await probar('los temas, encendidos solo en esa prueba y con la parte del simulacro que se elija', async () => {
        await ventana(pg, 'Cerrar'); await menu(pg, 'Direcciones de prueba'); await pg.click(fila(4) + ' >> text=Preparar…'); await pg.selectOption('[aria-label="Los temas en esta prueba"]', 'general'); await pg.click('dialog:last-of-type >> text=Guardar y encender'); await pg.waitForSelector(fila(4) + ' >> text=temas encendidos');
        const p = await alumno(m.ctx, 'prueba4/practicar.html'); await p.waitForSelector('#sim-form .sim-temas'); const n = [await p.locator('#sim-form input[value^=S]').count(), await p.locator('#sim-form input[value^=G]').count() > 15, await p.locator('.aviso-prueba').count()]; if (p.errores.length) return p.errores; await p.close();
        const w = await alumno(m.ctx, 'practicar.html'); await w.waitForSelector('#articulo'); await w.waitForTimeout(600); n.push(await w.isVisible('#simulacro')); await w.close(); await pg.click(fila(4) + ' >> text=Cambiar…'); n.push(await pg.inputValue('[aria-label="Los temas en esta prueba"]')); await ventana2('Cancelar');
        return n.join() === '0,true,0,false,general' || n;
    });
    await probar('otra versión de la web, y apagar una dirección', async () => {
        gh.cambiar('funcion/nueva', { 'index.html': '<!doctype html><body><p id="nueva">Función nueva</p></body>' }); await ventana(pg, 'Cerrar'); await menu(pg, 'Direcciones de prueba'); await pg.click(fila(3) + ' >> text=Preparar…'); await pg.selectOption('[aria-label="Versión de la web"]', 'funcion/nueva'); await pg.click('dialog:last-of-type >> text=Guardar y encender'); await pg.waitForSelector(fila(3) + ' >> text=encendida');
        const p = await alumno(m.ctx, 'prueba3'); await p.waitForSelector('#nueva'); await pg.click(fila(3) + ' >> text=Apagar'); await pg.waitForSelector(fila(3) + ' >> text=apagada'); await p.goto(BASE + 'prueba3'); await p.waitForSelector('text=no está en marcha'); await p.goto(BASE + 'no-existe'); await p.waitForSelector('text=Esta página no existe'); await p.close();
    });
    await probar('caducidad: una semana si no se toca, se puede poner otra fecha, y al pasar se dice y se vuelve a encender', async () => {
        const t = await pg.textContent(fila(1)); if (!/Se apaga sola el /.test(t)) return t; await pg.click(fila(1) + ' >> text=Cambiar…'); if (await pg.inputValue('dialog:last-of-type label:has-text("Cuánto dura") >> xpath=../.. >> select') !== 'fecha') return 'no recuerda la fecha';
        await pg.fill('[aria-label="Día y hora en que caduca"]', '2020-01-01T10:00'); await pg.click('dialog:last-of-type .v-pie .principal'); if (!/no hayan pasado/.test(await pg.textContent('dialog:last-of-type .error:not([hidden])'))) return 'admite una fecha pasada'; await ventana2('Cancelar');
        const k = 'x:1', f = await m.env.ALMACEN.get(k, 'json'); await m.env.ALMACEN.put(k, JSON.stringify(Object.assign(f, { caduca: Date.now() - 60000 }))); const p = await alumno(m.ctx, 'prueba1'); await p.waitForSelector('text=Esta prueba ha terminado'); await p.close();
        await ventana(pg, 'Cerrar'); await menu(pg, 'Direcciones de prueba'); await pg.waitForSelector(fila(1) + ' >> text=caducada'); await pg.click(fila(1) + ' >> text=Encender'); await pg.selectOption('dialog:last-of-type select >> nth=0', ''); await pg.click('dialog:last-of-type >> text=Guardar y encender'); await pg.waitForSelector(fila(1) + ' >> text=Sin caducidad');
    });
    const errores = pg.errores.filter(e => !/status of (4|50)|serviceWorker|from origin 'null'/.test(e)); ver('sin errores de JavaScript', !errores.length, errores); await m.ctx.close();

    const v = await montar(navegador, BASE, {}); await v.ctx.route(/editor-api.*\/pruebas$/, r => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"error":"ruta","mensaje":"Esa dirección no existe."}' })); const pv = a.pg = await pagina(v.ctx, BASE); await entrar(pv);
    await probar('con un servidor sin poner al día se dice qué falta', async () => { await pv.click('.util >> text=Direcciones de prueba'); await pv.waitForSelector('.pruebas .error'); return /ponerlo al día/.test(await pv.textContent('.pruebas .error')); });
    await v.ctx.close();
};
