/* HERRAMIENTAS · buscar y reemplazar (en este supuesto o en todos), importar y exportar preguntas, plantillas, copiar de otro supuesto,
   repetidas, estadísticas, poner todo al día, archivo suelto y ayuda. Quien decide es Py/puente_herramientas.py */
import { h, ventana, confirmar, avisar, ocupado, estado, entrada, casilla, campo, boton, opciones, desplegable, vaciar, resumen, descargar } from './ui.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { terminar } from './texto.js';
import { doc, operar, avisar as avisarDoc } from './documento.js';
import { abrir, guardar, nombreDe } from './archivo.js';
import { plantillas } from './plantillas.js';

const bloques = () => doc.datos.bloques.map((b, i) => [i, b.id + ' · ' + resumen(b.titulo, 40) + (b.tipo === 'test' ? '  (teoría)' : '')]);
const linea = () => { const p = h('p.error', { role: 'alert', hidden: true }); return { p, decir: t => { p.textContent = t || ''; p.hidden = !t; } }; };
const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
export const elegirArchivo = (acepta, al) => { const e = h('input', { type: 'file', accept: acepta, hidden: true, onchange: () => { const f = e.files[0]; e.value = ''; if (f) al(f); } }); return e; };

/* ───────── buscar y reemplazar ───────── */
const busca = { texto: '', nuevo: '', sensible: false };
export async function buscar(irASitio, enTodos) {
    await terminar(); let filas = [], marcadas = new Set(), espera, turno = 0;
    const sitio = h('div.lista.resultados', { 'aria-label': 'Coincidencias' }), nota = h('p.menudo', { role: 'status' }), clave = x => JSON.stringify(x.ruta);
    const bMarcados = boton('Reemplazar en los marcados', () => cambiar(filas.filter(x => marcadas.has(clave(x))).map(x => x.ruta))), bTodo = boton('Reemplazar todo', () => cambiar(null), { clase: 'principal' });
    const eBusca = entrada(busca.texto, v => { busca.texto = v; clearTimeout(espera); espera = setTimeout(mirar, 250); }, { autofocus: true }), eNuevo = entrada(busca.nuevo, v => { busca.nuevo = v; });
    const pintarPie = () => { bMarcados.disabled = !marcadas.size; bTodo.disabled = !filas.length; };
    async function mirar(dicho) {
        clearTimeout(espera); const yo = ++turno;
        try { const r = busca.texto ? await py.llamar('buscar', { datos: doc.datos, texto: busca.texto, sensible: busca.sensible }) : []; if (yo !== turno) return; filas = r; } catch (e) { nota.textContent = e.message; return; }
        const vivas = new Set(filas.map(clave)); marcadas = new Set([...marcadas].filter(k => vivas.has(k)));
        vaciar(sitio, filas.length ? filas.map(x => h('div.fila-lista', { ondblclick: () => ir(x) }, h('input', { type: 'checkbox', checked: marcadas.has(clave(x)), 'aria-label': 'Marcar ' + x.donde, onchange: e => { if (e.target.checked) marcadas.add(clave(x)); else marcadas.delete(clave(x)); pintarPie(); } }), h('span.dos-renglones', h('small', x.donde), h('span', x.frag)), boton('Ir', () => ir(x), { clase: 'enlace' }))) : h('p.vacio', busca.texto ? 'No está en ningún sitio.' : 'Escribe qué quieres buscar.'));
        nota.textContent = (dicho ? dicho + ' ' : '') + (busca.texto ? plural(filas.length, 'sitio con coincidencias.', 'sitios con coincidencias.') : ''); pintarPie();
    }
    const ir = x => { v.cerrar(null); irASitio(x.ruta); };
    async function cambiar(solo) {
        const donde = solo ? 'en ' + plural(solo.length, 'sitio marcado', 'sitios marcados') : 'en TODO el supuesto';
        if (!await confirmar('Reemplazar', '¿Cambiar «' + busca.texto + '» por «' + busca.nuevo + '» ' + donde + '?\n\nSe puede deshacer.', 'Reemplazar')) return;
        const r = await operar('reemplazar', { texto: busca.texto, nuevo: busca.nuevo, sensible: busca.sensible, solo }, t => { nota.textContent = t; }); if (r) mirar(r.mensaje);
    }
    eBusca.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); mirar(); } });
    const v = ventana({ titulo: 'Buscar y reemplazar', ancho: 'ancha', cuerpo: [h('div.rejilla', campo({ titulo: 'Buscar', control: eBusca }), campo({ titulo: 'Reemplazar por', control: eNuevo })), casilla('Distinguir mayúsculas', busca.sensible, x => { busca.sensible = x; mirar(); }), sitio, nota,
        h('p.menudo', 'Busca en preguntas, opciones, motivaciones, enunciados, hechos, hitos y títulos. La negrita y demás formato no estorban.')], botones: [{ texto: 'Cerrar', valor: null }, { texto: 'En todos los supuestos…', al: w => { w.cerrar(null); enTodos(busca.texto); } }, bMarcados, bTodo] });
    eBusca.select(); mirar();
}

