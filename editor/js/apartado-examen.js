/* APARTADO «EXAMEN» · título, tiempo y nota de corte, y los bloques en que se reparten las preguntas */
import { guardarPlantilla, plantillas } from './plantillas.js';
import { h, campo, grupo, entrada, casilla, opciones, desplegable, color, boton, confirmar, estado, numero, resumen, menu } from './ui.js';
import { botones, filaDe } from './lista.js';
import { arrastrable, puesto } from './arrastrar.js';
import { doc, def, tocar, operar, avisar } from './documento.js';

const MAS_COLORES = [['Verde', '#7fbf8f'], ['Lavanda', '#b9a6e0']];
const num = (t, d) => { const v = parseFloat(String(t).replace(',', '.')); return isNaN(v) ? d : v; };
const suyas = id => doc.datos.preguntas.filter(q => q.bloqueId === id).length;
/* doc.sel.examen: «datos», «bloques» (todos a la vez) o «bloque» (la ficha de uno). i: el bloque; sin él, los datos del examen */
export function irA(i) { doc.sel.examen = i === undefined ? 'datos' : 'bloque'; if (i !== undefined) doc.sel.bloque = i; }
const enBloque = () => doc.sel.examen === 'bloque' && !!doc.datos.bloques[doc.sel.bloque];
const enTodos = () => doc.sel.examen === 'bloques';
const anadir = tipo => { if (!enTodos()) doc.sel.examen = 'bloque'; return operar('bloque_anadir', { tipo }); };

export function pintar() {
    const d = doc.datos, i = doc.sel.bloque, elegido = enBloque() ? i : enTodos() ? -1 : -2, ir = j => { if (j === -1) doc.sel.examen = 'bloques'; else irA(j < 0 ? undefined : j); avisar('todo'); };      // -2, los datos; -1, todos los bloques
    const caja = h('div.lista.sin-marco', { role: 'listbox', 'aria-label': 'Examen', tabindex: '0' },
        filaDe({ elegida: elegido === -2, al: () => ir(-2), hijos: [h('span.crece', 'Datos del examen'), h('span.menudo', d.config.minutos + ' min')] }), h('p.grupo-lista', 'Bloques, en el orden en que salen'),
        filaDe({ elegida: elegido === -1, clase: 'todos-bloques', al: () => ir(-1), hijos: [h('span.crece', 'Todos a la vez'), h('span.menudo', d.bloques.length + (d.bloques.length === 1 ? ' bloque' : ' bloques'))] }),
        d.bloques.map((x, j) => filaDe({ elegida: j === elegido, clase: 'bloque', al: () => ir(j), hijos: [pintaDe(x.color), h('span.crece', x.titulo), h('span.menudo', suyas(x.id) + ' preg.')] })));
    caja.addEventListener('keydown', e => { if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.altKey) return; e.preventDefault(); const j = elegido + (e.key === 'ArrowDown' ? 1 : -1); if (j >= -2 && j < d.bloques.length) ir(j); });
    arrastrable(caja, { fila: '.bloque', asa: '.pinta', soltar: (de, junto, despues) => { const a = puesto(de, junto, despues); if (a !== de) { if (!enTodos()) doc.sel.examen = 'bloque'; operar('bloque_llevar', { i: de, a }); } } });
    const lista = [caja, h('div.pie-lista', botones(['＋ Supuesto', () => anadir('supuesto'), 'accion', false, 'Bloque de preguntas con enunciado'], ['＋ Teoría', () => anadir('test'), 'accion', false, 'Bloque de preguntas de test sueltas'], ['De plantilla…', () => plantillas('bloque'), '', false, 'Un bloque que guardaste como plantilla']))];
    return { lista, ficha: enBloque() ? deBloque(i, caja.querySelectorAll('.bloque')[i]) : enTodos() ? deTodos([...caja.querySelectorAll('.bloque')]) : delExamen() };
}
const pintaDe = c => { const x = h('span.pinta', { title: 'Arrastra para cambiar el orden' }); x.style.background = c; return x; };
export function movil() {
    const n = doc.datos.bloques.length, i = enBloque() ? doc.sel.bloque : enTodos() ? -1 : -2, ir = j => { if (j === -1) doc.sel.examen = 'bloques'; else irA(j < 0 ? undefined : j); avisar('todo'); };
    return { texto: i === -2 ? 'Examen' : i < 0 ? 'Todos los bloques' : 'Bloque ' + (i + 1) + ' de ' + n, antes: i >= -1 && (() => ir(i - 1)), despues: i < n - 1 && (() => ir(i + 1)), mas: b => menu(b, [{ texto: '＋ Bloque de supuesto', al: () => anadir('supuesto') }, { texto: '＋ Bloque de teoría', al: () => anadir('test') }, { texto: 'Desde una plantilla propia…', al: () => plantillas('bloque') }]) };
}
export const mover = paso => { if (enBloque()) operar('bloque_mover', { i: doc.sel.bloque, paso }); };

