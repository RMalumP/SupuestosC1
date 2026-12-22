/* DIRECCIONES DE PRUEBA · /prueba1 a /prueba5: la web con algo que todavía no se ve en la de siempre (otra versión,
   supuestos ocultos o lo que hay aquí sin publicar), con PIN o sin él. Las sirve el servidor del editor.
   Solo la cuenta maestra. */
import { h, ventana, vaciar, boton, entrada, casilla, campo, desplegable, estado, ocupado } from './ui.js';
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { doc } from './documento.js';
import { guardar } from './archivo.js';
import { nombre as nombreArchivo } from './publicar.js';

const enlace = n => new URL('../prueba' + n, location.href.split(/[?#]/)[0]).href, corto = n => enlace(n).replace(/^https?:\/\//, '');
const porque = e => e.codigo === 'ruta' ? 'El servidor del editor es de antes y no sabe hacer direcciones de prueba: hay que ponerlo al día (servidor/LEEME-EDITOR.md, «Poner al día el servidor»).' : e.message;
const dia = t => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const varios = (n, uno, muchos) => n + ' ' + (n === 1 ? uno : muchos);
const alAzar = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
async function copiar(f, b) { try { await navigator.clipboard.writeText(enlace(f.n) + (f.pin ? '\nPIN: ' + f.pin : '')); b.textContent = 'Copiado'; } catch (e) { b.textContent = 'No se ha podido copiar'; } }
const queSeVe = f => [f.rama ? 'Versión «' + f.rama + '»' : 'La web publicada', f.ocultos === 'todos' ? 'todos los ocultos' : f.ocultos.length ? varios(f.ocultos.length, 'supuesto oculto', 'supuestos ocultos') : '', f.capa ? varios(f.capa.archivos.length, 'cambio', 'cambios') + ' sin publicar' : ''].filter(Boolean).join(' + ');

export async function pruebas() {
    let l = [], ramas = []; const sitio = h('div.pruebas', h('p.menudo', { role: 'status' }, 'Mirando las direcciones…')), mal = h('p.error', { role: 'alert', hidden: true });
    ventana({ titulo: 'Direcciones de prueba', ancho: 'ancha', cuerpo: [h('p.menudo', 'La web con cosas que todavía no se ven en la de siempre, para probarlas o enseñarlas. Lo que se haga en ellas no se envía ni cuenta en el progreso de nadie.'), sitio, mal], botones: [{ texto: 'Cerrar', valor: null, clase: 'principal' }] });
    const cambiar = f => { l = l.map(x => x.n === f.n ? f : x); pintar(); };
    async function encender(f, b) {
        b.disabled = true; mal.hidden = true;
        try { cambiar(await api.ponerPrueba({ n: f.n, activa: !f.activa, nombre: f.nombre, pin: f.pin, rama: f.rama, ocultos: f.ocultos })); } catch (e) { mal.textContent = porque(e); mal.hidden = false; b.disabled = false; }
    }
    function pintar() {
        vaciar(sitio, l.map(f => h('div.cuenta', { clase: f.activa ? '' : 'apagada', dataset: { prueba: f.n } },
            h('div', h('b', 'Prueba ' + f.n + (f.nombre ? ' · ' + f.nombre : '')), h('span.menudo', corto(f.n)), h('span.chips', h('span.chip', { clase: f.activa ? 'pendiente' : '' }, f.activa ? 'encendida' : 'apagada'), f.activa && h('span.chip', f.pin ? 'PIN ' + f.pin : 'sin PIN')), f.fecha > 0 && h('span.menudo', queSeVe(f))),
            h('span.botones', f.activa && boton('Copiar', e => copiar(f, e.target), { 'aria-label': 'Copiar la dirección de la prueba ' + f.n }), f.activa && h('a.boton', { href: enlace(f.n), target: '_blank', rel: 'noopener' }, 'Abrir'), f.fecha > 0 && boton(f.activa ? 'Apagar' : 'Encender', e => encender(f, e.target)), boton(f.fecha ? 'Cambiar…' : 'Preparar…', () => ficha(f, ramas, cambiar), { clase: f.fecha ? '' : 'accion', 'aria-label': (f.fecha ? 'Cambiar' : 'Preparar') + ' la prueba ' + f.n })))));
    }
    try { ({ pruebas: l, ramas } = await api.pruebas()); pintar(); } catch (e) { vaciar(sitio, h('p.error', porque(e))); }
}

async function ficha(f, ramas, alGuardar) {
    let ocultos = null; try { ocultos = (await py.llamar('menu_leer')).filas.filter(x => x.oculto).map(x => ({ archivo: x.sel.slice(2), titulo: x.titulo, ref: x.ref })); } catch (e) { /* sin menú: se puede elegir «Todos» */ }
    if (doc.sucio) await guardar({ callado: true });                              // para que entre lo último que se ha escrito
    const pendientes = proyecto.sinPublicar(), elegidos = new Set(f.ocultos === 'todos' ? [] : f.ocultos); let { rama } = f, todos = f.ocultos === 'todos', capa = f.capa ? 'esta' : 'no';
    if (ocultos) elegidos.forEach(x => { if (!ocultos.some(o => o.archivo === x)) elegidos.delete(x); });      // ya no están ocultos
    const nombre = entrada(f.nombre, () => {}, { maxlength: 50, placeholder: 'Por ejemplo, Tema 8' }), pin = entrada(f.pin, () => { mal.hidden = true; }, { inputmode: 'numeric', maxlength: 8, clase: 'codigo' }), mal = h('p.error', { role: 'alert', hidden: true });
    const lista = h('div.pruebas-ocultos'), pintarOcultos = () => vaciar(lista, (ocultos || []).map(o => casilla([h('b', o.ref), ' ' + o.titulo], todos || elegidos.has(o.archivo), si => { if (si) elegidos.add(o.archivo); else elegidos.delete(o.archivo); }, { disabled: todos }))); pintarOcultos();
    const lineas = (t, s) => [h('b', t), h('small', s)], losMios = pendientes.map(x => nombreArchivo(x.ruta)), resumen = losMios.slice(0, 4).join(', ') + (losMios.length > 4 ? ' y ' + (losMios.length - 4) + ' más' : '');
    const opcion = (v, t, s) => h('label.casilla.dos-lineas', h('input', { type: 'radio', name: 'capa', value: v, checked: capa === v, onchange: () => { capa = v; } }), h('span', lineas(t, s)));
    const cambios = h('div.opciones', { role: 'radiogroup', 'aria-label': 'Lo que tienes sin publicar' }, opcion('no', 'No ponerlo', 'Solo se ve lo que ya está subido.'),
        f.capa && opcion('esta', 'Dejar lo que ya lleva', 'Lo que tenías sin publicar el ' + dia(f.capa.fecha) + ': ' + varios(f.capa.archivos.length, 'archivo', 'archivos') + '.'), pendientes.length > 0 && opcion('ahora', f.capa ? 'Cambiarlo por lo de ahora' : 'Ponerlo', resumen + '. Se copia como está: si lo cambias después, vuelve aquí.'));
    ventana({
        titulo: 'Prueba ' + f.n, ancho: 'ancha', cuerpo: [h('p.menudo', corto(f.n)),
            campo({ titulo: 'Nombre (sale arriba, en la página)', control: nombre }),
            campo({ titulo: 'PIN', control: h('div.fila.sin-corte', { dataset: { foco: 'input' } }, pin, boton('Poner uno al azar', () => { pin.value = alAzar(); mal.hidden = true; })) }), h('p.menudo', 'De 4 a 8 cifras. Vacío, entra cualquiera que tenga la dirección. Si lo cambias, hay que volver a escribirlo.'),
            h('h3', 'Qué versión se ve'), desplegable([['', 'La publicada']].concat(ramas.map(r => [r, r])), rama, x => { rama = x; }, { 'aria-label': 'Versión de la web' }), h('p.menudo', 'Para probar una función nueva antes de publicarla, elige la rama de GitHub donde está.'),
            h('h3', 'Supuestos ocultos que salen en el menú'), casilla('Todos, también los que ocultes más adelante', todos, x => { todos = x; pintarOcultos(); }), ocultos && ocultos.length ? lista : h('p.menudo', ocultos ? 'Ahora no hay ninguno oculto.' : 'No se ha podido leer el menú para elegirlos de uno en uno.'),
            h('h3', 'Lo que tienes sin publicar'), !pendientes.length && !f.capa ? h('p.menudo', 'No tienes nada sin publicar.') : cambios,
            h('p.aviso', 'El PIN cierra esta dirección, no GitHub: el repositorio es público, y lo que ya está subido (también los supuestos ocultos y las ramas) lo encuentra quien lo busque allí. Lo que pongas «sin publicar» sí se queda solo aquí.'), mal],
        botones: [{ texto: 'Cancelar', valor: null }, { texto: f.activa ? 'Guardar' : 'Guardar y encender', clase: 'principal', al: async v => {
            const p = pin.value.trim(); if (p && !/^\d{4,8}$/.test(p)) { mal.textContent = 'El PIN tiene que tener entre 4 y 8 cifras.'; mal.hidden = false; return pin.focus(); }
            if (capa === 'ahora' && pendientes.length > 60) { mal.textContent = 'Tienes más de 60 archivos sin publicar y no caben en una prueba.'; mal.hidden = false; return; }
            try {
                const x = await ocupado('Guardando…', async decir => api.ponerPrueba({ n: f.n, activa: true, nombre: nombre.value, pin: p, rama, ocultos: todos ? 'todos' : [...elegidos], capa: capa === 'esta' ? undefined : capa === 'no' ? null : await proyecto.mandarAPrueba(decir) }));
                v.cerrar(true); alGuardar(x); estado('Prueba ' + f.n + ' encendida. Puede tardar un minuto en verse.');
            } catch (e) { mal.textContent = porque(e); mal.hidden = false; mal.scrollIntoView({ block: 'nearest' }); }
        } }]
    });
}
