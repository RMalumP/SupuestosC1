/* PRUEBAS DEL EDITOR DE LA WEB: lo que es de toda la web (grupo «proyecto» de tests/run.js)
   Normas, menú de inicio, borrar supuestos, juntar cambios y las cuentas de otros editores. */
'use strict';
const { montar, pagina, entrar, ayudas, datosDe } = require('./editor_web.js');

module.exports = async function ({ navegador, BASE, registrar }) {
    const a = ayudas('proyecto', registrar), { ver, probar, doc, abrir, ventana, guardado } = a;
    const { ctx, gh, env } = await montar(navegador, BASE), principal = gh.o.principal, pg = a.pg = await pagina(ctx, BASE); await entrar(pg);

    await probar('normas: añadir una, que no se repita y quitarla', async () => {
        await pg.click('.inicio >> text=Normas'); await pg.waitForSelector('.normas .fila-lista'); const n = (await pg.$$('.normas .fila-lista')).length, poner = async (a, b) => { await pg.fill('.normas .grupo input >> nth=0', a); await pg.fill('.normas .grupo input >> nth=1', b); await pg.click('.normas .grupo .principal'); };
        await poner('Ley Inventada', 'sin código'); await pg.waitForSelector('.normas .error:not([hidden]) >> text=BOE-A'); await poner('Ley Inventada', 'https://www.boe.es/buscar/act.php?id=BOE-A-2099-1'); await pg.waitForFunction(k => document.querySelectorAll('.normas .fila-lista').length === k, n + 1);
        if (!/\(1\)/.test(await pg.textContent('.publicar'))) return await pg.textContent('.publicar'); await pg.click('.normas >> text=Quitar'); await ventana(pg, 'Quitar'); await pg.waitForFunction(k => document.querySelectorAll('.normas .fila-lista').length === k, n); await pg.click('dialog[open] .v-pie >> text=Cerrar'); return (await pg.textContent('.publicar')).trim() === 'Publicar';
    });
    await probar('menú de inicio: mover, editar, deshacer y guardar', async () => {
        await pg.click('.inicio >> text=Menú de inicio'); await pg.waitForSelector('.menu-lista .fila-lista'); const fila = t => pg.locator('.menu-lista .fila-lista', { hasText: t }), nombres = () => pg.$$eval('.menu-lista .nivel-2 .crece', l => l.map(x => x.textContent));
        const a = await nombres(); await fila(a[1]).first().click(); await pg.click('.menu-acciones >> text=▲ Subir'); await pg.waitForFunction(t => document.querySelector('.menu-lista .nivel-2 .crece').textContent === t, a[1]); await pg.click('.menu-acciones >> text=↶ Deshacer'); await pg.waitForFunction(t => document.querySelector('.menu-lista .nivel-2 .crece').textContent === t, a[0]);
        await fila(a[1]).first().dblclick(); await pg.waitForSelector('text=Tarjeta de'); await pg.fill('dialog[open]:last-of-type input >> nth=0', 'TARJETA NUEVA'); await pg.fill('dialog[open]:last-of-type label:has-text("Minutos") >> xpath=../.. >> input', '99'); const desc = await pg.inputValue('dialog[open]:last-of-type label:has-text("Descripción completa") >> xpath=../.. >> input'); await ventana(pg, 'Aceptar'); await fila('TARJETA NUEVA').waitFor();
        await pg.click('text=＋ Sección…'); await pg.fill('dialog[open]:last-of-type input', 'De repaso'); await ventana(pg, 'Aceptar'); await fila('De repaso').waitFor(); await pg.click('text=＋ Grupo dentro…'); await pg.fill('dialog[open]:last-of-type input', 'Finales'); await ventana(pg, 'Aceptar'); await fila('Finales').waitFor();
        await ventana(pg, 'Guardar menú'); await pg.waitForFunction(() => !document.querySelector('dialog[open]')); return /99 minutos/.test(desc) && /\(1\)/.test(await pg.textContent('.publicar')) && (await pg.textContent('.inicio')).includes('TARJETA NUEVA') || desc;
    });
    await probar('el menú cambiado también en GitHub se junta solo', async () => {
        const M = 'datos/supuestos-datos.js', t = gh.leer(principal, M).toString(), otra = /"titulo": "(Tema 7[^"]*)"/.exec(t)[1]; gh.cambiar(principal, { [M]: t.replace(otra, 'CAMBIADO FUERA') });
        await pg.click('text=Más ▾'); await pg.click('text=Traer lo último de GitHub'); await pg.waitForFunction(() => /CAMBIADO FUERA/.test(document.querySelector('.inicio').textContent)); if (!(await pg.textContent('.inicio')).includes('TARJETA NUEVA')) return 'se ha perdido lo de aquí';
        gh.cambiar(principal, { [M]: gh.leer(principal, M).toString().replace('CAMBIADO FUERA', 'OTRA VEZ FUERA') }); await pg.click('.publicar'); await pg.waitForSelector('.archivo >> text=se junta con lo que ha cambiado'); await pg.click('text=/^Directo a la web/'); await pg.waitForSelector('.archivo input:checked'); await ventana(pg, 'Publicar'); await pg.waitForSelector('dialog[open] >> text=sin pasar por otra rama'); await pg.click('dialog[open]:last-of-type .v-pie .principal'); await pg.waitForSelector('text=Los cambios están en camino'); await ventana(pg, 'Entendido');
        const f = gh.leer(principal, M).toString(); return f.includes('OTRA VEZ FUERA') && f.includes('TARJETA NUEVA') && f.includes('"de-repaso"') && f.charCodeAt(0) === 0xFEFF && (await pg.textContent('.publicar')).trim() === 'Publicar';
    });
    await probar('borrar un supuesto: se quita con su tarjeta y se puede recuperar', async () => {
        await abrir(pg, 'supuesto_T8IT'); await pg.click('text=Más ▾'); await pg.click('text=Borrar este supuesto…'); await ventana(pg, 'Borrar'); await pg.waitForSelector('.inicio'); if (await pg.$('[data-ruta*=supuesto_T8IT\\.]')) return 'sigue en la lista';
        await pg.click('.publicar'); await pg.waitForSelector('.archivo >> text=borrado'); await pg.click('.archivo:has-text("borrado") >> text=Descartar'); await pg.click('dialog[open]:last-of-type .v-pie >> text=Descartar'); await pg.waitForFunction(() => !document.querySelector('.archivo'));
        await pg.click('dialog[open] .v-pie >> text=Cerrar'); return !!gh.leer(principal, 'supuestos/supuesto_T8IT.html') && (await pg.textContent('.publicar')).trim() === 'Publicar';
    });

    /* ── otros editores ── */
    let claveAna = ''; const deAna = 'editor-anaperez-' + new Date().toLocaleDateString('sv');
    await probar('la cuenta maestra añade a otra persona y ve sus datos de acceso una vez', async () => {
        await pg.click('.inicio >> text=Editores'); await pg.click('text=＋ Añadir editor'); const f = 'dialog[open]:last-of-type '; await pg.fill(f + 'input[type=text] >> nth=0', 'Ana Pérez'); await pg.fill(f + 'input[type=email]', 'mal'); await ventana(pg, 'Añadir'); await pg.waitForSelector(f + '.error:not([hidden])');
        await pg.fill(f + 'input[type=email]', 'Ana@correo.test'); await pg.click(f + '.v-pie .principal'); await pg.waitForSelector('text=Datos para Ana Pérez'); claveAna = /Contraseña: (\S+)/.exec(await pg.textContent('dialog[open]:last-of-type pre'))[1]; await ventana(pg, 'Hecho'); await pg.waitForSelector('.cuenta >> text=ana@correo.test'); await pg.click('dialog[open] .v-pie >> text=Cerrar');
        return claveAna.length > 18 && !JSON.stringify([...env.ALMACEN.m]).includes(claveAna);
    });
    await probar('esa persona entra, no ve lo de la maestra y publica solo en su rama', async () => {
        const o = await montar(navegador, BASE, { gh, env }), pa = await pagina(o.ctx, BASE); await entrar(pa, claveAna, 'ana@correo.test'); if (await pa.$('.inicio >> text=Editores')) return 've el menú de editores';
        await abrir(pa, 'supuesto_1'); await pa.fill('.una input >> nth=0', 'MEJORA DE ANA'); await pa.keyboard.press('Control+S'); await guardado(pa); await pa.click('.publicar'); await pa.waitForSelector('.archivo input:checked'); const sitios = await pa.$$eval('dialog input[name=destino]', l => l.length); await ventana(pa, 'Publicar'); await pa.waitForSelector('text=hasta que lo revise quien la lleva'); await ventana(pa, 'Entendido');
        await pa.click('text=Más ▾'); await pa.click('text=Cambiar mi contraseña…'); const c = pa.locator('dialog[open] input'); await c.nth(0).fill(claveAna); await c.nth(1).fill('la elegida por ana'); await c.nth(2).fill('la elegida por ana'); await ventana(pa, 'Cambiarla'); await pa.waitForFunction(() => /Contraseña cambiada/.test(document.getElementById('estado').textContent)); const errores = pa.errores; await o.ctx.close();
        return sitios === 1 && gh.refs.has(deAna) && !gh.leer(principal, 'supuestos/supuesto_1.html').toString().includes('MEJORA DE ANA') && !errores.length || [sitios, [...gh.refs.keys()], errores];
    });
    await probar('la maestra lo revisa y lo pasa a la web, aunque la web haya cambiado', async () => {
        const v = () => /"v([\d.]+)"/.exec(gh.leer(principal, 'config/version.js').toString())[1], antes = v(), M = 'datos/supuestos-datos.js'; gh.cambiar(principal, { [M]: gh.leer(principal, M).toString().replace('OTRA VEZ FUERA', 'TERCER CAMBIO'), 'config/version.js': gh.leer(principal, 'config/version.js').toString().replace(antes, '77.7') });
        await pg.click('.inicio >> text=Editores'); await pg.waitForSelector('.cuenta:has-text("' + deAna + '") >> text=Ana Pérez'); await pg.click('.cuenta:has-text("' + deAna + '") >> text=Pasar a la web…'); await pg.waitForSelector('.archivo >> text=se junta con lo que ha cambiado en la web'); await pg.click('dialog[open]:last-of-type .v-pie .principal');
        await pg.waitForFunction(r => !document.querySelector('dialog[open]:nth-of-type(2)') && ![...document.querySelectorAll('.cuenta')].some(x => x.textContent.includes(r)), deAna); await pg.click('dialog[open] .v-pie >> text=Cerrar'); const m = gh.leer(principal, M).toString();
        return datosDe(gh.leer(principal, 'supuestos/supuesto_1.html').toString()).config.titulo === 'MEJORA DE ANA' && m.includes('TERCER CAMBIO') && m.includes('MEJORA DE ANA') && v() === '77.8' && (await pg.textContent('.inicio')).includes('MEJORA DE ANA') || [v()];
    });

    ver('sin errores de JavaScript en todo el recorrido', !pg.errores.filter(e => !/status of 4/.test(e)).length, pg.errores);
    await ctx.close();
};
