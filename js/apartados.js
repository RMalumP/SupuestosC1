/* Apartados de la web: quita de la vista lo que se ha ocultado en el editor («Apartados de la web») y añade los
   propios. Lee el bloque APARTADOS de datos/supuestos-datos.js. Va al final de la página y ANTES de los demás
   scripts, para que Mi estudio ya encuentre sus pestañas. Lo ocultado se queda en la página, solo que no se ve:
   así los scripts que lo rellenan no se enteran. */
(function () {
    'use strict';
    var A = window.SUPC1_APARTADOS; if (!A) return;
    var todos = function (q) { return Array.prototype.slice.call(document.querySelectorAll(q)); };
    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; }

    var estilo = el('style'); estilo.textContent = '.apartado-oculto{display:none!important}'; document.head.appendChild(estilo);
    todos('[data-apartado]').forEach(function (e) { if ((A.ocultos || []).indexOf(e.dataset.apartado) !== -1) e.classList.add('apartado-oculto'); });

    /* ── los propios ── */
    var raiz = document.documentElement.dataset.raiz || '', aqui = document.body.dataset.pagina || '';
    var fuera = function (u) { return /^https?:/i.test(u); }, vale = function (u) { return fuera(u) || /^(?!\/)[\w.\/-]+([?#][^\s<>"':]*)?$/.test(u || ''); };
    function enlazar(a, u) { a.href = fuera(u) ? u : raiz + u; if (fuera(u)) { a.target = '_blank'; a.rel = 'noopener'; } }
    function cabecera(t) { var c = el('div', 'seccion-head'); c.appendChild(el('h2', '', t)); c.appendChild(el('span', 'linea')); return c; }
    function tarjeta(x) {
        var con = vale(x.enlace), a = el(con ? 'a' : 'div', 'supuesto-card propio'), d = el('div', 'desc', x.texto); if (con) enlazar(a, x.enlace);
        d.style.whiteSpace = 'pre-line'; a.appendChild(el('div', 'exp-number', x.letra || '★')); a.appendChild(el('h2', '', x.titulo)); a.appendChild(d); if (con) a.appendChild(el('div', 'go', (x.boton || 'Ver') + ' →')); return a;
    }
    function bloque(x) {
        var c = el('div', 'apartado-propio'); c.appendChild(cabecera(x.titulo));
        String(x.texto || '').split(/\n\s*\n/).forEach(function (t) { if (!t.trim()) return; var p = el('p', '', t.trim()); p.style.cssText = 'white-space:pre-line;line-height:1.6;margin:0 0 14px;max-width:70ch'; c.appendChild(p); });
        if (vale(x.enlace)) { var a = el('a', 'back-link boton', x.boton || 'Abrir'); enlazar(a, x.enlace); c.appendChild(a); } return c;
    }
    var secciones = {};
    (A.propios || []).forEach(function (x) {
        var s = String(x.sitio).split(':'), donde; if (x.oculto || s[0] !== aqui) return;
        if (aqui === 'portada') {
            donde = document.querySelector('[data-sitio="' + x.sitio + '"]');
            if (!donde) {                                             // sección nueva: las que se llaman igual van juntas
                donde = secciones[x.seccion]; if (!donde) {
                    var ultima = document.querySelector('[data-sitio="portada:otras-herramientas"]'), cab = cabecera(x.seccion || x.titulo);
                    donde = secciones[x.seccion] = el('div', 'supuestos-grid'); donde.dataset.sitio = 'propia'; ultima.parentNode.insertBefore(cab, ultima.previousElementSibling); ultima.parentNode.insertBefore(donde, cab.nextSibling);
                }
            }
            donde.appendChild(tarjeta(x));
        } else if (x.sitio === 'estudio:nueva') {
            var p = el('section', 'pestana'), l = todos('.pestana'); p.id = 'propio-' + x.id; p.dataset.titulo = x.titulo; p.appendChild(bloque(x)); l[l.length - 1].after(p);
        } else {
            donde = aqui === 'estudio' ? document.getElementById(s[1]) : document.querySelector('[data-sitio="' + x.sitio + '"]');
            if (donde && aqui === 'estudio') donde.appendChild(bloque(x)); else if (donde) donde.parentNode.insertBefore(bloque(x), donde);
        }
    });

    /* Una sección de la portada a la que no le queda ninguna tarjeta se va entera, con su título */
    todos('.supuestos-grid[data-sitio]').forEach(function (g) {
        if (g.querySelector('.supuesto-card:not(.apartado-oculto)')) return;
        g.classList.add('apartado-oculto'); if (g.previousElementSibling) g.previousElementSibling.classList.add('apartado-oculto');
    });
})();