/* En todos los supuestos guardados. irASitio(ruta del supuesto, sitio) */
export async function buscarEnTodos(irASitio, texto) {
    if (texto !== undefined) busca.texto = texto; let espera, turno = 0; const sitio = h('div.lista.resultados.en-todos', { 'aria-label': 'Coincidencias' }), nota = h('p.menudo', { role: 'status' });
    const e = entrada(busca.texto, v_ => { busca.texto = v_; clearTimeout(espera); espera = setTimeout(mirar, 350); }, { type: 'search', autofocus: true, 'aria-label': 'Buscar en todos los supuestos', placeholder: 'Un artículo, una ley, un nombre…' });
    async function mirar() {
        clearTimeout(espera); const yo = ++turno, t = busca.texto.trim(); if (t.length < 2) { vaciar(sitio, h('p.vacio', 'Escribe al menos dos letras.')); nota.textContent = ''; return; } nota.textContent = 'Buscando…'; let l;
        try { l = await py.llamar('buscar_en_todos', { texto: t, sensible: busca.sensible }); } catch (x) { nota.textContent = x.message; return; } if (yo !== turno) return;
        const total = l.reduce((n, x) => n + x.total, 0); nota.textContent = total ? plural(total, 'sitio', 'sitios') + ' en ' + plural(l.length, 'supuesto.', 'supuestos.') : 'No está en ningún supuesto.';
        vaciar(sitio, l.map(x => [h('p.grupo-lista', h('span', x.titulo), h('span.menudo', '  ·  ' + x.total)), x.trozos.map(y => h('div.fila-lista', { onclick: () => { v.cerrar(null); irASitio(x.ruta, y.ruta); } }, h('span.dos-renglones', h('small', y.donde), h('span', y.frag)), boton('Ir', () => {}, { clase: 'enlace' }))), x.total > x.trozos.length && h('p.menudo.resto', 'y ' + (x.total - x.trozos.length) + ' más')]));
    }
    e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); mirar(); } });
    const v = ventana({ titulo: 'Buscar en todos los supuestos', ancho: 'ancha', cuerpo: [e, casilla('Distinguir mayúsculas', busca.sensible, x => { busca.sensible = x; mirar(); }), nota, sitio, h('p.menudo', 'Busca en lo guardado: preguntas, respuestas, motivaciones, enunciados, hechos y títulos.')], botones: [{ texto: 'Cerrar', valor: null }] }); mirar();
}

