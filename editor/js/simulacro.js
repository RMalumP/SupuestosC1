/* GENERAR UN SIMULACRO · un examen nuevo con preguntas al azar de los supuestos marcados (Py/simulacro.py) */
import { h, ventana, vaciar, boton, entrada, campo, avisar, ocupado } from './ui.js';
import * as py from './py.js';
import { nuevo } from './archivo.js';

export async function simulacro() {
    let l; try { l = await ocupado('Leyendo los supuestos…', () => py.llamar('simulacro_fuentes')); } catch (e) { return avisar('Generar simulacro', e.message); }
    const marcados = new Set(l.map(x => x.ruta)), sitio = h('div.lista.resultados', { 'aria-label': 'Supuestos' }), hay = h('p.dato', { role: 'status' }), mal = h('p.error', { role: 'alert', hidden: true }); let turno = 0;
    const teoria = entrada(20, () => {}, { type: 'number', min: 0, max: 500 }), casos = entrada(2, () => {}, { type: 'number', min: 0, max: 50 }), titulo = entrada('Simulacro ' + new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }), () => {}), semilla = entrada('', () => {});
    async function contar() { const yo = ++turno, r = marcados.size ? await py.llamar('simulacro_contar', { rutas: [...marcados] }) : { teoria: 0, casos: 0, preguntas: 0 }; if (yo === turno) hay.textContent = 'Para sortear hay ' + r.teoria + ' preguntas de teoría y ' + r.casos + ' casos prácticos (con ' + r.preguntas + ' preguntas).'; }
    const pintar = () => { vaciar(sitio, l.map(x => h('label.fila-lista', h('input', { type: 'checkbox', checked: marcados.has(x.ruta), onchange: e => { if (e.target.checked) marcados.add(x.ruta); else marcados.delete(x.ruta); contar(); } }), h('span.crece', x.titulo), h('span.donde', [x.casos && x.casos + (x.casos === 1 ? ' caso' : ' casos'), x.teoria && x.teoria + ' de teoría'].filter(Boolean).join(' · '))))); contar(); };
    async function generar() {
        const n = e => /^\d+$/.test(e.value.trim()) ? +e.value : NaN, falla = t => { mal.textContent = t; mal.hidden = false; }; mal.hidden = true;
        if (!marcados.size) return falla('Marca al menos un supuesto.'); if (Number.isNaN(n(teoria)) || Number.isNaN(n(casos))) return falla('Pon un número en teoría y en casos.');
        try {
            const r = await py.llamar('simulacro_generar', { rutas: [...marcados], teoria: n(teoria), casos: n(casos), titulo: titulo.value.trim(), semilla: semilla.value.trim() || null }); if (r.avisos.length) await avisar('Generar simulacro', r.avisos.join('\n\n'));
            if (await nuevo(false, r.datos, 'Simulacro con ' + r.preguntas + ' preguntas (' + r.minutos + ' min). Guárdalo para ponerle nombre.')) v.cerrar(true);
        } catch (e) { falla(e.message); }
    }
    const v = ventana({ titulo: 'Generar simulacro', ancho: 'ancha', cuerpo: [h('p.menudo', 'La teoría se coge suelta; cada caso práctico entra entero, con su enunciado y todas sus preguntas. Lo que se repite en varios supuestos cuenta una vez.'), sitio,
        h('div.fila', boton('Todos', () => { l.forEach(x => marcados.add(x.ruta)); pintar(); }), boton('Ninguno', () => { marcados.clear(); pintar(); })), hay, h('div.rejilla.tres', campo({ titulo: 'Preguntas de teoría', control: teoria }), campo({ titulo: 'Casos prácticos', control: casos }), campo({ titulo: 'Semilla (opcional)', ayuda: 'Con la misma semilla y los mismos supuestos sale el mismo simulacro.', control: semilla })), campo({ titulo: 'Título', control: titulo }), mal],
    botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Generar', clase: 'principal', al: generar }] });
    pintar();
}
