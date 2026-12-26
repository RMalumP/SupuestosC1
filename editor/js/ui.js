/* PIEZAS DE LA PÁGINA · crear elementos, campos, ventanas y avisos */

/* h('div.clase', { onclick, 'aria-label': … }, hijos…)  — los textos van siempre como texto, nunca como HTML */
export function h(que, attrs, ...hijos) {
    const [etiqueta, ...clases] = que.split('.'), el = document.createElement(etiqueta || 'div');
    if (clases.length) el.className = clases.join(' ');
    if (attrs && (attrs.nodeType || typeof attrs !== 'object' || Array.isArray(attrs))) { hijos.unshift(attrs); attrs = null; }
    Object.entries(attrs || {}).forEach(([k, v]) => {
        if (v === null || v === undefined || v === false) return;
        if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'clase') v.split(' ').filter(Boolean).forEach(c => el.classList.add(c));
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (['value', 'checked', 'disabled', 'selected', 'hidden', 'open', 'indeterminate'].includes(k)) el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
    });
    meter(el, hijos); return el;
}
export function meter(el, hijos) { [].concat(hijos).flat(9).forEach(x => { if (x !== null && x !== undefined && x !== false) el.append(x); }); return el; }
export function vaciar(el, ...hijos) { el.replaceChildren(); return meter(el, hijos); }
let cuenta = 0;
export const id = p => (p || 'x') + '-' + (++cuenta);

