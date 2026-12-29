/* TEXTO CON FORMATO · la caja donde se escribe y su barra
   ─────────────────────────────────────────────────────────
   Se ve como en la página (la negrita, en negrita). El navegador solo se ocupa de teclear y
   borrar letras dentro de una línea; todo lo demás pasa por texto-modelo.js, así nunca entran
   marcas inventadas por el navegador. El tabulador no se toca: pasa al campo siguiente, como en
   cualquier página; la sangría se pone con los botones ⇥ y ⇤. */
import * as dictado from './dictado.js';
import * as M from './texto-modelo.js';
import { h, boton, menu, ventana, prefs, estado } from './ui.js';

const LINEA = new Set(['DIV', 'P', 'LI']), SENCILLAS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'DEL', 'STRIKE', 'MARK']);
const cajas = new Set();
let activa = null, verMarcas = prefs.leer('marcas', false);
const barras = new Set();
let sinPasos = () => {}; export const siNoHayPasos = fn => { sinPasos = fn; };      // Ctrl+Z en una caja donde no queda nada que deshacer
const esPregunta = t => (t.match(/^\s*[a-g]\s*[).\-]\s*\S/gim) || []).length > 1;     // «a) …» y «b) …» en líneas aparte

/* ───────── modelo → página ───────── */
function elemento(ap) {
    const n = /^<([a-z0-9]+)/i.exec(ap)[1].toLowerCase(), c = /^<[a-z0-9]+ class="([^"]*)">$/i.exec(ap), el = document.createElement(n);
    if (c) el.className = c[1]; el.dataset.t = ap; return el;
}
function pintarLinea(l) {
    const div = h('div.ln'); l.cls.forEach(c => div.classList.add(c));
    const pila = [];
    l.runs.forEach(r => {
        let k = 0; while (k < pila.length && k < r.w.length && pila[k].dataset.t === r.w[k]) k++;
        pila.length = k;
        r.w.slice(k).forEach(ap => { const el = elemento(ap); (pila[pila.length - 1] || div).append(el); pila.push(el); });
        (pila[pila.length - 1] || div).append(r.br ? h('br', { 'data-b': '1' }) : document.createTextNode(r.t));
    });
    const u = l.runs[l.runs.length - 1];
    if (!u || u.br) div.append(document.createElement('br'));       // sin esto la última línea vacía no se ve
    return div;
}
/* El texto tal como se ve, para leerlo y no para escribir */
export const dibujado = t => M.leer(t || '').lineas.map(pintarLinea);
/* ───────── página → modelo ─────────
   «puntos» son sitios de la página ({nodo, desp}); a cada uno se le apunta su posición. */
