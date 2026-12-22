/* SUPUESTO NUEVO · todo en una ventana: el título, las preguntas (pegadas o de un archivo) y el sitio del menú.
   El nombre de la página, la sección, el círculo y la referencia se proponen a partir del título (Py/puente_web.py).
   También es el formulario que sale al guardar una copia, un simulacro… que aún no tiene nombre. */
import { h, ventana, vaciar, boton, entrada, campo, casilla, desplegable, avisar, resumen } from './ui.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import * as archivo from './archivo.js';
import { cajaDePreguntas } from './herramientas.js';

const ruta = n => 'supuestos/' + n + '.html', NOMBRE = /^[A-Za-z0-9_-]+$/;
/* Nombre de la página, sitio, círculo y si se ve ya. Lo que se toque a mano deja de seguir al título.
   → {nodo, proponer(titulo), valor()}; valor() → {ruta, referencia, menu} o un error */
export async function sitioYNombre({ nombre, conMenu }) {
    const sitios = conMenu ? await py.llamar('destinos_menu') : [], tocado = new Set(), nodo = h('div.alta'); let clave = sitios.length ? sitios[0].clave : null, visible = true, referencia = '', turno = 0;
    const toca = k => () => { tocado.add(k); }, eNombre = entrada(nombre || '', toca('nombre'), { clase: 'codigo', spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'Nombre de su página' }), eLetra = entrada('', toca('letra'), { clase: 'corto', maxlength: 4, 'aria-label': 'Texto del círculo' }); if (nombre) tocado.add('nombre');
    const pintar = () => vaciar(nodo, sitios.length > 0 && [h('div.rejilla', campo({ titulo: 'Dónde va en el menú de la web', control: desplegable(sitios.map(s => [s.clave, s.texto]), clave, v => { clave = v; tocado.add('clave'); }, { 'aria-label': 'Dónde va en el menú de la web' }) }), campo({ titulo: 'Círculo (1 a 4 letras)', control: eLetra })), casilla('Que se vea en el menú en cuanto lo publique', visible, v => { visible = v; })],
        campo({ titulo: 'Nombre de su página', control: eNombre }), h('p.menudo', 'Será su dirección: supuestos/NOMBRE.html')); pintar();
    return {
        nodo,
        async proponer(titulo) {
            const yo = ++turno, r = await py.llamar('proponer_alta', { titulo }); if (yo !== turno) return; referencia = r.referencia;
            if (!tocado.has('nombre')) eNombre.value = r.nombre; if (!tocado.has('letra')) eLetra.value = r.letra; if (!tocado.has('clave') && sitios.some(s => s.clave === r.clave) && clave !== r.clave) { clave = r.clave; pintar(); }
        },
        valor() {
            const n = eNombre.value.trim().replace(/\.html$/, ''); if (!NOMBRE.test(n)) { eNombre.focus(); throw new Error('El nombre de la página solo puede llevar letras sin tilde, números, guion (-) y guion bajo (_).'); }
            return { ruta: ruta(n), referencia, menu: clave && { clave, letra: eLetra.value, oculto: !visible } };
        }
    };
}
const conError = (mal, fn) => async v => { mal.decir(''); try { await fn(v); } catch (e) { mal.decir(e.message); } };

export async function supuestoNuevo() {
    if (!await archivo.soltar()) return; const caja = cajaDePreguntas(9), alta = await sitioYNombre({ conMenu: true }).catch(e => { avisar('Supuesto nuevo', e.message); return null; }); if (!alta) return;
    let espera; const titulo = entrada('', () => { clearTimeout(espera); espera = setTimeout(() => alta.proponer(titulo.value).catch(() => {}), 250); }, { autofocus: true, maxlength: 200, placeholder: 'Tema 9 inicial. Prestaciones familiares', 'aria-label': 'Título' });
    ventana({
        titulo: 'Supuesto nuevo', ancho: 'ancha', clase: 'supuesto-nuevo',
        cuerpo: [campo({ titulo: 'Título', control: titulo }), h('div.parte', h('span.titulo-campo', 'Preguntas (se pueden añadir después)'), caja.nodos), alta.nodo, caja.mal.p],
        botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Crear', clase: 'principal', al: conError(caja.mal, async v => {
            const t = titulo.value.trim(); if (!t) { titulo.focus(); throw new Error('Ponle un título.'); } clearTimeout(espera); await alta.proponer(t); const a = alta.valor(), { texto, csv } = caja.valor();
            if (proyecto.huellaAqui(a.ruta)) throw new Error('Ya hay un supuesto que se llama «' + archivo.nombreDe(a.ruta) + '»: cambia el nombre de su página.');
            const r = await py.llamar('supuesto_de_texto', { titulo: t, referencia: a.referencia, texto, csv }); if (!await archivo.nuevo(true, r.datos)) return; v.cerrar(true);
            if (await archivo.guardar({ alta: a, callado: true })) archivo.decirCreado(r.cuantas);
            if (r.avisos.length) await avisar('Importadas ' + r.cuantas + (r.cuantas === 1 ? ' pregunta' : ' preguntas'), r.avisos.slice(0, 12).map(x => '· ' + x).join('\n\n'));
        }) }]
    });
    alta.proponer('').catch(() => {});
}
/* Al guardar algo que aún no tiene página: → {ruta, menu} o null */
export async function pedirAlta({ titulo, nombre, conMenu }) {
    const alta = await sitioYNombre({ nombre, conMenu }), mal = h('p.error', { role: 'alert', hidden: true }); mal.decir = t => { mal.textContent = t; mal.hidden = !t; }; await alta.proponer(titulo);
    const aceptar = conError(mal, async v => v.cerrar(alta.valor()));
    const v = ventana({ titulo: 'Guardar supuesto como…', cuerpo: [h('p', '«' + resumen(titulo || 'Sin título', 90) + '»'), alta.nodo, mal], botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar', al: aceptar, clase: 'principal' }] });
    const e = v.caja.querySelector('input.codigo'); e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); aceptar(v); } }); e.focus(); e.select();
    return v.cerrada;
}
