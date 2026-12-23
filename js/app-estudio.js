/* «Mi estudio»: estadísticas personales y banco de preguntas falladas, marcadas y
   con nota. Todo sale de lo que los supuestos guardan en este navegador. */
(function () {
    'use strict';
    var S = window.SupC1, D = window.SUPUESTOS_DATOS || {};
    var $ = function (id) { return document.getElementById(id); };
    var fmt = function (n, d) { return Number(n).toLocaleString('es-ES', { maximumFractionDigits: d == null ? 1 : d }); };

    /* archivo → datos del menú */
    var info = {};
    (D.secciones || []).forEach(function (s) { (s.grupos || []).forEach(function (g) { (g.items || []).forEach(function (it) { info[it.archivo] = it; }); }); });
    (D.examenes || []).forEach(function (it) { info[it.archivo] = it; });
    (D.lista || []).forEach(function (it) { info[it.archivo] = it; });
    // Los que se ven en el menú: los ocultos solo sirven aquí para saber su nombre
    var visibles = Object.keys(info).filter(function (a) { return !info[a].oculto; });
    var nombre = function (a) { return info[a] ? info[a].titulo : a; };

    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function vaciar(n) { while (n.firstChild) n.removeChild(n.firstChild); }

    function sparkline(vals) {
        var W = 130, H = 36, p = 4, ns = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'spark'); svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', 'Evolución de tus notas: ' + vals.map(function (v) { return Math.round(v) + '%'; }).join(', '));
        if (vals.length < 2) { var c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', W / 2); c.setAttribute('cy', H / 2); c.setAttribute('r', 4); svg.appendChild(c); return svg; }
        var mn = Math.max(0, Math.min.apply(null, vals) - 5), mx = Math.min(100, Math.max.apply(null, vals) + 5); if (mx - mn < 10) { mn = Math.max(0, mn - 5); mx = mn + 10; }
        var pts = vals.map(function (v, i) { return [p + i * (W - 2 * p) / (vals.length - 1), H - p - ((Math.max(mn, Math.min(mx, v)) - mn) / (mx - mn)) * (H - 2 * p)]; });
        var l = document.createElementNS(ns, 'polyline');
        l.setAttribute('points', pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ')); svg.appendChild(l);
        var u = pts[pts.length - 1], c2 = document.createElementNS(ns, 'circle');
        c2.setAttribute('cx', u[0]); c2.setAttribute('cy', u[1]); c2.setAttribute('r', 3.2); svg.appendChild(c2);
        return svg;
    }

    function pintar() {
        var banco = S.banco(), falladas = banco.falladas, marcadas = banco.marcadas, notas = banco.notas, favoritas = banco.favoritas, subrayados = banco.subrayados;

        /* ── Evolución ── */
        var prog = [];
        Object.keys(info).forEach(function (a) { var p = S.get('prog:' + a, null); if (p && p.mejor) prog.push({ a: a, p: p }); });
        var ultimas = prog.map(function (x) { return x.p.ultima.pct; });
        var res = $('estudio-resumen'); vaciar(res);
        [[prog.filter(function (x) { return !info[x.a].oculto; }).length + '/' + visibles.length, 'supuestos hechos'],
         [prog.reduce(function (s, x) { return s + (x.p.intentos || 0); }, 0), 'intentos en total'],
         [ultimas.length ? Math.round(ultimas.reduce(function (s, v) { return s + v; }, 0) / ultimas.length) + ' %' : '—', 'nota media (último intento)'],
         [S.paraHoy(banco).length, 'preguntas te tocan hoy']].forEach(function (d) {
            var c = el('div', 'dato'); c.appendChild(el('strong', null, d[0])); c.appendChild(el('span', null, d[1])); res.appendChild(c);
        });

        var ev = $('estudio-evolucion'); vaciar(ev);
        if (!prog.length) ev.appendChild(el('p', 'grupo-desc vacio', 'Todavía no has completado ningún supuesto. Cuando corrijas el primero, aquí verás cómo evolucionas.'));
        prog.forEach(function (x) {
            var h = (x.p.hist && x.p.hist.length) ? x.p.hist : [x.p.ultima];
            var pcts = h.map(function (r) { return r.pct; });
            var media = pcts.reduce(function (s, v) { return s + v; }, 0) / pcts.length;
            var conTiempo = h.filter(function (r) { return r.seg && r.total; });
            var seg = conTiempo.length ? conTiempo.reduce(function (s, r) { return s + r.seg / r.total; }, 0) / conTiempo.length : 0;
            var tend = pcts.length > 1 ? pcts[pcts.length - 1] - pcts[pcts.length - 2] : 0;
            var c = el('a', 'supuesto-card evo'); c.href = 'supuestos/' + x.a + '.html';
            c.appendChild(el('h2', null, nombre(x.a)));
            c.appendChild(sparkline(pcts));
            var d = el('div', 'desc');
            d.textContent = 'Mejor ' + fmt(x.p.mejor.pct, 0) + ' % · última ' + fmt(x.p.ultima.pct, 0) + ' % · media ' + fmt(media, 0) + ' %' +
                            (seg ? ' · ' + fmt(seg, 0) + ' s por pregunta' : '') + ' · ' + x.p.intentos + (x.p.intentos === 1 ? ' intento' : ' intentos');
            c.appendChild(d);
            if (pcts.length > 1) c.appendChild(el('span', 'chip ' + (tend >= 0 ? 'ok' : 'curso'), (tend >= 0 ? '▲ +' : '▼ ') + fmt(tend, 0) + ' puntos respecto al intento anterior'));
            ev.appendChild(c);
        });

        /* ── Falladas ── */
        pintarHoy(banco);
        var fa = $('estudio-falladas'); vaciar(fa);
        var porArch = {};
        Object.keys(falladas).forEach(function (k) { var f = falladas[k]; (porArch[f.f] = porArch[f.f] || []).push([k, f]); });
        if (!Object.keys(porArch).length) fa.appendChild(el('p', 'grupo-desc vacio', 'No tienes preguntas falladas pendientes. ¡Bien!'));
        Object.keys(porArch).forEach(function (a) {
            var g = grupoCabecera(a, porArch[a].length, 'Practicar falladas', 'supuestos/' + a + '.html?practicar=falladas');
            porArch[a].sort(function (x, y) { return y[1].n - x[1].n; }).forEach(function (par) {
                var li = el('div', 'item');
                li.appendChild(textoPregunta('', par[1].t, par[0], par[1].f));
                var m = el('div', 'item-meta');
                m.appendChild(el('span', 'chip', 'fallada ' + par[1].n + (par[1].n === 1 ? ' vez' : ' veces')));
                m.appendChild(el('span', 'chip' + (S.toca(par[1]) ? ' curso' : ''), S.toca(par[1]) ? 'toca hoy' : 'toca ' + cuandoToca(par[1].prox)));
                var q = el('button', 'btn-link', 'Quitar'); q.type = 'button';
                q.addEventListener('click', function () { var b = S.get('banco', {}); b.borradas = b.borradas || {}; delete b.falladas[par[0]]; b.borradas['f:' + par[0]] = Date.now(); S.set('banco', b); pintar(); });
                m.appendChild(q); li.appendChild(m); g.appendChild(li);
            });
            fa.appendChild(g);
        });
        if (Object.keys(falladas).length) {
            var v = el('button', 'btn-link peligro', 'Vaciar todas las falladas'); v.type = 'button';
            v.addEventListener('click', function () { if (confirm('¿Borrar todas las preguntas falladas de este navegador?')) { var b = S.get('banco', {}); b.borradas = b.borradas || {}; Object.keys(b.falladas || {}).forEach(function (k) { b.borradas['f:' + k] = Date.now(); }); b.falladas = {}; S.set('banco', b); pintar(); } });
            fa.appendChild(v);
        }

        /* ── Subrayados ── */
        var su = $('estudio-subrayados'); vaciar(su);
        var ps = {};
        Object.keys(subrayados).forEach(function (k) { var h = subrayados[k]; (ps[h.f] = ps[h.f] || []).push(k); });
        if (!Object.keys(ps).length) su.appendChild(el('p', 'grupo-desc vacio', 'Aún no has subrayado nada. En un supuesto (o aquí mismo, en tus preguntas guardadas), selecciona un trozo de texto y elige un color.'));
        Object.keys(ps).forEach(function (a) {
            var g = grupoCabecera(a, ps[a].length, null, '');
            ps[a].sort(function (x, y) { return (subrayados[y].ts || 0) - (subrayados[x].ts || 0); }).forEach(function (k) {
                var h = subrayados[k], li = el('div', 'item');
                var p = el('p', 'item-texto'); var m = el('mark', 'subr subr-' + (h.c || 'c0'), h.x); p.appendChild(m); li.appendChild(p);
                var donde = /#q$/.test(h.z) ? 'Pregunta' : /#o:/.test(h.z) ? 'Respuesta' : 'Enunciado';
                li.appendChild(el('p', 'item-nota', donde + (h.qt ? ': ' + h.qt + (h.qt.length >= 90 ? '…' : '') : '')));
                var mt = el('div', 'item-meta');
                var q = el('button', 'btn-link', 'Quitar subrayado'); q.type = 'button';
                q.addEventListener('click', function () { if (window.SupC1Subrayado) window.SupC1Subrayado.quitar(k); else { var b = S.get('banco', {}); b.borradas = b.borradas || {}; delete b.subrayados[k]; b.borradas['u:' + k] = Date.now(); S.set('banco', b); pintar(); } });
                mt.appendChild(q); li.appendChild(mt); g.appendChild(li);
            });
            su.appendChild(g);
        });

        /* ── Favoritas ── */
        var fv = $('estudio-favoritas'); vaciar(fv);
        var pf = {};
        Object.keys(favoritas).forEach(function (k) { var f = favoritas[k]; (pf[f.f] = pf[f.f] || []).push(k); });
        if (!Object.keys(pf).length) fv.appendChild(el('p', 'grupo-desc vacio', 'Aún no tienes favoritas. En un supuesto, pulsa el corazón ♡ de la esquina de una pregunta (o la tecla H).'));
        Object.keys(pf).forEach(function (a) {
            var g = grupoCabecera(a, pf[a].length, 'Practicar favoritas', 'supuestos/' + a + '.html?practicar=favoritas');
            pf[a].forEach(function (k) {
                var li = el('div', 'item');
                li.appendChild(textoPregunta('♥ ', favoritas[k].t, k, favoritas[k].f));
                var m = el('div', 'item-meta');
                var q = el('button', 'btn-link', 'Quitar de favoritas'); q.type = 'button';
                q.addEventListener('click', function () { var b = S.get('banco', {}); b.borradas = b.borradas || {}; delete b.favoritas[k]; b.borradas['v:' + k] = Date.now(); S.set('banco', b); pintar(); });
                m.appendChild(q); li.appendChild(m); g.appendChild(li);
            });
            fv.appendChild(g);
        });

        /* ── Marcadas (para más tarde) y notas ── */
        var ma = $('estudio-marcadas'); vaciar(ma);
        var claves = {}; Object.keys(marcadas).concat(Object.keys(notas)).forEach(function (k) { claves[k] = 1; });
        var pa = {};
        Object.keys(claves).forEach(function (k) { var base = marcadas[k] || notas[k]; (pa[base.f] = pa[base.f] || []).push(k); });
        if (!Object.keys(pa).length) ma.appendChild(el('p', 'grupo-desc vacio', 'Aún no has marcado preguntas ni escrito notas. En un supuesto, usa «Marcar para más tarde» (o la tecla M) y «Añadir nota» (tecla N).'));
        Object.keys(pa).forEach(function (a) {
            var nMarc = pa[a].filter(function (k) { return marcadas[k]; }).length;
            // El número del botón es el de marcadas: la práctica no abre las que solo tienen nota
            var g = grupoCabecera(a, pa[a].length, nMarc ? 'Practicar marcadas' : null, 'supuestos/' + a + '.html?practicar=marcadas', nMarc);
            pa[a].forEach(function (k) {
                var base = marcadas[k] || notas[k], li = el('div', 'item');
                li.appendChild(textoPregunta(marcadas[k] ? '🚩 ' : '', base.t, k, base.f));
                if (notas[k]) li.appendChild(el('p', 'item-nota', '📝 ' + notas[k].txt));
                var m = el('div', 'item-meta');
                if (marcadas[k]) { var q = el('button', 'btn-link', 'Quitar marca'); q.type = 'button'; q.addEventListener('click', function () { var b = S.get('banco', {}); b.borradas = b.borradas || {}; delete b.marcadas[k]; b.borradas['m:' + k] = Date.now(); S.set('banco', b); pintar(); }); m.appendChild(q); }
                if (notas[k]) { var n = el('button', 'btn-link', 'Borrar nota'); n.type = 'button'; n.addEventListener('click', function () { if (confirm('¿Borrar esta nota?')) { var b = S.get('banco', {}); b.borradas = b.borradas || {}; delete b.notas[k]; b.borradas['n:' + k] = Date.now(); S.set('banco', b); pintar(); } }); m.appendChild(n); }
                li.appendChild(m); g.appendChild(li);
            });
            ma.appendChild(g);
        });
        pintarImpugnaciones(banco.impugnaciones);
        cuentas({ repasar: Object.keys(falladas).length, guardadas: Object.keys(favoritas).length + Object.keys(claves).length, subrayados: Object.keys(subrayados).length, impugnaciones: Object.keys(banco.impugnaciones).length });
    }

    /* ── Repaso de hoy ── */
    function cuandoToca(ts) {
        var dias = Math.round((ts - S.dentroDe(0)) / 86400000);
        return dias <= 1 ? 'mañana' : 'el ' + new Date(ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
    }
    function pintarHoy(banco) {
        var cont = $('estudio-hoy'), n = S.paraHoy(banco).length, fa = banco.falladas, resto = Object.keys(fa).filter(function (k) { return !S.toca(fa[k]); }); vaciar(cont);
        if (!n && !resto.length) return;
        var c = el('div', 'repaso-hoy'), t = el('div');
        t.appendChild(el('strong', null, n ? 'Hoy te ' + (n === 1 ? 'toca 1 pregunta' : 'tocan ' + n + ' preguntas') : 'Hoy no te toca ninguna'));
        if (resto.length) {
            var prox = Math.min.apply(null, resto.map(function (k) { return fa[k].prox; })), esas = resto.filter(function (k) { return fa[k].prox === prox; }).length;
            t.appendChild(el('span', null, 'Las siguientes, ' + cuandoToca(prox) + ' (' + esas + ').'));
        }
        c.appendChild(t);
        if (n) { var a = el('a', 'btn-practicar', 'Repasar'); a.href = 'repaso.html?hoy'; c.appendChild(a); }
        cont.appendChild(c);
    }

    /* ── Mis impugnaciones: las guardadas en este navegador + su estado en la hoja (se lee una vez) ── */
    var estadoHoja = null, pidiendoHoja = false;
    function pintarImpugnaciones(impug) {
        var cont = $('estudio-impugnaciones'); if (!cont) return; vaciar(cont);
        var C = window.SUPC1_IMPUG, claves = Object.keys(impug).sort(function (a, b) { return (impug[b].ts || 0) - (impug[a].ts || 0); });
        if (!claves.length) { cont.appendChild(el('p', 'grupo-desc vacio', 'Aún no has impugnado ninguna pregunta. Al corregir, pulsa «Impugnar esta pregunta».')); return; }
        if (!estadoHoja && !pidiendoHoja && C && C.activa && S.leerHoja) {
            pidiendoHoja = true;
            S.leerHoja(C.sheetId, C.hojaImpugnaciones, function (filas) { estadoHoja = {}; filas.forEach(function (f) { var id = S.col(f, C.cols.id); if (id) estadoHoja[id] = f; }); pidiendoHoja = false; pintar(); },
                function () { estadoHoja = {}; pidiendoHoja = false; });
        }
        claves.forEach(function (k) {
            var d = impug[k], li = el('div', 'item'), fila = estadoHoja && estadoHoja[d.id], C2 = C || {};
            var cont_ = S.respuestaImpug ? S.respuestaImpug(fila, C2.cols || {}, d.id) : {}, resuelta = cont_.resuelta, resp = cont_.respuesta;
            li.appendChild(textoPregunta('⚑ ', d.t || '', k, d.f));
            li.appendChild(el('p', 'item-nota', 'Tu impugnación: ' + d.imp));
            if (resuelta && resp) li.appendChild(el('p', 'item-nota', '✔ Respuesta: ' + resp));
            var m = el('div', 'item-meta');
            m.appendChild(el('span', 'contador', resuelta ? 'Resuelta' : (d.env ? 'Enviada' : 'Pendiente de enviar') + (d.pub ? ' · para publicar' : '') + (d.anon ? ' · anónima' : '')));
            var ver = el('button', 'btn-link', 'Ver pregunta y respuestas'); ver.type = 'button';
            ver.addEventListener('click', function () {
                var pr = fila ? S.parsePregunta(S.col(fila, C2.cols.pregunta)) : null;
                S.detalleImpug({ sup: d.sup, n: d.n, enun: d.enun, q: d.q || (pr && pr.q) || d.t, ops: (d.ops && d.ops.length ? d.ops : (pr && pr.ops)) || [], correcta: d.correcta, marcada: d.marcada,
                                 texto: d.imp, autor: 'Tu impugnación', resp: resuelta && resp ? resp : '', estado: resuelta ? 'Resuelta' : (d.env ? 'Enviada' : 'Pendiente de enviar') });
            });
            m.appendChild(ver);
            var q = el('button', 'btn-link', 'Quitar de mi lista'); q.type = 'button';
            q.addEventListener('click', function () { if (!confirm('¿Quitarla de tu lista? (no se borra de la hoja si ya se envió)')) return; var b = S.get('banco', {}); b.borradas = b.borradas || {}; delete b.impugnaciones[k]; b.borradas['i:' + k] = Date.now(); S.set('banco', b); pintar(); });
            m.appendChild(q); li.appendChild(m); cont.appendChild(li);
        });
    }

    // Texto de una pregunta guardada. Es una «zona» que se puede subrayar (ver app-subrayado.js).
    function textoPregunta(icono, texto, clave, archivo) {
        var p = el('p', 'item-texto');
        if (icono) p.appendChild(el('span', 'item-ico', icono));
        var z = el('span', 'item-zona', texto);
        z.dataset.sz = clave + '#q'; z.dataset.sf = archivo; z.dataset.sqt = texto.slice(0, 90);
        p.appendChild(z); return p;
    }

    // nBoton: cuántas preguntas abre el botón, si no son todas las del grupo
    function grupoCabecera(arch, n, textoBoton, href, nBoton) {
        var g = el('section', 'grupo-estudio');
        var cab = el('div', 'grupo-estudio-cab');
        cab.appendChild(el('h3', null, nombre(arch)));
        cab.appendChild(el('span', 'contador', n + (n === 1 ? ' pregunta' : ' preguntas')));
        if (textoBoton) { var a = el('a', 'btn-practicar', textoBoton + ' (' + (nBoton != null ? nBoton : n) + ')'); a.href = href; cab.appendChild(a); }
        g.appendChild(cab); return g;
    }

    /* ── Pestañas ── */
    var paneles = Array.prototype.slice.call(document.querySelectorAll('.pestana')), barra = $('estudio-pestanas'), P = S.practica;
    paneles = paneles.filter(function (p) { if (p.classList.contains('apartado-oculto') || p.hasAttribute('data-oculta') && !(P && P.temasVisibles)) { p.hidden = true; return false; } return true; });
    var botones = paneles.map(function (p) {
        var b = el('button', null, p.dataset.titulo); b.type = 'button'; b.id = 'pest-' + p.id;
        b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', p.id); b.appendChild(el('span', 'cuenta'));
        b.addEventListener('click', function () { history.replaceState(null, '', '#' + p.id); abrir(p.id); });
        p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id); barra.appendChild(b); return b;
    });
    barra.addEventListener('keydown', function (e) {
        var i = botones.indexOf(document.activeElement), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d || i < 0) return;
        e.preventDefault(); var b = botones[(i + d + botones.length) % botones.length]; b.click(); b.focus();
    });
    function abrir(id) {
        if (!paneles.some(function (p) { return p.id === id; })) id = paneles.length && paneles[0].id;
        if (!id) return;
        paneles.forEach(function (p, i) { var si = p.id === id; p.hidden = !si; botones[i].setAttribute('aria-selected', String(si)); botones[i].tabIndex = si ? 0 : -1; });
        var b = botones[paneles.map(function (p) { return p.id; }).indexOf(id)]; barra.scrollLeft = b.offsetLeft - (barra.clientWidth - b.offsetWidth) / 2;
        if (id === 'temas') pintarTemas();
    }
    function cuentas(n) { Object.keys(n).forEach(function (k) { var b = $('pest-' + k); if (b) b.querySelector('.cuenta').textContent = n[k] || ''; }); }
    window.addEventListener('hashchange', function () { abrir(location.hash.slice(1)); });

    /* ── Cómo vas por temas ── (no sale hasta que se activa en el editor) */
    var pintados = false, nivel = S.get('temas-nivel', '');
    function pintarTemas() {
        var cont = $('estudio-temas'); if (pintados) return; pintados = true;
        vaciar(cont); cont.appendChild(el('p', 'grupo-desc', 'Mirando tus respuestas…'));
        P.leerVarios(P.visibles).then(function (l) {
            vaciar(cont);
            if (!P.temasActivos) cont.appendChild(el('p', 'aviso-prueba', 'Esto todavía no lo ve nadie más: se activa en el editor, en «Temas de las preguntas». '));
            var elige = P.elegirNivel(nivel, function (v) { nivel = v; S.set('temas-nivel', v); pintados = false; pintarTemas(); $('estudio-temas').dataset.foco = '1'; }); elige.l.className = 'temas-nivel'; cont.appendChild(elige.l);
            if (cont.dataset.foco) { delete cont.dataset.foco; elige.s.focus({ preventScroll: true }); }
            var de = {}, sin = 0;
            P.sinRepetir(P.deNivel(P.preguntas(l), nivel)).forEach(function (p) {
                if (!p.tema) { sin++; return; }
                var t = de[p.tema] = de[p.tema] || { total: 0, hechas: 0, bien: 0 }, u = P.ultima(p);
                t.total++; if (u !== null) { t.hechas++; if (u) t.bien++; }
            });
            var filas = P.temas.filter(function (t) { return de[t.id]; }).map(function (t) { var x = de[t.id]; return { id: t.id, nombre: P.nombreTema(t.id), x: x, pc: x.hechas ? Math.round(100 * x.bien / x.hechas) : null }; });
            if (!filas.length) { cont.appendChild(el('p', 'grupo-desc vacio', l.length ? nivel ? 'No hay preguntas con tema de ese nivel.' : 'Ninguna pregunta tiene tema todavía.' : 'No se han podido cargar las preguntas. Comprueba tu conexión.')); pintados = l.length > 0; return; }
            cont.appendChild(el('p', 'grupo-desc', 'De las preguntas que has hecho de cada tema, cuántas acertaste la última vez. Primero, los que llevas peor.'));
            filas.sort(function (a, b) { return (a.pc === null ? 101 : a.pc) - (b.pc === null ? 101 : b.pc); }).forEach(function (f) {
                var li = el('div', 'tema-fila'), cab = el('div', 'tema-cab'), b = el('div', 'tema-barra'), r = el('span');
                cab.appendChild(el('strong', null, f.nombre)); cab.appendChild(el('span', 'tema-pc', f.pc === null ? 'sin hacer' : f.pc + ' %'));
                r.style.width = (f.pc || 0) + '%'; r.className = f.pc === null ? '' : f.pc >= 70 ? 'bien' : f.pc >= 50 ? 'regular' : 'mal'; b.appendChild(r);
                li.appendChild(cab); li.appendChild(b);
                var pie = el('div', 'item-meta'); pie.appendChild(el('span', null, 'Hechas ' + f.x.hechas + ' de ' + f.x.total));
                if (f.x.bien < f.x.total) { var a = el('a', 'btn-practicar', 'Practicar'); a.href = 'repaso.html?flojas&temas=' + f.id + (nivel ? '&nivel=' + nivel : ''); a.setAttribute('aria-label', 'Practicar ' + f.nombre); pie.appendChild(a); }
                li.appendChild(pie); cont.appendChild(li);
            });
            if (sin && !P.temasActivos) cont.appendChild(el('p', 'grupo-desc', 'Quedan ' + sin + ' preguntas sin tema.'));
        });
    }

    /* ── Copia en un archivo ── */
    function pintarCopia() {
        var cont = $('estudio-copia'), N = window.SupC1Sync; vaciar(cont); if (!N || !N.copia) return;
        var g = el('button', 'btn-practicar', 'Guardar una copia'), r = el('button', 'btn-practicar secundario', 'Recuperar una copia'), f = el('input'), nota = el('p', 'grupo-desc'); nota.setAttribute('role', 'status');
        g.type = r.type = 'button'; f.type = 'file'; f.accept = '.json,application/json'; f.hidden = true; f.id = 'copia-archivo';
        g.addEventListener('click', function () {
            var u = URL.createObjectURL(new Blob([JSON.stringify(N.copia())], { type: 'application/json' })), a = el('a');
            a.href = u; a.download = 'supuestosc1-copia-' + new Date().toLocaleDateString('sv-SE') + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 10000);
            S.set('copia-ultima', Date.now()); nota.textContent = 'Copia guardada en tus descargas.'; S.conservar();
        });
        r.addEventListener('click', function () { f.click(); });
        f.addEventListener('change', function () {
            var a = f.files[0]; f.value = ''; if (!a) return;
            a.text().then(function (t) { var c; try { c = JSON.parse(t); } catch (e) { throw new Error('Ese archivo no es una copia de Supuestos C1.'); } return N.recuperar(c); }).then(function (n) {
                var suma = n.falladas + n.marcadas + n.notas + n.favoritas + n.subrayados + n.impugnaciones; pintar();
                nota.textContent = suma || n.intentos ? 'Copia recuperada. Se ha sumado a lo que ya tenías: ' + n.intentos + (n.intentos === 1 ? ' intento' : ' intentos') + ' y ' + suma + (suma === 1 ? ' pregunta, nota o subrayado.' : ' preguntas, notas o subrayados.') : 'Copia recuperada: ya lo tenías todo.';
            }).catch(function (e) { nota.textContent = e.message; });
        });
        var u = S.get('copia-ultima', null); if (u) nota.textContent = 'Última copia: ' + new Date(u).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) + '.';
        [g, r, f, nota].forEach(function (x) { cont.appendChild(x); });
    }

    window.SupC1Estudio = { repintar: pintar };
    pintar(); abrir(location.hash.slice(1));
    if (document.readyState === 'complete') pintarCopia(); else window.addEventListener('DOMContentLoaded', pintarCopia);      // app-sync.js se carga después
})();
