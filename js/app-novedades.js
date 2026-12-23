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
    /* Parte general o específica: se traen las dos y se filtra aquí (las de la otra parte son las «fuera» del editor) */
    var B0 = window.SUPC1_BOE || {}, PARTES = B0.partes !== 'todas', mia = B0.partes === 'general' ? 'general' : 'especifica', otraParte = (B0.fuera || []).slice(), fueraAntes = B0.fuera;
    var deGeneral = {}; (window.NORMAS || []).forEach(function (x) { if (x.general) deGeneral[x.boe] = 1; });
    var parteDe = function (normaId) { return otraParte.indexOf(normaId) !== -1 ? (mia === 'general' ? 'especifica' : 'general') : deGeneral[normaId] && mia !== 'general' && !otraParte.length ? 'general' : mia; };
    var nuevas = S.novedadesSinVer().map(function (n) { return n.codigo; });
    if (PARTES && fueraAntes) B0.fuera = [];
    var recientes = S.novedades(), DESDE = (window.SUPC1_BOE || {}).desde || '20260601', epocas = [{ id: 'ahora', texto: 'Desde ' + fecha(DESDE, { month: 'long', year: 'numeric' }), lista: recientes }];
    var anteriores = S.novedades(true); if (PARTES && fueraAntes) B0.fuera = fueraAntes;
    anteriores.forEach(function (n) {
        var a = n.fecha.slice(0, 4), e = epocas.filter(function (x) { return x.id === a; })[0];
        if (!e) { e = { id: a, texto: a === DESDE.slice(0, 4) ? 'Antes, en ' + a : a, lista: [] }; epocas.push(e); }
        e.lista.push(n);
    });
    var epoca = epocas[0], lista = recientes, sitio = $('novedades'), elegida = '', citadas = false, busca = '', desde = '';
    var sale = function (c) { return c.nueva || c.arts.some(function (a) { return a[4]; }); };      // está en alguna pregunta

    /* «En vigor desde…», o que todavía no lo está */
    function vigor(f) { var e = el('span', 'nov-vigor' + (f > hoy ? ' futura' : ''), (f > hoy ? 'Entra en vigor el ' : 'En vigor desde el ') + fecha(f)); return e; }
    function norma(c, n) {
        var caja = el('div', 'nov-norma'), cab = el('p', 'nov-cab'), fechas = c.arts.map(function (a) { return a[2]; }).filter(function (f, i, l) { return f && l.indexOf(f) === i; });
        cab.appendChild(enlace(ley(c.norma), c.sigla, 'nov-sigla'));
        cab.appendChild(document.createTextNode(c.nueva ? ' · Norma nueva, citada en los supuestos.' : c.dice ? ' · ' + c.dice + '.' : c.arts.length ? '' : ' cambia')); caja.appendChild(cab);
        if (c.pendiente) caja.appendChild(el('p', 'nov-pendiente', 'Pendiente de consolidar: el BOE todavía no ha puesto al día el texto de esta ley.'));
        if (fechas.length === 1) { var p = el('p'); p.appendChild(vigor(fechas[0])); caja.appendChild(p); }
        if (!c.arts.length) return caja;
        if (citadas) c = Object.assign({}, c, { arts: c.arts.filter(function (a) { return a[4]; }) });
        var ul = el('ul', 'nov-arts'), mas = null, orden = c.arts.filter(function (a) { return a[4]; }).concat(c.arts.filter(function (a) { return !a[4]; }));      // lo que sale en las preguntas, delante
        orden.forEach(function (a, i) {
            var li = el('li'); li.dataset.fecha = n.fecha || ''; li.appendChild(enlace(ley(c.norma, a[0]), a[1])); if (i >= ARTS) li.hidden = true;
            if (fechas.length > 1 && a[2]) { li.appendChild(document.createTextNode(' ')); li.appendChild(vigor(a[2])); }
            if (a[4]) li.appendChild(enlace('repaso.html?norma=' + encodeURIComponent(c.norma) + '&art=' + encodeURIComponent(a[3]), a[4] === 1 ? 'Practicar la pregunta que lo cita' : 'Practicar las ' + a[4] + ' preguntas que lo citan', 'nov-practicar'));
            var ver = el('button', 'nov-ver', 'Ver qué cambia'); ver.type = 'button'; ver.setAttribute('aria-expanded', 'false');
            ver.addEventListener('click', function () { comparar(c.norma, a, li, ver); }); li.appendChild(ver);
            ul.appendChild(li);
        });
        caja.appendChild(ul);
        if (orden.length > ARTS) { mas = el('button', 'btn-link', orden.length - ARTS === 1 ? 'Ver el otro' : 'Ver los otros ' + (orden.length - ARTS)); mas.type = 'button'; mas.addEventListener('click', function () { ul.querySelectorAll('[hidden]').forEach(function (x) { x.hidden = false; }); mas.remove(); }); caja.appendChild(mas); }
        return caja;
    }
    var sinAcento = function (t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
    var parte = S.get('novedades-parte', mia);
    function entra(c) { return (!elegida || c.norma === elegida) && (!citadas || sale(c)) && (!PARTES || parte === 'las dos' || parteDe(c.norma) === parte); }
    function buscada(n) {
        if (!busca) return true;
        var t = [n.titulo, n.texto, n.codigo].concat(n.cambia.map(function (c) { return [c.sigla, c.dice].concat(c.arts.map(function (a) { return a[1]; })).join(' '); })).join(' ');
        return busca.split(/\s+/).every(function (p) { return sinAcento(t).indexOf(p) !== -1; });
    }
    function tarjeta(n) {
        var t = el('article', 'nov'), cab = el('p', 'nov-fecha', n.fecha ? 'Publicada el ' + fecha(n.fecha) : ''), h = el('h3');
        if (nuevas.indexOf(n.codigo) !== -1) { cab.appendChild(document.createTextNode(' ')); cab.appendChild(el('span', 'chip nuevo', 'Nueva')); }
        h.appendChild(enlace('https://www.boe.es/buscar/doc.php?id=' + encodeURIComponent(n.codigo), n.titulo || n.codigo)); t.id = n.codigo;
        t.appendChild(cab); t.appendChild(h); if (n.vigor && !n.cambia.some(function (c) { return c.arts.length; })) { var p = el('p'); p.appendChild(vigor(n.vigor)); t.appendChild(p); }
        if (n.texto) t.appendChild(el('p', 'nov-texto', n.texto));
        n.cambia.filter(entra).forEach(function (c) { t.appendChild(norma(c, n)); });
        return t;
    }
    function pintar() {
        while (sitio.firstChild) sitio.removeChild(sitio.firstChild);
        var mes = '', l = lista.filter(function (n) { return (!elegida && !citadas && (!PARTES || parte === 'las dos') || n.cambia.some(entra) || !n.cambia.length) && buscada(n); });
        resumen(l); activos();
        l.forEach(function (n) {
            var m = fecha(n.fecha, { month: 'long', year: 'numeric' }) || 'Sin fecha', c;
            if (m !== mes) { mes = m; c = el('div', 'seccion-head'); c.appendChild(el('h2', null, m.charAt(0).toUpperCase() + m.slice(1))); c.appendChild(el('span', 'linea')); sitio.appendChild(c); }
            sitio.appendChild(tarjeta(n));
        });
        if (!l.length) sitio.appendChild(el('p', 'grupo-desc', lista.length ? 'Ninguno con ese filtro.' : desde ? 'No hay ningún cambio anotado desde ese día.' : 'No hay ningún cambio anotado en esta época.'));
    }

    /* Ver solo una norma: primero las que más cambian */
    var que = $('nov-norma'), sitioEpocas = $('nov-epocas');
    function leyes() {
        var siglas = {}, veces = {}; lista.forEach(function (n) { n.cambia.forEach(function (c) { siglas[c.norma] = c.sigla; veces[c.norma] = (veces[c.norma] || 0) + 1; }); });
        var claves = Object.keys(siglas).filter(function (k) { return !PARTES || parte === 'las dos' || parteDe(k) === parte; }).sort(function (a, b) { return (b === LGSS) - (a === LGSS) || veces[b] - veces[a] || siglas[a].localeCompare(siglas[b], 'es'); });
        while (que.options.length > 1) que.remove(1);
        if (elegida && !siglas[elegida]) { siglas[elegida] = nombres[elegida]; veces[elegida] = 0; claves.push(elegida); }      // elegida en otra época
        claves.forEach(function (k) { nombres[k] = siglas[k]; var o = el('option', null, siglas[k] + ' (' + veces[k] + ')'); o.value = k; que.appendChild(o); });
        que.value = elegida;
    }
    var nombres = {}, LGSS = 'BOE-A-2015-11724';
    /* Específica / General / Las dos */
    if (PARTES) {
        var selP = $('nov-parte'); selP.hidden = false;
        [['especifica', 'Específica'], ['general', 'General'], ['las dos', 'Las dos']].forEach(function (x) {
            var b = el('button', 'nov-parte-b', x[1]); b.type = 'button'; b.dataset.p = x[0]; b.setAttribute('aria-pressed', String(parte === x[0]));
            b.addEventListener('click', function () { parte = x[0]; S.set('novedades-parte', parte); selP.querySelectorAll('button').forEach(function (y) { y.setAttribute('aria-pressed', String(y === b)); }); if (elegida && parte !== 'las dos' && parteDe(elegida) !== parte) elegida = ''; leyes(); pintar(); chipsLeyes(); });
            selP.appendChild(b);
        });
    }
    function ver(e) {
        epoca = e; lista = e ? e.lista : todas.filter(function (n) { return (n.fecha || '') >= desde; }); leyes(); pintar(); chipsLeyes();
        sitioEpocas.querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-pressed', String(epocas[i] === e)); });
        $('nov-rapidos').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(!e && b.dataset.f === desde)); });
    }
    epocas.forEach(function (e) { var b = el('button', 'nov-epoca', e.texto); b.type = 'button'; b.appendChild(el('span', null, String(e.lista.length))); b.addEventListener('click', function () { ponDesde(''); ver(e); }); sitioEpocas.appendChild(b); });
    sitioEpocas.hidden = epocas.length < 2;
    var deTodas = {}; epocas.forEach(function (e) { e.lista.forEach(function (n) { n.cambia.forEach(function (c) { deTodas[c.norma] = 1; }); }); }); $('nov-filtro').hidden = Object.keys(deTodas).length < 2;
    que.addEventListener('change', function () { elegida = que.value; pintar(); chipsLeyes(); }); $('nov-citadas').addEventListener('change', function (e) { citadas = e.target.checked; pintar(); });

    /* «Desde el día…»: todas las novedades (recientes y de antes) publicadas desde esa fecha; el antes y el ahora se comparan con esa fecha */
    var todas = recientes.concat(anteriores), campo = $('nov-desde'), aIso = function (f) { return f ? f.slice(0, 4) + '-' + f.slice(4, 6) + '-' + f.slice(6, 8) : ''; };
    var haceDias = function (d) { var x = new Date(Date.now() - d * 86400000); return String(x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate()); };
    function ponDesde(f) { desde = f; campo.value = aIso(f); S.set('novedades-desde', f); document.body.classList.toggle('nov-con-desde', !!f); }
    campo.addEventListener('change', function () { var f = campo.value.replace(/-/g, ''); if (/^\d{8}$/.test(f)) { ponDesde(f); ver(null); } else { ponDesde(''); ver(epocas[0]); } });
    [['Última semana', 7], ['Último mes', 30], ['3 meses', 91], ['Este año', 0]].forEach(function (r) {
        var b = el('button', 'nov-rapido', r[0]); b.type = 'button'; b.dataset.f = r[1] ? haceDias(r[1]) : ahora.getFullYear() + '0101';
        b.addEventListener('click', function () { ponDesde(b.dataset.f); ver(null); }); $('nov-rapidos').appendChild(b);
    });
    var quitar = el('button', 'btn-link nov-quitar', 'Quitar fecha'); quitar.type = 'button'; quitar.addEventListener('click', function () { ponDesde(''); ver(epocas[0]); }); $('nov-rapidos').appendChild(quitar);
    var tBusca; $('nov-buscar').addEventListener('input', function (e) { clearTimeout(tBusca); tBusca = setTimeout(function () { busca = sinAcento(e.target.value.trim()); pintar(); }, 150); });

    /* En el móvil el panel se pliega; el botón dice qué filtros hay puestos */
    $('nov-plegar').addEventListener('click', function () { var pl = $('nov-panel').classList.toggle('plegado'); this.setAttribute('aria-expanded', String(!pl)); });
    function activos() {
        var l = []; if (desde) l.push('desde el ' + fecha(desde, { day: 'numeric', month: 'short' })); else if (epoca) l.push(epoca.texto.toLowerCase());
        if (elegida) l.push(nombres[elegida] || ''); if (citadas) l.push('en preguntas'); if (busca) l.push('«' + busca + '»');
        $('nov-activos').textContent = l.length ? '· ' + l.join(' · ') : '';
    }
    /* Las leyes que más cambian, como botones; y el resumen de lo que se ve */
    function chipsLeyes() {
        var sitioL = $('nov-leyes'), veces = {}, siglas = {};
        lista.forEach(function (n) { n.cambia.forEach(function (c) { siglas[c.norma] = c.sigla; veces[c.norma] = (veces[c.norma] || 0) + 1; }); });
        var claves = Object.keys(veces).filter(function (k) { return !PARTES || parte === 'las dos' || parteDe(k) === parte; }).sort(function (a, b) { return (b === LGSS) - (a === LGSS) || veces[b] - veces[a]; }).slice(0, 10);
        while (sitioL.firstChild) sitioL.removeChild(sitioL.firstChild);
        sitioL.hidden = claves.length < 2;
        claves.forEach(function (k) {
            var b = el('button', 'nov-ley', siglas[k]); b.type = 'button'; b.appendChild(el('span', null, String(veces[k]))); b.setAttribute('aria-pressed', String(elegida === k));
            b.addEventListener('click', function () { elegida = elegida === k ? '' : k; que.value = elegida; pintar(); chipsLeyes(); }); sitioL.appendChild(b);
        });
    }
    function resumen(l) {
        var r = $('nov-resumen'), leyesV = {}, arts = 0, enPreg = 0, futuras = 0;
        l.forEach(function (n) { if (n.vigor > hoy) futuras++; n.cambia.filter(entra).forEach(function (c) { leyesV[c.norma] = 1; arts += c.arts.length; enPreg += c.arts.filter(function (a) { return a[4]; }).length; }); });
        while (r.firstChild) r.removeChild(r.firstChild);
        [[l.length, l.length === 1 ? 'disposición' : 'disposiciones'], [Object.keys(leyesV).length, 'leyes tocadas'], [arts, 'artículos'], [enPreg, 'en las preguntas', 'preg'], [futuras, 'aún sin entrar en vigor', 'fut']].forEach(function (x) {
            var d = el('div', 'nov-dato' + (x[2] ? ' ' + x[2] : '')); d.appendChild(el('strong', null, String(x[0]))); d.appendChild(el('span', null, x[1])); r.appendChild(d);
        });
        if (desde) r.appendChild(el('p', 'nov-desde-aviso', 'Desde el ' + fecha(desde) + '. Al ver qué cambia, se compara el texto de ese día con el de ahora.'));
    }

    /* El antes y el ahora de un artículo, con la API de datos abiertos del BOE (como el Comparador del BOE) */
    var API = 'https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/', bloques = {}, PERMITIDAS = /^(P|BR|INS|DEL|STRONG|B|EM|I|U|SUB|SUP|TABLE|THEAD|TBODY|TR|TD|TH|UL|OL|LI|SPAN|DIV|BLOCKQUOTE)$/;
    function versiones(normaId, bloque) {
        var k = normaId + '#' + bloque;
        if (!bloques[k]) bloques[k] = fetch(API + encodeURIComponent(normaId) + '/texto/bloque/' + encodeURIComponent(bloque), { headers: { Accept: 'application/xml' } })
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
            .then(function (t) {
                var d = new DOMParser().parseFromString(t, 'text/xml');
                if (d.getElementsByTagName('parsererror').length) throw new Error('XML');
                return Array.prototype.map.call(d.getElementsByTagName('version'), function (v) {
                    var h = ''; Array.prototype.forEach.call(v.childNodes, function (c) { h += c.nodeType === 1 ? new XMLSerializer().serializeToString(c) : c.nodeType === 3 ? c.textContent : ''; });
                    return { pub: v.getAttribute('fecha_publicacion') || '', vig: v.getAttribute('fecha_vigencia') || '', html: h.replace(/ xmlns="[^"]*"/g, '').trim() };
                });      // la más antigua primero
            }).catch(function (e) { delete bloques[k]; throw e; });
        return bloques[k];
    }
    function limpio(html) {      // solo marcas de texto: nada de scripts ni atributos
        var d = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html').body.firstChild;
        (function pasa(n) { Array.prototype.slice.call(n.children).forEach(function (c) { pasa(c); if (!PERMITIDAS.test(c.tagName)) c.replaceWith.apply(c, c.childNodes); else Array.prototype.slice.call(c.attributes).forEach(function (a) { if (a.name !== 'class' && a.name !== 'colspan' && a.name !== 'rowspan') c.removeAttribute(a.name); }); }); })(d);
        return d.innerHTML;
    }
    function comparar(normaId, a, li, boton) {
        var abierto = li.querySelector('.nov-diff');
        if (abierto) { abierto.remove(); boton.setAttribute('aria-expanded', 'false'); boton.textContent = 'Ver qué cambia'; return; }
        var caja = el('div', 'nov-diff'); caja.appendChild(el('p', 'nov-cargando', 'Buscando el texto en el BOE…')); li.appendChild(caja);
        boton.setAttribute('aria-expanded', 'true'); boton.textContent = 'Ocultar cambios';
        versiones(normaId, a[0]).then(function (vs) {
            caja.textContent = '';
            if (!vs.length) throw new Error('vacío');
            var nueva, vieja, f = li.dataset.fecha, i;
            if (desde) { nueva = vs.length - 1; for (i = vs.length - 1; i >= 0 && vs[i].pub >= desde; i--); vieja = i; }
            else { for (i = 0; i < vs.length && vs[i].pub < f; i++); nueva = i; vieja = i - 1; }
            if (nueva >= vs.length || (desde && vieja === nueva)) { caja.appendChild(el('p', 'nov-pendiente', desde ? 'Este artículo no ha cambiado desde ese día en el texto del BOE.' : 'El BOE todavía no ha puesto al día el texto de este artículo: aún no se puede comparar.')); return; }
            var antes = vieja >= 0 ? vs[vieja] : null, ahoraV = vs[nueva], marcas = window.__otdBoeDiff ? (antes ? window.__otdBoeDiff.blocks(antes.html, ahoraV.html, 'word') : '<ins>' + ahoraV.html + '</ins>') : ahoraV.html;
            var cab = el('div', 'nov-diff-cab'), pest = el('div', 'nov-diff-pest'), cuerpo = el('div', 'nov-diff-texto'), vistas = { 'Cambios': marcas, 'Antes': antes ? antes.html : '', 'Ahora': ahoraV.html };
            cab.appendChild(el('span', 'nov-diff-de', antes ? 'Texto en vigor desde el ' + fecha(antes.vig) + ' → desde el ' + fecha(ahoraV.vig) : 'Artículo nuevo, en vigor desde el ' + fecha(ahoraV.vig)));
            var ley = el('span', 'nov-leyenda'); ley.appendChild(el('del', null, 'se quita')); ley.appendChild(el('ins', null, 'se añade')); cab.appendChild(ley);
            Object.keys(vistas).forEach(function (k, j) {
                if (!vistas[k]) return;
                var b = el('button', 'nov-pest', k); b.type = 'button'; b.setAttribute('aria-pressed', String(!j));
                b.addEventListener('click', function () { pest.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); cuerpo.innerHTML = limpio(vistas[k]); });
                pest.appendChild(b);
            });
            cuerpo.innerHTML = limpio(marcas);
            var n = (marcas.match(/<(ins|del)>/g) || []).length; if (antes) cab.appendChild(el('span', 'nov-cuenta', n === 1 ? '1 cambio' : n + ' cambios'));
            caja.appendChild(cab); caja.appendChild(pest); caja.appendChild(cuerpo);
            var primera = cuerpo.querySelector('ins, del'); if (primera) cuerpo.scrollTop = Math.max(0, primera.offsetTop - 60);      // al primer cambio
        }).catch(function () { caja.textContent = ''; caja.appendChild(el('p', 'nov-pendiente', 'No se ha podido traer el texto del BOE (¿sin conexión?). Prueba otra vez o ábrelo en boe.es.')); });
    }

    /* Qué se mira, y si hace días que no se puede */
    var B = window.SUPC1_BOE || {}, mirado = String(B.mirado || '').replace(/-/g, ''), normas = (window.NORMAS || []).map(function (n) { return n.siglas[0]; }), suyas = (window.NORMAS || []).map(function (n) { return n.boe; });
    normas = normas.filter(function (_, i) { return (B.fuera || []).indexOf(suyas[i]) === -1; });
    Object.keys(B.citadas || {}).forEach(function (k) { var b = B.citadas[k]; if (b && suyas.indexOf(b) === -1 && (B.fuera || []).indexOf(b) === -1) { suyas.push(b); normas.push(k); } });
    $('nov-partes').textContent = B.partes === 'todas' ? 'que citan los supuestos' : 'de la parte ' + (B.partes === 'general' ? 'general' : 'específica');
    if (normas.length) $('nov-normas').textContent = normas.join(' · ');
    if (mirado && Date.now() - dia(mirado).getTime() > 12 * 86400000) { $('nov-parado').hidden = false; $('nov-parado').textContent = 'Desde el ' + fecha(mirado) + ' no se ha podido mirar el BOE: puede faltar algo.'; }
    var pedida = decodeURIComponent(location.hash.slice(1)), guardada = S.get('novedades-desde', '');
    var deHash = epocas.filter(function (e) { return pedida && e.lista.some(function (n) { return n.codigo === pedida; }); })[0];
    if (!deHash && /^\d{8}$/.test(guardada)) { ponDesde(guardada); ver(null); } else ver(deHash || epocas[0]); S.set('novedades-vistas', recientes.map(function (n) { return n.codigo; }));
    if (location.hash) { var d = $(location.hash.slice(1)); if (d) d.scrollIntoView(); }
})();
