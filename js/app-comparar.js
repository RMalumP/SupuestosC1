/* Compararse con los demás. app-uso.js lo carga al corregir, no antes: durante el examen no hace falta.
     · en cada pregunta corregida: «Esta la acertó el 43 % de quienes la contestaron»
     · bajo la nota: la media de los exámenes corregidos y a cuántos se ha superado
   Las cuentas están en datos/comparar-datos.js (las hace Py/comparar.py cada semana). Solo sale en
   los supuestos con bastantes exámenes; aquí no se manda nada de nadie. */
(function () {
    'use strict';
    var S = window.SupC1, D = window.SUPC1_COMPARAR;
    if (!S || !S.sup || !D) return;
    var $ = function (id) { return document.getElementById(id); };
    function linea(clase, texto) { var p = document.createElement('p'); p.className = clase; p.textContent = texto; return p; }

    function porPregunta() {
        questions.forEach(function (q, i) {
            var caja = document.querySelector('#feed-' + i + ' .feedback-body'), k = S.sup.clave(q).split(':'), s = D[k[0]], x = s && s.preguntas[k[1]];
            if (!caja || !x || caja.querySelector('.comparar')) return;
            caja.appendChild(linea('comparar', 'Esta la acertó el ' + Math.round(100 * x[0] / x[1]) + ' % de quienes la contestaron.'));
        });
    }
    // Solo con el examen entero: la nota de una práctica no se puede comparar con la de un examen
    function laNota() {
        var marcador = $('inline-score-banner'), s = D[S.sup.id];
        if (!marcador || !s || S.sup.mezcla || esPractica() || marcador.querySelector('.comparar-nota')) return;
        var mia = Math.round(calcResultados().pct), debajo = 0, suma = 0;
        Object.keys(s.notas).forEach(function (n) { suma += n * s.notas[n]; if (Number(n) < mia) debajo += s.notas[n]; });
        var de10 = Math.floor(10 * debajo / s.n), t = 'La nota media de los ' + s.n + ' exámenes corregidos es un ' + Math.round(suma / s.n) + ' %.';
        if (de10 >= 1) t += de10 === 10 ? ' Has superado a todos.' : ' Has superado a ' + de10 + ' de cada 10.';
        marcador.appendChild(linea('comparar-nota', t));
    }
    S.comparar = function () { try { porPregunta(); laNota(); } catch (e) { /* sin comparación se corrige igual */ } };
    S.comparar();
})();