function delExamen() {
    const c = doc.datos.config;
    const campos = def.camposConfig.map(([clave, titulo, tecnico, html, ayuda]) => {
        let control;
        if (clave === 'minutos') control = entrada(c.minutos, v => { c.minutos = Math.max(1, Math.trunc(num(v, 30))); tocar(); }, { type: 'number', min: 1, max: 600, clase: 'corto', inputmode: 'numeric' });
        else if (clave === 'aptoPorcentaje') control = entrada(numero(c.aptoPorcentaje), v => { c.aptoPorcentaje = Math.min(100, Math.max(0, num(v, 50))); tocar(); }, { clase: 'corto', inputmode: 'decimal' });
        else if (clave === 'logo') {
            const e = entrada(c.logo, v => { c.logo = v; tocar(); }, { clase: 'codigo' });
            control = h('div.fila', { dataset: { foco: 'input' } }, e, boton('Restaurar el de la plantilla', () => { c.logo = e.value = def.logoDefecto; tocar(); }));
        } else control = entrada(c[clave], v => { c[clave] = v; tocar(); });
        return campo({ titulo, tecnico, html, ayuda, control, clase: ['minutos', 'aptoPorcentaje'].includes(clave) ? 'medio' : '' });
    });
    const de = k => campos[def.camposConfig.findIndex(x => x[0] === k)], cabecera = ['logo', 'logoAlt', 'organismo'];
    return [h('div.cab-ficha', h('h2.titulo-ficha', 'Datos del examen')),
        grupo('Título y corrección', h('div.rejilla', def.camposConfig.map(x => x[0]).filter(k => !cabecera.includes(k)).map(de),
            campo({
                titulo: 'Respuestas que salen en cada pregunta', tecnico: 'config.respuestas', html: 'nº de <div class="option">',
                ayuda: 'Lo normal son cuatro. Si eliges 3, 4 o 5, todas las preguntas salen con ese número: se muestran siempre las correctas y se sortean los distractores que falten. Así puedes escribir hasta siete opciones en una pregunta y que cada intento enseñe unas cuantas distintas. A una pregunta suelta se le puede dar un número propio, debajo de sus respuestas.',
                control: desplegable(def.respuestasExamen, c.respuestas, v => { c.respuestas = v; tocar(); })
            }),
            campo({
                titulo: 'Cómo se pone la nota', tecnico: 'config.puntosPorParte', html: '<div class="score-partes">',
                ayuda: 'Por partes, como en el examen oficial: cada bloque vale lo mismo y hay que superar el porcentaje de APTO en cada uno, no en la suma. Los bloques de preguntas de reserva (se marcan en su bloque, en «Puntuación») no cuentan.',
                control: desplegable([[0, 'Una sola nota para todo el examen']].concat([...new Set([50, 100, c.puntosPorParte || 50])].map(n => [n, 'Por partes: de 0 a ' + numero(n) + ' cada bloque'])), c.puntosPorParte || 0, v => { if (v) c.puntosPorParte = v; else delete c.puntosPorParte; tocar(); })
            }))),
        h('details.grupo', h('summary', 'Logotipo y línea del organismo'), h('div.rejilla', cabecera.map(de)))];
}

