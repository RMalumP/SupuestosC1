/* LA PORTADA DEL EDITOR · qué supuesto se quiere editar, y lo que es de toda la web */
import { h, boton, vaciar, estado } from './ui.js';
import * as api from './api.js';
import * as proyecto from './proyecto.js';
import * as archivo from './archivo.js';
import * as normas from './normas.js';
import * as util from './herramientas.js';
import { menuInicio } from './menu-inicio.js';
import { simulacro } from './simulacro.js';
import { impugnaciones } from './impugnaciones.js';
import { editores, miClave } from './cuentas.js';
import { leyes } from './leyes.js';
import { papelera } from './papelera.js';
import { banco } from './banco.js';
import { calendario, avisoProgramadas, proxima } from './calendario.js';
import { pruebas } from './pruebas.js';
import * as pendiente from './pendiente.js';

/* Los editores que no suben a GitHub han mandado cambios: se ve nada más entrar */
function avisoEnvios() {
    const l = proyecto.p.envios; if (!l.length) return null; const n = l.map(e => e.nombre), quienes = n.length > 1 ? n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1] + ' te han' : n[0] + ' te ha';
    return h('div.aviso-envios', { role: 'status' }, h('p', h('b', quienes + ' mandado cambios'), ' para revisar.'), boton('Verlos', editores, { clase: 'principal' }));
}
/* ir: {pregunta(n), sitio(rutaDelSupuesto, sitio)} */
export async function inicio(cuerpo, ir, sigue) {
    let q = ''; const enTodos = boton('Buscar dentro de los supuestos', () => util.buscarEnTodos(ir.sitio, q || undefined), { clase: 'enlace', title: 'Busca en las preguntas, las motivaciones y los hechos de todos' });
    const l = await archivo.lista((r, b) => { if (r) archivo.abrir(r); else archivo.recuperar(b); }, t => { q = t.trim(); enTodos.textContent = q ? 'Buscar «' + q + '» dentro de los supuestos' : 'Buscar dentro de los supuestos'; }).catch(e => h('p.error', e.message));
    if (!sigue()) return;                                            // mientras llegaba la lista ya se ha abierto uno
    const uno = (texto, que, al) => boton([h('b', texto), h('small', que)], al, { clase: 'util' });
    const bPendiente = uno('Pendiente', '', () => pendiente.ventanaPendiente(ir.sitio)), rotular = () => { const n = pendiente.total(); vaciar(bPendiente, h('b', 'Pendiente' + (n ? ' (' + n + ')' : '')), h('small', n ? 'Errores, impugnaciones, dudosas y notas' : 'Lo que hay que mirar en todos')); }; rotular();
    pendiente.alMirar(() => { if (!bPendiente.isConnected) return; rotular(); l.repintar(); }); if (l.rutas) pendiente.mirar(l.rutas);
    const hueco = h('div'), bCalendario = uno('Calendario', 'Lo publicado y lo que saldrá solo', calendario), alProgramar = () => { vaciar(hueco, avisoProgramadas(alProgramar)); vaciar(bCalendario, h('b', 'Calendario' + (proyecto.esperan().length ? ' (' + proyecto.esperan().length + ')' : '')), h('small', proxima() || 'Lo publicado y lo que saldrá solo')); l.repintar && l.repintar(); };
    if (proyecto.p.programadas) alProgramar(); proyecto.mirarProgramadas().then(() => { if (bCalendario.isConnected) alProgramar(); }).catch(() => { /* sin conexión: se verá la próxima vez */ });
    vaciar(cuerpo, h('div.inicio-partes',
        h('section', h('div.fila.inicio-cab', h('h1', 'Supuestos'), boton('＋ Nuevo supuesto', () => archivo.nuevo(), { clase: 'principal', title: 'Alt+N' })), avisoEnvios(), hueco, l, enTodos),
        h('aside.utiles', { 'aria-label': 'De toda la web' }, h('h2', 'De toda la web'), bPendiente, bCalendario, uno('Banco de preguntas', 'Todas, para montar supuestos nuevos', () => banco(ir.lista)),
            uno('Menú de inicio', 'Orden, títulos y qué se ve en la portada', menuInicio), uno('Normas', 'Las que se enlazan solas al BOE', () => normas.enVentana()), uno('Ha cambiado una ley', 'Qué preguntas la citan y hay que mirar', () => leyes(ir.sitio)), uno('Papelera', 'Preguntas y supuestos borrados', () => papelera(ir.pregunta)), uno('Impugnaciones', 'Las recibidas, con su pregunta', () => impugnaciones(ir.pregunta)),
            uno('Generar simulacro', 'Un examen con preguntas al azar', simulacro), uno('Poner todo al día', 'Rehacer páginas de una plantilla anterior', util.alDia), uno('Calculadora de plazos', 'Se abre aparte', util.calculadora),
            uno('Traer lo último publicado', 'Por si alguien ha cambiado algo', () => archivo.traer()), !proyecto.p.quien.propone && uno('Rama de trabajo', 'Ahora: ' + proyecto.p.rama, () => archivo.cambiarRama(r => estado('Trabajando en «' + r + '».'))),
            api.quien().maestra && uno('Direcciones de prueba', 'La web con cosas que aún no se ven, con PIN o sin él', pruebas),
            api.quien().maestra ? uno('Editores', 'Cuentas y lo que te mandan', editores) : uno('Cambiar mi contraseña', api.quien().nombre || 'La tuya de este editor', miClave))));
}