/* ───────── importar ───────── */
const leerTexto = bytes => { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { return new TextDecoder('windows-1252').decode(bytes); } };      // Excel guarda los CSV a la antigua
const WORD = '/proyecto/nuevas/importar.docx';
/* La caja donde se pegan o se abren las preguntas: {nodos, mal, valor()} */
export function cajaDePreguntas(filas, foco) {
    let csv = false, word = false, negrita = true, leido = ''; const mal = linea();
    const caja = h('textarea.codigo', { rows: filas, 'aria-label': 'Preguntas', autofocus: foco, spellcheck: 'false', placeholder: '1) Texto de la pregunta\na) opción\nb) *opción correcta (con * delante)\nc) opción\nd) opción\nMotivación: texto opcional\nConsejo: texto opcional\n\n2) La siguiente, después de una línea en blanco…' });
    const formato = desplegable([[false, 'Texto'], [true, 'CSV (tabla)']], csv, x => { csv = x; }, { 'aria-label': 'Formato', clase: 'medio' }), cNegrita = casilla('En el Word, la opción entera en negrita o resaltada es la correcta', negrita, async x => {
        if (caja.value !== leido && !await confirmar('Volver a leer el Word', 'Se pierde lo que hayas cambiado en la caja.', 'Volver a leerlo')) { cNegrita.firstChild.checked = negrita; return; } negrita = x; leerWord();
    }); cNegrita.hidden = true;
    const poner = (t, esCsv) => { caja.value = leido = t; csv = esCsv; formato.selectedIndex = esCsv ? 1 : 0; mal.decir(''); };
    async function leerWord() { try { poner(await py.llamar('leer_word', { negrita }), false); } catch (e) { mal.decir(e.message); } }
    const archivo = elegirArchivo('.txt,.csv,.docx,text/plain,text/csv', async f => {
        const bytes = new Uint8Array(await f.arrayBuffer()); word = /\.docx$/i.test(f.name); cNegrita.hidden = !word;
        if (/\.doc$/i.test(f.name)) return mal.decir('Es un Word antiguo (.doc): ábrelo en Word y guárdalo como .docx.');
        if (word) { await py.escribir([[WORD, bytes]]); await leerWord(); } else poner(leerTexto(bytes), /\.csv$/i.test(f.name));
    });
    return { mal, valor: () => ({ texto: caja.value, csv }), nodos: [h('p.menudo', 'Pega las preguntas separadas por una línea en blanco, o abre un Word (.docx), un CSV (pregunta; a; b; c; d; correcta; motivación; consejo) o un texto. En lugar del * también vale una línea «Correcta: b» (o «b, c» si es múltiple), o las soluciones al final («1-b 2-c»).'),
        h('div.fila', boton('Abrir archivo…', () => archivo.click(), { clase: 'accion' }), archivo, h('span.menudo', 'Leer como'), formato), cNegrita, caja] };
}
export async function importar(irAPreguntas) {
    await terminar(); let bloque = Math.min(doc.sel.bloque, doc.datos.bloques.length - 1); const caja = cajaDePreguntas(14, true), { mal } = caja;
    const actual = doc.datos.preguntas[doc.sel.pregunta]; if (actual) bloque = Math.max(0, doc.datos.bloques.findIndex(b => b.id === actual.bloqueId));
    async function hacer(v) {
        const { texto, csv } = caja.valor(); if (!texto.trim()) return mal.decir('Pega las preguntas o abre un archivo.');
        const r = await operar('importar', { texto, bloque, csv }, mal.decir); if (!r) return; v.cerrar(true); irAPreguntas();
        if (r.avisos.length) avisar('Importadas ' + plural(r.cuantas, 'pregunta', 'preguntas'), r.avisos.slice(0, 12).map(x => '· ' + x).join('\n\n'));
    }
    ventana({ titulo: 'Importar preguntas', ancho: 'ancha', cuerpo: [caja.nodos, mal.p, campo({ titulo: 'Añadir al bloque', control: desplegable(bloques(), bloque, x => { bloque = x; }) })],
    botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Importar', clase: 'principal', al: hacer }] });
}

/* ───────── exportar, plantillas y copiar de otro ───────── */
export async function exportar() {
    await terminar(); const m = doc.sel.marcadas, total = doc.datos.preguntas.length; if (!total) return estado('No hay preguntas que exportar.');
    let solo = m.length > 1, csv = true; const base = (nombreDe(doc.ruta) || 'preguntas');
    const ok = await ventana({ titulo: 'Exportar preguntas', cuerpo: [m.length > 1 && opciones('cuales', [[true, 'Las ' + m.length + ' marcadas en la lista'], [false, 'Todas (' + total + ')']], solo, x => { solo = x; }), opciones('formato', [[true, 'CSV para Excel (lo conserva todo)'], [false, 'Texto (para leer, imprimir o importar en otro supuesto)']], csv, x => { csv = x; })], botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Descargar', valor: true, clase: 'principal' }] }).cerrada; if (!ok) return;
    try { descargar(base + (solo ? '_marcadas' : '') + (csv ? '.csv' : '.txt'), await py.llamar('exportar', { datos: doc.datos, indices: solo ? m : null, csv }), csv ? 'text/csv' : 'text/plain'); estado(plural(solo ? m.length : total, 'pregunta exportada.', 'preguntas exportadas.')); } catch (e) { avisar('Exportar', e.message); }
}
export async function dePlantilla(irAPreguntas) {
    const l = await py.llamar('plantillas'); let elegida = l[0].nombre;
    const ok = await ventana({ titulo: 'Nueva pregunta desde plantilla', cuerpo: h('div.opciones', { role: 'radiogroup', 'aria-label': 'Plantilla' }, l.map(p => h('label.casilla.dos-lineas', h('input', { type: 'radio', name: 'plantilla', checked: p.nombre === elegida, onchange: () => { elegida = p.nombre; } }), h('span', h('b', p.nombre), h('small', p.texto + '  ·  ' + p.opciones.join(' / ')))))), botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Mis plantillas…', valor: 'mias' }, { texto: 'Crear', valor: true, clase: 'principal' }] }).cerrada;
    if (ok === 'mias') return plantillas('pregunta', irAPreguntas);
    if (ok && await operar('de_plantilla', () => ({ plantilla: elegida, i: doc.datos.preguntas.length ? doc.sel.pregunta : null }))) irAPreguntas();
}
export async function copiarDe(irAPreguntas) {
    await terminar(); const otros = (await py.llamar('supuestos')).filter(s => s.ruta !== doc.ruta); if (!otros.length) return avisar('Copiar preguntas', 'No hay otros supuestos.');
    let ruta = null, filas = [], marcadas = new Set(), bloque = 0; const sitio = h('div.lista.resultados', { 'aria-label': 'Preguntas del otro supuesto' }), mal = linea(), cuenta = h('span.menudo', { role: 'status' });
    const pintar = () => { vaciar(sitio, filas.length ? filas.map(q => h('label.fila-lista', h('input', { type: 'checkbox', checked: marcadas.has(q.n), onchange: e => { if (e.target.checked) marcadas.add(q.n); else marcadas.delete(q.n); contar(); } }), h('b', String(q.n + 1).padStart(2, '0')), h('span.crece', resumen(q.texto, 160)))) : h('p.vacio', ruta ? 'Ese supuesto no tiene preguntas.' : 'Elige de qué supuesto.')); contar(); };
    const contar = () => { cuenta.textContent = marcadas.size + ' de ' + filas.length + ' marcadas.'; };
    const elegir = async r => { ruta = r; filas = []; marcadas = new Set(); mal.decir(''); if (r) try { const l = await py.llamar('preguntas_de', { ruta: r }); if (r !== ruta) return; filas = l; } catch (e) { mal.decir(e.message); } pintar(); };
    async function hacer(v) {
        if (!marcadas.size) return mal.decir('Marca al menos una pregunta.');
        await proyecto.imagenesDe(nombreDe(ruta)); if (await operar('copiar_de', { ruta, indices: [...marcadas].sort((a, b) => a - b), bloque }, mal.decir)) { v.cerrar(true); irAPreguntas(); }
    }
    pintar(); ventana({ titulo: 'Copiar preguntas de otro supuesto', ancho: 'ancha', cuerpo: [campo({ titulo: 'Copiar de', control: desplegable([[null, 'Elige un supuesto…']].concat(otros.map(s => [s.ruta, s.titulo + '  (' + s.archivo + ')'])), null, elegir) }), sitio,
        h('div.fila', boton('Todas', () => { marcadas = new Set(filas.map(q => q.n)); pintar(); }), boton('Ninguna', () => { marcadas = new Set(); pintar(); }), cuenta), campo({ titulo: 'Al bloque', control: desplegable(bloques(), bloque, x => { bloque = x; }) }), mal.p], botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Copiar', clase: 'principal', al: hacer }] });
}

/* ───────── repetidas ───────── */
export async function repetidas(irAPregunta) {
    await terminar(); const sitio = h('div.lista.resultados'), nota = h('p.menudo', { role: 'status' }); let otros = true;
    const mirar = async () => {
        nota.textContent = 'Buscando…'; sitio.hidden = true; const de = otros; let l; try { l = await py.llamar('repetidas', { datos: doc.datos, ruta: doc.ruta, otros }); } catch (e) { nota.textContent = e.message; return; } if (de !== otros) return;
        nota.textContent = l.length ? plural(l.length, 'pareja parecida.', 'parejas parecidas.') : 'No hay preguntas repetidas.';
        sitio.hidden = !l.length; vaciar(sitio, l.map(x => h('div.fila-lista', { onclick: () => { v.cerrar(null); irAPregunta(x.n); } }, h('b', x.parecido + ' %'), h('span.dos-renglones', h('small', 'Pregunta ' + (x.n + 1) + ' ≈ pregunta ' + (x.m + 1) + ' de ' + x.donde), h('span', resumen(x.texto, 160))), boton('Ir', () => {}, { clase: 'enlace' }))));
    };
    const v = ventana({ titulo: 'Preguntas repetidas o muy parecidas', ancho: 'ancha', cuerpo: [casilla('Buscar también en los demás supuestos', otros, x => { otros = x; mirar(); }), sitio, nota], botones: [{ texto: 'Cerrar', valor: null }] }); mirar();
}

/* ───────── poner todo al día ───────── */
export async function alDia() {
    const l = await py.llamar('atrasados'); if (!l.length) return avisar('Poner todo al día', 'Todas las páginas están hechas con la plantilla actual.');
    if (!await confirmar('Poner todo al día', plural(l.length, 'página se hizo', 'páginas se hicieron') + ' con una versión anterior de la plantilla:\n\n' + l.map(r => '· ' + nombreDe(r)).join('\n') + '\n\n¿Rehacerlas con la actual? No se toca ni una pregunta: solo cambia el armazón.', 'Ponerlas al día')) return;
    if (doc.datos && doc.sucio && l.includes(doc.ruta) && !await guardar()) return;
    try {
        const r = await ocupado('Rehaciendo páginas…', () => py.llamar('poner_al_dia')); await proyecto.recoger(r.cambios); if (doc.datos && r.cambios[doc.ruta]) await abrir(doc.ruta, true); else avisarDoc(doc.datos ? 'estado' : 'todo');
        await avisar('Páginas al día', plural(r.hechos.length, 'página rehecha', 'páginas rehechas') + '. ' + proyecto.comoSale() + (r.saltados.length ? '\n\nEstas no se han podido:\n\n' + r.saltados.map(x => '· ' + x.archivo + ': ' + x.motivo).join('\n') : ''));
    } catch (e) { avisar('Poner todo al día', e.message); }
}

/* ───────── el supuesto en un solo archivo ─────────
   Python dice qué le falta de la web (motor, estilos, fuentes); se baja y se vuelve a pedir. */
export async function autonomo() {
    await terminar(); const ausentes = [];
    try {
        const r = await ocupado('Preparando el archivo…', async decir => {
            for (let i = 0; i < 8; i++) {
                const x = await py.llamar('autonomo', { datos: doc.datos, ausentes }); if (x.html) return x; decir('Metiendo dentro ' + plural(x.traer.length, 'archivo', 'archivos') + ' de la web…');
                const l = await Promise.all(x.traer.map(async ruta => { try { const f = await fetch('../' + ruta); if (f.ok) return [ruta, new Uint8Array(await f.arrayBuffer())]; } catch (e) { /* no está */ } ausentes.push(ruta); return null; })); await py.escribir(l.filter(Boolean));
            }
            throw new Error('No se han podido reunir todas las piezas de la página.');
        });
        descargar((nombreDe(doc.ruta) || 'supuesto') + '_autonomo.html', r.html, 'text/html'); const faltan = r.faltan.concat(ausentes);
        if (faltan.length) await avisar('Archivo suelto', 'Descargado, pero no encontré esto y se ha quitado:\n\n' + faltan.map(x => '· ' + x).join('\n')); else estado('Descargado. Es un solo archivo que funciona sin la web.');
    } catch (e) { avisar('Archivo suelto', e.message); }
}

/* ───────── ayuda ───────── */
/* seccion: el apartado abierto (examen, enunciados…); sin él, lo que es propio del editor web */
const DE_LA_GUIA = { examen: 0, enunciados: 2, preguntas: 3, ajustes: 4 };
export async function ayuda(seccion) {
    try {
        const f = await fetch('../Py/INSTRUCCIONES.txt', { cache: 'no-cache' }); if (!f.ok) throw new Error('No encuentro las instrucciones en la web.');
        const n = DE_LA_GUIA[seccion], r = await py.llamar('ayuda', { texto: await f.text(), pestana: n === undefined ? null : n }), texto = h('pre.informe', { tabindex: '0' }), poner = i => { texto.textContent = r.secciones[i].cuerpo; texto.parentNode && (texto.parentNode.scrollTop = 0); }; poner(r.i);
        ventana({ titulo: 'Ayuda', ancho: 'grande', cuerpo: [campo({ titulo: 'Apartado', control: desplegable(r.secciones.map((s, i) => [i, resumen(s.titulo, 90)]), r.i, poner) }), h('p.menudo', 'La guía es la del editor de escritorio, que tiene los mismos campos repartidos en pestañas: la 1 y la 2 son aquí «Examen»; la 3, «Enunciados»; la 4, «Preguntas»; la 5, «Ajustes»; la 6, el botón de avisos de arriba, y la 7, «Normas», en la página de los supuestos. Lo que es propio de la web está en «El mismo editor, en la web».'), texto], botones: [{ texto: 'Atajos de teclado', al: w => { w.cerrar(null); atajos(); } }, { texto: 'Cerrar', valor: null, clase: 'principal' }] });
    } catch (e) { avisar('Ayuda', e.message); }
}
const ATAJOS = [['Moverse', [['Ctrl+Intro', 'Pregunta siguiente'], ['Ctrl+Mayús+Intro', 'Pregunta anterior'], ['Alt+AvPág / Alt+RePág', 'Lo mismo'], ['Tab', 'Campo siguiente'], ['Ctrl+O', 'Abrir otro supuesto'], ['Ctrl+F', 'Buscar y reemplazar']]],
    ['Escribir', [['Alt+P', 'Pregunta nueva'], ['Alt+1 … Alt+7', 'Marcar la correcta (A … G)'], ['Alt+N', 'Supuesto nuevo'], ['Alt+↑ / Alt+↓', 'Subir o bajar lo elegido, con el cursor en la lista'], ['Supr', 'Borrar lo marcado, con el cursor en la lista'], ['Ctrl+V', 'Pegar también imágenes, o una pregunta entera en una vacía']]],
    ['Formato', [['Ctrl+B, Ctrl+I, Ctrl+U', 'Negrita, cursiva, subrayado'], ['Ctrl+Mayús+X', 'Tachado'], ['Ctrl+Mayús+H', 'Resaltar'], ['Ctrl+L / Ctrl+J', 'Párrafo a la izquierda o justificado'], ['Ctrl+Mayús+M', 'Ver las marcas de formato'], ['Ctrl+Mayús+E', 'Escribir a lo grande']]],
    ['Guardar y ver', [['Ctrl+S', 'Guardar ya'], ['Ctrl+Z / Ctrl+Y', 'Deshacer y rehacer'], ['F6', 'Vista previa'], ['Alt+C', 'Solo la ficha, sin la lista ni «Así se ve»'], ['F1', 'Ayuda'], ['?', 'Esta lista']]]];
export const atajos = () => ventana({ titulo: 'Atajos de teclado', ancho: 'ancha', cuerpo: h('div.atajos', ATAJOS.map(([t, l]) => h('section', h('h3', t), h('dl', l.map(([k, que]) => [h('dt', k), h('dd', que)]))))), botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });
export const calculadora = () => open('../calculadora/plazos/', '_blank', 'noopener');