async function borrar(i) {
    const b = doc.datos.bloques[i], n = suyas(b.id);
    if (await confirmar('Borrar bloque', '¿Borrar el bloque «' + b.titulo + '»?' + (n ? '\n\nSe borrarán también sus ' + n + ' preguntas. Se puede deshacer.' : ''), 'Borrar', true)) operar('bloque_borrar', { i });
}
async function cambiarTipo(i, tipo) {
    const b = doc.datos.bloques[i], con = doc.datos.preguntas.filter(q => q.bloqueId === b.id && q.statementId).length;
    if (tipo === 'test' && con && !await confirmar('Cambiar a bloque de teoría', 'Este bloque tiene ' + con + ' pregunta(s) enlazadas a un enunciado.\n\nAl pasarlo a teoría dejarán de mostrar los hechos. El enunciado no se borra.', 'Pasar a teoría')) return avisar('todo');
    operar('bloque_tipo', { i, tipo });
}
const llevar = (i, paso) => operar('bloque_mover', { i, paso });
const opcionesDe = i => { const l = doc.datos.bloques; return [{ texto: 'Duplicar', al: () => operar('bloque_duplicar', { i }) }, l.length > 1 && { texto: 'Poner sus puntos y opciones en los demás', al: () => operar('bloque_a_todos', { i }) }, { texto: 'Guardar como plantilla…', al: () => guardarPlantilla('bloque', i) }, { texto: 'Subir', tecla: 'Alt+↑', apagado: i === 0, al: () => llevar(i, -1) }, { texto: 'Bajar', tecla: 'Alt+↓', apagado: i === l.length - 1, al: () => llevar(i, 1) }, '-', { texto: 'Borrar…', clase: 'rojo', apagado: l.length === 1, al: () => borrar(i) }]; };
const deSerie = tipo => tipo === 'test' ? 'Teoría' : 'Supuesto práctico';

/* Todos los bloques abiertos en la misma pantalla. filas: las suyas en la lista de la izquierda */
function deTodos(filas) {
    const l = doc.datos.bloques, total = h('p.dato', { role: 'status' });
    const sumar = () => { const cuentan = l.filter(b => !b.reserva); total.textContent = 'En total: ' + doc.datos.preguntas.length + ' preguntas  ·  ' + numero(cuentan.reduce((s, b) => s + suyas(b.id) * b.acierto, 0)) + ' puntos como máximo' + (cuentan.length < l.length ? ', sin contar las de reserva' : ''); }; sumar();
    const uno = (b, i) => {
        const n = suyas(b.id), otro = l[i === l.length - 1 ? i - 1 : i + 1], pasa = !!otro && otro.tipo === b.tipo, de = ' · ' + b.titulo, porque = !otro ? 'Solo hay un bloque' : pasa ? '' : 'El de al lado es de otro tipo: sus preguntas se cambian de bloque en su ficha';
        const pinta = v => { b.color = v; el.style.setProperty('--tinte', v); filas[i].querySelector('.pinta').style.background = v; tocar(); };
        const puntos = (texto, clave, defecto) => h('label', h('span', texto), entrada(numero(b[clave]), v => { b[clave] = clave === 'acierto' ? num(v, defecto) : Math.abs(num(v, defecto)); sumar(); tocar(); }, { clase: 'corto', inputmode: 'decimal', 'aria-label': texto + de }));
        const cuenta = entrada(n, () => {}, { type: 'number', min: 0, max: 500, clase: 'corto', inputmode: 'numeric', disabled: !pasa, 'aria-label': 'Cuántas preguntas' + de }), poner = k => operar('bloque_cuantas', { i, n: k }, m => { estado(m, 'mal'); cuenta.value = n; });
        cuenta.addEventListener('change', () => { const k = Math.trunc(num(cuenta.value, n)); if (k !== n) poner(k); });
        const mas = boton('⋯', () => menu(mas, [{ texto: 'Abrir su ficha', al: () => { irA(i); avisar('todo'); } }].concat(opcionesDe(i))), { clase: 'b-icono', 'aria-label': 'Opciones' + de, 'aria-haspopup': 'menu' }), si = (texto, explica, v, al) => { const c = casilla(texto, v, x => { al(x); sumar(); tocar(); }); c.title = explica; return c; };
        const el = h('section.grupo.bloque-abierto', { 'aria-label': 'Bloque ' + (i + 1) + de },
            h('div.fila.sin-corte', h('span.asa', { title: 'Arrastra para cambiar el orden', 'aria-hidden': 'true' }, '⋮⋮'), h('input.muestra', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : def.colorSupuesto, 'aria-label': 'Color' + de, oninput: e => pinta(e.target.value) }),
                entrada(b.titulo, v => { b.titulo = v.trim() || deSerie(b.tipo); filas[i].querySelector('.crece').textContent = b.titulo; tocar(); }, { clase: 'crece', 'aria-label': 'Nombre del bloque ' + (i + 1) }), mas),
            h('div.bloque-datos',
                h('label', h('span', 'Tipo'), desplegable([['supuesto', 'Supuesto'], ['test', 'Teoría']], b.tipo, v => cambiarTipo(i, v), { 'aria-label': 'Tipo' + de })),
                h('div', { title: porque }, h('span', 'Preguntas'), h('span.fila.sin-corte', boton('−', () => poner(n - 1), { disabled: !pasa || !n, 'aria-label': 'Una pregunta menos' + de }), cuenta, boton('+', () => poner(n + 1), { disabled: !pasa || !suyas(otro.id), 'aria-label': 'Una pregunta más' + de }))),
                puntos('Acierto +', 'acierto', 1), puntos('Fallo −', 'fallo', 0), puntos('Blanco −', 'blanco', 0),
                h('label', { title: '0 = salen todas' }, h('span', 'Al azar'), entrada(b.porIntento, v => { b.porIntento = Math.max(0, Math.trunc(num(v, 0))); tocar(); }, { type: 'number', min: 0, max: 500, clase: 'corto', inputmode: 'numeric', 'aria-label': 'Cuántas salen al azar' + de }))),
            h('div.bloque-casillas', si('De una en una', 'Empieza enseñando solo la pregunta actual. Sin marcar, todas seguidas', b.modo === 'individual', v => { b.modo = v ? 'individual' : 'cadena'; }), si('El alumno lo cambia', 'El alumno puede elegir, en el panel ⚙, si las ve seguidas o de una en una', b.opcionUnaEnUna !== false, v => { b.opcionUnaEnUna = v; }), b.tipo !== 'test' && si('Barra arriba', 'La barra con el nombre del bloque va encima del enunciado. Sin marcar, delante de la primera pregunta', b.cabeceraSobreEnunciado !== false, v => { b.cabeceraSobreEnunciado = v; }), si('De reserva', 'Se corrigen, pero no cuentan para la nota', b.reserva === true, v => { if (v) b.reserva = true; else delete b.reserva; })));
        el.style.setProperty('--tinte', b.color); return el;
    };
    const caja = h('div.bloques-abiertos', l.map(uno)); arrastrable(caja, { fila: '.bloque-abierto', asa: '.asa', soltar: (de, junto, despues) => { const a = puesto(de, junto, despues); if (a !== de) operar('bloque_llevar', { i: de, a }); } });
    return [h('div.cab-ficha', h('h2.titulo-ficha', 'Bloques'), botones(['＋ Supuesto', () => anadir('supuesto'), 'accion'], ['＋ Teoría', () => anadir('test'), 'accion'])), l.length > 1 && h('p.menudo', 'Al cambiar cuántas preguntas lleva un bloque, las que sobran pasan al siguiente y las que faltan vienen de él.'), caja, total];
}

