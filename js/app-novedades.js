/* Página «Novedades legislativas» */
(function () {
    'use strict';
    var S = window.SupC1, ARTS = 12;
    var $ = function (id) { return document.getElementById(id); };
    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function enlace(href, txt, cls) { var a = el('a', cls, txt); a.href = href; if (/^https/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; } return a; }
    var dia = function (f) { return new Date(+f.slice(0, 4), f.slice(4, 6) - 1, +f.slice(6, 8)); };
    var fecha = function (f, o) { return /^\d{8}$/.test(f || '') ? dia(f).toLocaleDateString('es-ES', o || { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
    var ahora = new Date(), hoy = String(ahora.getFullYear() * 10000 + (ahora.getMonth() + 1) * 100 + ahora.getDate());
    var ley = function (norma, bloque) { return 'https://www.boe.es/buscar/act.php?id=' + encodeURIComponent(norma) + (bloque ? '#' + encodeURIComponent(bloque) : ''); };
    /* Primero las recientes; las de antes, por años */
    var recientes = S.novedades(), DESDE = (window.SUPC1_BOE || {}).desde || '20260601', epocas = [{ id: 'ahora', texto: 'Desde ' + fecha(DESDE, { month: 'long', year: 'numeric' }), lista: recientes }];
    S.novedades(true).forEach(function (n) {
        var a = n.fecha.slice(0, 4), e = epocas.filter(function (x) { return x.id === a; })[0];
        if (!e) { e = { id: a, texto: a === DESDE.slice(0, 4) ? 'Antes, en ' + a : a, lista: [] }; epocas.push(e); }
        e.lista.push(n);
    });
    var epoca = epocas[0], lista = recientes, nuevas = S.novedadesSinVer().map(function (n) { return n.codigo; }), sitio = $('novedades'), elegida = '', citadas = false;
    var sale = function (c) { return c.nueva || c.arts.some(function (a) { return a[4]; }); };      // está en alguna pregunta

    /* «En vigor desde…», o que todavía no lo está */
    function vigor(f) { var e = el('span', 'nov-vigor' + (f > hoy ? ' futura' : ''), (f > hoy ? 'Entra en vigor el ' : 'En vigor desde el ') + fecha(f)); return e; }
    function norma(c) {
        var caja = el('div', 'nov-norma'), cab = el('p', 'nov-cab'), fechas = c.arts.map(function (a) { return a[2]; }).filter(function (f, i, l) { return f && l.indexOf(f) === i; });
        cab.appendChild(enlace(ley(c.norma), c.sigla, 'nov-sigla'));
        cab.appendChild(document.createTextNode(c.nueva ? ' · Norma nueva, citada en los supuestos.' : c.dice ? ' · ' + c.dice + '.' : c.arts.length ? '' : ' cambia')); caja.appendChild(cab);
        if (c.pendiente) caja.appendChild(el('p', 'nov-pendiente', 'Pendiente de consolidar: el BOE todavía no ha puesto al día el texto de esta ley.'));
        if (fechas.length === 1) { var p = el('p'); p.appendChild(vigor(fechas[0])); caja.appendChild(p); }
        if (!c.arts.length) return caja;
        if (citadas) c = Object.assign({}, c, { arts: c.arts.filter(function (a) { return a[4]; }) });
        var ul = el('ul', 'nov-arts'), mas = null, orden = c.arts.filter(function (a) { return a[4]; }).concat(c.arts.filter(function (a) { return !a[4]; }));      // lo que sale en las preguntas, delante
        orden.forEach(function (a, i) {
            var li = el('li'); li.appendChild(enlace(ley(c.norma, a[0]), a[1])); if (i >= ARTS) li.hidden = true;
            if (fechas.length > 1 && a[2]) { li.appendChild(document.createTextNode(' ')); li.appendChild(vigor(a[2])); }
            if (a[4]) li.appendChild(enlace('repaso.html?norma=' + encodeURIComponent(c.norma) + '&art=' + encodeURIComponent(a[3]), a[4] === 1 ? 'Practicar la pregunta que lo cita' : 'Practicar las ' + a[4] + ' preguntas que lo citan', 'nov-practicar'));
            ul.appendChild(li);
        });
        caja.appendChild(ul);
        if (orden.length > ARTS) { mas = el('button', 'btn-link', orden.length - ARTS === 1 ? 'Ver el otro' : 'Ver los otros ' + (orden.length - ARTS)); mas.type = 'button'; mas.addEventListener('click', function () { ul.querySelectorAll('[hidden]').forEach(function (x) { x.hidden = false; }); mas.remove(); }); caja.appendChild(mas); }
        return caja;
    }
    function entra(c) { return (!elegida || c.norma === elegida) && (!citadas || sale(c)); }
    function tarjeta(n) {
        var t = el('article', 'nov'), cab = el('p', 'nov-fecha', n.fecha ? 'Publicada el ' + fecha(n.fecha) : ''), h = el('h3');
        if (nuevas.indexOf(n.codigo) !== -1) { cab.appendChild(document.createTextNode(' ')); cab.appendChild(el('span', 'chip nuevo', 'Nueva')); }
        h.appendChild(enlace('https://www.boe.es/buscar/doc.php?id=' + encodeURIComponent(n.codigo), n.titulo || n.codigo)); t.id = n.codigo;
        t.appendChild(cab); t.appendChild(h); if (n.vigor && !n.cambia.some(function (c) { return c.arts.length; })) { var p = el('p'); p.appendChild(vigor(n.vigor)); t.appendChild(p); }
        if (n.texto) t.appendChild(el('p', 'nov-texto', n.texto));
        n.cambia.filter(entra).forEach(function (c) { t.appendChild(norma(c)); });
        return t;
    }
    function pintar() {
        while (sitio.firstChild) sitio.removeChild(sitio.firstChild);
        var mes = '', l = lista.filter(function (n) { return !elegida && !citadas || n.cambia.some(entra); });
        l.forEach(function (n) {
            var m = fecha(n.fecha, { month: 'long', year: 'numeric' }) || 'Sin fecha', c;
            if (m !== mes) { mes = m; c = el('div', 'seccion-head'); c.appendChild(el('h2', null, m.charAt(0).toUpperCase() + m.slice(1))); c.appendChild(el('span', 'linea')); sitio.appendChild(c); }
            sitio.appendChild(tarjeta(n));
        });
        if (!l.length) sitio.appendChild(el('p', 'grupo-desc', lista.length ? 'Ninguno con ese filtro.' : 'No hay ningún cambio anotado en esta época.'));
    }

    /* Ver solo una norma: primero las que más cambian */
    var que = $('nov-norma'), sitioEpocas = $('nov-epocas');
    function leyes() {
        var siglas = {}, veces = {}; lista.forEach(function (n) { n.cambia.forEach(function (c) { siglas[c.norma] = c.sigla; veces[c.norma] = (veces[c.norma] || 0) + 1; }); });
        var claves = Object.keys(siglas).sort(function (a, b) { return veces[b] - veces[a] || siglas[a].localeCompare(siglas[b], 'es'); });
        while (que.options.length > 1) que.remove(1);
        if (elegida && !siglas[elegida]) { siglas[elegida] = nombres[elegida]; veces[elegida] = 0; claves.push(elegida); }      // elegida en otra época
        claves.forEach(function (k) { nombres[k] = siglas[k]; var o = el('option', null, siglas[k] + ' (' + veces[k] + ')'); o.value = k; que.appendChild(o); });
        que.value = elegida;
    }
    var nombres = {};
    function ver(e) {
        epoca = e; lista = e.lista; leyes(); pintar();
        sitioEpocas.querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-pressed', String(epocas[i] === e)); });
    }
    epocas.forEach(function (e) { var b = el('button', 'nov-epoca', e.texto); b.type = 'button'; b.appendChild(el('span', null, String(e.lista.length))); b.addEventListener('click', function () { ver(e); }); sitioEpocas.appendChild(b); });
    sitioEpocas.hidden = epocas.length < 2;
    var deTodas = {}; epocas.forEach(function (e) { e.lista.forEach(function (n) { n.cambia.forEach(function (c) { deTodas[c.norma] = 1; }); }); }); $('nov-filtro').hidden = Object.keys(deTodas).length < 2;
    que.addEventListener('change', function () { elegida = que.value; pintar(); }); $('nov-citadas').addEventListener('change', function (e) { citadas = e.target.checked; pintar(); });

    /* Qué se mira, y si hace días que no se puede */
    var B = window.SUPC1_BOE || {}, mirado = String(B.mirado || '').replace(/-/g, ''), normas = (window.NORMAS || []).map(function (n) { return n.siglas[0]; }), suyas = (window.NORMAS || []).map(function (n) { return n.boe; });
    normas = normas.filter(function (_, i) { return (B.fuera || []).indexOf(suyas[i]) === -1; });
    Object.keys(B.citadas || {}).forEach(function (k) { var b = B.citadas[k]; if (b && suyas.indexOf(b) === -1 && (B.fuera || []).indexOf(b) === -1) { suyas.push(b); normas.push(k); } });
    $('nov-partes').textContent = B.partes === 'todas' ? 'que citan los supuestos' : 'de la parte ' + (B.partes === 'general' ? 'general' : 'específica');
    if (normas.length) $('nov-normas').textContent = normas.join(' · ');
    if (mirado && Date.now() - dia(mirado).getTime() > 12 * 86400000) { $('nov-parado').hidden = false; $('nov-parado').textContent = 'Desde el ' + fecha(mirado) + ' no se ha podido mirar el BOE: puede faltar algo.'; }
    var pedida = decodeURIComponent(location.hash.slice(1));
    ver(epocas.filter(function (e) { return pedida && e.lista.some(function (n) { return n.codigo === pedida; }); })[0] || epocas[0]); S.set('novedades-vistas', recientes.map(function (n) { return n.codigo; }));
    if (location.hash) { var d = $(location.hash.slice(1)); if (d) d.scrollIntoView(); }
})();
