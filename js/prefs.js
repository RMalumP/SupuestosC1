/* Preferencias de visualización (tema y tamaño de letra).
   Se carga en el <head> y sin «defer» para aplicarlas antes de pintar la
   página y evitar el parpadeo de claro a oscuro. */
(function () {
    var d = document.documentElement;
    var S = window.SupC1 = window.SupC1 || {};
    S.get = function (k, def) {
        try { var v = localStorage.getItem('supc1:' + k); return v === null ? def : JSON.parse(v); }
        catch (e) { return def; }
    };
    S.set = function (k, v) { try { localStorage.setItem('supc1:' + k, JSON.stringify(v)); } catch (e) {} };
    S.del = function (k) { try { localStorage.removeItem('supc1:' + k); } catch (e) {} };
    // Huella corta de un texto (identifica preguntas y zonas subrayadas igual en todas las páginas)
    S.huella = function (t) {
        t = String(t);
        var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
        for (var i = 0; i < t.length; i++) {
            var c = t.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
    };
    /* ── Banco personal y repaso ──
       Una pregunta fallada vuelve a tocar al día siguiente y, cada vez que se acierta cuando toca, a los 3, 7 y
       15 días; al acertarla la cuarta vez sale del banco. «ok» son las veces que lleva y «prox», desde cuándo toca
       (las guardadas antes de esto no lo tienen: tocan ya). */
    S.REPASO = [1, 3, 7, 15];
    S.banco = function () {
        var b = S.get('banco', null) || {};
        ['falladas', 'marcadas', 'notas', 'favoritas', 'subrayados', 'impugnaciones', 'borradas'].forEach(function (c) { b[c] = b[c] || {}; });
        return b;
    };
    S.dentroDe = function (dias) { var h = new Date(); return new Date(h.getFullYear(), h.getMonth(), h.getDate() + dias).getTime(); };
    S.toca = function (f, cuando) { return !(f.prox > (cuando || Date.now())); };
    // Las falladas que tocan hoy, las que llevan más tiempo esperando primero
    S.paraHoy = function (b) {
        var fa = (b || S.banco()).falladas;
        return Object.keys(fa).filter(function (k) { return S.toca(fa[k]); }).sort(function (x, y) { return (fa[x].prox || 0) - (fa[y].prox || 0); });
    };
    // Pide al navegador que no borre los datos por falta de sitio. Firefox pregunta a la persona, así que ahí solo se pide al guardar una copia
    S.conservar = function () {
        var n = navigator.storage;
        if (n && n.persist && n.persisted) n.persisted().then(function (ya) { if (!ya) return n.persist(); }).catch(function () {});
    };
    S.setTema = function (oscuro) {
        if (oscuro) d.setAttribute('data-tema', 'oscuro'); else d.removeAttribute('data-tema');
        S.set('tema', oscuro ? 'oscuro' : 'claro');
        var m = document.querySelector('meta[name="theme-color"]');
        if (m) m.setAttribute('content', oscuro ? '#1d1511' : '#3d2a20');
    };
    S.setFuente = function (f) {
        if (f && f !== 'normal') d.setAttribute('data-fuente', f); else d.removeAttribute('data-fuente');
        S.set('fuente', f || 'normal');
    };
    // Sin elección propia se sigue el tema del sistema (claro u oscuro) y se
    // cambia con él; en cuanto la persona elige uno en la app, manda el suyo.
    var sistema = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    S.temaElegido = function () { return S.get('tema', null) !== null; };
    function aplicarTema() {
        var t = S.get('tema', null);
        var oscuro = t === 'oscuro' || (t === null && !!(sistema && sistema.matches));
        if (oscuro) d.setAttribute('data-tema', 'oscuro'); else d.removeAttribute('data-tema');
        var m = document.querySelector('meta[name="theme-color"]');
        if (m) m.setAttribute('content', oscuro ? '#1d1511' : '#3d2a20');
        return oscuro;
    }
    aplicarTema();
    if (sistema) {
        var cambio = function () { if (!S.temaElegido()) aplicarTema(); };
        if (sistema.addEventListener) sistema.addEventListener('change', cambio); else if (sistema.addListener) sistema.addListener(cambio);
    }
    var f = S.get('fuente', 'normal');
    if (f !== 'normal') d.setAttribute('data-fuente', f);

    // Al imprimir se usa siempre el tema claro: en oscuro las tarjetas salían
    // con fondo negro en el papel. Al terminar vuelve el tema que hubiera.
    var oscuroAntesDeImprimir = false;
    window.addEventListener('beforeprint', function () {
        // (puede llegar dos veces seguidas: solo se apunta si de verdad estaba en oscuro)
        if (d.getAttribute('data-tema') === 'oscuro') { oscuroAntesDeImprimir = true; d.removeAttribute('data-tema'); }
    });
    window.addEventListener('afterprint', function () {
        if (oscuroAntesDeImprimir) d.setAttribute('data-tema', 'oscuro');
        oscuroAntesDeImprimir = false;
    });
})();