function deBloque(i, fila) {
    const d = doc.datos, b = d.bloques[i], titulo = h('span', resumen(b.titulo, 70)), pinta = v => { fila.querySelector('.pinta').style.background = v; }, nombreEnLista = t => { fila.querySelector('.crece').textContent = t; };
    const resumenPuntos = h('p.dato'); const pintarPuntos = () => { resumenPuntos.textContent = suyas(b.id) + ' preguntas en este bloque  ·  puntuación máxima: ' + numero(suyas(b.id) * b.acierto) + ' puntos'; }; pintarPuntos();
    const elColor = color(b.color, def.colorSupuesto, v => { b.color = v; tocar(); pinta(v); }, 'color del bloque');
    const [cId, cTitulo] = def.camposBloque;
    const puntos = (texto, clave, defecto, ayuda) => h('label.punto', h('span', texto), entrada(numero(b[clave]), v => { b[clave] = clave === 'acierto' ? num(v, defecto) : Math.abs(num(v, defecto)); pintarPuntos(); tocar(); }, { clase: 'corto', inputmode: 'decimal' }), h('small', ayuda));

    const ficha = [
        grupo('Identificación', h('div.rejilla',
            campo({ titulo: cTitulo[1], tecnico: cTitulo[2], html: cTitulo[3], ayuda: cTitulo[4], control: entrada(b.titulo, v => { b.titulo = v.trim() || deSerie(b.tipo); tocar(); titulo.textContent = resumen(b.titulo, 70); nombreEnLista(b.titulo); }) }),
            campo({ titulo: cId[1], tecnico: cId[2], html: cId[3], ayuda: cId[4], clase: 'medio', control: h('input', { type: 'text', value: b.id, clase: 'corto codigo', onchange: e => { if (e.target.value !== b.id) operar('bloque_renombrar', { i, nuevo: e.target.value }); } }) }))),
        grupo('Tipo de bloque',
            campo({ titulo: 'Qué clase de preguntas lleva', tecnico: 'bloques[].tipo', html: '<span class="bh-tipo">', ayuda: 'Un bloque de supuesto enlaza sus preguntas con un enunciado, y los hechos aparecen encima. Un bloque de teoría son preguntas de test sueltas: al elegirlo, sus preguntas se desenganchan del enunciado.', control: opciones('tipo', [['supuesto', 'Supuesto práctico (preguntas con enunciado)'], ['test', 'Teoría (preguntas de test sueltas)']], b.tipo, v => cambiarTipo(i, v)) })),
        grupo('Aspecto en la página',
            campo({ titulo: 'Color del bloque', tecnico: 'bloques[].color', html: '.nav-box.blq-XX', ayuda: 'Color de las casillas numeradas de la cabecera, del rótulo del bloque y de la barra que encabeza sus preguntas.', control: h('div.fila', elColor, [['Azul supuesto', def.colorSupuesto], ['Ámbar teoría', def.colorTest]].concat(MAS_COLORES).map(([n, v]) => { const x = boton(n, () => { b.color = v; elColor.poner(v); tocar(); pinta(v); }, { clase: 'tinte' }); x.style.setProperty('--tinte', v); return x; })) }),
            campo({ titulo: 'Cómo empiezan viéndose sus preguntas', tecnico: 'bloques[].modo', html: '.question-card.visible', ayuda: 'En cadena, todas las preguntas del bloque salen seguidas; en un supuesto se lee de corrido: enunciado 1, sus preguntas, enunciado 2, las suyas… De una en una se ve solo la pregunta actual. Es el estado de partida: el alumno puede cambiarlo si lo permites abajo.', control: opciones('modo', [['cadena', 'En cadena: todas seguidas'], ['individual', 'De una en una: solo la pregunta actual']], b.modo, v => { b.modo = v; tocar(); }) }),
            casilla('El alumno puede cambiarlo desde el panel ⚙', b.opcionUnaEnUna !== false, v => { b.opcionUnaEnUna = v; tocar(); }),
            casilla('La barra del bloque va encima del enunciado (si no, delante de la primera pregunta)', b.cabeceraSobreEnunciado !== false, v => { b.cabeceraSobreEnunciado = v; tocar(); })),
        grupo('Puntuación', h('div.puntos', puntos('Suma por acierto', 'acierto', 1, 'puntos por acierto'), puntos('Descuenta por fallo', 'fallo', 0, 'puntos que resta cada fallo'), puntos('Descuenta en blanco', 'blanco', 0, 'puntos que resta no contestar')), h('p.menudo', 'Se admiten decimales con coma: 0,33 descuenta un tercio. Cada bloque se corrige con su propio baremo y luego se suman.'), resumenPuntos,
            casilla('Son preguntas de reserva: se corrigen, pero no cuentan para la nota', b.reserva === true, v => { if (v) b.reserva = true; else delete b.reserva; tocar(); })),
        grupo('Intento aleatorio', campo({ titulo: 'Cuántas preguntas de este bloque salen al azar', tecnico: 'bloques[].porIntento', html: 'botón 🔀 «Nuevo intento (aleatorio)»', ayuda: '0 = salen todas. Con un número, en el intento aleatorio total salen solo esas, elegidas al azar. El orden de los bloques no cambia nunca.', control: entrada(b.porIntento, v => { b.porIntento = Math.max(0, Math.trunc(num(v, 0))); tocar(); }, { type: 'number', min: 0, max: 500, clase: 'corto', inputmode: 'numeric' }) }))
    ];
    const masDe = boton('Opciones', () => menu(masDe, opcionesDe(i)), { 'aria-label': 'Opciones del bloque', 'aria-haspopup': 'menu' });
    return [h('div.cab-ficha', h('h2.titulo-ficha', b.id + ' · ', titulo), h('div.botones', masDe)), ficha];
}