function leerPagina(raiz, puntos) {
    const lineas = []; let l = null, o = 0;
    const abrir = cls => { l = { cls: cls || [], runs: [] }; o = 0; lineas.push(l); };
    const aqui = p => { p.en = l ? { l: lineas.length - 1, o } : { l: lineas.length, o: 0 }; };
    const cerrar = () => {
        if (!l) return; const u = l.runs[l.runs.length - 1];
        if (u && u.br && u.relleno) l.runs.pop();                   // el salto que ponen los navegadores para que la línea se vea
        l = null;
    };
    const visitar = (n, w) => {
        if (n.nodeType === 3) {
            if (!l) { if (!n.data) return; abrir(); }
            puntos.forEach(p => { if (p.nodo === n) p.en = { l: lineas.length - 1, o: o + p.desp }; });
            const t = n.data.replace(/\n/g, ' '); if (t) { l.runs.push({ t, w }); o += t.length; } return;
        }
        if (n.nodeType !== 1) return;
        if (n.tagName === 'BR') { if (!l) abrir(); puntos.forEach(p => { if (p.nodo === n) aqui(p); }); l.runs.push({ br: true, w, relleno: !n.dataset.b }); o++; return; }
        const esLinea = LINEA.has(n.tagName) && n !== raiz;
        if (esLinea) { cerrar(); abrir(M.ORDEN_PARRAFO.filter(c => n.classList.contains(c))); }
        const ap = n.dataset.t || (SENCILLAS.has(n.tagName) ? '<' + n.tagName.toLowerCase() + '>' : null), w2 = ap && !esLinea && n !== raiz ? w.concat(ap) : w;
        const hijos = [...n.childNodes];
        hijos.forEach((c, i) => { puntos.forEach(p => { if (p.nodo === n && p.desp === i && !p.en) aqui(p); }); visitar(c, w2); });
        puntos.forEach(p => { if (p.nodo === n && p.desp >= hijos.length && !p.en) { if (n === raiz && lineas.length) p.en = { l: lineas.length - 1, o: Infinity }; else aqui(p); } });
        if (esLinea) cerrar();
    };
    visitar(raiz, []); cerrar();
    if (!lineas.length) lineas.push({ cls: [], runs: [] });
    // Lo que se haya escrito dentro de la viñeta, detrás de su tabulador, es texto de la línea
    const res = lineas.map(x => ({ cls: x.cls, runs: x.runs.flatMap(r => {
        const i = r.br ? -1 : r.t.indexOf('\t');
        return r.w.includes('<span class="vi">') && i >= 0 && i < r.t.length - 1 ? [{ t: r.t.slice(0, i + 1), w: r.w }, { t: r.t.slice(i + 1), w: r.w.filter(a => a !== '<span class="vi">') }] : [r];
    }).map(r => r.br ? { br: true, w: r.w } : r) })).map(M.limpia);
    puntos.forEach(p => { const e = p.en || { l: 0, o: 0 }; e.l = Math.min(e.l, res.length - 1); e.o = Math.min(e.o, M.largo(res[e.l])); p.en = e; });
    return res;
}
/* Sitio de la página que corresponde a una posición */
function sitio(raiz, p) {
    const div = raiz.children[p.l]; if (!div) return [raiz, raiz.childNodes.length];
    let falta = p.o, antes = null; const it = document.createTreeWalker(div, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n;
    const enVi = x => x.parentElement.closest('.vi');
    while ((n = it.nextNode())) {
        if (n.nodeType === 1) {
            if (n.tagName !== 'BR') continue;
            if (falta === 0) return antes || [n.parentNode, [...n.parentNode.childNodes].indexOf(n)];
            if (n.dataset.b) { falta--; antes = null; } continue;
        }
        if (falta < n.data.length || (falta === n.data.length && !enVi(n))) return [n, falta];
        falta -= n.data.length; antes = falta === 0 && !enVi(n) ? [n, n.data.length] : null;
    }
    return antes || [div, div.childNodes.length];
}

/* ───────── la caja ───────── */
export class Caja {
    /* alCambiar(texto) en cada cambio; limpiar(texto) → texto, al salir de la caja.
       campo: nombre con el que se vuelve a encontrar al redibujar. imagen(archivos): se ha pegado o soltado una imagen.
       entera(texto): se ha pegado una pregunta con sus respuestas en la caja vacía */
    constructor({ valor, alCambiar, limpiar, etiqueta, clase, vacio, campo, imagen, entera }) {
        this.imagen = imagen; this.entera = entera;
        this.alCambiar = alCambiar || (() => {}); this.limpiar = limpiar; this.valor = valor || ''; this.pasos = []; this.rehechos = []; this.tocada = false; this.proximo = null;
        this.zona = h('div.escribir', { contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': etiqueta || 'Texto', spellcheck: 'true', lang: 'es', 'data-vacio': vacio || '' });
        this.crudo = h('textarea.crudo', { 'aria-label': (etiqueta || 'Texto') + ' (con las marcas a la vista)', spellcheck: 'false', rows: 2 });
        this.nota = h('p.nota-crudo', 'Este texto lleva marcas que no se pueden enseñar con formato. Se edita con las marcas a la vista para no perder nada.');
        this.nodo = h('div.caja', { clase: clase || '', 'data-campo': campo || null }, this.zona, this.crudo, this.nota); this.nodo.caja = this;
        this.escuchar(); cajas.add(this); this.poner(this.valor);
    }
    poner(valor, sel) {
        this.valor = valor === undefined || valor === null ? '' : String(valor);
        const { lineas, raro } = M.leer(this.valor); this.raro = raro;
        this.enCrudo = raro || verMarcas; this.nodo.classList.toggle('en-crudo', this.enCrudo); this.nodo.classList.toggle('raro', raro);
        if (this.enCrudo) { if (this.crudo.value !== this.valor) this.crudo.value = this.valor; this.crecer(); if (sel && sel.crudo) this.crudo.setSelectionRange(sel.crudo[0], sel.crudo[1]); } else this.pintar(lineas, sel);
    }
    pintar(lineas, sel) {
        this.zona.replaceChildren(...lineas.map(pintarLinea)); this.zona.classList.toggle('vacia', !M.textoPlano(lineas).trim() && lineas.length === 1);
        if (sel && document.activeElement === this.zona) this.seleccionar(sel);
    }
    seleccionar(sel) {
        const a = sitio(this.zona, sel.a), b = M.vacia(sel) ? a : sitio(this.zona, sel.b);
        getSelection().setBaseAndExtent(a[0], a[1], b[0], b[1]);
        const n = b[0].nodeType === 3 ? b[0].parentElement : b[0], r = n.getBoundingClientRect();
        if (r.bottom > innerHeight - 20 || r.top < 60) n.scrollIntoView({ block: 'nearest' });
    }
    /* Líneas y selección tal como están ahora en la página */
    leer() {
        const s = getSelection(), dentro = s.rangeCount && this.zona.contains(s.anchorNode) && this.zona.contains(s.focusNode);
        const puntos = dentro ? [{ nodo: s.anchorNode, desp: s.anchorOffset }, { nodo: s.focusNode, desp: s.focusOffset }] : [], lineas = leerPagina(this.zona, puntos);
        const fin = { l: lineas.length - 1, o: M.largo(lineas[lineas.length - 1]) };
        return { lineas, sel: dentro ? M.ordenar({ a: puntos[0].en, b: puntos[1].en }) : { a: fin, b: fin } };
    }
    enfocar(quieta) { (this.enCrudo ? this.crudo : this.zona).focus({ preventScroll: !!quieta }); if (!this.enCrudo) { const { lineas } = this.leer(), u = lineas.length - 1, p = { l: u, o: M.largo(lineas[u]) }; this.seleccionar({ a: p, b: p }); } }
    /* Con el texto seleccionado: lo que se escriba sustituye al de ejemplo */
    enfocarTodo() { this.enfocar(); if (this.enCrudo) this.crudo.select(); else { const { lineas } = this.leer(), u = lineas.length - 1; this.seleccionar({ a: { l: 0, o: 0 }, b: { l: u, o: M.largo(lineas[u]) } }); } }
    crecer() { const t = this.crudo; t.style.height = 'auto'; if (t.scrollHeight) t.style.height = t.scrollHeight + 2 + 'px'; }

    /* ── deshacer dentro de la caja ── */
    foto() { return this.enCrudo ? { v: this.crudo.value, sel: { crudo: [this.crudo.selectionStart, this.crudo.selectionEnd] } } : (x => ({ v: M.escribir(x.lineas), sel: x.sel }))(this.leer()); }
    paso(tipo, nuevo) {
        const u = this.pasos[this.pasos.length - 1], t = Date.now();
        if (tipo === 'teclear' && !nuevo && u && u.tipo === 'teclear' && t - u.t < 900) { u.t = t; return; }
        this.pasos.push(Object.assign(this.foto(), { tipo, t })); if (this.pasos.length > 200) this.pasos.shift(); this.rehechos = [];
    }
    deshacer(rehacer) {
        const de = rehacer ? this.rehechos : this.pasos, a = rehacer ? this.pasos : this.rehechos, x = de.pop(); if (!x) { sinPasos(!!rehacer); return false; }
        a.push(Object.assign(this.foto(), { tipo: 'orden', t: 0 })); this.poner(x.v, x.sel); this.avisar(this.valor); return true;
    }
    avisar(v) { this.valor = v; this.tocada = true; this.alCambiar(v); }
    trasTeclear() {
        const { lineas } = this.leer(); this.zona.classList.toggle('vacia', !M.textoPlano(lineas).trim() && lineas.length === 1);
        if (!this.zona.firstElementChild || [...this.zona.childNodes].some(n => n.nodeType !== 1 || n.tagName !== 'DIV')) { const { sel } = this.leer(); this.pintar(lineas, sel); }
        this.avisar(M.escribir(lineas));
    }
    /* Aplica una función del modelo: fn(lineas, sel) → {lineas, sel} o {lineas, en} */
    orden(fn, tipo) {
        const { lineas, sel } = this.leer(), r = fn(lineas, sel); if (!r) return;
        this.paso(tipo || 'orden', true); const nueva = r.sel || (r.en ? { a: r.en, b: r.en } : sel);
        this.zona.focus(); this.pintar(r.lineas, nueva); this.avisar(M.escribir(r.lineas)); refrescarBarras();
    }

    formato(ap) {
        if (this.enCrudo) return this.envolverCrudo(ap);
        const { lineas, sel } = this.leer();
        if (M.vacia(sel)) {                                          // sin nada seleccionado: se aplicará a lo que se escriba ahora
            const w = this.proximo || M.envoltura(lineas, sel.a), g = M.grupo(ap), habia = w.some(x => M.grupo(x) === g && (x === ap || 'bius'.includes(g)));
            this.proximo = w.filter(x => M.grupo(x) !== g).concat(habia ? [] : ap); this.enProximo = sel.a.l + ':' + sel.a.o; this.zona.focus(); refrescarBarras(); return;
        }
        this.orden((l, s) => ({ lineas: M.formatear(l, s, ap), sel: s }));
    }
    parrafo(accion) {
        if (!this.enCrudo) return this.orden((l, s) => M.ordenParrafo(l, s, accion));
        const t = this.crudo, v = t.value, a = v.lastIndexOf('\n', t.selectionStart - 1) + 1; let b = v.indexOf('\n', Math.max(a, t.selectionEnd - 1)); if (b < 0) b = v.length;
        const x = M.leer(v.slice(a, b)); if (x.raro) return estado('Esta línea lleva marcas que hay que tocar a mano.');
        const en = p => { const y = M.leer(v.slice(a, Math.max(a, p)).replace(/<[^<>\n]*$/, '')).lineas, u = y.length - 1; return { l: u, o: M.largo(y[u]) }; };      // el cursor, contado sin las marcas
        const nuevo = M.escribir(M.ordenParrafo(x.lineas, { a: en(t.selectionStart), b: en(t.selectionEnd) }, accion).lineas);
        this.paso('orden'); t.setRangeText(nuevo, a, b, 'select'); this.crecer(); this.avisar(t.value);
    }
    quitarFormato() {
        if (!this.enCrudo) return this.orden((l, s) => ({ lineas: M.sinFormato(l, s), sel: s }));
        const t = this.crudo, [a, b] = t.selectionStart === t.selectionEnd ? [0, t.value.length] : [t.selectionStart, t.selectionEnd];
        this.paso('orden'); t.setRangeText(t.value.slice(a, b).replace(/<\/?(b|strong|i|em|u|s|del|strike|mark|span)\b[^<>]*>/gi, ''), a, b, 'select'); this.crecer(); this.avisar(t.value);
    }
    envolverCrudo(ap) {
        const t = this.crudo, a = t.selectionStart, b = t.selectionEnd, ci = '</' + /^<([a-z0-9]+)/i.exec(ap)[1] + '>';
        this.paso('orden'); t.setRangeText(ap + t.value.slice(a, b) + ci, a, b, 'end'); t.setSelectionRange(a + ap.length, b + ap.length); t.focus(); this.crecer(); this.avisar(t.value);
    }

    /* ── teclado, pegar y copiar ── */
    escuchar() {
        const z = this.zona;
        z.addEventListener('beforeinput', e => this.antes(e));
        z.addEventListener('input', () => this.trasTeclear());
        z.addEventListener('compositionstart', () => this.paso('teclear'));
        z.addEventListener('keydown', e => this.tecla(e)); this.crudo.addEventListener('keydown', e => this.tecla(e));
        z.addEventListener('paste', e => { e.preventDefault(); this.pegar(e.clipboardData); });
        z.addEventListener('drop', e => { if (e.dataTransfer.files.length) { e.preventDefault(); if (this.imagen) { e.stopPropagation(); this.imagen([...e.dataTransfer.files]); } } });
        z.addEventListener('copy', e => this.copiar(e)); z.addEventListener('cut', e => { this.copiar(e); this.orden((l, s) => M.vacia(s) ? null : M.borrar(l, s)); });
        this.crudo.addEventListener('beforeinput', () => this.paso('teclear'));
        this.crudo.addEventListener('input', () => { this.crecer(); this.avisar(this.crudo.value); });
        [z, this.crudo].forEach(x => {
            x.addEventListener('focus', () => { activa = this; this.nodo.classList.add('activa'); refrescarBarras(); });
            x.addEventListener('blur', () => { this.proximo = null; this.nodo.classList.remove('activa'); this.salir(); });
        });
    }
    /* Limpia lo escrito. «forzar»: también si el cursor sigue dentro (al guardar con Ctrl+S) */
    salir(forzar) {
        if (!this.tocada || !this.limpiar) return this.pendiente; this.tocada = false;
        const v = this.valor;
        this.pendiente = Promise.resolve(this.limpiar(v)).then(limpio => {
            if (typeof limpio !== 'string' || limpio === v) return;
            const dentro = document.activeElement === this.zona || document.activeElement === this.crudo;
            if (this.valor !== v || (dentro && !forzar)) { this.tocada = true; return; }     // ha seguido escribiendo: se limpiará al salir
            this.poner(limpio, dentro ? this.foto().sel : null); this.alCambiar(limpio);
        }, () => { /* si falla, se queda lo escrito tal cual */ });
        return this.pendiente;
    }
    antes(e) {
        const t = e.inputType, propia = (fn, tipo) => { e.preventDefault(); this.orden(fn, tipo); };
        if (t === 'insertParagraph') return propia((l, s) => { const x = M.vacia(s) ? { lineas: l, en: s.a } : M.borrar(l, s); return M.intro(x.lineas, x.en); });
        if (t === 'insertLineBreak') return propia((l, s) => { const x = M.vacia(s) ? { lineas: l, en: s.a } : M.borrar(l, s); return M.insertar(x.lineas, x.en, [{ cls: [], runs: [{ br: true, w: M.envoltura(x.lineas, x.en) }] }]); });
        if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); this.deshacer(t === 'historyRedo'); return; }
        if (t.startsWith('format')) { e.preventDefault(); const ap = { formatBold: '<b>', formatItalic: '<i>', formatUnderline: '<u>', formatStrikeThrough: '<s>' }[t]; if (ap) this.formato(ap); return; }
        if (t === 'insertFromPaste' || t === 'insertFromDrop' || t === 'insertFromYank') { e.preventDefault(); if (e.dataTransfer) { const r = e.getTargetRanges()[0]; if (r && t === 'insertFromDrop') getSelection().setBaseAndExtent(r.startContainer, r.startOffset, r.startContainer, r.startOffset); this.pegar(e.dataTransfer); } return; }
        if (e.isComposing || !e.cancelable) return;
        const { lineas, sel } = this.leer();
        if (t === 'insertText' || t === 'insertReplacementText') {
            const texto = e.data !== null && e.data !== undefined ? e.data : e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (t === 'insertReplacementText') { const r = e.getTargetRanges()[0]; if (!r) return; const p = [{ nodo: r.startContainer, desp: r.startOffset }, { nodo: r.endContainer, desp: r.endOffset }]; leerPagina(this.zona, p); return propia(l => { const w = M.envoltura(l, p[1].en), x = M.borrar(l, { a: p[0].en, b: p[1].en }); return M.insertar(x.lineas, x.en, [{ cls: [], runs: [{ t: texto, w }] }]); }); }
            const enVineta = lineas[sel.a.l].runs[0] && !lineas[sel.a.l].runs[0].br && lineas[sel.a.l].runs[0].w.includes('<span class="vi">') && sel.a.o <= lineas[sel.a.l].runs[0].t.length;
            if (!this.proximo && !enVineta && M.vacia(sel)) { this.paso('teclear'); return; }
            const w = this.proximo; this.proximo = this.enProximo = null;
            return propia((l, s) => {
                const antes = w || (M.vacia(s) ? M.envoltura(l, s.a) : M.envoltura(l, { l: s.a.l, o: s.a.o + 1 })), x = M.vacia(s) ? { lineas: l, en: s.a } : M.borrar(l, s);
                const vi = x.lineas[x.en.l].runs[0], tope = vi && !vi.br && vi.w.includes('<span class="vi">') ? vi.t.length : 0;
                return M.insertar(x.lineas, { l: x.en.l, o: Math.max(tope, x.en.o) }, [{ cls: [], runs: [{ t: texto, w: antes }] }]);
            }, 'teclear');
        }
        if (t.startsWith('delete')) {
            if (!M.vacia(sel)) return propia((l, s) => M.borrar(l, s));
            const p = sel.a, atras = /Backward|SoftLineBackward|HardLineBackward/.test(t);
            if (atras) { const r = M.retroceso(lineas, p); if (r) return propia(() => r); }
            if (atras && p.o === 0) return propia(l => p.l ? M.borrar(l, { a: { l: p.l - 1, o: M.largo(l[p.l - 1]) }, b: p }) : null);
            if (!atras && p.o === M.largo(lineas[p.l])) return propia(l => p.l < l.length - 1 ? M.borrar(l, { a: p, b: { l: p.l + 1, o: 0 } }) : null);
            this.paso('teclear');
        }
    }
    tecla(e) {
        const c = (e.ctrlKey || e.metaKey) && !e.altKey, k = e.key.toLowerCase(), hacer = fn => { e.preventDefault(); e.stopPropagation(); fn(); };
        if (!c) return;
        if (k === 'z') return hacer(() => this.deshacer(e.shiftKey)); if (k === 'y') return hacer(() => this.deshacer(true));
        if (e.shiftKey) {
            if (k === 'x') return hacer(() => this.formato('<s>')); if (k === 'h') return hacer(() => this.formato('<mark>'));
            if (k === 'm') return hacer(() => ponerMarcas(!verMarcas)); if (k === 'e') return hacer(() => ampliar(this));
            return;
        }
        if (k === 'b') return hacer(() => this.formato('<b>')); if (k === 'i') return hacer(() => this.formato('<i>')); if (k === 'u') return hacer(() => this.formato('<u>'));
        if (k === 'j') return hacer(() => this.parrafo('just')); if (k === 'l') return hacer(() => this.parrafo('izq'));
    }
    copiar(e) {
        const { lineas, sel } = this.leer(); if (M.vacia(sel)) return; e.preventDefault();
        const hasta = M.borrar(lineas, { a: sel.b, b: { l: lineas.length - 1, o: M.largo(lineas[lineas.length - 1]) } }).lineas, trozo = M.borrar(hasta, { a: { l: 0, o: 0 }, b: sel.a }).lineas;
        e.clipboardData.setData('text/plain', M.textoPlano(trozo).replace(/\u00a0/g, ' ')); e.clipboardData.setData('text/x-supuesto', M.escribir(trozo));
    }
    /* Escribe algo que no viene del teclado (dictar): poner(lo que hay delante del cursor en su línea) → texto */
    escribir(poner) {
        if (this.enCrudo) { const t = this.crudo, a = t.selectionStart, b = t.selectionEnd; this.paso('orden'); t.setRangeText(poner(t.value.slice(t.value.lastIndexOf('\n', a - 1) + 1, a)), a, b, 'end'); this.crecer(); return this.avisar(t.value); }
        this.orden((l, s) => {
            const w = M.vacia(s) ? this.proximo || M.envoltura(l, s.a) : M.envoltura(l, { l: s.a.l, o: s.a.o + 1 }), x = M.vacia(s) ? { lineas: l, en: s.a } : M.borrar(l, s);
            return M.insertar(x.lineas, x.en, M.desdePlano(poner(M.textoPlano([x.lineas[x.en.l]]).slice(0, x.en.o)), w));
        }); this.proximo = null;
    }
    pegar(datos) {
        const propio = datos.getData('text/x-supuesto'), plano = datos.getData('text/plain'), fotos = [...(datos.files || [])].filter(f => /^image\//.test(f.type));
        if (fotos.length && !propio && !plano.trim()) { if (this.imagen) this.imagen(fotos); else estado('Aquí no se pueden poner imágenes.'); return; }
        if (!propio && !plano) return;
        if (this.entera && (!this.valor.trim() || String(getSelection()).trim() === this.zona.innerText.trim()) && esPregunta(plano)) { this.entera(plano.replace(/\r\n?/g, '\n')); return; }
        this.orden((l, s) => {
            const w = M.vacia(s) ? this.proximo || M.envoltura(l, s.a) : M.envoltura(l, { l: s.a.l, o: s.a.o + 1 }), x = M.vacia(s) ? { lineas: l, en: s.a } : M.borrar(l, s), le = propio && M.leer(propio);
            return M.insertar(x.lineas, x.en, le && !le.raro ? le.lineas : M.desdePlano(plano.replace(/\n+$/, ''), w));
        }); this.proximo = null;
    }
}

/* ───────── opciones de la barra ───────── */
let listas = { resaltados: [], tamanos: [], fuentes: [] };
export function configurar(def) { listas = def; }
export function ponerMarcas(ver) {
    verMarcas = ver; prefs.poner('marcas', ver);
    cajas.forEach(c => { if (!c.nodo.isConnected) { cajas.delete(c); return; } const foco = c === activa && c.nodo.contains(document.activeElement); c.poner(c.valor); c.pasos = []; c.rehechos = []; if (foco) c.enfocar(); });
    refrescarBarras(); estado(ver ? 'Marcas de formato a la vista.' : 'Marcas de formato ocultas.');
}
export const marcasVisibles = () => verMarcas;
export const cajaActiva = () => activa && activa.nodo.isConnected ? activa : null;
/* Espera a que las cajas terminen de limpiar lo escrito (antes de guardar, ver o comprobar) */
export async function terminar() {
    const a = document.activeElement; if (a && a.closest && a.closest('.caja')) a.closest('.caja').caja.salir(true);
    await Promise.all([...cajas].map(c => c.pendiente));
    cajas.forEach(c => { if (!c.nodo.isConnected) cajas.delete(c); });
}

export function ampliar(caja) {
    const c = new Caja({ valor: caja.valor, etiqueta: 'Texto ampliado' }), v = ventana({
        titulo: 'Escribir a lo grande', ancho: 'grande', clase: 'ampliada', cuerpo: [barra(), c.nodo],
        botones: [{ texto: 'Descartar', valor: 'no' }, { texto: 'Aplicar', valor: 'si', clase: 'principal' }]
    });
    c.enfocar(); c.nodo.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); v.cerrar('si'); } });
    v.cerrada.then(r => { if (r !== 'no' && c.valor !== caja.valor && caja.nodo.isConnected) { caja.paso('orden'); caja.poner(c.valor); caja.avisar(caja.valor); caja.salir(); } cajas.delete(c); caja.enfocar(); });
}

