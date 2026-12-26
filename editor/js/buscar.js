/* BUSCAR Y CAMBIAR · en el supuesto abierto o en todos a la vez, viendo cómo queda cada sitio antes de cambiarlo */
import { h, ventana, entrada, casilla, campo, boton, desplegable, vaciar, sinGritar } from './ui.js';
import * as py from './py.js';
import * as cadena from './cadena.js';
import { terminar } from './texto.js';
import { doc, operar } from './documento.js';
import { enVarios, cuantos } from './varios.js';

const busca = { texto: '', nuevo: '', sensible: false, entera: false, donde: '' };      // se recuerda mientras no se cierre el editor
/* En qué textos: por la ruta de cada uno (herr.sitios, en Python) */
const DONDE = [['', 'En todos los textos', () => true], ['pregunta', 'Solo en las preguntas y sus respuestas', r => r[0] === 'preguntas' && ['q', 'a'].includes(r[2])], ['motivacion', 'Solo en las motivaciones y los consejos', r => r[0] === 'preguntas' && ['law', 'tip'].includes(r[2])],
    ['enunciado', 'Solo en los enunciados', r => r[0] === 'enunciados'], ['titulo', 'Solo en los títulos y el ámbito', r => ['config', 'bloques'].includes(r[0])]];
const DE_ENTRADA = 6;      // los sitios que se enseñan de cada supuesto hasta pedir los demás
export const veces = l => l.reduce((n, x) => n + x.sitios.reduce((m, y) => m + y.veces, 0), 0), clave = (x, y) => x.ruta + JSON.stringify(y.ruta);

