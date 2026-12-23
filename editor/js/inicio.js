/* LA PORTADA DEL EDITOR · qué supuesto se quiere editar, y lo que es de toda la web */
import { h, boton, vaciar } from './ui.js';
import * as api from './api.js';
import * as proyecto from './proyecto.js';
import * as archivo from './archivo.js';
import * as normas from './normas.js';
import * as util from './herramientas.js';
import { importarCompleto } from './ida-y-vuelta.js';
import { menuInicio } from './menu-inicio.js';
import * as py from './py.js';
import { simulacro } from './simulacro.js';
import { impugnaciones } from './impugnaciones.js';
import { editores, miClave } from './cuentas.js';
import { leyes } from './leyes.js';
import { novedades } from './novedades.js';
import { apartados } from './apartados.js';
import { supuestoNuevo } from './nuevo.js';
import { papelera } from './papelera.js';
import { banco } from './banco.js';
import { calendario, avisoProgramadas, proxima } from './calendario.js';
import { pruebas } from './pruebas.js';
import * as pendiente from './pendiente.js';

/* Los editores que no suben a GitHub han mandado cambios: se ve nada más entrar */
function avisoEnvios(ir) {
    const l = proyecto.p.envios; if (!l.length) return null; const n = l.map(e => e.nombre), quienes = n.length > 1 ? n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1] + ' te han' : n[0] + ' te ha';
    return h('div.aviso-envios', { role: 'status' }, h('p', h('b', quienes + ' mandado cambios'), ' para revisar.'), boton('Verlos', () => editores(ir.sitio), { clase: 'principal' }));
}
/* Páginas hechas con una plantilla anterior: solo se dice cuando las hay */
async function avisoAtrasadas(sitio) {
    const l = await py.llamar('atrasados').catch(() => []); if (!sitio.isConnected || !l.length) return vaciar(sitio);
    vaciar(sitio, h('div.aviso-envios', { role: 'status' }, h('p', h('b', l.length === 1 ? 'Una página está hecha con una plantilla anterior' : l.length + ' páginas están hechas con una plantilla anterior'), ' y no tiene' + (l.length === 1 ? '' : 'n') + ' las últimas mejoras.'), boton('Poner al día…', async () => { await util.alDia(); avisoAtrasadas(sitio); })));
}
/* ir: {pregunta(n), sitio(rutaDelSupuesto, sitio)} */
export async function inicio(cuerpo, ir, sigue) {
    let q = ''; const enTodos = boton('Buscar dentro de los supuestos', () => util.buscarEnTodos(ir.sitio, q || undefined), { clase: 'enlace', title: 'Busca en las preguntas, las motivaciones y los hechos de todos' });
    const l = await archivo.lista((r, b) => { if (r) archivo.abrir(r); else archivo.recuperar(b); }, t => { q = t.trim(); enTodos.textContent = q ? 'Buscar «' + q + '» dentro de los supuestos' : 'Buscar dentro de los supuestos'; }).catch(e => h('p.error', e.message));
    if (!sigue()) return;                                            // mientras llegaba la lista ya se ha abierto uno
    const uno = (texto, que, al) => boton([h('b', texto), h('small', que)], al, { clase: 'util' });
    const bPendiente = uno('Pendiente', '', () => pendiente.ventanaPendiente(ir.sitio, () => impugnaciones(ir.pregunta))), rotular = () => { const n = pendiente.total(); vaciar(bPendiente, h('b', 'Pendiente' + (n ? ' (' + n + ')' : '')), h('small', n ? 'Errores, impugnaciones, dudosas y notas' : 'Lo que hay que mirar en todos')); }; rotular();
    pendiente.alMirar(() => { if (!bPendiente.isConnected) return; rotular(); l.repintar(); }); if (l.rutas) pendiente.mirar(l.rutas);
    const viejas = h('div'), hueco = h('div'), bCalendario = uno('Calendario', 'Lo publicado y lo que saldrá solo', calendario), alProgramar = () => { vaciar(hueco, avisoProgramadas(alProgramar)); vaciar(bCalendario, h('b', 'Calendario' + (proyecto.esperan().length ? ' (' + proyecto.esperan().length + ')' : '')), h('small', proxima() || 'Lo publicado y lo que saldrá solo')); l.repintar && l.repintar(); };
    if (proyecto.p.programadas) alProgramar(); proyecto.mirarProgramadas().then(() => { if (bCalendario.isConnected) alProgramar(); }).catch(() => { /* sin conexión: se verá la próxima vez */ });
    vaciar(cuerpo, h('div.inicio-partes',
        h('section', h('div.fila.inicio-cab', h('h1', 'Supuestos'), h('div.fila', boton('Importar…', () => importarCompleto(), { title: 'Un supuesto completo que has cambiado en tu ordenador' }), boton('Simulacro…', simulacro, { title: 'Un examen nuevo con preguntas al azar' }), boton('＋ Nuevo supuesto', () => supuestoNuevo(), { clase: 'principal', title: 'Alt+N' }))), avisoEnvios(ir), hueco, viejas, l, enTodos),
        h('aside.utiles', { 'aria-label': 'De toda la web' }, h('h2', 'De toda la web'), bPendiente, bCalendario, uno('Banco de preguntas', 'Todas, para montar supuestos nuevos', () => banco(ir.lista)),
            uno('Menú de inicio', 'Orden, títulos y qué se ve en la portada', menuInicio), uno('Apartados de la web', 'Qué se ve en Mi estudio y demás, y apartados propios', apartados), uno('Normas', 'Enlaces al BOE y leyes que han cambiado', () => normas.enVentana(null, () => leyes(ir.sitio))), uno('Novedades legislativas', 'Lo que ha cambiado en el BOE, como sale en la web', novedades), uno('Papelera', 'Preguntas y supuestos borrados', () => papelera(ir.pregunta)),
            api.quien().maestra && uno('Direcciones de prueba', 'La web con cosas que aún no se ven, con PIN o sin él', pruebas),
            api.quien().maestra ? uno('Editores', 'Cuentas, lo que te mandan y qué ha tocado cada uno', () => editores(ir.sitio)) : uno('Cambiar mi contraseña', api.quien().nombre || 'La tuya de este editor', miClave)))); avisoAtrasadas(viejas);
}