/* ───────── preferencias de este navegador ───────── */
export const prefs = {
    leer(k, def) { try { const v = localStorage.getItem('editor:' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
    poner(k, v) { try { localStorage.setItem('editor:' + k, JSON.stringify(v)); } catch (e) { /* sin sitio: se pierde al cerrar */ } }
};

/* ───────── botones y campos ───────── */
export const boton = (texto, alPulsar, attrs) => h('button', Object.assign({ type: 'button', onclick: alPulsar }, attrs), texto);

/* Rótulo + ayuda + nombre técnico + control. La ayuda se abre con «?» (o todas a la vez en el menú Más). */
export function campo({ titulo, ayuda, tecnico, html, control, clase, sinRotulo }) {
    const idAyuda = id('ayuda');
    const txt = ayuda || tecnico ? h('div.ayuda', { id: idAyuda }, ayuda && h('p', ayuda), tecnico && h('p.tecnico', tecnico, html ? '  →  ' + html : '')) : null;
    const b = txt && boton('?', () => { const v = caja.classList.toggle('con-ayuda'); b.setAttribute('aria-expanded', v); }, { clase: 'b-ayuda', 'aria-label': 'Ayuda: ' + titulo, 'aria-expanded': 'false', 'aria-controls': idAyuda });
    const objetivo = control && (control.dataset && control.dataset.foco ? control.querySelector(control.dataset.foco) : control);
    const enlazable = objetivo && /^(INPUT|SELECT|TEXTAREA)$/.test(objetivo.tagName);
    if (enlazable && !objetivo.id) objetivo.id = id('campo');
    const caja = h('div.campo', { clase: clase || '' }, h('div.rotulo', sinRotulo ? h('span.titulo-campo', titulo) : enlazable ? h('label', { for: objetivo.id }, titulo) : h('span.titulo-campo', titulo), b), txt, control);
    return caja;
}
export const grupo = (titulo, ...hijos) => h('section.grupo', titulo && h('h3', titulo), ...hijos);
export function entrada(valor, alCambiar, attrs) {
    return h('input', Object.assign({ type: 'text', value: valor === undefined || valor === null ? '' : String(valor), oninput: e => alCambiar(e.target.value, e.target), autocomplete: 'off' }, attrs));
}
export function casilla(texto, valor, alCambiar, attrs) {
    return h('label.casilla', h('input', Object.assign({ type: 'checkbox', checked: !!valor, onchange: e => alCambiar(e.target.checked, e.target) }, attrs)), h('span', texto));
}
export function opciones(nombre, lista, valor, alCambiar) {
    const n = id(nombre);
    return h('div.opciones', { role: 'radiogroup' }, lista.map(([v, t]) => h('label.casilla', h('input', { type: 'radio', name: n, value: v, checked: v === valor, onchange: () => alCambiar(v) }), h('span', t))));
}
export function desplegable(lista, valor, alCambiar, attrs) {
    const s = h('select', Object.assign({ onchange: e => alCambiar(lista[e.target.selectedIndex][0], s) }, attrs), lista.map(([v, t]) => h('option', { value: v === null ? '' : String(v), selected: v === valor }, t)));
    return s;
}
export function color(valor, defecto, alCambiar, etiqueta) {
    const seis = v => { const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(v); return m ? '#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3] : /^#[0-9a-f]{6}$/i.test(v) ? v : defecto; };
    const muestra = h('input.muestra', { type: 'color', value: seis(valor), 'aria-label': 'Elegir: ' + etiqueta, oninput: () => { txt.value = muestra.value; txt.classList.remove('mal'); alCambiar(muestra.value); } });
    const txt = h('input.codigo', { type: 'text', value: valor, maxlength: 7, 'aria-label': 'Código: ' + etiqueta, spellcheck: 'false', oninput: () => {
        const bien = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(txt.value.trim()); txt.classList.toggle('mal', !bien);
        if (bien) { muestra.value = seis(txt.value.trim()); alCambiar(txt.value.trim()); }
    } });
    const caja = h('span.color', muestra, txt);
    caja.poner = v => { txt.value = v; muestra.value = seis(v); txt.classList.remove('mal'); };
    return caja;
}

/* Los textos de Python hablan de las pestañas numeradas del editor de escritorio; aquí se dice el apartado */
const APARTADOS = ['', 'Examen', 'Examen', 'Enunciados', 'Preguntas', 'Ajustes', 'Avisos', 'Normas'];
export const apartados = t => String(t).replace(/\((?:pestaña|apartado general de la pestaña) (\d)\)/g, (m, n) => '(' + APARTADOS[n] + ')').replace(/la pestaña (\d)/g, (m, n) => '«' + APARTADOS[n] + '»').replace(/pestaña (\d)/g, (m, n) => '«' + APARTADOS[n] + '»')
    .replace(/(la cita «[^»]*») no lleva ninguna norma conocida \(Normas\): no se enlazará al BOE/g, 'no reconozco la ley de $1: no tendrá enlace al BOE');

/* ───────── avisos de una línea (salen en la cabecera, en el hueco que queda detrás del título; en el móvil, encima de la barra de abajo) ───────── */
let espera;
/* Si no cabe en el hueco, tapa el título, pero nunca «‹ Supuestos» ni los botones */
function colocarEstado(el) {
    const cab = document.querySelector('.cab-info'); el.style.left = el.style.maxWidth = ''; if (!cab || matchMedia('(max-width: 859px)').matches) return; const caja = cab.getBoundingClientRect(), fin = Math.max(...[...cab.querySelectorAll('.cab-titulo, .cab-estado, .chip')].map(x => x.getBoundingClientRect().right)) + 16, cabe = fin + el.offsetWidth <= caja.right;
    el.style.left = (cabe ? fin : caja.left) + 'px'; if (!cabe) el.style.maxWidth = Math.max(320, caja.width) + 'px';
}
export function estado(texto, tipo) {
    const el = document.getElementById('estado'); if (!el) return;
    el.textContent = texto || ''; el.className = 'estado' + (tipo ? ' ' + tipo : ''); el.classList.toggle('visible', !!texto); if (texto) colocarEstado(el);
    clearTimeout(espera); if (texto) espera = setTimeout(() => el.classList.remove('visible'), tipo === 'mal' ? 9000 : 5000);
}

/* Lo que se acaba de hacer, con botones para seguir. No tapa la página: se cierra con «✕» o solo, al rato */
let esperaNoticia;
export function cerrarNoticia() { clearTimeout(esperaNoticia); const el = document.getElementById('noticia'); if (el) { el.hidden = true; vaciar(el); } }
export function noticia(texto, botones) {
    const el = document.getElementById('noticia'); if (!el) return; clearTimeout(esperaNoticia);
    vaciar(el, h('span', texto), h('span.botones', botones), boton('✕', cerrarNoticia, { clase: 'b-icono', 'aria-label': 'Cerrar el aviso' })); el.hidden = false; esperaNoticia = setTimeout(cerrarNoticia, 180000);
}

/* ───────── ventanas ───────── */
export function ventana({ titulo, cuerpo, botones, ancho, alCerrar, clase }) {
    let hecho; const cerrada = new Promise(ok => { hecho = ok; });
    const pie = h('div.v-pie'), t = id('v');
    const caja = h('dialog.ventana', { clase: (ancho || '') + ' ' + (clase || ''), 'aria-labelledby': t },
        h('div.v-cabeza', h('h2', { id: t }, titulo), boton('✕', () => cerrar(null), { clase: 'b-icono', 'aria-label': 'Cerrar' })),
        h('div.v-cuerpo', cuerpo), pie);
    let valor = null, cerrando = false;
    async function cerrar(v) {
        if (cerrando) return; cerrando = true;
        if (alCerrar && await alCerrar(v) === false) { cerrando = false; return; }
        valor = v; caja.close();
    }
    caja.addEventListener('cancel', e => { e.preventDefault(); cerrar(null); });
    caja.addEventListener('close', () => { caja.remove(); hecho(valor); });
    const v = { caja, cerrar, cerrada, cuerpo: caja.querySelector('.v-cuerpo'), pie: bs => vaciar(pie, bs) };
    v.pie((botones || []).map(b => b.nodeType ? b : boton(b.texto, () => b.al ? b.al(v) : cerrar(b.valor), { clase: b.texto === 'Cerrar' ? '' : b.clase || '', disabled: !!b.apagado })));
    document.body.append(caja); caja.showModal();
    const foco = caja.querySelector('[autofocus]') || caja.querySelector('.v-pie .principal') || pie.lastElementChild; if (foco) foco.focus();
    return v;
}
const parrafosDe = t => String(t).split('\n\n').map(p => h('p', p));
export const avisar = (titulo, texto) => ventana({ titulo, cuerpo: parrafosDe(texto), botones: [{ texto: 'Entendido', valor: true, clase: 'principal' }] }).cerrada;
export const confirmar = (titulo, texto, si, peligro) => ventana({ titulo, cuerpo: parrafosDe(texto), botones: [{ texto: 'Cancelar', valor: false }, { texto: si || 'Sí', valor: true, clase: peligro ? 'peligro' : 'principal' }] }).cerrada.then(v => v === true);
export const elegir = (titulo, texto, botones) => ventana({ titulo, cuerpo: parrafosDe(texto), botones }).cerrada;
export function pedir(titulo, texto, valor, si) {
    const e = entrada(valor, () => {}, { autofocus: true, 'aria-label': titulo });
    const v = ventana({ titulo, cuerpo: [parrafosDe(texto), e], botones: [{ texto: 'Cancelar', valor: null }, { texto: si || 'Aceptar', al: w => w.cerrar(e.value), clase: 'principal' }] });
    e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); v.cerrar(e.value); } }); e.select();
    return v.cerrada;
}

