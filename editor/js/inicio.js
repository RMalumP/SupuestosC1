/* LA PORTADA DEL EDITOR · qué supuesto se quiere editar, y lo que es de toda la web */
import { h, boton, vaciar, menu } from './ui.js';
import * as api from './api.js';
import * as proyecto from './proyecto.js';
import * as archivo from './archivo.js';
import { temasDePreguntas } from './temas.js';
import * as normas from './normas.js';
import * as util from './herramientas.js';
import { buscar, veces } from './buscar.js';
import { importarCompleto } from './ida-y-vuelta.js';
import { menuInicio } from './menu-inicio.js';
import * as py from './py.js';
import { simulacro } from './simulacro.js';
import { impugnaciones } from './impugnaciones.js';
import { sugerencias } from './sugerencias.js';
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
import { avisoAparatos } from './seguir.js';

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
/* Lo que es de toda la web, en tres grupos: [nombre, qué es, abrir, grupo]. También sale en «Buscar una orden» (principal.js).
   ir: {pregunta(n), sitio(rutaDelSupuesto, sitio), lista()} */
const DIARIO = 'Cada día', WEB = 'La web', AVECES = 'De vez en cuando', A_LA_VISTA = ['Pendiente', 'Sugerencias'];
export const deLaWeb = ir => [
    ['Pendiente', 'Lo que hay que mirar en todos: errores, impugnaciones, leyes que cambian, dudosas y notas', () => pendiente.ventanaPendiente(ir.sitio, () => impugnaciones(ir.pregunta)), DIARIO], ['Sugerencias', 'Ideas y fallos que manda la gente', sugerencias, DIARIO], ['Calendario', 'Lo publicado y lo que saldrá solo', calendario, DIARIO], ['Banco de preguntas', 'Todas, para montar supuestos nuevos', () => banco(ir.lista), DIARIO],
    ['Menú de inicio', 'Orden, títulos y qué se ve en la portada', menuInicio, WEB], ['Apartados de la web', 'Qué se ve en Mi estudio y demás, y apartados propios', apartados, WEB], ['Novedades legislativas', 'Lo que ha cambiado en el BOE, como sale en la web', novedades, WEB], ['Normas', 'Enlaces al BOE y leyes que han cambiado', () => normas.enVentana(null, () => leyes(ir.sitio)), WEB],
    api.quien().maestra && ['Direcciones de prueba', 'La web con cosas que aún no se ven, con PIN o sin él', pruebas, WEB],
    api.quien().maestra ? ['Editores', 'Cuentas, lo que te mandan y qué ha tocado cada uno', () => editores(ir.sitio), AVECES] : ['Cambiar mi contraseña', api.quien().nombre || 'La tuya de este editor', miClave, AVECES],
    ['Temas de las preguntas', 'Ponerlos, y encender lo que va por temas', temasDePreguntas, AVECES], ['Papelera', 'Preguntas y supuestos borrados', () => papelera(ir.pregunta), AVECES]].filter(Boolean);
export async function inicio(cuerpo, ir, sigue) {
    /* lo que se busca, también dentro de las preguntas, las motivaciones y los hechos de todos: cuántas veces sale, y verlas */
    let q = '', espera; const enTodos = boton('', () => buscar(ir.sitio, { todos: true, texto: q || undefined }), { clase: 'enlace en-textos', hidden: true, title: 'En las preguntas, las motivaciones y los hechos de todos  ·  Intro' });
    const contar = async t => { const r = await py.llamar('buscar', { texto: t }).catch(() => null); if (!r || t !== q) return; const n = veces(r); enTodos.textContent = !n ? 'Dentro de los supuestos no sale «' + t + '».' : 'Ver «' + t + '» dentro de los supuestos: ' + (n === 1 ? 'una vez' : n + ' veces en ' + (r.length === 1 ? 'uno' : r.length)); enTodos.disabled = !n; };
    const l = await archivo.lista((r, b) => { if (r) archivo.abrir(r); else archivo.recuperar(b); }, t => { q = t.trim(); clearTimeout(espera); enTodos.hidden = q.length < 2; enTodos.disabled = false; enTodos.textContent = 'Buscar «' + q + '» dentro de los supuestos'; if (q.length > 1) espera = setTimeout(contar, 350, q); }, enTodos).catch(e => h('p.error', e.message));
    if (!sigue()) return;                                            // mientras llegaba la lista ya se ha abierto uno
    const grupos = new Map(), cifras = {}; deLaWeb(ir).forEach(([texto, que, al, g]) => { if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(boton([h('b', texto), cifras[texto] = h('span.cifra-util', { hidden: true })], al, { clase: 'util' + (A_LA_VISTA.includes(texto) ? '' : ' solo-ancho'), title: que })); });
    /* en el móvil, a la vista lo que lleva cifra; lo demás, en «Más» */
    const bMas = boton(h('b', 'Más'), () => menu(bMas, deLaWeb(ir).filter(x => !A_LA_VISTA.includes(x[0])).flatMap(([texto, , al, g], i, l) => (i && l[i - 1][3] !== g ? ['-'] : []).concat({ texto, al }))), { clase: 'util solo-movil', 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
    const decir = (cual, n) => { cifras[cual].textContent = n; cifras[cual].hidden = !n; }, bPendiente = cifras.Pendiente, bCalendario = cifras.Calendario, rotular = () => decir('Pendiente', pendiente.total()); rotular();
    pendiente.alMirar(() => { if (!bPendiente.isConnected) return; rotular(); l.repintar(); }); if (l.rutas) pendiente.mirar(l.rutas);
    const otros = h('div'), viejas = h('div'), hueco = h('div'), alProgramar = () => { vaciar(hueco, avisoProgramadas(alProgramar)); decir('Calendario', proyecto.esperan().length); bCalendario.parentNode.title = proxima() || 'Lo publicado y lo que saldrá solo'; l.repintar && l.repintar(); };
    if (proyecto.p.programadas) alProgramar(); proyecto.mirarProgramadas().then(() => { if (bCalendario.isConnected) alProgramar(); }).catch(() => { /* sin conexión: se verá la próxima vez */ });
    const mas = boton('⋯', () => menu(mas, [{ texto: 'Importar…', al: () => importarCompleto() }, { texto: 'Simulacro…', al: simulacro }]), { clase: 'solo-movil', 'aria-label': 'Otras formas de empezar', 'aria-haspopup': 'menu', 'aria-expanded': 'false' });      // en el móvil no caben los tres botones
    vaciar(cuerpo, h('div.inicio-partes',
        h('section', h('div.fila.inicio-cab', h('h1', 'Supuestos'), h('div.fila', boton('Importar…', () => importarCompleto(), { clase: 'solo-ancho', title: 'Un supuesto completo que has cambiado en tu ordenador' }), boton('Simulacro…', simulacro, { clase: 'solo-ancho', title: 'Un examen nuevo con preguntas al azar' }), boton('＋ Nuevo supuesto', () => supuestoNuevo(), { clase: 'principal', title: 'Alt+N' }), mas)), avisoEnvios(ir), otros, hueco, viejas, l),
        h('aside.utiles', { 'aria-label': 'De toda la web' }, [...grupos].map(([g, l]) => [h('h2', g), l]), bMas))); avisoAtrasadas(viejas); avisoAparatos().then(l => vaciar(otros, l));
}
