/* Página «Impugnaciones»: pestaña «Resueltas» (las contestadas desde el editor o marcadas en la hoja)
   y pestaña «Foro» (un hilo por impugnación = una Issue de GitHub).
   Las resueltas se leen de la hoja pública; el foro, de la API pública de GitHub; escribir pasa por un Apps Script. */
(function () {
    'use strict';
    var C = window.SUPC1_IMPUG, S = window.SupC1;
    var $ = function (id) { return document.getElementById(id); };
    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function vaciar(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    function decir(t) { $('imp-estado').textContent = t || ''; $('imp-estado').hidden = !t; }
    if (!C || !C.activa) { decir('Las impugnaciones no están activadas.'); $('imp-carga').hidden = true; return; }
    var g = function (f, k) { var v = S.col(f, C.cols[k]); return v == null ? '' : String(v); };
    var contestada = function (f) { return S.respuestaImpug(f, C.cols); };
    var imp = [], foro = {}, propios = S.get('impug-foro-local', []);
    // Los mensajes que acabas de enviar se enseñan unos minutos mientras GitHub los devuelve; después solo vale lo que hay en GitHub
    // (si no, un comentario borrado allí seguiría viéndose aquí).
    function podarPropios() { var l = Date.now() - 180000; propios = propios.filter(function (p) { return (p.t || 0) > l; }); S.set('impug-foro-local', propios); }
    podarPropios();

    // Lo que se haya ocultado en el editor («Apartados de la web»; js/apartados.js)
    var sin = function (id) { return $(id).classList.contains('apartado-oculto'); }, sinForo = sin('tab-foro'), sinPub = sin('tab-pub');
    var texto = '', supuesto = '', abiertos = {}, borradores = {};
    // Hasta cuándo se ha leído cada hilo en este navegador. Quien entra por primera vez no tiene nada «nuevo»
    var vistos = S.get('impug-vistos', null); if (!vistos) { vistos = { desde: Date.now() }; S.set('impug-vistos', vistos); }

    function mostrar(foroVisible) {
        $('imp-pub').hidden = foroVisible; $('imp-foro').hidden = !foroVisible;
        [['tab-pub', !foroVisible], ['tab-foro', foroVisible]].forEach(function (x) { $(x[0]).setAttribute('aria-selected', String(x[1])); $(x[0]).tabIndex = x[1] ? 0 : -1; });
    }
    var ir = function (foroVisible) { history.replaceState(null, '', foroVisible ? '#foro' : location.pathname + location.search); mostrar(foroVisible); };
    $('tab-pub').addEventListener('click', function () { ir(false); });
    $('tab-foro').addEventListener('click', function () { ir(true); });
    $('tab-pub').parentNode.hidden = sinForo && sinPub;
    $('tab-pub').parentNode.addEventListener('keydown', function (e) { if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !sinForo && !sinPub) { var foro = $('imp-foro').hidden; ir(foro); $(foro ? 'tab-foro' : 'tab-pub').focus(); } });
    mostrar(!sinForo && (sinPub || location.hash.indexOf('#foro') === 0));
    $('imp-buscar').addEventListener('input', function (e) { texto = llano(e.target.value); pintar(); });
    $('imp-sup').addEventListener('change', function (e) { supuesto = e.target.value; pintar(); });
    $('imp-actualizar').addEventListener('click', cargar);

    // Identificador del hilo: la columna ID o, en las impugnaciones antiguas sin ID, uno estable sacado de la fecha y el texto
    function idDe(f) { var i = g(f, 'id').trim(); return /^[A-Za-z0-9]{6,40}$/.test(i) ? i : 'F' + S.huella(g(f, 'fecha') + '|' + g(f, 'texto')); }
    function autor(f) {
        var n = g(f, 'nombre').trim();
        return (S.esSi(S.col(f, C.cols.publico)) && n && n !== C.anonimo) ? n : 'Anónimo';
    }
    function detalle(f) {
        var p = S.parsePregunta(g(f, 'pregunta'));
        return { sup: g(f, 'supuesto'), n: p.n, q: p.q, ops: p.ops, correcta: g(f, 'correcta'), marcada: g(f, 'marcada'), texto: g(f, 'texto'),
                 autor: autor(f), resp: contestada(f).respuesta, estado: contestada(f).resuelta ? 'Resuelta' : 'Pendiente' };
    }
    var llano = function (t) { return S.normHoja(t); };
    function cara(nombre, admin) {
        var l = nombre === 'Anónimo' ? ['?'] : nombre.trim().split(/\s+/).slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }), k = 0, i;
        for (i = 0; i < nombre.length; i++) k = (k + nombre.charCodeAt(i)) % 3;
        var c = el('span', 'imp-cara ' + (admin ? 'admin' : nombre === 'Anónimo' ? 'c3' : 'c' + k), admin ? '★' : l.join('')); c.setAttribute('aria-hidden', 'true'); return c;
    }
    // «Marca temporal» de la hoja («12/9/2026 10:22:33»): solo el día
    function dia(f) { return g(f, 'fecha').trim().split(/[ ,]/)[0]; }
    var donde = function (f) { var n = S.parsePregunta(g(f, 'pregunta')).n; return [g(f, 'supuesto'), n && 'pregunta ' + n].filter(Boolean).join(' · '); };
    function suave(txt, al) { var b = el('button', 'imp-suave', txt); b.type = 'button'; b.addEventListener('click', al); return b; }
    // Lo impugnado, lo alegado y lo contestado. Dentro de un hilo la pregunta ya está en su cabecera
    function cuerpo(c, f, enHilo) {
        var p = S.parsePregunta(g(f, 'pregunta')), r = contestada(f);
        if (p.q && !enHilo) c.appendChild(el('p', 'imp-preg', p.q));
        c.appendChild(el('p', 'imp-alega', g(f, 'texto')));
        if (r.respuesta) { var d = el('div', 'imp-resp'); d.appendChild(el('b', null, 'Respuesta')); d.appendChild(document.createTextNode(r.respuesta)); c.appendChild(d); }
        var pie = el('div', 'imp-pie'); pie.appendChild(suave('Ver la pregunta completa', function () { S.detalleImpug(detalle(f)); })); c.appendChild(pie); return pie;
    }
    var estado = function (f) { var si = contestada(f).resuelta; return el('span', 'imp-chip' + (si ? ' ok' : ''), si ? '✔ Resuelta' : 'Pendiente'); };
    function tarjeta(f) {
        var c = el('article', 'imp-ficha'), cab = el('div', 'imp-cab'), t = el('div'), n = mensajesDe(idDe(f)).length;
        t.appendChild(el('div', 'imp-quien', autor(f))); t.appendChild(el('div', 'imp-donde', [donde(f), dia(f)].filter(Boolean).join(' · ')));
        cab.appendChild(cara(autor(f))); cab.appendChild(t); cab.appendChild(estado(f)); c.appendChild(cab);
        var pie = cuerpo(c, f);
        if (!sinForo) pie.appendChild(suave(n ? n + (n === 1 ? ' comentario' : ' comentarios') + ' en el foro' : 'Comentar en el foro', function () { abrirHilo(idDe(f)); }));
        return c;
    }
    function abrirHilo(id) {
        texto = supuesto = $('imp-buscar').value = $('imp-sup').value = ''; abiertos[id] = true; ir(true); pintar();
        var h = $('hilo-' + id); if (h) { h.scrollIntoView({ block: 'start' }); h.querySelector('summary').focus({ preventScroll: true }); }
    }
    // El foro incluye también las marcadas como «Publicar», aunque aún no estén resueltas
    function delForo() { return imp.filter(function (f) { return contestada(f).resuelta || S.esSi(S.col(f, C.cols.publico)); }).reverse(); }
    function resueltas() { return imp.filter(function (f) { return contestada(f).resuelta; }).reverse(); }

    function coincide(f) {
        return (!supuesto || g(f, 'supuesto') === supuesto) && (!texto || llano([donde(f), g(f, 'pregunta'), g(f, 'texto'), autor(f), contestada(f).respuesta].join(' ')).indexOf(texto) !== -1);
    }
    function vacio(cont, titulo, que) { var v = el('div', 'imp-vacio'); v.appendChild(el('strong', null, titulo)); v.appendChild(el('span', null, que)); cont.appendChild(v); }
    var nada = function (cont) { vacio(cont, 'Ninguna coincide', 'Prueba con otra palabra o elige todos los supuestos.'); };
    function pintarPub() {
        var cont = $('imp-pub'), r = resueltas(), v = r.filter(coincide); vaciar(cont); $('n-pub').textContent = r.length || '';
        if (!r.length) return vacio(cont, 'Todavía no hay ninguna resuelta', 'Cuando se conteste una impugnación, saldrá aquí con su respuesta.');
        if (!v.length) return nada(cont);
        v.forEach(function (f) { cont.appendChild(tarjeta(f)); });
    }
    // El filtro de supuestos solo sale si hay de más de uno
    function pintarFiltros() {
        var l = delForo(), s = $('imp-sup'), nombres = l.map(function (f) { return g(f, 'supuesto'); }).filter(function (n, i, a) { return n && a.indexOf(n) === i; }).sort(function (a, b) { return a.localeCompare(b, 'es', { numeric: true }); });
        while (s.options.length > 1) s.remove(1);
        nombres.forEach(function (n) { var o = el('option', null, n); o.value = n; s.appendChild(o); });
        if (nombres.indexOf(supuesto) === -1) supuesto = ''; s.value = supuesto; s.hidden = nombres.length < 2; $('imp-filtros').hidden = l.length < 2;
    }
    function pintar() { pintarFiltros(); pintarPub(); if (!sinForo) pintarForo(); }

    // Hilos del foro = Issues de GitHub con la etiqueta del foro; el ID de la impugnación va en el título: «[ID] …»
    function api(ruta, pagina, acum) {
        pagina = pagina || 1; acum = acum || [];
        return fetch('https://api.github.com/repos/' + C.repo + ruta + (ruta.indexOf('?') < 0 ? '?' : '&') + 'per_page=100&page=' + pagina, { headers: { Accept: 'application/vnd.github+json' } })
            .then(function (r) { if (!r.ok) throw new Error('github ' + r.status); return r.json(); })
            .then(function (j) { acum = acum.concat(j); return (j.length === 100 && pagina < 5) ? api(ruta, pagina + 1, acum) : acum; });
    }
    // Un comentario crudo ({b: cuerpo, u: autor, t: ISO}) → mensaje del foro.
    // Los mensajes de la web los publica el script con la cuenta del administrador y empiezan por «**Nombre**»;
    // los comentarios escritos a mano en GitHub (sin ese encabezado) son los del administrador.
    function aMensaje(b, u, fecha) {
        var m = /^\*\*([^\n]*?)\*\*\n\n([\s\S]*)$/.exec(b || ''), t = Date.parse(fecha) || 0;
        var admin = !m && u && u.toLowerCase() === C.repo.split('/')[0].toLowerCase();
        return admin ? { n: 'Administrador', m: b || '', admin: true, t: t } : m ? { n: m[1] || 'Anónimo', m: m[2], t: t } : { n: u || 'GitHub', m: b || '', t: t };
    }
    // Lectura rápida: el Apps Script devuelve todos los hilos de una vez (caché de 10 s, sin el límite de GitHub).
    function cargarForoScript() {
        if (!C.foroScriptUrl) return Promise.reject(new Error('sin script'));
        return fetch(C.foroScriptUrl + (C.foroScriptUrl.indexOf('?') < 0 ? '?' : '&') + 'accion=foro&_=' + Math.floor(Date.now() / 10000))
            .then(function (r) { return r.json(); })
            .then(function (j) {
                if (!j || !j.ok || !j.hilos) throw new Error('script');
                var nuevo = {};
                Object.keys(j.hilos).forEach(function (id) {
                    var h = j.hilos[id]; nuevo[id] = { cerrado: !!h.cerrado, msgs: (h.msgs || []).map(function (x) { return aMensaje(x.b, x.u, x.t); }) };
                });
                foro = nuevo;
            });
    }
    // Respaldo: la API pública de GitHub (más lenta y con límite de consultas)
    function cargarForoGithub() {
        return api('/issues?state=all&labels=' + encodeURIComponent(C.etiquetaForo)).then(function (issues) {
            var porNum = {}, nuevo = {};
            issues.forEach(function (i) {
                var m = /^\[([A-Za-z0-9]+)\]/.exec(i.title || '');
                if (m && !i.pull_request) { nuevo[m[1]] = { cerrado: i.state === 'closed' || !!i.locked, msgs: [] }; porNum[i.number] = nuevo[m[1]]; }
            });
            return api('/issues/comments?sort=created&direction=asc').then(function (cs) {
                cs.forEach(function (c) {
                    var n = /\/issues\/(\d+)$/.exec(c.issue_url || ''), h = n && porNum[n[1]]; if (!h) return;
                    h.msgs.push(aMensaje(c.body, c.user && c.user.login, c.created_at));
                });
                foro = nuevo;
            });
        });
    }
    function cargarForo(ok, ko) { cargarForoScript().catch(cargarForoGithub).then(ok, ko); }
    function mensajesDe(id) {
        var h = foro[id], ms = h ? h.msgs.slice() : [];
        ms.sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
        propios.filter(function (p) { return p.hilo === id && !ms.some(function (x) { return x.m === p.m; }); }).forEach(function (p) { ms.push({ n: p.n, m: p.m, local: true, t: p.t, fallo: !!p.fallo, ok: !!p.ok, p: p }); });
        return ms;
    }
    var ultimo = function (id) { return mensajesDe(id).reduce(function (t, m) { return Math.max(t, m.t || 0); }, 0); };
    var nuevos = function (id) { var v = Math.max(vistos[id] || 0, vistos.desde || 0); return mensajesDe(id).filter(function (m) { return !m.local && m.t > v; }).length; };
    function leido(id) { if (!nuevos(id)) return; vistos[id] = ultimo(id); S.set('impug-vistos', vistos); }
    function hace(t) {
        var m = Math.round((Date.now() - t) / 60000), h = Math.round(m / 60), d = Math.round(h / 24);
        return m < 1 ? 'ahora' : m < 60 ? 'hace ' + m + ' min' : h < 24 ? 'hace ' + h + ' h' : d < 7 ? 'hace ' + d + (d === 1 ? ' día' : ' días') : new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
    }
    // Primero los hilos con el mensaje más reciente; los que no tienen ninguno, como venían
    function pintarForo() {
        var cont = $('imp-foro'), todos = delForo(), r = todos.filter(coincide).map(function (f, i) { return { f: f, i: i, t: ultimo(idDe(f)) }; }).sort(function (a, b) { return b.t - a.t || a.i - b.i; });
        vaciar(cont); $('n-foro').textContent = todos.length || '';
        if (!todos.length) return vacio(cont, 'El foro todavía está vacío', 'Se abre un hilo cuando una impugnación se resuelve o se marca como «Publicar».');
        if (!r.length) return nada(cont);
        r.forEach(function (x) { cont.appendChild(hilo(x.f)); pintarMsgs(idDe(x.f)); });
    }
    function hilo(f) {
        var id = idDe(f), h = el('details', 'imp-ficha imp-hilo'), s = el('summary'), t = el('span', 'imp-tema'), p = S.parsePregunta(g(f, 'pregunta')), lleno = false; h.id = 'hilo-' + id;
        t.appendChild(el('strong', null, p.q || g(f, 'texto'))); t.appendChild(el('small')); s.appendChild(cara(autor(f))); s.appendChild(t); s.appendChild(el('span', 'imp-cuenta')); h.appendChild(s);
        function llenar() {
            if (lleno) return; lleno = true; var d = el('div', 'imp-dentro'); d.appendChild(estado(f)); cuerpo(d, f, true);
            var lista = el('div', 'imp-msgs'); lista.id = 'msgs-' + id; d.appendChild(lista);
            var cerrado = S.esSi(S.col(f, C.cols.cerrado)) || !!(foro[id] && foro[id].cerrado);
            d.appendChild(cerrado ? el('p', 'imp-cerrado', '🔒 Hilo cerrado') : C.foroScriptUrl && id ? formulario(id, f) : el('p', 'imp-cerrado', 'Responder no está disponible todavía.')); h.appendChild(d);
        }
        if (abiertos[id]) { llenar(); h.open = true; }
        h.addEventListener('toggle', function () { abiertos[id] = h.open; if (h.open) { llenar(); pintarMsgs(id); } });
        h.dataset.autor = autor(f); h.dataset.donde = donde(f); return h;
    }
    // Solo repinta los mensajes de un hilo (así no se pierde lo que se está escribiendo)
    function pintarMsgs(id) {
        var h = $('hilo-' + id); if (!h) return; var ms = mensajesDe(id), hay = nuevos(id), c = h.querySelector('.imp-cuenta'), u = ultimo(id), lista = $('msgs-' + id); vaciar(c);
        if (hay && !h.open) c.appendChild(el('span', 'imp-chip azul', hay + (hay === 1 ? ' nuevo' : ' nuevos')));
        c.appendChild(el('span', null, '💬 ' + ms.length)); c.setAttribute('aria-label', ms.length + (ms.length === 1 ? ' mensaje' : ' mensajes') + (hay ? ', ' + hay + ' sin leer' : ''));
        h.querySelector('.imp-tema small').textContent = [h.dataset.autor, h.dataset.donde, u && 'último mensaje ' + hace(u)].filter(Boolean).join(' · ');
        if (!lista || !h.open) return; vaciar(lista);
        if (!ms.length) lista.appendChild(el('p', 'imp-nadie', 'Nadie ha comentado todavía. Puedes ser quien empiece.'));
        ms.forEach(function (x) {
            var d = el('div', 'imp-msg' + (x.admin ? ' admin' : '') + (x.local ? ' mio' : '') + (x.fallo ? ' fallo' : '')), b = el('div', 'imp-globo'); d.appendChild(cara(x.n, x.admin)); d.appendChild(b); b.appendChild(el('b', null, x.n));
            if (x.local) b.appendChild(el('i', null, x.fallo ? x.p.limite ? 'hay demasiados mensajes ahora mismo; inténtalo más tarde' : 'no se pudo enviar' : x.ok ? 'enviado ✔' : 'enviando…'));
            else if (x.t) { var t = el('time', null, hace(x.t)); t.dateTime = new Date(x.t).toISOString(); t.title = new Date(x.t).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' }); b.appendChild(t); }
            b.appendChild(el('div', null, x.m)); if (x.fallo) b.appendChild(suave('Reintentar', function () { enviarMsg(x.p); }));
            lista.appendChild(d);
        });
        if (!$('imp-foro').hidden) leido(id);
    }
    function enviarMsg(p, fin) {
        p.fallo = p.limite = false; p.enviando = true; pintarMsgs(p.hilo);
        fetch(C.foroScriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ hilo: p.hilo, titulo: p.titulo, nombre: p.n, mensaje: p.m, web: p.web || '' }) })
            .then(function (r) { return r.json(); })
            .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'error'); p.t = Date.now(); delete p.enviando; p.ok = true; S.set('impug-foro-local', propios); pintarMsgs(p.hilo); refrescarMsgs(); })
            .catch(function (err) {
                p.fallo = true; p.limite = String(err && err.message) === 'limite'; delete p.enviando; S.set('impug-foro-local', propios); pintarMsgs(p.hilo);
            })
            .then(function () { if (fin) fin(); });
    }
    function formulario(id, fila) {
        var f = el('form', 'imp-redactar');
        var n = el('input'); n.type = 'text'; n.maxLength = 40; n.placeholder = 'Tu nombre (si no, Anónimo)'; n.value = S.get('impug-nombre', ''); n.setAttribute('aria-label', 'Nombre');
        var t = el('textarea'); t.rows = 3; t.maxLength = 1500; t.placeholder = 'Escribe un comentario…'; t.setAttribute('aria-label', 'Mensaje');
        var hp = el('input'); hp.type = 'text'; hp.name = 'web'; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.setAttribute('aria-hidden', 'true'); hp.style.cssText = 'position:absolute;left:-9999px;height:0;opacity:0';   // trampa para robots
        var b = el('button', null, 'Enviar'); b.type = 'submit';
        t.value = borradores[id] || ''; t.addEventListener('input', function () { borradores[id] = t.value; });
        f.appendChild(t); f.appendChild(n); f.appendChild(hp); f.appendChild(b);
        f.addEventListener('submit', function (e) {
            e.preventDefault();
            var m = t.value.trim(); if (!m || b.disabled) return;
            var nom = n.value.trim() || C.anonimo || 'Anónimo';
            var titulo = '[' + id + '] ' + g(fila, 'supuesto') + (S.parsePregunta(g(fila, 'pregunta')).n ? ' · pregunta ' + S.parsePregunta(g(fila, 'pregunta')).n : '');
            if (n.value.trim()) S.set('impug-nombre', n.value.trim());
            // El mensaje aparece al instante; el envío real sigue en segundo plano y el botón se bloquea unos segundos (evita duplicados)
            var p = { hilo: id, n: nom, m: m, t: Date.now(), titulo: titulo, web: hp.value };
            propios.push(p); S.set('impug-foro-local', propios); t.value = borradores[id] = ''; b.disabled = true;
            pintarMsgs(id);
            enviarMsg(p, function () { b.disabled = false; });
        });
        return f;
    }

    function cargar() {
        podarPropios();
        decir(); $('imp-carga').hidden = imp.length > 0; $('imp-actualizar').disabled = true;
        S.leerHoja(C.sheetId, C.hojaImpugnaciones, function (filas) {
            imp = filas; if (sinForo) return fin();
            cargarForo(function () { fin(); }, function () { foro = {}; fin('No se han podido leer los comentarios del foro. Prueba dentro de unos minutos.'); });
        }, function () { $('imp-carga').hidden = true; $('imp-actualizar').disabled = false; decir('No se han podido cargar las impugnaciones. Comprueba tu conexión y vuelve a intentarlo.'); });
    }
    // Refresco automático mientras la pestaña del foro está a la vista (solo los mensajes, no los formularios)
    function refrescarMsgs() {
        if (document.hidden || $('imp-foro').hidden) return;
        cargarForoScript().then(function () { podarPropios(); delForo().forEach(function (f) { pintarMsgs(idDe(f)); }); }).catch(function () { /* sin red: se intenta en el siguiente turno */ });
    }
    setInterval(refrescarMsgs, 15000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refrescarMsgs(); });
    function fin(aviso) { decir(aviso); $('imp-carga').hidden = true; $('imp-actualizar').disabled = false; pintar(); }
    cargar();
})();
