/* REPASO · monta un examen con preguntas de varios supuestos. La dirección dice cuáles:
     repaso.html?hoy                         las falladas que tocan hoy
     repaso.html?norma=BOE-A-2015-11724&art=305   las que citan ese artículo
     repaso.html?temas=S3,S4&n=20            simulacro a medida («min=30» pone el tiempo; «nivel=iniciales» o «avanzados», solo de ese nivel)
     repaso.html?temas=S6&flojas             de esos temas, las que no se han acertado la última vez
   Nada de esto cuenta como intento ni se envía: solo se anota cómo va cada pregunta. */
(function () {
    'use strict';
    var S = window.SupC1, P = S.practica, q = new URLSearchParams(location.search), MAX_HOY = 40;
    var espera = document.getElementById('repaso-espera');

    function mensaje(texto, enlaces) {
        espera.textContent = '';
        var p = document.createElement('p'); p.textContent = texto; espera.appendChild(p);
        (enlaces || [['Volver al menú', 'index.html']]).forEach(function (e) {
            var a = document.createElement('a'); a.className = 'btn btn-primary'; a.href = e[1]; a.textContent = e[0]; espera.appendChild(a);
        });
    }
    var SIN_LEER = 'No se han podido cargar las preguntas. Comprueba tu conexión y vuelve a intentarlo.';
    function empezar(preguntas, leidas, op) {
        espera.remove();
        document.title = op.titulo;
        S.montarExamen(P.juntar(preguntas, leidas, op));
    }

    function hoy() {
        var b = S.banco(), claves = S.paraHoy(b), quedan = Object.keys(b.falladas).length;
        if (!claves.length) return mensaje(quedan ? 'Hoy no te toca repasar ninguna. ¡Bien!' : 'No tienes preguntas falladas pendientes. ¡Bien!', [['Volver al menú', 'index.html'], ['Mi estudio', 'mi-estudio.html#repasar']]);
        var archivos = claves.map(function (k) { return k.split(':')[0]; }).filter(function (a, i, l) { return l.indexOf(a) === i; });
        return P.leerVarios(archivos).then(function (l) {
            var hay = {}, leidos = {};
            P.preguntas(l).forEach(function (p) { if (!hay[p.clave]) hay[p.clave] = p; });
            l.forEach(function (s) { leidos[s.archivo] = 1; });
            // La pregunta ya no está (se cambió su texto o se quitó): se borra del banco, que si no se quedaría «tocando» para siempre
            var idas = claves.filter(function (k) { return leidos[k.split(':')[0]] && !hay[k]; });
            if (idas.length) { b = S.banco(); idas.forEach(function (k) { delete b.falladas[k]; b.borradas['f:' + k] = Date.now(); }); S.set('banco', b); }
            var mias = claves.filter(function (k) { return hay[k]; }).map(function (k) { return hay[k]; });
            if (!mias.length) return mensaje(l.length ? 'Las preguntas que te tocaban ya no están en los supuestos. No te queda nada para hoy.' : SIN_LEER);
            empezar(mias.slice(0, MAX_HOY), l, { titulo: 'Repaso de hoy', corregirAlMomento: true,
                ambito: mias.length > MAX_HOY ? 'Las ' + MAX_HOY + ' que más tiempo llevan esperando, de ' + mias.length : 'Las que has fallado y te tocan hoy' });
        });
    }
    function deArticulo(norma, art) {
        return P.leerVarios(P.visibles).then(function (l) {
            var mias = P.sinRepetir(P.preguntas(l).filter(function (p) { return P.citas(p).some(function (c) { return c.norma === norma && c.n === art; }); }));
            var nombre = 'Artículo ' + art + ' · ' + P.nombreNorma(norma);
            if (!mias.length) return mensaje(l.length ? 'Ninguna pregunta cita el artículo ' + art + ' de esa norma.' : SIN_LEER, [['Buscar otro artículo', 'practicar.html#articulo']]);
            empezar(mias, l, { titulo: nombre, corregirAlMomento: true, ambito: 'Todas las preguntas que lo citan', volver: 'practicar.html#articulo' });
        });
    }
    function deTemas(temas) {
        var flojas = q.has('flojas'), nivel = (P.NIVELES.filter(function (x) { return x[0] && x[0] === q.get('nivel'); })[0] || [''])[0], n = Math.min(200, parseInt(q.get('n'), 10) || 20), min = Math.min(300, parseInt(q.get('min'), 10) || 0);
        return P.leerVarios(P.visibles).then(function (l) {
            var mias = P.sinRepetir(P.deNivel(P.barajar(P.preguntas(l)), nivel).filter(function (p) { return temas.indexOf(p.tema) >= 0; }));
            if (flojas) {      // primero las falladas y después las que no se han hecho nunca; las acertadas, no
                mias = mias.filter(function (p) { return P.ultima(p) === false; }).concat(mias.filter(function (p) { return P.ultima(p) === null; }));
            }
            if (!mias.length) return mensaje(!l.length ? SIN_LEER : flojas ? 'Has acertado todas las de este tema la última vez que las hiciste. ¡Bien!' : 'Todavía no hay preguntas de esos temas.', [['Mi estudio', 'mi-estudio.html#temas']]);
            empezar(mias.slice(0, n), l, { titulo: flojas ? 'Repaso · ' + temas.map(P.nombreTema).join(' y ') : 'Simulacro a medida', corregirAlMomento: flojas, minutos: min, barajar: !flojas, porTipo: !flojas,
                ambito: flojas ? 'Las que fallaste y las que no has hecho' : temas.length === 1 ? P.nombreTema(temas[0]) : temas.length + ' temas' + (nivel ? ' · Nivel ' + (nivel === 'iniciales' ? 'inicial' : 'avanzado') : ''), volver: flojas ? 'mi-estudio.html#temas' : 'practicar.html#simulacro' });
        });
    }

    Promise.resolve().then(function () {
        if (q.get('norma') && q.get('art')) return deArticulo(q.get('norma'), q.get('art'));
        if (q.get('temas')) return deTemas(q.get('temas').split(','));
        return hoy();
    }).catch(function (e) { if (window.console) console.error(e); mensaje(SIN_LEER); });
})();
