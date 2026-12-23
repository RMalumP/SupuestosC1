/* APARTADOS DE LA WEB · qué se ve en la portada, «Mi estudio», «Practicar» e «Impugnaciones y foro», y los apartados
   propios (Py/apartados_datos.py). Se guarda en datos/supuestos-datos.js, como el menú; en la web lo aplica js/apartados.js. */
import { h, ventana, vaciar, boton, campo, entrada, desplegable, confirmar, estado } from './ui.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { avisar as avisarDoc } from './documento.js';

export async function apartados() {
    const sitio = h('div.apartados-lista'), mal = h('p.error', { role: 'alert', hidden: true }); let d, ocupada = false;
    ventana({ titulo: 'Apartados de la web', ancho: 'ancha', clase: 'apartados-web', botones: [{ texto: 'Cerrar', valor: null }], cuerpo: [
        h('div.fila', h('p.menudo.crece', 'Desmarca lo que no quieras que se vea. Nadie pierde lo que tenga guardado: si lo vuelves a marcar, sigue ahí.'), boton('＋ Apartado propio…', () => editar(), { clase: 'principal' })), mal, sitio] });
    const fallar = e => { mal.textContent = e.message; mal.hidden = false; };
    async function cambiar(operacion, args, texto) {
        if (ocupada) return false; ocupada = true; mal.hidden = true;
        try { const r = await py.llamar('apartados_cambiar', Object.assign({ operacion }, args)); await proyecto.recoger(r.cambios); d = r; avisarDoc('todo'); estado(texto + ' ' + proyecto.comoSale()); return true; }
        finally { ocupada = false; pintar(); }
    }
    const probar = (...a) => cambiar(...a).catch(fallar);
    function interruptor(x, ident, nombre, extra) {
        const c = h('input', { type: 'checkbox', checked: !x.oculto, disabled: !!extra.apagado, 'data-foco': ident, onchange: () => probar('ocultar', { ident, oculto: !c.checked }, c.checked ? '«' + nombre + '» volverá a verse.' : '«' + nombre + '» dejará de verse.') });
        return h('div.apartado-fila' + (x.oculto || extra.apagado ? '.oculto' : '') + (extra.dentro ? '.dentro' : ''), h('label.casilla', c, h('span.dos-renglones', h('span', nombre), extra.donde && h('small', extra.donde))), extra.botones);
    }
    function pintar() {
        const foco = sitio.contains(document.activeElement) && document.activeElement.dataset.foco;
        vaciar(sitio, d.paginas.map(p => h('section.grupo', h('div.fila', h('h3.crece', p.nombre), h('a.enlace', { href: '../' + p.archivo, target: '_blank', rel: 'noopener', title: 'Como está publicada ahora' }, 'Ver la página')),
            p.fijos.map(x => interruptor(x, x.id, x.nombre, { dentro: !!x.de, apagado: x.de && p.fijos.find(y => y.id === x.de).oculto })),
            p.propios.map((x, i) => interruptor(x, 'propio:' + x.id, x.titulo, { donde: 'Propio · ' + x.donde + (x.seccion ? ': ' + x.seccion : ''), botones: h('div.fila',
                p.propios.length > 1 && [boton('▲', () => probar('mover', { ident: x.id, paso: -1 }, 'Orden cambiado.'), { 'aria-label': 'Subir ' + x.titulo, disabled: !i }), boton('▼', () => probar('mover', { ident: x.id, paso: 1 }, 'Orden cambiado.'), { 'aria-label': 'Bajar ' + x.titulo, disabled: i === p.propios.length - 1 })],
                boton('Editar…', () => editar(x)), boton('Quitar', async () => { if (await confirmar('Quitar el apartado', '¿Quito «' + x.titulo + '»? Se pierde lo que has escrito en él. Si solo quieres que no se vea, desmárcalo.', 'Quitar', true)) probar('quitar', { ident: x.id }, 'Apartado quitado.'); }, { clase: 'rojo' })) })))));
        const e = foco && [...sitio.querySelectorAll('[data-foco]')].find(b => b.dataset.foco === foco); if (e) e.focus({ preventScroll: true });
    }
    function editar(x) {
        const c = Object.assign({ sitio: d.sitios[0][0], titulo: '', texto: '', enlace: '', boton: '', letra: '', seccion: '' }, x), error = h('p.error', { role: 'alert', hidden: true });
        const uno = (k, titulo, attrs, ayuda) => campo({ titulo, ayuda, control: entrada(c[k], v => { c[k] = v; }, attrs) });
        const seccion = uno('seccion', 'Título de la sección nueva', { maxlength: 60 }, 'Si pones el mismo título en varios, salen juntos.'), letra = uno('letra', 'Círculo (máximo 4 letras o un emoji)', { maxlength: 4, clase: 'corto' });
        const segun = () => { seccion.hidden = c.sitio !== 'portada:nueva'; letra.hidden = !c.sitio.startsWith('portada:'); }; segun();
        ventana({
            titulo: x ? 'Cambiar el apartado' : 'Apartado propio', ancho: 'ancha',
            cuerpo: [campo({ titulo: '¿Dónde va?', control: desplegable(d.sitios, c.sitio, v => { c.sitio = v; segun(); }) }), seccion, uno('titulo', 'Título', { maxlength: 80 }),
                campo({ titulo: 'Texto', control: h('textarea', { rows: 5, maxlength: 3000, oninput: e => { c.texto = e.target.value; } }, c.texto), ayuda: 'Deja una línea en blanco para separar párrafos.' }),
                uno('enlace', 'Enlace (si lo lleva)', { maxlength: 500, placeholder: 'https://…  o una página de la web, como practicar.html', spellcheck: 'false' }), h('div.rejilla.dos', uno('boton', 'Texto del enlace', { maxlength: 40, placeholder: 'Ver' }), letra), error],
            botones: [{ texto: 'Cancelar', valor: null }, { texto: x ? 'Guardar' : 'Añadir', clase: 'principal', al: async w => {
                const { sitio, titulo, texto, enlace, boton, letra, seccion } = c;
                try { if (await cambiar('poner', { campos: { sitio, titulo, texto, enlace, boton, letra, seccion }, ident: x ? x.id : null }, x ? 'Apartado cambiado.' : 'Apartado añadido.')) w.cerrar(true); } catch (e) { error.textContent = e.message; error.hidden = false; }
            } }]
        });
    }
    try { d = await py.llamar('apartados_leer'); } catch (e) { return fallar(e); }
    pintar();
}
