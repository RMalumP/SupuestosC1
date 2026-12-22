/* VERSIONES DE UNA PREGUNTA · cómo ha ido cambiando, sacado del historial de GitHub del supuesto
   Se miran las publicaciones de la más nueva a la más antigua y se enseñan solo aquellas en las que cambió. */
import { h, ventana, vaciar, boton, avisar } from './ui.js';
import { lista } from './lista.js';
import * as api from './api.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { terminar } from './texto.js';
import { doc, def, operar } from './documento.js';
import { imagenesDeEntonces, cuando } from './versiones.js';

const plano = t => String(t || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^<>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
/* De un texto a otro, palabra por palabra: [[que, texto]…], con que = '' | 'del' | 'ins' */
export function diferencia(antes, ahora) {
    const a = antes.split(/(\s+)/).filter(Boolean), b = ahora.split(/(\s+)/).filter(Boolean), res = [], pon = (q, t) => { const u = res[res.length - 1]; if (u && u[0] === q) u[1] += t; else res.push([q, t]); };
    let i = 0, x = a.length, y = b.length; while (i < x && i < y && a[i] === b[i]) i++; while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
    if (i) pon('', a.slice(0, i).join('')); const m = x - i, n = y - i;
    if (m * n > 1500000) { if (m) pon('del', a.slice(i, x).join('')); if (n) pon('ins', b.slice(i, y).join('')); } else {
        const t = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1)); for (let p = m - 1; p >= 0; p--) for (let q = n - 1; q >= 0; q--) t[p][q] = a[i + p] === b[i + q] ? t[p + 1][q + 1] + 1 : Math.max(t[p + 1][q], t[p][q + 1]);
        let p = 0, q = 0; while (p < m || q < n) { if (p < m && q < n && a[i + p] === b[i + q]) { pon('', a[i + p]); p++; q++; } else if (q >= n || (p < m && t[p + 1][q] >= t[p][q + 1])) pon('del', a[i + p++]); else pon('ins', b[i + q++]); }
    }
    if (x < a.length) pon('', a.slice(x).join('')); return res;
}
const letras = q => q.correctas.map(k => def.letras[k]).join(', '), fotos = l => (l || []).map(x => (x.src || x.origen || '').split('/').pop() + (x.pie ? ' (' + x.pie + ')' : '')).join(', ');
const partes = q => [['Pregunta', plano(q.q)], ...q.a.map((t, k) => ['Respuesta ' + def.letras[k], plano(t)]), ['Correcta', letras(q)], ['Motivación', plano(q.law)], ['Consejo', plano(q.tip)], ['Imágenes', fotos((q.imgs || []).concat(q.imgsLaw || []))]];
/* Dos versiones son la misma si llevan lo mismo, formato incluido */
const firma = q => JSON.stringify([q.q, q.a, q.correctas, q.law, q.tip, q.multiple, fotos(q.imgs), fotos(q.imgsLaw)]);

export async function historia(i) {
    await terminar(); const ruta = doc.ruta, rama = proyecto.p.rama, mia = structuredClone(doc.datos.preguntas[i]);
    if (!ruta || !proyecto.p.arbol[ruta]) return avisar('Versiones de esta pregunta', 'Este supuesto todavía no se ha publicado, así que no hay versiones anteriores.');
    let l = [], elegida = 0, pagina = 0, quedan = true, viva = true, sigue = { q: plano(mia.q), n: i }; const izq = h('div'), como = h('p.menudo', { role: 'status' }), der = h('div.version', { role: 'status' }), mas = boton('Mirar más antiguas', () => traer(), { hidden: true });
    async function traer() {
        mas.hidden = true;
        try {
            const x = await api.historial(ruta, rama, ++pagina); quedan = x.length === 20;
            for (const [k, c] of x.entries()) {
                if (!viva) return; como.textContent = 'Mirando la publicación ' + ((pagina - 1) * 20 + k + 1) + '…';
                const r = await py.llamar('pregunta_en_version', { html: new TextDecoder().decode(await api.contenido(ruta, c.commit)), q: sigue.q, n: sigue.n }).catch(() => undefined); if (!viva) return;
                if (r === undefined) continue;                       // esa versión no se puede leer: se sigue con las demás
                if (!r) { quedan = false; break; }                   // antes no estaba
                sigue = { q: plano(r.pregunta.q), n: r.n }; const u = l[l.length - 1], f = firma(r.pregunta);
                if (u && u.f === f) Object.assign(u, { fecha: c.fecha, mensaje: c.mensaje, commit: c.commit }); else l.push({ f, q: r.pregunta, fecha: c.fecha, mensaje: c.mensaje, commit: c.commit }); pintar();
            }
            como.textContent = !l.length ? 'No aparece en lo publicado: es nueva.' : l.length === 1 && l[0].f === firma(mia) && !quedan ? 'No ha cambiado desde que se publicó.' : quedan ? '' : 'No hay más antiguas.'; mas.hidden = !quedan;
        } catch (e) { pagina--; como.textContent = e.message; mas.hidden = false; }
    }
    function pintar() {
        vaciar(izq, lista({ etiqueta: 'Versiones de la pregunta', elegida, vacio: '', alElegir: (j, teclas) => { elegida = j; pintar(); if (teclas) izq.firstChild.focus(); }, filas: l.map((x, k) => ({ hijos: h('span.dos-renglones', h('span', 'Desde el ' + cuando(x.fecha), k === 0 && h('small', ' (la publicada)')), h('small', x.mensaje)) })) }));
        const x = l[elegida]; if (!x) return; const igual = x.f === firma(mia), a = new Map(partes(mia)), b = new Map(partes(x.q)); bPoner.disabled = igual;
        const cambian = [...new Set([...a.keys(), ...b.keys()])].filter(k => (a.get(k) || '') !== (b.get(k) || ''));
        vaciar(der, igual ? h('p', 'Es igual que la que tienes ahora en el editor.') : [h('p.menudo', 'De la que tienes ahora a esta: ', h('del', 'lo que se iría'), ' y ', h('ins', 'lo que volvería'), '.'), !cambian.length && h('p', 'Solo cambia el formato.'),
            cambian.map(k => h('div', h('b', k), h('p.con-cambios', diferencia(a.get(k) || '', b.get(k) || '').map(([q, t]) => q ? h(q, t) : t))))]);
    }
    const bPoner = boton('Recuperar esta', async () => {
        const x = l[elegida], q = structuredClone(x.q); await imagenesDeEntonces({ enunciados: [], preguntas: [q] }, x.commit);
        if (await operar('poner_pregunta', { i, pregunta: q, mensaje: 'La pregunta vuelve a ser la del ' + cuando(x.fecha) + '. Se puede deshacer.' })) v.cerrar(true);
    }, { clase: 'principal', disabled: true });
    const v = ventana({ titulo: 'Versiones de la pregunta ' + (i + 1), ancho: 'grande', clase: 'versiones', cuerpo: h('div.normas-partes', h('div', izq, como, mas), der), botones: [{ texto: 'Cerrar', valor: null }, bPoner], alCerrar: () => { viva = false; } }); traer();
}
