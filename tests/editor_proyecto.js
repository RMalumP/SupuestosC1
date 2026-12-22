/* PRUEBAS DEL EDITOR DE LA WEB: lo que es de toda la web (grupo «proyecto» de tests/run.js)
   Normas, menú de inicio, borrar supuestos, juntar cambios y las cuentas de otros editores. */
'use strict';
const { montar, pagina, entrar, ayudas, datosDe, CLAVE, JEFA } = require('./editor_web.js');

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
        await a.menu(pg, 'Traer lo último publicado'); await pg.waitForFunction(() => /CAMBIADO FUERA/.test(document.querySelector('.inicio').textContent)); if (!(await pg.textContent('.inicio')).includes('TARJETA NUEVA')) return 'se ha perdido lo de aquí';
        gh.cambiar(principal, { [M]: gh.leer(principal, M).toString().replace('CAMBIADO FUERA', 'OTRA VEZ FUERA') }); await pg.click('.publicar-mas'); await pg.waitForSelector('.archivo >> text=se junta con lo que ha cambiado'); await pg.click('dialog >> text=Que salga en la web'); await pg.waitForSelector('.archivo input:checked'); await ventana(pg, 'Publicar en la web'); await pg.waitForSelector('#noticia >> text=Publicado: Menú de inicio');
        const f = gh.leer(principal, M).toString(); return f.includes('OTRA VEZ FUERA') && f.includes('TARJETA NUEVA') && f.includes('"de-repaso"') && f.charCodeAt(0) === 0xFEFF && (await pg.textContent('.publicar')).trim() === 'Publicar';
    });
    await probar('borrar un supuesto: se quita con su tarjeta y se puede recuperar', async () => {
        await abrir(pg, 'supuesto_T8IT'); await a.menu(pg, 'Borrar este supuesto…'); await ventana(pg, 'Borrar'); await pg.waitForSelector('.inicio'); if (await pg.$('[data-ruta*=supuesto_T8IT\\.]')) return 'sigue en la lista';
        await pg.click('.publicar-mas'); await pg.waitForSelector('.archivo >> text=borrado'); await pg.click('.archivo:has-text("borrado") >> text=Descartar'); await pg.click('dialog[open]:last-of-type .v-pie >> text=Descartar'); await pg.waitForFunction(() => !document.querySelector('.archivo'));
        await pg.click('dialog[open] .v-pie >> text=Cerrar'); return !!gh.leer(principal, 'supuestos/supuesto_T8IT.html') && (await pg.textContent('.publicar')).trim() === 'Publicar';
    });

    /* ── otros editores ── */
    let claveAna = ''; const deAna = 'editor-anaperez-' + new Date().toLocaleDateString('sv');
    await probar('la cuenta maestra añade a otra persona y ve sus datos de acceso una vez', async () => {
        await pg.click('.inicio >> text=Editores'); await pg.click('text=＋ Añadir editor'); const f = 'dialog[open]:last-of-type '; await pg.fill(f + 'input[type=text] >> nth=0', 'Ana Pérez'); await pg.fill(f + 'input[type=email]', 'mal'); await ventana(pg, 'Añadir'); await pg.waitForSelector(f + '.error:not([hidden])');
        await pg.fill(f + 'input[type=email]', 'Ana@correo.test'); if (!await pg.locator(f + 'label:has-text("Te manda los cambios") input').isChecked()) return 'lo normal es que mande los cambios'; await pg.locator(f + 'label:has-text("Publica en su rama") input').check(); await pg.click(f + '.v-pie .principal'); await pg.waitForSelector('text=Datos para Ana Pérez'); claveAna = /Contraseña: (\S+)/.exec(await pg.textContent('dialog[open]:last-of-type pre'))[1]; await ventana(pg, 'Hecho'); await pg.waitForSelector('.cuenta >> text=ana@correo.test'); await pg.click('dialog[open] .v-pie >> text=Cerrar');
        return claveAna.length > 18 && !JSON.stringify([...env.ALMACEN.m]).includes(claveAna);
    });
    await probar('esa persona entra, no ve lo de la maestra y publica solo en su rama', async () => {
        const o = await montar(navegador, BASE, { gh, env }), pa = await pagina(o.ctx, BASE); await entrar(pa, claveAna, 'ana@correo.test'); if (await pa.$('.inicio >> text=Editores')) return 've el menú de editores';
        await abrir(pa, 'supuesto_1'); await a.titulo(pa, 'MEJORA DE ANA'); await pa.keyboard.press('Control+S'); await guardado(pa); await pa.click('.publicar'); await pa.waitForSelector('.archivo input:checked'); const sitios = await pa.$$eval('dialog input[name=destino]', l => l.length); await ventana(pa, 'Dejar para revisar'); await pa.waitForSelector('#noticia >> text=hasta que lo revise quien la lleva');
        await pa.click('.cab-volver'); await pa.click('.util >> text=Cambiar mi contraseña'); const c = pa.locator('dialog[open] input'); await c.nth(0).fill(claveAna); await c.nth(1).fill('la elegida por ana'); await c.nth(2).fill('la elegida por ana'); await ventana(pa, 'Cambiarla'); await pa.waitForFunction(() => /Contraseña cambiada/.test(document.getElementById('estado').textContent)); const errores = pa.errores; await o.ctx.close();
        return sitios === 1 && gh.refs.has(deAna) && !gh.leer(principal, 'supuestos/supuesto_1.html').toString().includes('MEJORA DE ANA') && !errores.length || [sitios, [...gh.refs.keys()], errores];
    });
    await probar('si le caduca la sesión a medias, sigue donde estaba sin perder nada', async () => {
        const o = await montar(navegador, BASE, { gh, env }), pa = await pagina(o.ctx, BASE); await entrar(pa, 'la elegida por ana', 'ana@correo.test'); await abrir(pa, 'supuesto_2'); await a.titulo(pa, 'A MEDIO ESCRIBIR'); const k = env.ALMACEN.m.get('k:ana@correo.test'); await env.ALMACEN.put('k:ana@correo.test', JSON.stringify(Object.assign(JSON.parse(k), { v: 'otra' })));
        await a.menu(pa, 'Traer lo último publicado'); await pa.waitForSelector('dialog[open] input[type=password]'); const correo = await pa.inputValue('dialog[open] input[type=email]'); await pa.fill('dialog[open] input[type=password]', 'la elegida por ana'); await pa.click('dialog[open] form button[type=submit]'); await pa.waitForFunction(() => /últim/.test(document.getElementById('estado').textContent));
        const d = await doc(pa); await o.ctx.close(); return correo === 'ana@correo.test' && d.datos.config.titulo === 'A MEDIO ESCRIBIR' || [correo, d.sucio, d.datos && d.datos.config.titulo];
    });
    await probar('la maestra puede exigirle también su cuenta de Google', async () => {
        const f = 'dialog[open]:last-of-type ', marcar = async si => { await pg.click('.inicio >> text=Editores'); await pg.click('[aria-label="Cambiar la cuenta de Ana Pérez"]'); await pg.locator(f + 'label:has-text("Exigir también")').locator('input').setChecked(si); await ventana(pg, 'Guardar'); await pg.waitForFunction(x => !!document.querySelector('.cuenta .chip') && [...document.querySelectorAll('.cuenta .chip')].some(c => c.textContent === 'con Google') === x, si); await pg.click('dialog[open] .v-pie >> text=Cerrar'); };
        await marcar(true); const o = await montar(navegador, BASE, { gh, env, sinGoogle: true }), pa = a.pg = await pagina(o.ctx, BASE), clave = async () => { await pa.fill('input[type=password]', 'la elegida por ana'); await pa.click('form button[type=submit]'); };
        await pa.fill('input[type=email]', 'ana@correo.test'); await clave(); await pa.waitForSelector('.paso-google >> text=falta entrar en Google', { ignoreCase: true }); o.google.cuenta = 'ana@correo.test'; await pa.click('text=Entrar con Google'); await pa.waitForSelector('text=Google conectado'); await clave(); await pa.waitForSelector('.tarjeta', { timeout: 60000 }); await o.ctx.close(); a.pg = pg;
        await marcar(false); return JSON.parse(env.ALMACEN.m.get('c:ana@correo.test')).google === false;
    });
    await probar('la maestra lo revisa y lo pasa a la web, aunque la web haya cambiado', async () => {
        const v = () => /"v([\d.]+)"/.exec(gh.leer(principal, 'config/version.js').toString())[1], antes = v(), M = 'datos/supuestos-datos.js'; gh.cambiar(principal, { [M]: gh.leer(principal, M).toString().replace('OTRA VEZ FUERA', 'TERCER CAMBIO'), 'config/version.js': gh.leer(principal, 'config/version.js').toString().replace(antes, '77.7') });
        await pg.click('.inicio >> text=Editores'); await pg.waitForSelector('.cuenta:has-text("' + deAna + '") >> text=Ana Pérez'); await pg.click('.cuenta:has-text("' + deAna + '") >> text=Pasar a la web…'); await pg.waitForSelector('.archivo >> text=se junta con lo que ha cambiado en la web'); await pg.click('dialog[open]:last-of-type .v-pie .principal');
        await pg.waitForFunction(r => !document.querySelector('dialog[open]:nth-of-type(2)') && ![...document.querySelectorAll('.cuenta')].some(x => x.textContent.includes(r)), deAna); await pg.click('dialog[open] .v-pie >> text=Cerrar'); const m = gh.leer(principal, M).toString();
        return datosDe(gh.leer(principal, 'supuestos/supuesto_1.html').toString()).config.titulo === 'MEJORA DE ANA' && m.includes('TERCER CAMBIO') && m.includes('MEJORA DE ANA') && v() === '77.8' && (await pg.textContent('.inicio')).includes('MEJORA DE ANA') || [v()];
    });

    /* ── un editor que no sube nada a GitHub ── */
    const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), S6 = 'supuestos/supuesto_tema6.html', S7 = 'supuestos/supuesto_tema7.html', ANA2 = ['la elegida por ana', 'ana@correo.test'];
    const deCuenta = '.cuenta:has-text("te lo ha mandado")', enviar = async p => { await p.keyboard.press('Control+S'); await p.waitForSelector('dialog[open], #estado:has-text("Guardado")'); if (await p.$('dialog[open]')) await ventana(p, 'Guardar de todas formas'); await guardado(p); await p.click('.publicar'); await p.waitForSelector('.archivo input:checked'); await ventana(p, 'Enviar'); await p.waitForFunction(() => /^Enviado/.test(document.getElementById('estado').textContent)); };
    let pa = null, oa = null; const M_ = 'datos/supuestos-datos.js';
    await probar('a quien «te manda los cambios» no le sale publicar, y no toca GitHub', async () => {
        await pg.click('.inicio >> text=Editores'); await pg.click('[aria-label="Cambiar la cuenta de Ana Pérez"]'); await pg.locator('dialog[open]:last-of-type label:has-text("Te manda los cambios") input').check(); await ventana(pg, 'Guardar'); await pg.waitForSelector('.cuenta .chip >> text=te manda los cambios'); await pg.click('dialog[open] .v-pie >> text=Cerrar');
        oa = await montar(navegador, BASE, { gh, env }); pa = a.pg = await pagina(oa.ctx, BASE); await entrar(pa, ...ANA2); await abrir(pa, 'supuesto_tema6'); await a.pestana(pa, 'preguntas'); await a.escribir(pa, 0, 'LA PREGUNTA QUE MANDA ANA'); await pa.locator('.derecha input[type=file]').first().setInputFiles({ name: 'foto de ana.png', mimeType: 'image/png', buffer: PIXEL }); await pa.waitForSelector('.img img');
        const antes = gh.peticiones.length, ramas = gh.refs.size, cabeza = gh.refs.get(principal); await enviar(pa); a.pg = pg; const escribe = gh.peticiones.slice(antes).filter(x => /^(POST|PATCH|PUT|DELETE)/.test(x));
        await pa.click('.cab-volver'); await pa.waitForSelector('.utiles'); const hayRama = await pa.$('.utiles >> text=Rama de trabajo'); await a.abrir(pa, 'supuesto_tema6'); return !escribe.length && gh.refs.size === ramas && gh.refs.get(principal) === cabeza && !hayRama && /Enviado a revisión/.test(await pa.textContent('.cab-info')) && (await pa.textContent('.publicar')).trim() === 'Enviar' || [escribe, await pa.textContent('.cab-info')];
    });
    await probar('en otro ordenador sigue viendo lo que mandó, y si lo descarta se retira', async () => {
        await abrir(pa, 'supuesto_tema7'); await a.titulo(pa, 'ESTO LO RETIRO'); await enviar(pa); if (!JSON.parse(env.ALMACEN.m.get('e:ana@correo.test')).archivos[S7]) return 'no se ha mandado';
        await oa.ctx.close(); oa = await montar(navegador, BASE, { gh, env }); pa = a.pg = await pagina(oa.ctx, BASE); await entrar(pa, ...ANA2); await abrir(pa, 'supuesto_tema7'); if ((await doc(pa)).datos.config.titulo !== 'ESTO LO RETIRO') return 'no lo ve en el otro ordenador';
        await a.menu(pa, 'Descartar cambios y volver a lo publicado…'); await pa.click('dialog[open] .v-pie button:last-child'); await pa.waitForFunction(() => /Publicado/.test(document.querySelector('.cab-info').textContent)); a.pg = pg; const e = JSON.parse(env.ALMACEN.m.get('e:ana@correo.test')); const menu = e.archivos[M_] && env.ALMACEN.m.get('a:ana@correo.test:' + e.archivos[M_].sha).toString(); return !e.archivos[S7] && !!e.archivos[S6] && !/ESTO LO RETIRO/.test(menu || '') || Object.keys(e.archivos);
    });
    await probar('a la maestra le sale nada más entrar, con el antes y el después, y lo pasa a la web', async () => {
        await pg.reload(); await pg.waitForSelector('.aviso-envios >> text=Ana Pérez te ha mandado cambios', { timeout: 60000 }); await pg.click('text=Verlos'); await pg.click(deCuenta + ' >> text=Pasar a la web…'); await pg.waitForSelector('.que-cambia ins >> text=LA PREGUNTA QUE MANDA ANA'); const quita = await pg.textContent('.que-cambia del'); await pg.click('dialog[open]:last-of-type .v-pie .principal');
        await pg.waitForFunction(() => !document.querySelector('dialog[open]:nth-of-type(2)') && ![...document.querySelectorAll('.cuenta')].some(x => /te lo ha mandado/.test(x.textContent))); await pg.click('dialog[open] .v-pie >> text=Cerrar'); const q = datosDe(gh.leer(principal, S6).toString()).preguntas[0], foto = gh.leer(principal, 'supuestos/' + q.imgs[0].src);
        if (await pg.$('.aviso-envios')) return 'sigue saliendo el aviso'; await a.menu(pa, 'Traer lo último publicado'); await pa.waitForFunction(() => /Traído|juntado/.test(document.getElementById('estado').textContent)); await abrir(pa, 'supuesto_tema6'); if (/ESTO LO RETIRO/.test(gh.leer(principal, M_).toString())) return 'llega al menú lo que se había descartado';
        return quita.length > 10 && /LA PREGUNTA QUE MANDA ANA/.test(q.q) && foto && foto.equals(PIXEL) && !env.ALMACEN.m.has('e:ana@correo.test') && /Publicado/.test(await pa.textContent('.cab-info')) || [q.q, q.imgs, await pa.textContent('.cab-info')];
    });
    await probar('lo que la maestra abre, retoca y publica se quita solo de la lista', async () => {
        await abrir(pa, 'supuesto_tema7'); await a.titulo(pa, 'PARA RETOCAR'); await enviar(pa); await pg.click('.inicio >> text=Editores'); await pg.click(deCuenta + ' >> text=Abrir en el editor'); await pg.waitForSelector('dialog[open] >> text=en tu editor'); await ventana(pg, 'Entendido');
        await a.titulo(pg, 'RETOCADO'); await pg.click('.publicar'); await pg.waitForSelector('#noticia >> text=Lo de Ana Pérez ya no sale en «Editores»', { timeout: 20000 }); const sigue = env.ALMACEN.m.has('e:ana@correo.test'), web = datosDe(gh.leer(principal, S7).toString()).config.titulo; await pg.click('.cab-volver');
        await pa.reload(); await pa.waitForSelector('.tarjeta', { timeout: 60000 }); await ventana(pa, 'Con lo publicado'); await ventana(pa, 'Entendido'); await pa.waitForFunction(() => !document.querySelector('dialog[open]')); await pa.click('.publicar'); for (let n = await pa.locator('.archivo >> text=Descartar').count(); n > 0; n = await pa.locator('.archivo >> text=Descartar').count()) { await pa.locator('.archivo >> text=Descartar').first().click(); await ventana(pa, 'Descartar'); await pa.waitForFunction(k => document.querySelectorAll('.archivo').length < k, n); }
        await pa.click('dialog[open] .v-pie >> text=Cerrar'); await abrir(pa, 'supuesto_tema6'); return !sigue && web === 'RETOCADO' || [sigue, web];
    });
    await probar('la maestra puede abrirlo en su editor, o descartarlo; el código colado no pasa', async () => {
        await a.titulo(pa, 'TÍTULO DE ANA'); await enviar(pa); await pg.click('.inicio >> text=Editores'); await pg.click(deCuenta + ' >> text=Abrir en el editor'); await pg.waitForSelector('dialog[open] >> text=en tu editor'); await ventana(pg, 'Entendido'); const m = await doc(pg); if (m.ruta !== S6 || m.datos.config.titulo !== 'TÍTULO DE ANA' || !/Sin publicar/.test(await pg.textContent('.cab-info'))) return [m.ruta, m.datos.config.titulo];
        await a.menu(pg, 'Descartar cambios y volver a lo publicado…'); await pg.click('dialog[open] .v-pie button:last-child'); await pg.waitForFunction(() => /Publicado/.test(document.querySelector('.cab-info').textContent));
        /* Ana llama al servidor por su cuenta con una página trucada */
        const e = JSON.parse(env.ALMACEN.m.get('e:ana@correo.test')), k = 'a:ana@correo.test:' + e.archivos[S6].sha; env.ALMACEN.m.set(k, Buffer.from(env.ALMACEN.m.get(k).toString().replaceAll('TÍTULO DE ANA', 'TÍTULO \\u003cimg src=x onerror=robar()>'))); const cabeza = gh.refs.get(principal);
        await pg.click('.cab-volver'); await pg.click('.util >> text=Editores'); await pg.click(deCuenta + ' >> text=Pasar a la web…'); await pg.waitForSelector('dialog[open]:last-of-type .archivo'); await pg.click('dialog[open]:last-of-type .v-pie .principal'); await pg.waitForSelector('dialog[open]:last-of-type .error >> text=lleva código'); await pg.click('dialog[open]:last-of-type .v-pie >> text=Cancelar'); if (gh.refs.get(principal) !== cabeza) return 'ha pasado el código';
        await pg.click(deCuenta + ' >> text=Descartar…'); await ventana(pg, 'Descartar'); await pg.waitForFunction(() => ![...document.querySelectorAll('.cuenta')].some(x => /te lo ha mandado/.test(x.textContent))); await pg.click('dialog[open] .v-pie >> text=Cerrar'); await a.menu(pa, 'Traer lo último publicado'); await pa.waitForFunction(() => /últim|juntado/.test(document.getElementById('estado').textContent));
        const t = await pa.textContent('.cab-info'), limpio = !pa.errores.filter(x => !/status of 4/.test(x)).length; await oa.ctx.close(); return /Sin enviar/.test(t) && limpio && !env.ALMACEN.m.has('e:ana@correo.test') || [t, pa.errores];
    });

    await probar('qué ha tocado cada uno: por persona, con lo que cambió en cada pregunta', async () => {
        await pg.click('.inicio >> text=Editores'); await pg.click('[aria-label="Qué ha tocado Ana Pérez"]'); await pg.waitForSelector('.act-una >> text=en la web'); const v = '.actividad ', textos = await pg.$$eval('.act-una b', l => l.map(x => x.textContent)); if (textos.some(t => t !== 'Ana Pérez')) return textos;
        await pg.locator('.act-una', { hasText: 'Lo pasaste tú a la web' }).first().locator('text=Qué cambió').click(); await pg.waitForSelector(v + 'ins >> text=LA PREGUNTA QUE MANDA ANA'); await pg.click('.filtros >> text=Todos'); await pg.waitForFunction(() => [...document.querySelectorAll('.act-una')].some(x => /Tú/.test(x.textContent)));
        await pg.click('dialog[open]:last-of-type .v-pie >> text=Cerrar'); await pg.click('dialog[open] .v-pie >> text=Cerrar');
    });

    /* ── la maestra, además, con su cuenta de Google ── */
    await probar('la contraseña maestra sola no abre: hay que entrar en Google con ese correo', async () => {
        const o = await montar(navegador, BASE, { gh, env, sinGoogle: true }), p = await pagina(o.ctx, BASE, '#supuesto_3'), clave = async () => { await p.fill('input[type=password]', CLAVE); await p.click('form button[type=submit]'); }, vuelto = t => p.waitForSelector('.paso-google >> text=' + t);
        a.pg = p; await p.fill('input[type=email]', JEFA); await clave(); await vuelto('falta entrar en Google'); if (await p.$('.tarjeta, .derecha')) return 'ha entrado solo con la contraseña';
        o.google.cuenta = null; await p.click('text=Entrar con Google'); await vuelto('No se ha dado el permiso'); if (await p.inputValue('input[type=email]') !== JEFA || o.google.sugerida !== JEFA) return 'se pierde el correo';
        o.google.cuenta = 'otra@correo.test'; await clave(); await p.click('text=Entrar con Google'); await vuelto('Google conectado'); await clave(); await vuelto('otra cuenta'); if (await p.$('.tarjeta, .derecha')) return 'ha entrado con otra cuenta';
        o.google.cuenta = JEFA; await p.click('text=Entrar con Google'); await vuelto('Google conectado'); const guardado_ = await p.evaluate(() => JSON.stringify([Object.assign({}, localStorage), Object.assign({}, sessionStorage)])); if (guardado_.includes(CLAVE)) return 'la contraseña se queda guardada';
        await clave(); await p.waitForSelector('.derecha', { timeout: 60000 }); if (new URL(p.url()).hash !== '#supuesto_3') return p.url();
        /* cerrar sesión olvida esa conexión, no la que la web tenga para sincronizar */
        await p.evaluate(() => { localStorage.setItem('supc1:sync-sid', sessionStorage.getItem('editor:google')); }); await p.click('.b-menu'); await Promise.all([p.waitForNavigation(), p.click('.menu >> text=/^Cerrar sesión/')]); await p.waitForSelector('.entrar'); if (await p.evaluate(() => sessionStorage.getItem('editor:google') || localStorage.getItem('editor:google'))) return 'no olvida la conexión';
        await p.fill('input[type=email]', JEFA); await clave(); await p.waitForSelector('.derecha, .tarjeta', { timeout: 60000 }); await o.ctx.close(); a.pg = pg; return !p.errores.filter(e => !/status of 4/.test(e)).length || p.errores;
    });
    await probar('si caduca la sesión sin conexión a Google, lo escrito se recupera al volver', async () => {
        const o = await montar(navegador, BASE, { gh, env }), p = await pagina(o.ctx, BASE); a.pg = p; await entrar(p); await abrir(p, 'supuesto_2'); await a.titulo(p, 'ANTES DE IR A GOOGLE'); await p.evaluate(() => localStorage.removeItem('supc1:sync-token')); const antes = env.EDITOR_CLAVE; env.EDITOR_CLAVE = 'otra clave maestra de prueba';
        await a.menu(p, 'Traer lo último publicado'); await p.fill('dialog[open] input[type=password]', env.EDITOR_CLAVE); await p.click('dialog[open] form button[type=submit]'); await p.waitForSelector('dialog[open] >> text=Entrar con Google'); o.google.cuenta = JEFA; await p.click('text=Entrar con Google'); await p.waitForSelector('text=Google conectado'); await p.fill('input[type=password]', env.EDITOR_CLAVE); await p.click('form button[type=submit]');
        await p.waitForSelector('.derecha', { timeout: 60000 }); await p.waitForFunction(() => document.querySelector('.cab-titulo').textContent === 'ANTES DE IR A GOOGLE' && !document.querySelector('dialog[open]')); env.EDITOR_CLAVE = antes; await o.ctx.close(); a.pg = pg;
    });

    ver('sin errores de JavaScript en todo el recorrido', !pg.errores.filter(e => !/status of 4/.test(e)).length, pg.errores);
    await ctx.close();
};
