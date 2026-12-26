/* LA LEY HA CAMBIADO. app-uso.js lo carga al corregir, no antes, igual que app-comparar.js.
   En una pregunta que cita un artículo cambiado después de la fecha de su supuesto («Legislación a 5 de septiembre
   de 2026»), una línea en la motivación con enlace al BOE. Solo si el cambio ya está en vigor y nadie ha marcado
   en el editor que la pregunta sigue bien (window.NOVEDADES, en datos/normas-datos.js).
   Qué ha cambiado lo dice datos/boe-datos.js; sin ese archivo (sin conexión, archivo suelto) no sale nada.
   Es lo mismo que «_al_dia» de Py/puente_herramientas.py, «letras» de Py/respuestas_datos.py y «cambiados» de Py/novedades_datos.py (la prueba
   compara los dos): si se cambia uno, el otro también. */
(function (raiz, fabrica) {
    if (typeof module === 'object' && module.exports) module.exports = fabrica(null);
    else fabrica(raiz);
})(typeof self !== 'undefined' ? self : this, function (W) {
    'use strict';
    var MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
    var AL_DIA = new RegExp('(?:^|[^A-Za-zÀ-ÖØ-öø-ÿ0-9_])a (\\d{1,2})(?:\\.?º)? de (' + MESES.join('|') + ')(?: (?:de|del) (\\d{4}))?', 'i');
    var dosCifras = function (n) { return (n < 10 ? '0' : '') + n; };
    var aaaammdd = function (d) { return d.getFullYear() + dosCifras(d.getMonth() + 1) + dosCifras(d.getDate()); };

    // «Legislación a 5 de septiembre de 2026» → «20260905». Sin año, el último en que esa fecha ya había pasado
    function alDia(ambito, hoy) {
        var m = AL_DIA.exec(ambito || ''); if (!m) return '';
        var dia = dosCifras(MESES.indexOf(m[2].toLowerCase()) + 1) + dosCifras(+m[1]);
        return (m[3] || String(hoy.slice(0, 4) - (dia > hoy.slice(4) ? 1 : 0))) + dia;
    }
    var clave = function (norma, n) { return norma + '#' + n.toLowerCase().replace(/á/g, 'a'); };
    function porArticulo(boe) {
        var res = {};
        Object.keys((boe || {}).novedades || {}).forEach(function (k) {
            var x = boe.novedades[k];
            x.cambia.forEach(function (c) {
                c.arts.forEach(function (a) {
                    if (!a[3]) return;
                    var q = clave(c.norma, a[3]); res[q] = res[q] || [];
                    res[q].push({ bloque: a[0], fecha: x.fecha, desde: a[2] > x.fecha ? a[2] : x.fecha });
                });
            });
        });
        return res;
    }
    // De cada artículo citado, su último cambio posterior a la fecha del supuesto. hasta: solo los que ya valían ese día
    function cambiados(citas, fecha, cambios, hasta) {
        return citas.map(function (c) {
            var x = (cambios[clave(c.norma, c.n)] || []).filter(function (y) { return y.desde > fecha && !(y.desde > hasta); })
                .sort(function (y, z) { return y.fecha + y.desde < z.fecha + z.desde ? 1 : -1; })[0];
            return x && { norma: c.norma, sigla: c.sigla, n: c.n, bloque: x.bloque, fecha: x.fecha, desde: x.desde };
        }).filter(Boolean);
    }
    // Las letras y los números de una pregunta: con eso se anota que está revisada, y así corregir una coma o una tilde no quita la marca
    function letras(q) { return String(q || '').replace(/<[^>]*>/g, ' ').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase(); }
    if (!W) return { alDia: alDia, porArticulo: porArticulo, cambiados: cambiados, letras: letras };

    var S = W.SupC1; if (!S || !S.sup || !S.practica || !W.SUPC1_BOE) return;
    var cambios = porArticulo(W.SUPC1_BOE), hoy = aaaammdd(new Date());
    var enLetra = function (f) { return new Date(+f.slice(0, 4), f.slice(4, 6) - 1, +f.slice(6)).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }); };
    function revisada(c, k) { var m = ((W.NOVEDADES || {})[c.norma] || {}).revisadas || {}; return ((m[c.bloque] || {})[k] || '') >= c.fecha; }
    function linea(l) {
        var p = document.createElement('p'), aLaVez = l.every(function (c) { return c.desde === l[0].desde; }), suyo = S.sup.mezcla ? 'su' : 'este'; p.className = 'ley-cambiada';
        if (!aLaVez) p.append('Después de la fecha de ' + suyo + ' supuesto han cambiado ');
        l.forEach(function (c, i) {
            var a = document.createElement('a'); a.className = 'enlace-norma'; a.target = '_blank'; a.rel = 'noopener';
            a.href = 'https://www.boe.es/buscar/act.php?id=' + encodeURIComponent(c.norma) + '#' + encodeURIComponent(c.bloque); a.textContent = 'art. ' + c.n + ' ' + c.sigla;
            p.append(i === 0 ? '' : i === l.length - 1 ? ' y ' : ', ', aLaVez && !i ? 'El ' : 'el ', a, aLaVez ? '' : ' (' + enLetra(c.desde) + ')');
        });
        p.append(aLaVez ? (l.length > 1 ? ' cambiaron el ' : ' cambió el ') + enLetra(l[0].desde) + ', después de la fecha de ' + suyo + ' supuesto.' : '.');
        return p;
    }
    S.cambios = function () {
        try {
            questions.forEach(function (q, i) {
                var caja = document.querySelector('#feed-' + i + ' .feedback-body'), fecha = alDia(S.sup.mezcla ? q.legislacion : EXAM_CONFIG.ambito, hoy);
                if (!caja || !fecha || caja.querySelector('.ley-cambiada')) return;
                var k = S.sup.clave(q), m = S.sup.archivo(q) + ':' + S.sup.huella(letras(q.q)), l = cambiados(S.practica.citas({ q: q }), fecha, cambios, hoy).filter(function (c) { return !revisada(c, k) && !revisada(c, m); });
                if (l.length) caja.appendChild(linea(l));
            });
        } catch (e) { /* sin el aviso se corrige igual */ }
    };
    S.cambios();
});