/* irASitio(ruta del supuesto, sitio) · todos: en todos, o solo en el abierto · texto: lo que se busca de entrada */
export async function buscar(irASitio, { todos = !doc.datos, texto } = {}) {
    await terminar(); if (texto !== undefined) busca.texto = texto;
    let cambiando = !todos || !!busca.nuevo && texto === undefined, espera, turno = 0, hallado = [], quitados = new Set(), abiertos = new Set(), alDia = false;      // alDia: lo que se ve es de lo que pone ahora en «Buscar» · turno: al escribir o buscar otra vez, lo que venga de camino ya no vale
    const hay = !!doc.datos, sitio = h('div.lista.resultados.en-todos', { 'aria-label': 'Coincidencias' }), nota = h('span.menudo', { role: 'status' });
    const buscado = () => ({ texto: busca.texto.trim(), sensible: busca.sensible, entera: busca.entera });
    const ver = () => { const vale = DONDE.find(x => x[0] === busca.donde)[2]; return hallado.map(x => Object.assign({}, x, { sitios: x.sitios.filter(y => vale(y.ruta)) })).filter(x => x.sitios.length); };
    const marcados = () => ver().map(x => Object.assign(x, { sitios: x.sitios.filter(y => !quitados.has(clave(x, y))) })).filter(x => x.sitios.length);
    const eBusca = entrada(busca.texto, t => { busca.texto = t; alDia = false; turno++; pie(); clearTimeout(espera); espera = setTimeout(mirar, todos ? 350 : 200); }, { type: 'search', autofocus: true, placeholder: 'Un artículo, una ley, un nombre…' });
    const eNuevo = entrada(busca.nuevo, t => { busca.nuevo = t; sitio.querySelectorAll('ins').forEach(x => { x.textContent = t; }); pie(); }, { placeholder: 'Si se deja vacío, se quita' }), cNuevo = campo({ titulo: 'Cambiar por', control: eNuevo });
    const ambito = hay && h('span.seg', [[false, 'En este supuesto'], [true, 'En todos']].map(([v_, t]) => boton(t, () => { todos = v_; cambiando = !todos || !!busca.nuevo; mirar(); }, { dataset: { todos: String(v_) } })));
    const textos = desplegable(DONDE.map(x => [x[0], x[1]]), busca.donde, x => { busca.donde = x; pintar(); }, { 'aria-label': 'En qué textos' }), opcion = (que, dice) => casilla(dice, busca[que], x => { busca[que] = x; mirar(); });
    const bCambiando = boton('Cambiarlo por otra cosa…', () => { cambiando = true; pintar(); eNuevo.focus(); }, { clase: 'accion' }), bCambiar = boton('', cambiar, { clase: 'principal' }), bRecorrer = boton('Ir de uno en uno', recorrer), marcarTodos = h('span.casilla');
    function recorrer() {
        const q = Object.assign({ nuevo: busca.nuevo }, buscado()), con = cambiando && q.nuevo !== q.texto, l = marcados().flatMap(x => x.sitios.map(y => ({ ruta: x.ruta, sitio: y.ruta, texto: '«' + q.texto + '» en ' + y.donde + (todos ? ' de ' + sinGritar(x.titulo) : ''),
            accion: con && { texto: q.nuevo ? 'Cambiar por «' + q.nuevo + '»' : 'Quitar', hecho: '✔ Cambiado', al: async () => !!await operar('reemplazar', Object.assign({ solo: [y.ruta] }, q)) } })));
        v.cerrar(null); cadena.empezar(l, 0, irASitio);
    }
    async function mirar(dicho) {
        clearTimeout(espera); alDia = false; pie(); const yo = ++turno, q = buscado(); let l = [];
        if (q.texto) try { l = await py.llamar('buscar', Object.assign({ abierto: hay ? { ruta: doc.ruta, datos: doc.datos } : null, todos }, q)); } catch (e) { nota.textContent = e.message; return; }
        if (yo !== turno) return; alDia = true; hallado = l; quitados = new Set(); abiertos = new Set(); sitio.scrollTop = 0; pintar(dicho);
    }
    /* Lo encontrado, con lo que tiene alrededor; al cambiar, tachado y con lo nuevo detrás */
    const enSuSitio = partes => h('span', partes.map((t, i) => i % 2 ? cambiando ? [h('del', t), h('ins', busca.nuevo)] : h('mark', t) : t));
    const marca = (claves, dice) => { const si = claves.filter(k => !quitados.has(k)).length; return h('input', { type: 'checkbox', checked: si > 0 && si === claves.length, indeterminate: si > 0 && si < claves.length, 'aria-label': dice, onchange: e => { claves.forEach(k => { if (e.target.checked) quitados.delete(k); else quitados.add(k); }); pintar(); } }); };
    function pintar(dicho) {
        const l = ver(), n = veces(l), arriba = sitio.scrollTop; cNuevo.hidden = !cambiando; bCambiando.hidden = cambiando || !n; caja.classList.toggle('cambiando', cambiando); if (ambito) [...ambito.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.todos === String(todos))));
        nota.textContent = (typeof dicho === 'string' ? dicho + ' ' : '') + (!busca.texto.trim() ? '' : !n ? '' : (n === 1 ? 'Sale una vez' : 'Sale ' + n + ' veces') + (todos ? ' en ' + cuantos(l.length) : '') + '.');
        marcarTodos.hidden = !cambiando || !n; vaciar(marcarTodos, h('label.casilla', marca(l.flatMap(x => x.sitios.map(y => clave(x, y))), 'Marcar todos'), h('span', 'Todos')));
        const ir = (x, y) => { v.cerrar(null); irASitio(x.ruta, y.ruta); };
        vaciar(sitio, !n ? h('p.vacio', busca.texto.trim() ? 'No está en ' + (todos ? 'ningún supuesto.' : 'ningún sitio de este supuesto.') : 'Escribe qué quieres buscar.') : l.map(x => {
            const s = !todos || abiertos.has(x.ruta) ? x.sitios : x.sitios.slice(0, DE_ENTRADA), faltan = x.sitios.length - s.length;
            return [todos && h('label.grupo-lista', cambiando && marca(x.sitios.map(y => clave(x, y)), 'Cambiar en ' + x.titulo), h('span', sinGritar(x.titulo)), h('span', '  ·  ' + veces([x]))),
                s.map(y => h('div.fila-lista', cambiando ? {} : { onclick: () => ir(x, y) }, cambiando && marca([clave(x, y)], 'Cambiar en ' + y.donde), h('span.dos-renglones', h('small', y.donde + (y.veces > 1 ? ' · ' + y.veces + ' veces' : '')), enSuSitio(y.partes)), boton('Ir', e => { e.stopPropagation(); ir(x, y); }, { clase: 'enlace' }))),
                faltan > 0 && boton('Ver ' + (faltan === 1 ? 'el que falta' : 'los otros ' + faltan), () => { abiertos.add(x.ruta); pintar(); }, { clase: 'enlace resto' })];
        })); sitio.scrollTop = arriba; pie();
    }
    function pie() {
        const l = marcados(), n = veces(l); bRecorrer.disabled = !n || !alDia; bCambiar.hidden = !cambiando; bCambiar.disabled = !n || !alDia || busca.nuevo === busca.texto.trim();
        bCambiar.textContent = !n ? 'Cambiar' : (busca.nuevo ? 'Cambiar ' : 'Quitar ') + (n === 1 ? 'uno' : n === veces(ver()) ? 'los ' + n : n) + (todos ? ' en ' + cuantos(l.length) : '');
    }
    async function cambiar() {
        const l = marcados(), n = veces(l), q = Object.assign({ nuevo: busca.nuevo }, buscado()), de = x => Object.assign({ solo: x.sitios.map(y => y.ruta) }, q); bCambiar.disabled = true;
        if (!todos) { const r = await operar('reemplazar', de(l[0]), t => { nota.textContent = t; }); return r ? mirar(r.mensaje) : pie(); }
        const rutas = await enVarios({ operacion: 'reemplazar', de: Object.fromEntries(l.map(x => [x.ruta, de(x)])), haciendo: 'Cambiando…', dicho: r => (q.nuevo ? 'Cambiado «' + q.texto + '» por «' + q.nuevo + '»' : 'Quitado «' + q.texto + '»') + ' en ' + cuantos(r.length) + (r.length === l.length ? ', ' + (n === 1 ? 'una vez' : n + ' veces') : '') + '.' });
        if (rutas.length) v.cerrar(null); else pie();
    }
    eBusca.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); mirar(); } });
    const caja = h('div.busca-todos', h('div.rejilla', campo({ titulo: 'Buscar', control: eBusca }), cNuevo), h('div.fila', ambito, opcion('sensible', 'Distinguir mayúsculas'), opcion('entera', 'Solo palabras enteras')), h('div.fila', marcarTodos, nota, h('span.crece'), textos, bCambiando), sitio);
    const v = ventana({ titulo: 'Buscar y cambiar', ancho: 'ancha', cuerpo: caja, botones: [{ texto: 'Cerrar', valor: null }, bRecorrer, bCambiar] }); eBusca.select(); mirar();
}