/* La barra actúa sobre la última caja donde se ha puesto el cursor */
export function barra(suelta) {
    const sobre = fn => () => { const c = cajaActiva(); if (!c) return estado('Pon antes el cursor en un texto.'); fn(c); };
    const b = (texto, titulo, fn, g, clase) => boton(texto, sobre(fn), { title: titulo, 'aria-label': titulo.split('  ·  ')[0], 'data-g': g || null, clase: clase || '', 'aria-pressed': g ? 'false' : null });
    const lista = (texto, titulo, g, filas) => { const x = boton([texto, h('span.flecha', '▾')], () => { if (!cajaActiva()) return estado('Pon antes el cursor en un texto.'); menu(x, filas(), { sinFoco: true, clase: 'menu-formato' }); }, { title: titulo, 'aria-label': titulo, 'aria-haspopup': 'menu', 'data-g': g || null }); return x; };
    const al = fn => () => { const c = cajaActiva(); if (c) fn(c); };
    const el = h('div.barra', { role: 'toolbar', 'aria-label': 'Formato del texto' },
        b('N', 'Negrita  ·  Ctrl+B', c => c.formato('<b>'), 'b', 'f-n'), b('K', 'Cursiva  ·  Ctrl+I', c => c.formato('<i>'), 'i', 'f-k'), b('S', 'Subrayado  ·  Ctrl+U', c => c.formato('<u>'), 'u', 'f-s'),
        lista('Color', 'Resaltar con color', 'mark', () => listas.resaltados.map(([cl, nombre]) => ({ texto: nombre, clase: 'muestra-' + (cl || 'mk-amarillo'), al: () => cajaActiva().formato(cl ? '<mark class="' + cl + '">' : '<mark>') }))),
        lista('Tamaño', 'Tamaño de la letra', 'fs', () => listas.tamanos.map(([cl, nombre]) => ({ texto: nombre, clase: cl, al: () => cajaActiva().formato('<span class="' + cl + '">') }))),
        lista('Más', 'Más formato', null, () => [
            { texto: 'Tachado', tecla: 'Ctrl+Mayús+X', al: al(c => c.formato('<s>')) }, '-'].concat(
            listas.fuentes.map(([cl, nombre]) => ({ texto: nombre, clase: cl, al: al(c => c.formato('<span class="' + cl + '">')) })), '-',
            { texto: 'Más sangría  ⇥', al: al(c => c.parrafo('mas')) }, { texto: 'Menos sangría  ⇤', al: al(c => c.parrafo('menos')) },
            { texto: 'Párrafo a la izquierda', tecla: 'Ctrl+L', al: al(c => c.parrafo('izq')) }, { texto: 'Párrafo justificado', tecla: 'Ctrl+J', al: al(c => c.parrafo('just')) }, '-',
            { texto: 'Quitar el formato', al: al(c => c.quitarFormato()) }, { texto: 'Ver las marcas de formato', tecla: 'Ctrl+Mayús+M', marcada: verMarcas, al: () => ponerMarcas(!verMarcas) },
            el.closest('.ampliada') ? [] : { texto: 'Escribir a lo grande', tecla: 'Ctrl+Mayús+E', al: al(c => ampliar(c)) })));
    if (dictado.sePuede && !suelta) {
        const mic = boton('🎤', () => dictado.dictar(cajaActiva), { title: 'Dictar en vez de escribir', 'aria-label': 'Dictar', clase: 'b-dictar' }); el.append(mic);
        dictado.alCambiar(si => { mic.classList.toggle('oyendo', si); mic.setAttribute('aria-pressed', String(si)); return !si || mic.isConnected; });
    }
    el.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });      // no se pierde el cursor al pulsar
    barras.add(el); return el;
}
/* Al seleccionar con el ratón, la barra sale además junto a lo seleccionado. En las pantallas táctiles no: ahí ya sale el menú del móvil */
let burbujita = null, pulsado = false; const CON_RATON = matchMedia('(hover: hover) and (min-width: 860px)');
export function burbuja() {
    if (burbujita) burbujita.remove(); burbujita = barra(true); burbujita.classList.add('burbuja'); burbujita.hidden = true; document.body.append(burbujita);
}
function moverBurbuja() {
    if (!burbujita) return; const c = cajaActiva(), s = getSelection();
    if (pulsado || !CON_RATON.matches || !c || c.enCrudo || c.zona !== document.activeElement || c.nodo.closest('dialog') || !s.rangeCount || s.isCollapsed) { if (!pulsado) burbujita.hidden = true; return; }
    const r = s.getRangeAt(0).getBoundingClientRect(); if (!r.width && !r.height) return; const fuera = c.nodo.closest('#cuerpo'), alto = fuera ? fuera.getBoundingClientRect() : { top: 0, bottom: innerHeight }; burbujita.hidden = r.bottom < alto.top || r.top > alto.bottom; if (burbujita.hidden) return;
    const a = burbujita.offsetHeight, sube = r.top - a - 8, techo = alto.top + 56;      // debajo de la cabecera de la ficha
    burbujita.style.left = Math.max(8, Math.min(r.left, innerWidth - burbujita.offsetWidth - 8)) + 'px'; burbujita.style.top = (sube >= techo ? sube : Math.min(r.bottom + 8, innerHeight - a - 8)) + 'px';
}
document.addEventListener('pointerdown', e => { if (burbujita && !burbujita.contains(e.target)) { pulsado = !!e.target.closest('.escribir'); if (!e.target.closest('.menu')) burbujita.hidden = true; } });
document.addEventListener('pointerup', () => { pulsado = false; setTimeout(moverBurbuja); });
document.addEventListener('scroll', () => moverBurbuja(), true); document.addEventListener('focusout', () => setTimeout(moverBurbuja));
function refrescarBarras() {
    const c = cajaActiva(); let f = {};
    if (c && !c.enCrudo) { if (c.proximo) c.proximo.forEach(ap => { f[M.grupo(ap)] = ap; }); else { const { lineas, sel } = c.leer(); f = M.formatoEn(lineas, sel); } }
    barras.forEach(el => {
        if (!el.isConnected) { if (el.dataset.usada) barras.delete(el); return; } el.dataset.usada = '1';
        el.querySelectorAll('[data-g]').forEach(b => { const si = !!f[b.dataset.g]; b.classList.toggle('puesto', si); if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(si)); });
    });
}
document.addEventListener('selectionchange', () => { const c = cajaActiva(); if (c && c.zona === document.activeElement) { if (c.proximo) { const { sel } = c.leer(), k = sel.a.l + ':' + sel.a.o; if (c.enProximo && c.enProximo !== k) c.proximo = null; c.enProximo = c.proximo ? k : null; } else c.enProximo = null; refrescarBarras(); moverBurbuja(); } });
