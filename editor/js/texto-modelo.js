/* TEXTO CON FORMATO · modelo (sin página)
   ─────────────────────────────────────────
   Convierte el texto de un supuesto (el mismo que guarda el editor de escritorio: <b>, <mark>,
   <span class="sg-1">… y saltos de línea) en una lista de líneas, y al revés. Todas las órdenes
   de la barra de formato son funciones de aquí, así se prueban sin navegador.

     línea = { cls: ['sg-1', 'cg'],  runs: [{ t: 'texto', w: ['<b>', '<mark>'] }, { br: true, w: [] }] }

   «cls» son las clases de párrafo; «w», las etiquetas abiertas alrededor de ese trozo, de fuera
   a dentro. Una posición es { l: línea, o: carácter visible }, y una selección { a, b }. */

export const ORDEN_PARRAFO = ['al-j', 'al-i', 'sg-1', 'sg-2', 'sg-3', 'cg'];      // como ORDEN_CLASES_PARRAFO en texto_formato.py
const FORMATO = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'del', 'strike', 'mark', 'span']);
const ENTIDADES = { nbsp: '\u00a0', lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const RE_TROZO = /\n|<(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b([^<>]*)>/g;
const RE_CLASE = /^\s+class\s*=\s*(?:"([^"]*)"|'([^']*)')\s*$/i;

const nuevaLinea = cls => ({ cls: cls ? cls.slice() : [], runs: [] });
const iguales = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/* ───────── texto → líneas ─────────
   «raro» avisa de que hay algo que este editor no sabe enseñar tal cual: ese texto se abre con
   las marcas a la vista para no perder nada. */
export function leer(texto) {
    const s = String(texto == null ? '' : texto).replace(/\r\n?/g, '\n');
    const lineas = [nuevaLinea()]; let pila = [], raro = false, cerrado = false;
    const linea = () => lineas[lineas.length - 1];
    const conTexto = () => linea().runs.some(r => r.br || r.t.trim());
    const envoltura = () => pila.filter(p => !p.cls).map(p => p.ap);
    const poner = t => {
        if (!t) return;
        if (cerrado && t.trim()) raro = true;                       // texto detrás de un párrafo ya cerrado
        const claro = t.replace(/&(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi, (todo, e) => {
            if (e[0] === '#') { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : todo; }
            if (ENTIDADES[e] !== undefined) return ENTIDADES[e];
            raro = true; return todo;
        });
        if (/<!--/.test(claro)) raro = true;
        linea().runs.push({ t: claro, w: envoltura() });
    };
    let pos = 0, m; RE_TROZO.lastIndex = 0;
    while ((m = RE_TROZO.exec(s))) {
        poner(s.slice(pos, m.index)); pos = m.index + m[0].length;
        if (m[0] === '\n') {
            lineas.push(nuevaLinea()); cerrado = false;
            pila.forEach(p => { if (p.cls) linea().cls = unir(linea().cls, p.cls); });
            continue;
        }
        const nombre = m[2].toLowerCase(), cierre = !!m[1], atributos = m[3];
        if (nombre === 'br' && !cierre) { if (cerrado) raro = true; linea().runs.push({ br: true, w: envoltura() }); continue; }
        if (!FORMATO.has(nombre) || (/\/\s*$/.test(atributos) && !cierre)) { raro = true; continue; }
        if (cierre) {
            for (let i = pila.length - 1; i >= 0; i--) if (pila[i].n === nombre) { if (pila[i].cls) cerrado = true; pila.splice(i, 1); break; }
            continue;
        }
        const c = RE_CLASE.exec(atributos), clases = c ? (c[1] !== undefined ? c[1] : c[2]).split(/\s+/).filter(Boolean) : null;
        if (nombre === 'span' && clases && clases.length && clases.every(x => ORDEN_PARRAFO.includes(x))) {
            if (conTexto()) raro = true;                            // un párrafo que empieza a media línea
            linea().cls = unir(linea().cls, clases); pila.push({ n: nombre, cls: clases });
            continue;
        }
        // Sin atributos o solo con clases se escribe de forma uniforme; cualquier otra cosa se conserva letra a letra
        const ap = !atributos.trim() ? '<' + nombre + '>' : clases ? '<' + nombre + (clases.length ? ' class="' + clases.join(' ') + '"' : '') + '>' : '<' + nombre + atributos + '>';
        pila.push({ n: nombre, ap });
    }
    poner(s.slice(pos));
    return { lineas: lineas.map(limpia), raro };
}
const unir = (a, b) => ORDEN_PARRAFO.filter(c => a.includes(c) || b.includes(c));

/* Junta los trozos seguidos con el mismo formato y quita los vacíos */
export function limpia(linea) {
    const runs = [];
    linea.runs.forEach(r => {
        if (!r.br && !r.t) return;
        const u = runs[runs.length - 1];
        if (u && !u.br && !r.br && iguales(u.w, r.w)) u.t += r.t; else runs.push(Object.assign({}, r, { w: r.w.slice() }));
    });
    return { cls: ORDEN_PARRAFO.filter(c => linea.cls.includes(c)), runs };
}

/* ───────── líneas → texto ───────── */
const cierreDe = ap => '</' + /^<([a-z0-9]+)/i.exec(ap)[1] + '>';
const proteger = t => t.replace(/&(?=#?\w+;)/g, '&amp;').replace(/<(?=[a-zA-Z/!?])/g, '&lt;').replace(/\u00a0/g, '&nbsp;');
function interior(runs) {
    let s = '', abiertas = [];
    const cerrar = n => { while (abiertas.length > n) s += cierreDe(abiertas.pop()); };
    runs.forEach(r => {
        let k = 0; while (k < abiertas.length && k < r.w.length && abiertas[k] === r.w[k]) k++;
        cerrar(k); r.w.slice(k).forEach(ap => { s += ap; abiertas.push(ap); });
        s += r.br ? '<br>' : proteger(r.t);
    });
    cerrar(0); return s;
}
export function escribir(lineas) {
    return lineas.map(limpia).map(l => l.cls.length ? '<span class="' + l.cls.join(' ') + '">' + interior(l.runs) + '</span>' : interior(l.runs)).join('\n');
}

/* ───────── medidas ───────── */
const mide = r => r.br ? 1 : r.t.length;
export const largo = l => l.runs.reduce((n, r) => n + mide(r), 0);
export const visible = l => l.runs.map(r => r.br ? '\n' : r.t).join('');
export const textoPlano = lineas => lineas.map(visible).join('\n');
export const ordenar = sel => sel.a.l < sel.b.l || (sel.a.l === sel.b.l && sel.a.o <= sel.b.o) ? sel : { a: sel.b, b: sel.a };
export const vacia = sel => sel.a.l === sel.b.l && sel.a.o === sel.b.o;
const esVi = ap => /^<span class="vi">$/.test(ap);
const largoVi = l => l.runs.length && l.runs[0].w.some(esVi) ? mide(l.runs[0]) : 0;

/* Parte los trozos de una línea por un carácter visible */
export function cortar(runs, o) {
    const a = [], b = []; let n = 0;
    runs.forEach(r => {
        const t = mide(r);
        if (n + t <= o) a.push(r); else if (n >= o) b.push(r);
        else { a.push({ t: r.t.slice(0, o - n), w: r.w.slice() }); b.push({ t: r.t.slice(o - n), w: r.w.slice() }); }
        n += t;
    });
    return [a, b];
}
/* Llama a fn con cada trozo seleccionado; lo que devuelva lo sustituye */
function enRango(lineas, sel, fn) {
    const { a, b } = ordenar(sel);
    return lineas.map((l, i) => {
        if (i < a.l || i > b.l) return l;
        const ini = i === a.l ? a.o : 0, fin = i === b.l ? b.o : largo(l);
        const [antes, resto] = cortar(l.runs, ini), [dentro, despues] = cortar(resto, fin - ini);
        return limpia({ cls: l.cls, runs: antes.concat(dentro.map(fn), despues) });
    });
}

/* ───────── formato de letra ───────── */
export function grupo(ap) {
    const n = /^<([a-z0-9]+)/i.exec(ap)[1].toLowerCase();
    if (n === 'b' || n === 'strong') return 'b';
    if (n === 'i' || n === 'em') return 'i';
    if (n === 'u') return 'u';
    if (n === 's' || n === 'del' || n === 'strike') return 's';
    if (n === 'mark') return 'mark';
    const c = /class="([^"]*)"/.exec(ap);
    if (c && /^fs-/.test(c[1])) return 'fs';
    if (c && /^ff-/.test(c[1])) return 'ff';
    return 'otro';
}
/* Formato que tiene TODA la selección (o el que hay en el cursor): { b: '<b>', mark: '<mark class="mk-rosa">' } */
export function formatoEn(lineas, sel) {
    const { a, b } = ordenar(sel); let comun = null;
    const mirar = r => {
        const f = {}; r.w.forEach(ap => { f[grupo(ap)] = ap; });
        if (!comun) comun = f; else Object.keys(comun).forEach(k => { if (comun[k] !== f[k]) delete comun[k]; });
    };
    if (vacia(sel)) {
        const l = lineas[a.l]; if (!l) return {};
        const [antes, despues] = cortar(l.runs, a.o), r = antes[antes.length - 1] || despues[0];
        if (r) mirar(r);
    } else lineas.forEach((l, i) => {
        if (i < a.l || i > b.l) return;
        const ini = i === a.l ? a.o : 0, fin = i === b.l ? b.o : largo(l);
        cortar(cortar(l.runs, ini)[1], fin - ini)[0].forEach(r => { if (!r.br && r.t.trim() && !r.w.some(esVi)) mirar(r); });
    });
    delete (comun || {}).otro;
    return comun || {};
}
/* Pone o quita un formato en lo seleccionado. Un color, tamaño o tipografía sustituye al que hubiera. */
export function formatear(lineas, sel, ap) {
    const g = grupo(ap), quitar = formatoEn(lineas, sel)[g] === ap || (['b', 'i', 'u', 's'].includes(g) && !!formatoEn(lineas, sel)[g]);
    return enRango(lineas, sel, r => {
        if (r.w.some(esVi)) return r;                               // la viñeta no cambia de formato
        const w = r.w.filter(x => grupo(x) !== g);
        return Object.assign({}, r, { w: quitar ? w : w.concat(ap) });
    });
}
export function sinFormato(lineas, sel) {
    const todo = vacia(sel) ? { a: { l: 0, o: 0 }, b: { l: lineas.length - 1, o: largo(lineas[lineas.length - 1]) } } : ordenar(sel);
    const limpias = enRango(lineas, todo, r => Object.assign({}, r, { w: r.w.filter(x => grupo(x) === 'otro') }));
    return limpias.map((l, i) => {                                  // los párrafos enteros pierden también su alineación y sangría
        const entero = (i > todo.a.l || (i === todo.a.l && todo.a.o === 0)) && (i < todo.b.l || (i === todo.b.l && todo.b.o >= largo(l)));
        return entero ? limpia({ cls: l.cls.filter(c => c === 'cg'), runs: l.runs }) : l;
    });
}

/* ───────── formato de párrafo ───────── */
export const nivel = cls => cls.includes('sg-3') ? 3 : cls.includes('sg-2') ? 2 : cls.includes('sg-1') ? 1 : 0;
export function parrafos(lineas, sel, accion) {
    const { a, b } = ordenar(sel), ultima = b.l > a.l && b.o === 0 ? b.l - 1 : b.l;
    return lineas.map((l, i) => {
        if (i < a.l || i > ultima) return l;
        if (!visible(l).trim() && !(vacia(sel) && accion === 'mas')) return l;
        let n = nivel(l.cls), cls = l.cls.filter(c => !/^sg-/.test(c));
        if (accion === 'just') cls = cls.filter(c => c !== 'al-i').concat('al-j');
        if (accion === 'izq') cls = cls.filter(c => c !== 'al-j').concat('al-i');
        if (accion === 'mas') n = Math.min(3, n + 1);
        if (accion === 'menos') n = Math.max(0, n - 1);
        if (n) cls.push('sg-' + n);
        return limpia({ cls, runs: l.runs });
    });
}

/* Un salto <br> (Mayús+Intro, o los supuestos hechos a mano) se ve como otro párrafo, pero está dentro de la misma línea.
   Aquí se separa solo lo que toca la selección, para que la sangría no se ponga a todo. En una lista (cg) el salto es parte
   de su viñeta y no se separa. */
function separar(lineas, sel) {
    const { a, b } = ordenar(sel), ultima = b.l > a.l && b.o === 0 ? b.l - 1 : b.l, res = [], en = {};
    lineas.forEach((l, i) => {
        const cortes = [];
        if (i >= a.l && i <= ultima && !l.cls.includes('cg')) {
            const ini = i === a.l ? a.o : 0, fin = i === b.l ? b.o : largo(l); let o = 0, antes = -1, detras = -1;
            l.runs.forEach(r => { if (r.br) { if (o < ini) antes = o; else if (detras < 0 && o >= (vacia(sel) ? fin : Math.max(ini, fin - 1))) detras = o; } o += mide(r); });
            if (antes >= 0) cortes.push(antes); if (detras >= 0) cortes.push(detras);
        }
        let desde = 0;
        cortes.concat(largo(l)).forEach(c => {
            [['a', a], ['b', b]].forEach(([k, p]) => { if (p.l === i && p.o >= desde && p.o <= c) en[k] = { l: res.length, o: p.o - desde }; });
            res.push(cortes.length ? limpia({ cls: l.cls, runs: cortar(cortar(l.runs, desde)[1], c - desde)[0] }) : l); desde = c + 1;
        });
    });
    return { lineas: res, sel: { a: en.a || a, b: en.b || b } };
}
/* La orden de la barra: solo los párrafos que se ven tocados. Si no cambia nada, el texto se queda como estaba */
export function ordenParrafo(lineas, sel, accion) {
    const x = separar(lineas, sel), nuevas = parrafos(x.lineas, x.sel, accion);
    return nuevas.every((l, i) => iguales(l.cls, x.lineas[i].cls)) ? { lineas, sel } : { lineas: nuevas, sel: x.sel };
}

/* ───────── escribir, borrar, Intro ───────── */
export function borrar(lineas, sel) {
    const { a, b } = ordenar(sel);
    const junta = limpia({ cls: a.o === 0 && a.l !== b.l ? lineas[b.l].cls : lineas[a.l].cls, runs: cortar(lineas[a.l].runs, a.o)[0].concat(cortar(lineas[b.l].runs, b.o)[1]) });
    if ((largoVi(lineas[a.l]) || largoVi(lineas[b.l])) && !largoVi(junta)) junta.cls = junta.cls.filter(c => c !== 'cg');       // sin su viñeta deja de ser una lista
    return { lineas: lineas.slice(0, a.l).concat(junta, lineas.slice(b.l + 1)), en: { l: a.l, o: a.o } };
}
/* Mete unas líneas en el cursor. La primera sigue en la línea del cursor y la última recoge lo que había detrás. */
export function insertar(lineas, p, nuevas) {
    const l = lineas[p.l], [antes, despues] = cortar(l.runs, p.o);
    if (nuevas.length === 1) return { lineas: cambiar(lineas, p.l, [limpia({ cls: unir(l.cls, l.runs.length ? [] : nuevas[0].cls), runs: antes.concat(nuevas[0].runs, despues) })]), en: { l: p.l, o: p.o + largo(nuevas[0]) } };
    const u = nuevas[nuevas.length - 1];
    const primera = limpia({ cls: antes.length ? l.cls : nuevas[0].cls, runs: antes.concat(nuevas[0].runs) });
    const ultima = limpia({ cls: u.cls.length || !despues.length ? u.cls : l.cls.filter(c => c !== 'cg'), runs: u.runs.concat(despues) });
    return { lineas: cambiar(lineas, p.l, [primera].concat(nuevas.slice(1, -1).map(limpia), ultima)), en: { l: p.l + nuevas.length - 1, o: largo(u) } };
}
const cambiar = (lineas, i, por) => lineas.slice(0, i).concat(por, lineas.slice(i + 1));
/* Texto pelado (pegado desde otro programa) con el formato que hay en el cursor */
export function desdePlano(t, w) {
    return String(t).replace(/\r\n?/g, '\n').split('\n').map(x => limpia({ cls: [], runs: [{ t: x, w: (w || []).filter(ap => !esVi(ap)) }] }));
}
export function envoltura(lineas, p) {
    const [antes, despues] = cortar(lineas[p.l].runs, p.o), r = antes[antes.length - 1] || despues[0];
    return r ? r.w.filter(ap => !esVi(ap)) : [];
}

/* Igual que siguiente_vineta en texto_formato.py: «3.» → «4.», «b)» → «c)», «•» → «•» */
export function siguienteVineta(v) {
    if (v.endsWith('\t')) return siguienteVineta(v.replace(/\t+$/, '')) + '\t';
    let m = /^(\(?)(\d+)(.*)$/.exec(v); if (m) return m[1] + (+m[2] + 1) + m[3];
    m = /^(\(?)([a-yA-Y])(\W*)$/.exec(v); return m ? m[1] + String.fromCharCode(m[2].charCodeAt(0) + 1) + m[3] : v;
}
/* Intro: la línea nueva sigue con la misma sangría y, en una lista, con la viñeta siguiente.
   En una línea así pero vacía, Intro la deja normal (fin de la lista). */
export function intro(lineas, p) {
    const l = lineas[p.l], vi = largoVi(l), o = Math.max(p.o, vi);
    if (l.cls.length && !visible(l).slice(vi).trim()) return { lineas: cambiar(lineas, p.l, [nuevaLinea()]), en: { l: p.l, o: 0 } };
    const [antes, despues] = cortar(l.runs, o), nueva = { cls: l.cls, runs: despues.slice() };
    let desde = 0;
    if (vi) { const v = siguienteVineta(l.runs[0].t); nueva.runs.unshift({ t: v, w: l.runs[0].w.slice() }); desde = v.length; }
    return { lineas: cambiar(lineas, p.l, [limpia({ cls: l.cls, runs: antes }), limpia(nueva)]), en: { l: p.l + 1, o: desde } };
}
/* Retroceso al principio de una línea con viñeta o sangría: primero se quita eso. null = que borre el navegador. */
export function retroceso(lineas, p) {
    const l = lineas[p.l], vi = largoVi(l);
    if (vi && p.o <= vi) return { lineas: cambiar(lineas, p.l, [limpia({ cls: l.cls.filter(c => c !== 'cg'), runs: l.runs.slice(1) })]), en: { l: p.l, o: 0 } };
    if (p.o === 0 && nivel(l.cls)) return { lineas: parrafos(lineas, { a: p, b: p }, 'menos').map((x, i) => i === p.l && !visible(l).trim() ? limpia({ cls: menosUno(l.cls), runs: l.runs }) : x), en: p };
    return null;
}
const menosUno = cls => { const n = nivel(cls) - 1; return cls.filter(c => !/^sg-/.test(c)).concat(n > 0 ? 'sg-' + n : []); };
