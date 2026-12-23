/* «Practicar»: elegir qué se practica. El examen lo monta repaso.html (app-repaso.js) */
(function () {
    'use strict';
    var S = window.SupC1, P = S.practica;
    var $ = function (id) { return document.getElementById(id); };
    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function vaciar(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    var cuantas = function (n) { return n + (n === 1 ? ' pregunta' : ' preguntas'); };
    var boton = function (texto, href) { var a = el('a', 'btn-practicar', texto); a.href = href; return a; };

    /* ── Repaso de hoy ── */
    (function () {
        var b = S.banco(), n = S.paraHoy(b).length, total = Object.keys(b.falladas).length, c = el('div', 'repaso-hoy'), t = el('div');
        t.appendChild(el('strong', null, n ? 'Hoy te ' + (n === 1 ? 'toca 1 pregunta' : 'tocan ' + n + ' preguntas') : 'Hoy no te toca ninguna'));
        t.appendChild(el('span', null, total ? 'De ' + cuantas(total) + ' que has fallado y todavía repasas.' : 'Cuando falles una pregunta en un supuesto, te volverá a tocar aquí al día siguiente.'));
        c.appendChild(t); if (n) c.appendChild(boton('Repasar', 'repaso.html?hoy')); $('practicar-hoy').appendChild(c);
        $('atajo-hoy').textContent = n ? (n === 1 ? '1 pregunta pendiente' : n + ' preguntas pendientes') : 'Nada pendiente hoy';
    })();

    /* ── Por artículo ── */
    var norma = $('art-norma'), parte = '', normas = [], num = $('art-num'), lista = $('art-lista'), res = $('art-resultado'), indice = {}, elegido = '';
    var orden = function (a, b) { return parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b, 'es'); };
    function indexar(preguntas) {
        preguntas.forEach(function (p) {
            P.citas(p).forEach(function (c) { var n = indice[c.norma] = indice[c.norma] || {}; (n[c.n] = n[c.n] || []).push(p); });
        });
    }
    function pintarLista() {
        var arts = indice[norma.value] || {}, filtro = num.value.trim().toLowerCase();
        vaciar(lista);
        Object.keys(arts).filter(function (n) { return !filtro || n.indexOf(filtro) === 0; }).sort(orden).forEach(function (n) {
            var b = el('button', 'art-chip', 'Art. ' + n + ' '); b.type = 'button'; b.setAttribute('aria-pressed', String(n === elegido));
            b.appendChild(el('small', null, String(arts[n].length))); b.setAttribute('aria-label', 'Artículo ' + n + ', ' + cuantas(arts[n].length));
            b.addEventListener('click', function () { elegido = n; pintarLista(); pintarResultado(); }); lista.appendChild(b);
        });
        if (!lista.firstChild) lista.appendChild(el('p', 'grupo-desc', indice[norma.value] ? 'Ninguna pregunta cita ese artículo.' : 'Ninguna pregunta cita leyes de esta parte.'));
    }
    function pintarResultado() {
        vaciar(res); var l = (indice[norma.value] || {})[elegido]; if (!l) return;
        var c = el('div', 'repaso-hoy'), t = el('div');
        t.appendChild(el('strong', null, 'Art. ' + elegido + ' · ' + P.nombreNorma(norma.value))); t.appendChild(el('span', null, cuantas(l.length) + ' lo ' + (l.length === 1 ? 'cita' : 'citan') + '.'));
        c.appendChild(t); c.appendChild(boton('Practicar', 'repaso.html?norma=' + encodeURIComponent(norma.value) + '&art=' + encodeURIComponent(elegido))); res.appendChild(c);
        l.forEach(function (p) {
            var x = P.plano(p.q.q), i = el('div', 'item'), u = P.ultima(p), m = el('div', 'item-meta');
            i.appendChild(el('p', 'item-texto', x.length > 220 ? x.slice(0, 217) + '…' : x));
            m.appendChild(el('span', null, P.ficha(p.archivo).titulo + ' · pregunta ' + (p.i + 1)));
            if (u !== null) m.appendChild(el('span', 'chip ' + (u ? 'ok' : 'curso'), u ? 'la última vez, bien' : 'la última vez, mal'));
            i.appendChild(m); res.appendChild(i);
        });
    }
    // Las normas de la parte general llevan «general: true» en datos/normas-datos.js; las demás son de la específica
    var esGeneral = function (boe) { return (window.NORMAS || []).some(function (x) { return x.boe === boe && x.general; }); };
    function llenarNormas() {
        var antes = norma.value, l = normas.filter(function (b) { return !parte || esGeneral(b) === (parte === 'general'); });
        vaciar(norma);
        l.forEach(function (b) { var n = Object.keys(indice[b]).length, o = el('option', null, P.nombreNorma(b) + ' · ' + n + (n === 1 ? ' artículo' : ' artículos')); o.value = b; norma.appendChild(o); });
        if (!l.length) { norma.appendChild(el('option', null, '—')); }
        if (l.indexOf(antes) >= 0) norma.value = antes; else { elegido = ''; num.value = ''; }
        pintarLista(); pintarResultado();
    }
    [].forEach.call(document.querySelectorAll('.filtro-parte button'), function (b, _, todos) {
        b.addEventListener('click', function () {
            parte = b.getAttribute('data-parte'); [].forEach.call(todos, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
            if (normas.length) llenarNormas();
        });
    });
    function sinDatos(texto) { vaciar(norma); norma.appendChild(el('option', null, '—')); vaciar(lista); lista.appendChild(el('p', 'grupo-desc', texto)); }

    /* ── Simulacro a medida ── (no sale hasta que se activa en el editor) */
    function simulacro(preguntas) {
        if (!P.temasVisibles) return;
        var de = {}, nivel = '', numeros = {};
        function mirar() { de = {}; P.sinRepetir(P.deNivel(preguntas, nivel)).forEach(function (p) { if (p.tema) de[p.tema] = (de[p.tema] || 0) + 1; }); }
        mirar();
        var form = $('sim-form'), temas = P.temas.filter(function (t) { return de[t.id] && P.enSimulacro(t.id); }), partes = temas.some(function (t) { return P.temaGeneral(t.id) !== P.temaGeneral(temas[0].id); }), general = null, casillas = []; $('simulacro').hidden = $('atajo-sim').hidden = false;
        if (!P.temasActivos) form.appendChild(el('p', 'aviso-prueba', 'Esto todavía no lo ve nadie más: se activa en el editor, en «Temas de las preguntas».'));
        if (!temas.length) { form.appendChild(el('p', 'grupo-desc', 'Ninguna pregunta tiene tema todavía.')); return; }
        var caja = el('fieldset', 'sim-temas'), leyenda = el('legend', null, 'Temas'); caja.appendChild(leyenda);
        temas.forEach(function (t) {
            if (partes && P.temaGeneral(t.id) !== general) { general = P.temaGeneral(t.id); caja.appendChild(el('p', 'sim-parte', general ? 'Parte general' : 'Parte específica')); }
            var l = el('label'), c = el('input'); c.type = 'checkbox'; c.value = t.id; c.checked = true; c.addEventListener('change', contar); casillas.push(c);
            l.appendChild(c); l.appendChild(el('span', null, P.nombreTema(t.id) + ' ')); l.appendChild(numeros[t.id] = el('small', null, String(de[t.id]))); caja.appendChild(l);
        });
        var todos = el('button', 'btn-link', 'Quitar todos'); todos.type = 'button';
        todos.addEventListener('click', function () { var si = !casillas.some(function (c) { return c.checked; }); casillas.forEach(function (c) { c.checked = si; }); contar(); });
        var campo = function (texto, valor, max) { var l = el('label', null, texto + ' '), i = el('input'); i.type = 'number'; i.min = 1; i.max = max; i.value = valor; i.inputMode = 'numeric'; l.appendChild(i); return { l: l, i: i }; };
        var n = campo('Preguntas', 20, 200), m = campo('Minutos', 30, 300), fila = el('div', 'art-form'), hay = el('p', 'grupo-desc'), ir = el('button', 'btn-practicar', 'Empezar'); ir.type = 'submit'; hay.setAttribute('role', 'status');
        var tocado = false; m.i.addEventListener('input', function () { tocado = true; });
        n.i.addEventListener('input', function () { if (!tocado) m.i.value = Math.max(1, Math.round((+n.i.value || 0) * 1.5)); contar(); });
        function contar() {
            var suma = casillas.reduce(function (s, c) { return s + (c.checked ? de[c.value] || 0 : 0); }, 0), pide = +n.i.value || 0;
            todos.textContent = suma ? 'Quitar todos' : 'Marcar todos'; ir.disabled = !suma || !(pide > 0);
            hay.textContent = !suma ? 'Marca al menos un tema.' : pide > suma ? 'De esos temas solo hay ' + cuantas(suma) + ': saldrán todas.' : 'Se sortean entre ' + cuantas(suma) + '.';
        }
        var niveles = P.elegirNivel('', function (v) {      // sin preguntas de ese nivel, el tema se queda a la vista pero apagado
            nivel = v; mirar(); casillas.forEach(function (c) { numeros[c.value].textContent = String(de[c.value] || 0); c.disabled = !de[c.value]; }); contar();
        });
        form.addEventListener('submit', function (e) {
            e.preventDefault(); location.href = 'repaso.html?temas=' + casillas.filter(function (c) { return c.checked && !c.disabled; }).map(function (c) { return c.value; }).join(',') + '&n=' + (+n.i.value) + '&min=' + (+m.i.value || 0) + (nivel ? '&nivel=' + nivel : '');
        });
        fila.appendChild(niveles.l); fila.appendChild(n.l); fila.appendChild(m.l); [caja, todos, fila, hay, ir].forEach(function (x) { form.appendChild(x); }); contar();
    }

    P.leerVarios(P.visibles).then(function (l) {
        if (!l.length) return sinDatos('No se han podido leer los supuestos. Comprueba tu conexión y recarga la página.');
        var todas = P.sinRepetir(P.preguntas(l)); simulacro(P.preguntas(l));
        try { indexar(todas); } catch (e) { return sinDatos('Tu navegador es demasiado antiguo para buscar por artículo.'); }
        normas = Object.keys(indice).sort(function (a, b) { return Object.keys(indice[b]).length - Object.keys(indice[a]).length; });
        llenarNormas(); norma.disabled = num.disabled = false;
        if (location.hash) { var s = document.querySelector(location.hash.replace(/[^#\w-]/g, '')); if (s && !s.hidden) s.scrollIntoView(); }      // lo de arriba ya tiene su altura
    });
    norma.addEventListener('change', function () { elegido = ''; num.value = ''; pintarLista(); pintarResultado(); });
    num.addEventListener('input', function () { var n = num.value.trim().toLowerCase(); if ((indice[norma.value] || {})[n]) { elegido = n; pintarResultado(); } pintarLista(); });
    $('art-form').addEventListener('submit', function (e) { e.preventDefault(); });
})();
