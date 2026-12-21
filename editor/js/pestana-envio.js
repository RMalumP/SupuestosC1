/* PESTAÑA 5 · BOTONES, OPCIONES Y ENVÍO DE RESULTADOS */
import { h, campo, grupo, entrada, casilla, boton, estado, resumen } from './ui.js';
import { doc, def, tocar, avisar } from './documento.js';

const copia = x => JSON.parse(JSON.stringify(x));
const EXTRAS = [['fuente', 'Tamaño de letra (A, A+, A++)', ''], ['tema', 'Tema oscuro', 'Empieza en oscuro'], ['deslizar', 'Deslizar para cambiar de pregunta (móvil)', 'Empieza activado'], ['atajos', 'Atajos de teclado (?)', '']];
/* La dirección del formulario se suele copiar con el final que no es */
const direccion = (o, clave, attrs) => { const e = entrada(o[clave], v => { o[clave] = v.trim(); tocar(); }, Object.assign({ clase: 'codigo', spellcheck: 'false', inputmode: 'url', onchange: () => { const bien = e.value.trim().replace(/\/viewform(\?.*)?$/, '/formResponse'); if (bien !== e.value) { e.value = o[clave] = bien; tocar(); estado('Corregido: la dirección tiene que terminar en /formResponse.'); } } }, attrs)); return e; };
const suelta = (o, clave, attrs) => entrada(o[clave], v => { o[clave] = v.trim(); tocar(); }, Object.assign({ clase: 'codigo', spellcheck: 'false', placeholder: 'entry.…' }, attrs));