/* ───────── menú desplegable ───────── */
let abierto = null;
export function cerrarMenu() { if (abierto) { const a = abierto; abierto = null; a.el.remove(); a.b.setAttribute('aria-expanded', 'false'); } }
/* Una fila {grupo, filas} es un título que se abre ahí mismo; al abrir uno se cierra el otro */
export function menu(b, filas, opciones) {
    if (abierto && abierto.b === b) { cerrarMenu(); return; }
    cerrarMenu();
    const fila = f => !f ? null : f === '-' ? h('hr') : f.titulo ? h('p.menu-titulo', f.titulo) : f.grupo ? grupoDe(f) : boton([h('span', f.texto), f.tecla && h('kbd', f.tecla)], () => { cerrarMenu(); f.al(); }, Object.assign({ role: 'menuitem', clase: f.clase || '', disabled: !!f.apagado }, f.marcada === undefined ? {} : { role: 'menuitemcheckbox', 'aria-checked': String(!!f.marcada) }));
    const grupoDe = f => {
        const dentro = h('div.menu-dentro', { role: 'group', 'aria-label': f.grupo, hidden: true }, f.filas.map(fila)), t = boton([h('span', f.grupo), h('span.flecha', '▸')], () => { const abre = dentro.hidden; el.querySelectorAll('.menu-dentro').forEach(x => { x.hidden = true; x.previousSibling.setAttribute('aria-expanded', 'false'); }); dentro.hidden = !abre; t.setAttribute('aria-expanded', String(abre)); colocar(); if (abre) dentro.lastChild.scrollIntoView({ block: 'nearest' }); }, { clase: 'menu-grupo', 'aria-expanded': 'false', role: 'menuitem' });
        return [t, dentro];
    };
    const el = h('div.menu', { role: 'menu', clase: (opciones && opciones.clase) || '' }, filas.map(fila));
    if (opciones && opciones.sinFoco) el.addEventListener('pointerdown', e => e.preventDefault());
    (b.closest('dialog') || document.body).append(el);
    function colocar() {
        el.style.left = 0; const r = b.getBoundingClientRect(), w = el.offsetWidth, a = el.offsetHeight;
        el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
        el.style.top = (r.bottom + a + 8 > innerHeight && r.top > a + 8 ? r.top - a - 4 : Math.min(r.bottom + 4, Math.max(8, innerHeight - a - 8))) + 'px';
    }
    colocar();
    abierto = { el, b, colocar }; b.setAttribute('aria-expanded', 'true');
    if (!(opciones && opciones.sinFoco)) { const p = el.querySelector('button:not(:disabled)'); if (p) p.focus(); }
    el.addEventListener('keydown', e => {
        const l = [...el.querySelectorAll('button:not(:disabled)')].filter(x => x.offsetParent), i = l.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrarMenu(); b.focus(); }
    });
}
document.addEventListener('pointerdown', e => { if (abierto && !abierto.el.contains(e.target) && !abierto.b.contains(e.target)) cerrarMenu(); });
/* Si la página se mueve, va con su botón, y se cierra cuando el botón deja de verse. Si la lista se ha vuelto a pintar mientras tanto, se queda donde está */
document.addEventListener('scroll', e => { if (!abierto || abierto.el.contains(e.target) || !abierto.b.isConnected) return; const r = abierto.b.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) cerrarMenu(); else abierto.colocar(); }, true);

