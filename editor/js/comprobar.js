/* AVISOS · todo lo que hay que mirar en el supuesto abierto
   Los errores, uno a uno. De los avisos, los que se arreglan igual van juntos: las citas que no se enlazarán al BOE salen por
   grupos, cada uno con su botón. Lo que hay que mirar de uno en uno se recorre con «Siguiente», y lo que está bien se dice una vez.
   El contador de la cabecera sale del repaso continuo (repaso.js); al abrir esta ventana se hace además la revisión entera, que
   busca también preguntas casi iguales. */
import { h, boton, grupo, ventana, vaciar, apartados, resumen, estado } from './ui.js';
import * as py from './py.js';
import * as cadena from './cadena.js';
import * as senales from './senales.js';
import { terminar } from './texto.js';
import { repaso, cosas, aLeer } from './repaso.js';
import { doc, def } from './documento.js';
import { enlazarJuntas } from './citas.js';

const cuantas = (n, una, varias) => n === 1 ? una : varias.replace('#', n), enLista = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];
const deCitas = l => l.filter(x => x.cita), preguntasDe = l => [...new Set(l.map(x => x.pregunta))];
const EN = l => { const n = preguntasDe(l).map(i => i + 1); return cuantas(n.length, 'Pregunta ', 'Preguntas ') + (n.length > 12 ? n.slice(0, 11).join(', ') + ' y ' + (n.length - 11) + ' más' : enLista(n)) + '.'; };

/* Dos preguntas parecidas, una al lado de la otra. Se resaltan las palabras que no están en la otra, si son pocas */
function comparar(a, b, irAPregunta, alDecir) {
    const p = doc.datos.preguntas, palabras = t => resumen(t, 9999).split(/(\s+)/), clave = t => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const distinto = (texto, otro) => { const t = resumen(texto, 9999), hay = new Set(palabras(otro).map(clave)); const l = palabras(t), n = l.filter(w => clave(w)), solo = w => clave(w) && !hay.has(clave(w)); return n.filter(solo).length > n.length / 3 ? t : l.map(w => solo(w) ? h('ins', w) : w); }, todo = q => [q.q, ...q.a, q.law].join(' ');
    const una = (n, m) => h('section.grupo', h('div.cab-parte', h('h3', 'Pregunta ' + (n + 1)), boton('Ir a ella', () => { v.cerrar('ir'); irAPregunta(n); }, { clase: 'enlace' })), h('p', h('b', distinto(p[n].q, todo(p[m])))), h('ul.dos-respuestas', p[n].a.map((t, k) => h('li', { clase: p[n].correctas.includes(k) ? 'buena' : '' }, h('b', def.letras[k] + ' '), distinto(t, todo(p[m]))))), h('p.menudo', distinto(p[n].law, todo(p[m]))));
    const v = ventana({ titulo: '¿Es la misma pregunta?', ancho: 'entera', cuerpo: [h('p.menudo', 'Donde casi coinciden, va resaltado lo que cambia.'), h('div.dos-preguntas.estilo', una(a, b), una(b, a))], botones: [{ texto: 'Cerrar', valor: null }, { texto: 'Son distintas: está bien así', al: async w => { if (await alDecir()) w.cerrar(null); }, clase: 'principal' }] }); return v.cerrada;
}

