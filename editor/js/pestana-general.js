/* PESTAÑA 1 · DATOS GENERALES */
import { h, campo, grupo, entrada, casilla, desplegable, color, boton, estado, numero } from './ui.js';
import { doc, def, tocar } from './documento.js';

const num = (t, d) => { const v = parseFloat(String(t).replace(',', '.')); return isNaN(v) ? d : v; };

export function pintar() {
    const c = doc.datos.config, t = doc.datos.tema;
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
    if (!c.justificar || typeof c.justificar !== 'object') c.justificar = Object.assign({}, def.justificarDefecto);

    const previa = h('div.previa', { 'aria-hidden': 'true' }, h('div.previa-barra', h('b', '1'), h('span', 'TIEMPO 30:00')), h('div.previa-tarjeta', 'Texto de una pregunta de ejemplo'), h('div.previa-hechos', 'Bloque de hechos del enunciado'));
    const pintarPrevia = () => {
        const [barra, tarjeta, hechos] = previa.children; previa.style.background = t.fondo; barra.style.background = t.barra; barra.style.color = t.acento;
        barra.firstChild.style.background = t.acento; barra.firstChild.style.color = t.fondo; tarjeta.style.background = t.tarjeta; tarjeta.style.color = t.texto; hechos.style.background = t.fondoHechos; hechos.style.color = t.gris;
    };
    const muestras = {};
    const paleta = h('div.paleta', def.camposTema.map(([clave, visible, variable, ayuda]) => {
        muestras[clave] = color(t[clave], def.temaDefecto[clave], v => { t[clave] = v; pintarPrevia(); tocar(); }, visible);
        return h('div.tono', muestras[clave], h('div', h('b', visible), h('p.menudo', ayuda), h('p.tecnico', 'tema.' + clave + '  →  ' + variable)));
    }));
    pintarPrevia();

    return h('div.una',
        grupo('Datos del examen', h('div.rejilla', campos)),
        grupo('Respuestas que salen en cada pregunta',
            campo({
                titulo: 'Respuestas que se muestran', tecnico: 'config.respuestas', html: 'nº de <div class="option">',
                ayuda: 'Lo normal son cuatro. Si eliges 3, 4 o 5, todas las preguntas salen con ese número: se muestran siempre las correctas y se sortean los distractores que falten. Así puedes escribir hasta siete opciones en una pregunta y que cada intento enseñe unas cuantas distintas. En la pestaña 4 se le puede dar a una pregunta suelta un número propio.',
                control: desplegable(def.respuestasExamen, c.respuestas, v => { c.respuestas = v; tocar(); })
            })),
        grupo('Opciones para quien hace el examen',
            casilla('Mostrar el corazón de favoritas en cada pregunta', c.corazon !== false, v => { c.corazon = v; tocar(); }),
            casilla('Dejar subrayar con colores el enunciado, las preguntas y las respuestas', c.subrayar !== false, v => { c.subrayar = v; tocar(); }),
            h('p.menudo', 'Cada persona puede apagarlas también desde el panel ⚙ de la página.')),
        grupo('Texto justificado',
            [['enunciado', 'Justificar el enunciado'], ['pregunta', 'Justificar las preguntas y sus respuestas'], ['motivacion', 'Justificar la motivación y el consejo']].map(([k, texto]) => casilla(texto, c.justificar[k] !== false, v => { c.justificar[k] = v; tocar(); })),
            h('p.menudo', 'Un párrafo suelto puede quedar a la izquierda con el botón «Izq.» de la barra de formato.')),
        grupo('Colores de la página',
            h('p.menudo', 'Cambian los fondos, textos y acentos de todo el examen. El color de cada bloque de preguntas se elige en la pestaña 2.'), previa, paleta,
            boton('Restaurar los colores originales', () => { Object.assign(t, def.temaDefecto); Object.keys(muestras).forEach(k => muestras[k].poner(t[k])); pintarPrevia(); tocar(); estado('Colores originales de la plantilla.'); })));
}