/* Trabajo largo: tapa la página y dice qué se está haciendo */
export async function ocupado(texto, trabajo) {
    const el = h('div.ocupado', { role: 'status' }, h('div.rueda'), h('p', texto)); (document.querySelector('dialog[open]:last-of-type') || document.body).append(el);
    try { return await trabajo(t => { el.lastChild.textContent = t; }); } finally { el.remove(); }
}
export function descargar(nombre, contenido, tipo) {
    const u = URL.createObjectURL(new Blob([contenido], { type: tipo + ';charset=utf-8' })), a = h('a', { href: u, download: nombre, hidden: true });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
export const resumen = (t, n) => { t = String(t || '').replace(/<[^<>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
/* «TEMA 3 INICIAL A · ALTAS Y BAJAS» → «Tema 3 inicial A · Altas y bajas»: para enseñarlo en una lista, donde un título en
   mayúsculas ocupa el doble y se lee peor. Las siglas se quedan como están; el título de verdad no se toca. */
const SIGLAS = /^(LGSS|TGSS|INSS|RETA|ERTE|SEPE|LISOS|FOGASA|LPACAP|TREBEP|IPREM|IRPF|TFUE)$/, CORTAS = /^(Y|E|O|DE|DEL|AL|A|LA|LAS|EL|LOS|EN|CON|POR|SIN|UN|UNA|QUE|SE|NO)$/;
export const sinGritar = t => {
    const uno = /^\p{Lu}{4,}(?!\p{L})/u.exec(t); if (!uno || SIGLAS.test(uno[0])) return t;
    return t.replace(/(?<!\p{L})\p{Lu}{2,}(?!\p{L})/gu, w => SIGLAS.test(w) || (w.length < 4 && !CORTAS.test(w)) ? w : w.toLowerCase()).replace(/(?<!\p{L})Y(?!\p{L})/gu, 'y').replace(/(^|[.·:]\s+)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
};
export const numero = v => { const r = Math.round(v * 100) / 100; return String(r).replace('.', ','); };