/* sitioDe(aviso) → dónde se arregla: {texto, al} o null */
export async function comprobar({ sitioDe, irAPregunta, aNormas }) {
    await terminar(); const salida = h('div.salida', { role: 'status' }); let texto = '', callados = [];
    const cerrarY = f => () => { v.cerrar(null); f(); }, bien = async l => { if (!await senales.darAvisos(l.map(x => x.clave))) return false; await mirar(); return true; };
    const bBien = l => boton(l.length === 1 ? 'Está bien así' : 'Están bien así', () => bien(l), { clase: 'enlace', title: 'No vuelve a avisar de esto a ningún editor, mientras no cambie la pregunta' });
    const fila = x => {
        const s = sitioDe(x) || {}, dos = x.otra !== undefined && doc.datos.preguntas[x.otra];
        return h('li.' + x.nivel, dos ? boton([h('span', x.texto), h('b', 'Comparar las dos ›')], () => comparar(x.pregunta, x.otra, n => cerrarY(() => irAPregunta(n))(), () => bien([x])), { clase: 'hallazgo' }) : s.al ? boton([h('span', x.texto), h('b', s.texto + ' ›')], cerrarY(s.al), { clase: 'hallazgo' }) : h('span', x.texto), x.clave && bBien([x]));
    };
    /* De una en una, sin volver a esta ventana. Las citas de una misma pregunta van juntas */
    const recorrer = l => {
        const pasos = []; l.forEach(x => { const y = x.cita && pasos.find(z => z.l[0].cita && z.l[0].pregunta === x.pregunta); if (y) y.l.push(x); else pasos.push({ l: [x], s: sitioDe(x) }); });
        const con = pasos.filter(p => p.s && p.s.al).map(({ l, s }) => ({ ruta: doc.ruta, sitio: s.al, texto: l[0].cita && l.length > 1 ? 'Pregunta ' + (l[0].pregunta + 1) + ': ' + l.length + ' citas sin enlace al BOE' : l[0].texto, accion: l[0].clave && { texto: l.length === 1 ? 'Está bien así' : 'Están bien así', hecho: '✔ Anotado', al: () => senales.darAvisos(l.map(x => x.clave)) } }));
        if (!con.length) return; v.cerrar(null); cadena.empezar(con, 0, async (ruta, ir) => { if (doc.ruta !== ruta) { estado('Has cambiado de supuesto: vuelve a abrir «Avisos».'); return false; } ir(); return true; });
    };
    const deGrupo = (l, que, detalle, ...botones) => h('li.aviso.de-grupo', h('b', que), h('p.menudo', detalle), h('div.fila', botones));
    function pintarCitas(l) {
        const de = g => l.filter(x => x.cita.grupo === g), una = de('una'), fuera = de('fuera'), ue = de('ue'), otra = de('otra'), ej = una[0] && una[0].cita;
        return grupo(cuantas(l.length, 'Una cita sin enlace al BOE', '# citas sin enlace al BOE') + (l.length > 1 ? cuantas(preguntasDe(l).length, ', en una pregunta', ', en # preguntas') : ''), h('ul.hallazgos',
            una.length > 0 && deGrupo(una, cuantas(una.length, 'Una no dice la ley, pero su pregunta solo nombra una.', '# no dicen la ley, pero su pregunta solo nombra una.'), ['Por ejemplo, en la ' + (ej.n + 1) + ': «' + ej.entorno[1] + '» sería de ' + ej.leyes[0][1] + '.'], boton(cuantas(una.length, 'Enlazarla…', 'Enlazar las #…'), async () => { if (await enlazarJuntas(una.map(x => x.cita), n => cerrarY(() => irAPregunta(n))())) mirar(); }, { clase: 'accion' }), bBien(una)),
            fuera.length > 0 && deGrupo(fuera, cuantas(fuera.length, 'Una es de una ley que no está en Normas.', '# son de leyes que no están en Normas.'), EN(fuera) + (fuera.length === 1 ? ' Al añadirla se enlaza' : ' Al añadirlas se enlazan') + ' aquí y en los demás supuestos.', boton(fuera.length === 1 ? 'Añadirla a Normas…' : 'Añadirlas a Normas…', cerrarY(() => aNormas(fuera.length === 1 ? fuera[0].original : '')), { clase: 'accion' }), boton(fuera.length === 1 ? 'Verla' : 'Verlas una a una', () => recorrer(fuera), { clase: 'enlace' }), bBien(fuera)),
            ue.length > 0 && deGrupo(ue, cuantas(ue.length, 'Una es de una norma europea.', '# son de normas europeas.'), EN(ue) + ' Normas solo admite leyes del BOE.', boton(ue.length === 1 ? 'Está bien así' : 'Están bien así', () => bien(ue), { clase: 'accion' }), boton(ue.length === 1 ? 'Verla' : 'Verlas una a una', () => recorrer(ue), { clase: 'enlace' })),
            otra.length > 0 && deGrupo(otra, cuantas(otra.length, 'Una puede ser de varias leyes.', '# pueden ser de varias leyes.'), EN(otra), boton(otra.length === 1 ? 'Mirarla' : 'Mirarlas', () => recorrer(otra), { clase: 'accion' }), bBien(otra))));
    }
    const bRecorrer = boton('', () => recorrer(porRecorrer), { clase: 'principal', hidden: true }); let porRecorrer = [];
    const pintar = (l, entero) => {
        const errores = l.filter(x => x.nivel === 'error'), sueltos = l.filter(x => x.nivel !== 'error' && !x.cita), citas = deCitas(l), n = cosas(l);
        porRecorrer = errores.concat(sueltos, citas.filter(x => x.cita.grupo !== 'una')).filter(x => (sitioDe(x) || {}).al); const pasos = porRecorrer.filter(x => !x.cita).length + preguntasDe(deCitas(porRecorrer)).length; bRecorrer.hidden = pasos < 2; bRecorrer.textContent = 'Recorrer las ' + pasos;
        vaciar(salida, h('p.veredicto', { clase: errores.length ? 'mal' : 'bien' }, errores.length ? '✗ ' + errores.length + (errores.length === 1 ? ' error que hay' : ' errores que hay') + ' que corregir' + (n ? ' y ' + cuantas(n, 'otra cosa', 'otras # cosas') + ' que mirar.' : '.') : n ? '✔ Sin errores. ' + cuantas(n, 'Hay una cosa', 'Hay # cosas') + ' que mirar.' : '✔ Sin errores ni avisos.'),
            errores.length > 0 && grupo('Errores: con ellos no se puede publicar', h('ul.hallazgos', errores.map(fila))), sueltos.length > 0 && grupo('Avisos: revisa si están bien', h('ul.hallazgos', sueltos.map(fila))), citas.length > 0 && pintarCitas(citas),
            callados.length > 0 && h('p.menudo.callados', cuantas(callados.length, 'Hay un aviso más, ya dado por bueno. ', 'Hay # avisos más, ya dados por buenos. '), boton(callados.length === 1 ? 'Volver a enseñarlo' : 'Volver a enseñarlos', async () => { if (await senales.darAvisos(callados, false)) mirar(); }, { clase: 'enlace' })),
            entero ? h('details', h('summary', 'Informe completo'), h('pre.informe', { tabindex: '0' }, texto)) : h('p.menudo', 'Buscando también preguntas casi iguales…'));
    };
    const v = ventana({ titulo: 'Avisos', ancho: 'ancha', clase: 'avisos', cuerpo: salida, botones: [{ texto: 'Ver los datos que se guardarán', al: async () => { try { vaciar(salida, h('pre.informe', { tabindex: '0' }, await py.llamar('ver_datos', { datos: doc.datos }))); } catch (e) { vaciar(salida, h('p.error', e.message)); } } }, { texto: 'Cerrar', valor: null }, bRecorrer] });
    async function mirar() { try { const r = await py.llamar('comprobar', { datos: doc.datos, buenas: senales.avisosBuenos() }); texto = apartados(r.texto); callados = r.callados; aLeer(r.hallazgos); if (v.caja.isConnected) pintar(r.hallazgos, true); } catch (e) { vaciar(salida, h('p.error', e.message)); } }
    if (repaso.listo) pintar(repaso.hallazgos, false); await mirar();
}