export function pintar() {
    const d = doc.datos, c = d.config, ui = d.interfaz, rehacer = () => { tocar(); avisar('todo'); };
    const bandera = (o, clave, texto) => casilla(texto, o[clave] !== false, v => { o[clave] = v; tocar(); });

    const todas = si => { Object.values(ui).concat(Object.values(c.panel)).forEach(o => { o.visible = si; }); c.corazon = c.subrayar = si; Object.keys(c.justificar).forEach(k => { c.justificar[k] = si; }); rehacer(); };
    const restablecer = () => {
        Object.entries(def.interfazDefecto).forEach(([k, base]) => Object.keys(base).forEach(x => { if (typeof base[x] === 'boolean') ui[k][x] = base[x]; }));
        c.panel = copia(def.panelDefecto); c.corazon = c.subrayar = true; c.justificar = copia(def.justificarDefecto); rehacer();
    };
    const opciones = grupo('Opciones de la página: activar o desactivar',
        h('p.menudo', 'Lo que desmarques no sale en la página. Más abajo puedes cambiar además los textos de cada botón.'),
        h('div.marcas-dos', EXTRAS.map(([k, texto, activa]) => h('div.fila.opcion', bandera(c.panel[k], 'visible', texto), activa && bandera(c.panel[k], 'activa', activa))),
            bandera(c, 'corazon', 'Corazón de favoritas ♥'), bandera(c, 'subrayar', 'Subrayar con colores'), bandera(c.justificar, 'enunciado', 'Justificar el enunciado'), bandera(c.justificar, 'pregunta', 'Justificar las preguntas y respuestas'), bandera(c.justificar, 'motivacion', 'Justificar las justificaciones')),
        h('div.fila', boton('Activar todas', () => todas(true)), boton('Desactivar todas', () => todas(false)), boton('Restablecer', restablecer)));

    /* Un botón u opción: si se ve, cómo empieza y sus textos. Vacío = el texto de serie */
    const fila = (clave, titulo, html, rotulo, ayuda) => {
        const base = def.interfazDefecto[clave], o = ui[clave];
        const texto = (k, etiqueta, attrs) => k in base && h('label.con-rotulo', h('span', etiqueta), entrada(o[k], v => { o[k] = v.trim() || base[k]; tocar(); }, Object.assign({ placeholder: base[k] }, attrs)));
        return campo({
            titulo, tecnico: 'interfaz.' + clave, html, ayuda, sinRotulo: true, clase: 'boton-ui',
            control: h('div', h('div.fila.opcion', bandera(o, 'visible', 'Se ve'), Object.entries(def.camposEstado).map(([k, t]) => k in base && casilla(t, o[k], v => { o[k] = v; tocar(); }))),
                h('div.rejilla', texto('texto', rotulo || 'Texto', clave === 'botonCasa' ? { clase: 'corto' } : null), texto('titulo', 'Título (al pasar el ratón)'), texto('url', 'Página de destino', { clase: 'codigo' })))
        });
    };

    const e = d.envio, casillas5 = o => h('div.casillas', def.camposEnvioBloque.map(([k, t]) => h('label.con-rotulo', h('span', t), suelta(o, k))));
    const envio = grupo('Envío de resultados (formulario de Google)',
        campo({ titulo: 'Dirección a la que se envían los resultados', tecnico: 'envio.url', html: 'formulario destino del botón 📤', ayuda: 'Es la dirección del formulario terminada en /formResponse. Se obtiene abriendo el formulario, copiando su enlace y cambiando el final «/viewform» por «/formResponse» (si se te olvida, se cambia solo). Si se deja vacía, el botón de enviar no aparece.', control: direccion(e, 'url') }),
        h('details', h('summary', 'Cómo se averigua la casilla de cada dato'), h('p.menudo', 'En el formulario, menú ⋮ → «Obtener enlace autorrellenado», rellena cada campo con un valor cualquiera y copia el enlace: dentro verás trozos como «entry.1234567=lo-que-escribiste». Ese «entry.1234567» es lo que hay que pegar aquí. Las casillas que dejes vacías no se envían.')),
        h('div.rejilla', def.camposEnvio.map(([k, t, que]) => campo({ titulo: t, tecnico: 'envio.' + k, ayuda: 'Se manda ' + que + '.', control: suelta(e, k) }))),
        h('div', bandera(e, 'enviarTotal', 'Enviar el TOTAL de todos los bloques (recuento absoluto)'), h('p.menudo', 'Es lo normal cuando el examen tiene varios bloques pero un solo formulario: se manda una única cifra para todo el examen. Si una casilla de aquí coincide con la de algún bloque, manda el total.')),
        casillas5(e.total),
        h('details', { open: d.bloques.some(b => Object.values(b.envio).some(Boolean)) }, h('summary', 'Casillas de cada bloque (opcional)'), h('p.menudo', 'Para llevar al formulario cuántas preguntas tuvo cada sección y cómo fue en ella. Se envían solo los bloques que hayan salido en ese intento.'),
            d.bloques.map(b => h('div.bloque-envio', h('b', b.id + ' · ' + resumen(b.titulo, 40)), casillas5(b.envio)))));

    const det = d.envioDetalle, n = def.casillasDetalle.length;
    const lista = h('textarea.codigo', { rows: 8, spellcheck: 'false', 'aria-label': 'Casillas de las preguntas, una por línea', onchange: () => {
        const l = lista.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, n); det.preguntas = l.length ? l.concat(def.casillasDetalle.slice(l.length)) : def.casillasDetalle.slice(); lista.value = det.preguntas.join('\n'); tocar();
    } }); lista.value = det.preguntas.join('\n');
    const detalle = grupo('Envío automático del detalle, pregunta a pregunta',
        h('p.menudo', 'No sustituye al de arriba: se manda solo al corregir el examen (o al acabarse el tiempo). Lleva el nombre del supuesto, la fecha y la hora, los aciertos y los fallos, y qué se marcó en cada pregunta. Viene ya configurado: no hace falta tocar nada.'),
        h('details', { open: false }, h('summary', 'Configuración del detalle'), h('div.dentro',
            campo({ titulo: 'Dirección del formulario del detalle', tecnico: 'envioDetalle.url', html: 'formulario que se manda solo al corregir', ayuda: 'Igual que la de arriba, terminada en /formResponse. Si se deja vacía, no se manda nada.', control: direccion(det, 'url') }),
            h('div.rejilla', def.camposEnvioDetalle.map(([k, t, que]) => campo({ titulo: t, tecnico: 'envioDetalle.' + k, ayuda: 'Se manda ' + que + '.', control: suelta(det, k) }))),
            campo({ titulo: 'Casillas de las ' + n + ' preguntas', tecnico: 'envioDetalle.preguntas', ayuda: 'Una por línea, en orden: Pregunta 1, Pregunta 2… Cada pregunta va siempre a la casilla de su número en la pestaña 4, aunque el intento salga desordenado. Si se borran todas, vuelven las del proyecto.', control: lista }),
            boton('↺ Restaurar las casillas del proyecto', () => { det.preguntas = def.casillasDetalle.slice(); lista.value = det.preguntas.join('\n'); tocar(); }))));

    return h('div.una', opciones,
        grupo('Cabecera y panel de opciones (⚙)', def.camposCabecera.map(([k, t, html, rotulo, ayuda]) => fila(k, t, html, rotulo, ayuda))),
        grupo('Botones de abajo y de la pantalla de resultados', h('p.menudo', 'Desmarca los que no quieras que aparezcan.'), def.camposBotonera.map(([k, t, html, ayuda]) => fila(k, t, html, 'Texto del botón', ayuda))),
        envio, detalle);
}
