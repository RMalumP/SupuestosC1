/* MENÚ DE INICIO · orden, títulos, secciones y qué se ve en la portada de la web
   Los cambios los hace Python (Py/puente_menu.py) sobre una copia; no se guarda nada hasta pulsar «Guardar». */
import { h, ventana, boton, entrada, casilla, campo, opciones, pedir, confirmar, vaciar, estado, ocupado, sinGritar } from './ui.js';
import { lista } from './lista.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { doc, avisar as avisarDoc, anotar } from './documento.js';

export async function menuInicio() {
    let v, sel = null, dentro = {}, filtro = ''; const historial = [];
    try { v = await py.llamar('menu_leer'); } catch (e) { return estado(e.message, 'mal'); }
    const inicial = JSON.stringify(v.menu), sucio = () => JSON.stringify(v.menu) !== inicial || Object.keys(dentro).length > 0;
    const sitio = h('div.menu-lista'), acciones = h('div.menu-acciones'), aviso = h('p.menudo', { role: 'status' }), bGuardar = boton('Guardar menú', () => guardar(), { clase: 'principal' });
    const decir = (t, mal) => { aviso.textContent = t; aviso.className = mal ? 'error' : 'menudo'; };
    const fila = () => v.filas.find(f => f.sel === sel), tipo = () => (sel || ' ')[0], ident = () => sel.slice(2);

    let ultimoClic = 0; const abrirElegido = () => { if (tipo() === 'i') editar(); else if ('sg'.includes(tipo())) renombrar(); };      // doble clic (la lista se redibuja con el primero)
    function pintar() {
        const foco = acciones.contains(document.activeElement) ? document.activeElement.textContent : null, con = sitio.contains(document.activeElement), arriba = sitio.firstChild ? sitio.firstChild.scrollTop : 0, q = filtro.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const ver = v.filas.filter(f => !q.length || f.nivel === 2 && q.every(p => [f.titulo, f.ref, f.sel, f.desc].join(' ').toLowerCase().includes(p))), k = ver.findIndex(f => f.sel === sel);
        const l = lista({ etiqueta: 'Menú de inicio', elegida: k, vacio: 'Ninguno coincide.', alElegir: (j, conTeclas) => { const doble = !conTeclas && sel === ver[j].sel && Date.now() - ultimoClic < 450; ultimoClic = doble ? 0 : Date.now(); sel = ver[j].sel; pintar(); if (doble) abrirElegido(); }, filas: ver.map(f => ({ clase: 'nivel-' + f.nivel + (f.oculto ? ' oculto' : ''), hijos: f.nivel === 2 ? [h('span.circulo', f.letra), h('span.crece', sinGritar(f.titulo)), f.oculto && h('span.chip', 'oculto'), h('span.donde', f.ref)] : [h('span.crece', f.titulo)] })) });
        vaciar(sitio, l); l.scrollTop = arriba; const e = l.querySelector('.elegida'); if (e && (e.offsetTop < l.scrollTop || e.offsetTop + e.offsetHeight > l.scrollTop + l.clientHeight)) l.scrollTop = e.offsetTop - l.clientHeight / 3; if (con) l.focus({ preventScroll: true });
        const t = tipo(), i = t === 'i', c = 'sg'.includes(t), b = (texto, al, apagado, clase) => boton(texto, al, { disabled: !!apagado, clase: clase || '' });
        vaciar(acciones, sel ? h('p.menudo', 'Elegido: ' + fila().titulo) : h('p.menudo', 'Elige algo de la lista.'),
            h('div.botones', b('▲ Subir', () => hacer('mover', { sel, paso: -1 }), !i && !c), b('▼ Bajar', () => hacer('mover', { sel, paso: 1 }), !i && !c), b('Al principio', () => hacer('extremo', { sel, principio: true }), !i), b('Al final', () => hacer('extremo', { sel, principio: false }), !i)),
            i ? h('div.botones', b('Editar…', editar), b('Mover a…', moverA), b(fila().oculto ? 'Mostrar' : 'Ocultar', () => hacer('ocultar', { sel })), b('Ver', verlo), b('Quitar del menú', quitar, false, 'rojo'))
                : c ? h('div.botones', b('Cambiar nombre…', renombrar), b('＋ Grupo dentro…', () => nuevoGrupo(ident().split('/')[0])), b('Borrar (si está vacío)', () => hacer('borrar', { sel }), false, 'rojo')) : null,
            h('div.botones', b('Ordenar el grupo…', ordenar, !sel || t === 's'), b('＋ Sección…', nuevaSeccion), b('↶ Deshacer', deshacer, !historial.length)),
            v.faltan.length > 0 && h('div.problemas', h('p.aviso', (v.faltan.length === 1 ? 'Hay 1 supuesto' : 'Hay ' + v.faltan.length + ' supuestos') + ' sin poner en el menú: ' + v.faltan.join(', ')), boton('Añadir al menú…', anadir)));
        const vuelve = foco && [...acciones.querySelectorAll('button:not(:disabled)')].find(x => x.textContent === foco); if (vuelve) vuelve.focus();
        decir(v.total + ' en el menú' + (v.ocultos ? ' (' + v.ocultos + ' ocultos)' : '') + (sucio() ? '  ·  hay cambios sin guardar' : '')); bGuardar.disabled = !sucio();
    }
    async function hacer(operacion, args, mas) {
        try {
            const r = await py.llamar('menu_operar', Object.assign({ menu: v.menu, operacion }, args)), antes = { v, dentro, sel };
            v = r; if (mas) dentro = Object.assign({}, dentro, mas); if (JSON.stringify(r.menu) !== JSON.stringify(antes.v.menu) || mas) historial.push(antes); sel = r.sel; pintar(); return true;
        } catch (e) { decir(e.message, e.tipo !== 'aviso'); return false; }
    }
    const deshacer = () => { const a = historial.pop(); if (!a) return decir('No hay nada que deshacer.'); ({ v, dentro, sel } = a); pintar(); };
    async function elegirDestino(titulo, texto) {
        let clave = v.destinos[0].clave; const si = await ventana({ titulo, cuerpo: [h('p', texto), opciones('destino', v.destinos.map(d => [d.clave, d.texto]), clave, x => { clave = x; })], botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Aceptar', valor: true, clase: 'principal' }] }).cerrada;
        return si ? clave : null;
    }
    const moverA = async () => { const clave = await elegirDestino('Mover a otro grupo', '¿A dónde va «' + fila().titulo + '»?'); if (clave) hacer('mover_a', { sel, clave }); };
    const quitar = async () => { if (await confirmar('Quitar del menú', '¿Quito «' + fila().titulo + '» del menú?\n\nEl supuesto no se borra: se puede volver a añadir y se abre con su enlace.', 'Quitar', true)) hacer('quitar', { sel }); };
    const nuevaSeccion = async () => { const titulo = await pedir('Sección nueva', 'Título de la sección (por ejemplo, «Supuestos de repaso»):', ''); if (titulo && titulo.trim()) hacer('seccion', { titulo }); };
    const nuevoGrupo = async seccion => { const titulo = await pedir('Grupo nuevo', 'Título del grupo (por ejemplo, «Repaso final»):', ''); if (titulo && titulo.trim()) hacer('grupo', { seccion, titulo }); };
    const renombrar = async () => { const titulo = await pedir('Cambiar nombre', 'Nuevo título:', fila().titulo); if (titulo && titulo.trim()) hacer('renombrar', { sel, titulo }); };
    const ordenar = async () => { let por = 'titulo'; if (await ventana({ titulo: 'Ordenar el grupo', cuerpo: opciones('orden', [['titulo', 'Por título (A→Z)'], ['ref', 'Por referencia'], ['archivo', 'Por nombre de archivo']], por, x => { por = x; }), botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Ordenar', valor: true, clase: 'principal' }] }).cerrada) hacer('ordenar', { sel, por }); };
    function verlo() { const r = 'supuestos/' + ident() + '.html'; if (!proyecto.p.arbol[r]) return decir('Ese supuesto todavía no está publicado: ábrelo y pulsa «Vista previa».'); open('../' + r, '_blank', 'noopener'); }
    async function anadir() {
        const marcados = new Set(v.faltan); let clave = v.destinos[0].clave;
        const si = await ventana({ titulo: 'Añadir al menú', cuerpo: [h('h3', 'Supuestos'), h('div', v.faltan.map(a => casilla(a, true, x => { if (x) marcados.add(a); else marcados.delete(a); }))), h('h3', '¿En qué grupo?'), opciones('destino', v.destinos.map(d => [d.clave, d.texto]), clave, x => { clave = x; })], botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Añadir', valor: true, clase: 'principal' }] }).cerrada;
        if (si && marcados.size) hacer('anadir', { archivos: [...marcados], clave });
    }
    async function editar() {
        const archivo = ident(), { ahora, supuesto } = await py.llamar('menu_ficha', { menu: v.menu, archivo }), c = Object.assign({}, ahora); let oculto = ahora.oculto, enElSupuesto = false;
        const e = {}, mal = h('p.error', { hidden: true, role: 'alert' }), componer = () => { c.desc = e.desc.value = [c.preguntas.trim() && c.preguntas.trim() + ' preguntas', c.minutos.trim() && c.minutos.trim() + ' minutos', c.otros.trim()].filter(Boolean).join(' · '); };
        const f = (k, titulo, attrs, ayuda) => { e[k] = entrada(c[k], x => { c[k] = x; if (['preguntas', 'minutos', 'otros'].includes(k)) componer(); }, attrs); return campo({ titulo, control: e[k], ayuda }); };
        const leer = () => { ['ref', 'titulo', 'preguntas', 'minutos', 'otros'].forEach(k => { c[k] = e[k].value = supuesto[k]; }); componer(); };
        ventana({
            titulo: 'Tarjeta de ' + archivo, ancho: 'ancha',
            cuerpo: [f('titulo', 'Título'), h('div.rejilla.tres', f('letra', 'Círculo (máximo 4)', { maxlength: 4, clase: 'corto' }), f('ref', 'Referencia'), f('preguntas', 'Nº de preguntas', { inputmode: 'numeric', clase: 'corto' }), f('minutos', 'Minutos', { inputmode: 'numeric', clase: 'corto' })), f('otros', 'Otro texto (ámbito…)'), f('desc', 'Descripción completa', null, 'Se compone sola con lo de arriba; puedes retocarla.'),
                supuesto && h('div', boton('↻ Leer título, referencia, preguntas y minutos del supuesto', leer)), casilla('Ocultar en el menú (se puede abrir con su enlace)', oculto, x => { oculto = x; }), supuesto && casilla('Cambiar también los minutos, la referencia y el título dentro del supuesto (cambia el tiempo real del examen)', false, x => { enElSupuesto = x; }), mal],
            botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Aceptar', clase: 'principal', al: async w => {
                const m = c.minutos.trim(); if (enElSupuesto && !/^[1-9]\d*$/.test(m)) { mal.textContent = 'Para cambiarlo en el supuesto, los minutos tienen que ser un número de 1 o más.'; mal.hidden = false; return; }
                if (await hacer('editar', { sel, campos: { letra: c.letra, ref: c.ref, titulo: c.titulo, desc: c.desc }, oculto }, enElSupuesto ? { [archivo]: { minutos: +m, referencia: c.ref.trim(), titulo: c.titulo.trim() } } : null)) w.cerrar(true);
            } }]
        });
    }
    async function guardar() {
        try {
            await ocupado('Guardando…', async () => {
                const r = await py.llamar('menu_guardar', { menu: v.menu, dentro }); await proyecto.recoger(r.cambios);
                const abierto = doc.ruta && dentro[doc.ruta.slice(10, -5)];
                if (abierto) { const igual = !doc.sucio; Object.entries(abierto).forEach(([k, x]) => { if (x) doc.datos.config[k] = x; }); doc.base = proyecto.huellaAqui(doc.ruta); anotar(); doc.sucio = !igual; }
            });
        } catch (e) { return decir(e.message, true); }
        dentro = {}; listo = true; win.cerrar(true); avisarDoc('todo'); estado('Menú guardado en este navegador. ' + proyecto.comoSale());
    }
    let listo = false;
    const win = ventana({
        titulo: 'Menú de inicio', ancho: 'grande', clase: 'menu-inicio',
        cuerpo: [entrada('', x => { filtro = x; pintar(); }, { type: 'search', placeholder: 'Buscar supuesto…', 'aria-label': 'Buscar en el menú', clase: 'buscador' }), h('div.menu-partes', sitio, acciones), aviso],
        botones: [{ texto: 'Cerrar', valor: null }, bGuardar],
        alCerrar: async () => listo || !sucio() || await confirmar('Hay cambios sin guardar', 'Si cierras ahora, el menú se queda como estaba.', 'Cerrar sin guardar', true)
    });
    win.caja.addEventListener('keydown', e => {
        if (e.target.closest('dialog') !== win.caja) return; const c = e.ctrlKey || e.metaKey, enCampo = e.target.matches('input');
        if (c && e.key.toLowerCase() === 's') { e.preventDefault(); if (sucio()) guardar(); }
        if (c && e.key.toLowerCase() === 'z' && !enCampo) { e.preventDefault(); deshacer(); }
        if (e.key === 'Delete' && !enCampo && tipo() === 'i') quitar();
        if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && sel) { e.preventDefault(); hacer('mover', { sel, paso: e.key === 'ArrowUp' ? -1 : 1 }); }
    });
    pintar(); win.caja.querySelector('.buscador').focus();
}
