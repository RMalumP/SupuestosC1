/* PESTAÑA 2 · BLOQUES DEL EXAMEN */
import { h, campo, grupo, entrada, casilla, opciones, color, boton, confirmar, numero, resumen } from './ui.js';
import { lista, botones, dos } from './lista.js';
import { doc, def, tocar, operar, avisar } from './documento.js';

const MAS_COLORES = [['Verde', '#7fbf8f'], ['Lavanda', '#b9a6e0']];
const num = (t, d) => { const v = parseFloat(String(t).replace(',', '.')); return isNaN(v) ? d : v; };
let vista = 'ficha';
export function irA(i) { vista = 'ficha'; doc.sel.bloque = i; }

export function pintar() {
    const d = doc.datos, i = doc.sel.bloque, b = d.bloques[i], suyas = id => d.preguntas.filter(q => q.bloqueId === id).length;
    const ir = (j, seguir) => { doc.sel.bloque = j; vista = seguir ? vista : 'ficha'; avisar('todo'); };
    const izquierda = [
        h('h2', 'Bloques del examen'), h('p.menudo', 'En el orden en que salen. Puede haber uno solo o varios, de supuesto o de teoría.'),
        lista({ etiqueta: 'Bloques', elegida: i, alElegir: ir, vacio: '', filas: d.bloques.map(x => ({ hijos: [h('span.pinta', { 'data-color': x.color }), h('b', x.id), h('span.crece', x.titulo), h('span.menudo', suyas(x.id) + ' preg.')] })) }),
        botones(['＋ Supuesto', () => { vista = 'ficha'; operar('bloque_anadir', { tipo: 'supuesto' }); }, 'accion'], ['＋ Teoría', () => { vista = 'ficha'; operar('bloque_anadir', { tipo: 'test' }); }, 'accion']),
        botones(['▲ Subir', () => operar('bloque_mover', { i, paso: -1 }), '', i === 0], ['▼ Bajar', () => operar('bloque_mover', { i, paso: 1 }), '', i === d.bloques.length - 1], ['Duplicar', () => operar('bloque_duplicar', { i })], ['Borrar', borrar, 'rojo', d.bloques.length === 1])
    ];
    izquierda[2].querySelectorAll('[data-color]').forEach(x => { x.style.background = x.dataset.color; });

    async function borrar() {
        const n = suyas(b.id);
        if (await confirmar('Borrar bloque', '¿Borrar el bloque «' + b.titulo + '»?' + (n ? '\n\nSe borrarán también sus ' + n + ' preguntas. Se puede deshacer.' : ''), 'Borrar', true)) operar('bloque_borrar', { i });
    }
    async function cambiarTipo(tipo) {
        const con = d.preguntas.filter(q => q.bloqueId === b.id && q.statementId).length;
        if (tipo === 'test' && con && !await confirmar('Cambiar a bloque de teoría', 'Este bloque tiene ' + con + ' pregunta(s) enlazadas a un enunciado.\n\nAl pasarlo a teoría dejarán de mostrar los hechos. El enunciado no se borra.', 'Pasar a teoría')) return avisar('todo');
        operar('bloque_tipo', { i, tipo });
    }
    const resumenPuntos = h('p.dato'); const pintarPuntos = () => { resumenPuntos.textContent = suyas(b.id) + ' preguntas en este bloque  ·  puntuación máxima: ' + numero(suyas(b.id) * b.acierto) + ' puntos'; }; pintarPuntos();
    const elColor = color(b.color, def.colorSupuesto, v => { b.color = v; tocar(); izquierda[2].children[i].firstChild.style.background = v; }, 'color del bloque');
    const [cId, cTitulo] = def.camposBloque;
    const puntos = (texto, clave, defecto, ayuda) => h('label.punto', h('span', texto), entrada(numero(b[clave]), v => { b[clave] = clave === 'acierto' ? num(v, defecto) : Math.abs(num(v, defecto)); pintarPuntos(); tocar(); }, { clase: 'corto', inputmode: 'decimal' }), h('small', ayuda));

    const ficha = [
        grupo('Identificación', h('div.rejilla',
            campo({ titulo: cTitulo[1], tecnico: cTitulo[2], html: cTitulo[3], ayuda: cTitulo[4], control: entrada(b.titulo, v => { b.titulo = v.trim() || (b.tipo === 'test' ? 'Teoría' : 'Supuesto práctico'); tocar(); izquierda[2].children[i].querySelector('.crece').textContent = b.titulo; }) }),
            campo({ titulo: cId[1], tecnico: cId[2], html: cId[3], ayuda: cId[4], clase: 'medio', control: h('input', { type: 'text', value: b.id, clase: 'corto codigo', onchange: e => { if (e.target.value !== b.id) operar('bloque_renombrar', { i, nuevo: e.target.value }); } }) }))),
        grupo('Tipo de bloque',
            campo({ titulo: 'Qué clase de preguntas lleva', tecnico: 'bloques[].tipo', html: '<span class="bh-tipo">', ayuda: 'Un bloque de supuesto enlaza sus preguntas con un enunciado, y los hechos aparecen encima. Un bloque de teoría son preguntas de test sueltas: al elegirlo, sus preguntas se desenganchan del enunciado.', control: opciones('tipo', [['supuesto', 'Supuesto práctico (preguntas con enunciado)'], ['test', 'Teoría (preguntas de test sueltas)']], b.tipo, cambiarTipo) })),
        grupo('Aspecto en la página',
            campo({ titulo: 'Color del bloque', tecnico: 'bloques[].color', html: '.nav-box.blq-XX', ayuda: 'Color de las casillas numeradas de la cabecera, del rótulo del bloque y de la barra que encabeza sus preguntas.', control: h('div.fila', elColor, [['Azul supuesto', def.colorSupuesto], ['Ámbar teoría', def.colorTest]].concat(MAS_COLORES).map(([n, v]) => { const x = boton(n, () => { b.color = v; elColor.poner(v); tocar(); izquierda[2].children[i].firstChild.style.background = v; }, { clase: 'tinte' }); x.style.setProperty('--tinte', v); return x; })) }),
            campo({ titulo: 'Cómo empiezan viéndose sus preguntas', tecnico: 'bloques[].modo', html: '.question-card.visible', ayuda: 'En cadena, todas las preguntas del bloque salen seguidas; en un supuesto se lee de corrido: enunciado 1, sus preguntas, enunciado 2, las suyas… De una en una se ve solo la pregunta actual. Es el estado de partida: el alumno puede cambiarlo si lo permites abajo.', control: opciones('modo', [['cadena', 'En cadena: todas seguidas'], ['individual', 'De una en una: solo la pregunta actual']], b.modo, v => { b.modo = v; tocar(); }) }),
            casilla('El alumno puede cambiarlo desde el panel ⚙', b.opcionUnaEnUna !== false, v => { b.opcionUnaEnUna = v; tocar(); }),
            casilla('La barra del bloque va encima del enunciado (si no, delante de la primera pregunta)', b.cabeceraSobreEnunciado !== false, v => { b.cabeceraSobreEnunciado = v; tocar(); })),
        grupo('Puntuación', h('div.puntos', puntos('Suma por acierto', 'acierto', 1, 'puntos por acierto'), puntos('Descuenta por fallo', 'fallo', 0, 'puntos que resta cada fallo'), puntos('Descuenta en blanco', 'blanco', 0, 'puntos que resta no contestar')), h('p.menudo', 'Se admiten decimales con coma: 0,33 descuenta un tercio. Cada bloque se corrige con su propio baremo y luego se suman.'), resumenPuntos),
        grupo('Intento aleatorio', campo({ titulo: 'Cuántas preguntas de este bloque salen al azar', tecnico: 'bloques[].porIntento', html: 'botón 🔀 «Nuevo intento (aleatorio)»', ayuda: '0 = salen todas. Con un número, en el intento aleatorio total salen solo esas, elegidas al azar. El orden de los bloques no cambia nunca.', control: entrada(b.porIntento, v => { b.porIntento = Math.max(0, Math.trunc(num(v, 0))); tocar(); }, { type: 'number', min: 0, max: 500, clase: 'corto', inputmode: 'numeric' }) }))
    ];
    const el = dos(izquierda, [h('h2.titulo-ficha', b.id + ' · ' + resumen(b.titulo, 60)), ficha], vista, 'Bloques'); el.addEventListener('vista', e => { vista = e.detail; }); return el;
}
