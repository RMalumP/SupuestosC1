/* Funciones comunes a todos los supuestos y exámenes. Se carga con «defer»
   DESPUÉS del motor de cada página y se engancha a los avisos que da el motor
   (eventos «supc1:…», motor 10 o posterior) sin tocar su código:
     · guarda el resultado de cada intento completo (lo lee el menú)
     · guarda el intento a medias y permite continuarlo
     · «Repetir solo las falladas»
     · marcar preguntas para más tarde (punto naranja en la casilla) y notas personales
     · banco personal de preguntas falladas / marcadas / con nota (lo lee «Mi estudio»)
     · cómo va cada pregunta (aciertos y veces), para «Cómo vas por temas»
     · historial de intentos para las estadísticas y «?practicar=falladas|marcadas»
     · tamaño de letra y tema oscuro en el panel ⚙
   Si el motor no tiene lo que hace falta (uno anterior al 10), no hace nada:
   el editor de Python ofrece ponerlo al día al guardar. */
(function () {
    'use strict';
    if (typeof init !== 'function' || typeof QUESTIONS_BANK === 'undefined' ||
        typeof calcResultados !== 'function' || typeof esAcierto !== 'function' ||
        !(window.SUPC1_MOTOR >= 10)) return;

    var S = window.SupC1;
    var ID = (location.pathname.split('/').pop() || 'supuesto').replace(/\.html?$/i, '');
    // «repaso.html» junta preguntas de varios supuestos: cada una dice de cuál es («origen») y nada cuenta como intento
    var MEZCLA = !!DATOS_SUPUESTO.mezcla;
    var archivoDe = function (q) { return q && q.origen || ID; };
    var K_PROG = 'prog:' + ID, K_CURSO = 'curso:' + ID;
    var TRES_DIAS = 3 * 24 * 3600 * 1000;

    var marcas = new Set();
    var parcial = MEZCLA;              // intento solo con las falladas
    var durOrig = examDurationSeconds;
    var durCambiada = false;
    var yaEvaluado = false;
    var $ = function (id) { return document.getElementById(id); };

    /* ── Banco personal (en este navegador): falladas, marcadas y notas ──
       Cada pregunta se identifica por «supuesto:huella del enunciado», así que
       sigue valiendo aunque se reordenen las preguntas del supuesto. */
    var K_BANCO = 'banco';
    function huella(t) { return S.huella(t); }
    function textoPlano(q) { return String(q.q || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); }
    function claveDe(q) { return archivoDe(q) + ':' + huella(textoPlano(q)); }
    function corto(q) { var t = textoPlano(q); return t.length > 220 ? t.slice(0, 217) + '…' : t; }
    var banco = S.banco;
    function guardarBanco(b) { S.set(K_BANCO, b); }
    function aviso(texto) {
        var t = document.createElement('div');
        t.className = 'supc1-toast'; t.setAttribute('role', 'status'); t.textContent = texto;
        document.body.appendChild(t); setTimeout(function () { t.remove(); }, 4500);
    }

    /* Resultado de cada pregunta en el banco de falladas: entra al fallarla y sale tras
       acertarla en sus cuatro repasos (ver prefs.js). Acertarla antes de que toque no
       adelanta nada. «memo» evita contar dos veces lo mismo dentro de un intento. */
    var memoBanco = {};
    // Anota en «b» (el banco ya leído) y dice si ha cambiado algo; quien llama lo guarda
    function anotarEnBanco(b, q, i) {
        var k = claveDe(q), est = esAcierto(i) ? 'ok' : 'ko';
        var f = b.falladas[k];
        if (est === 'ko') {
            f = f || { f: archivoDe(q), h: k.split(':')[1], t: corto(q), n: 0 };
            f.n++; f.ok = 0; f.prox = S.dentroDe(S.REPASO[0]); f.ts = Date.now(); b.falladas[k] = f; delete b.borradas['f:' + k];
        } else {
            if (!f || !S.toca(f)) return false;
            f.ok = (f.ok || 0) + 1;
            if (f.ok >= S.REPASO.length) { delete b.falladas[k]; b.borradas['f:' + k] = Date.now(); }
            else { f.prox = S.dentroDe(S.REPASO[f.ok]); f.ts = Date.now(); }
        }
        return true;
    }
    /* Cómo va cada pregunta, por supuesto: {huella: [aciertos, veces, ¿la última bien?, cuándo]} */
    function anotarRespuestas(indices) {
        var porArchivo = {};
        indices.forEach(function (i) {
            var k = claveDe(questions[i]).split(':'), r = porArchivo[k[0]] = porArchivo[k[0]] || S.get('resp:' + k[0], {}), bien = esAcierto(i) ? 1 : 0, antes = r[k[1]] || [0, 0];
            r[k[1]] = [antes[0] + bien, antes[1] + 1, bien, Date.now()];
        });
        Object.keys(porArchivo).forEach(function (a) { S.set('resp:' + a, porArchivo[a]); });
    }
    // El banco se lee y se guarda UNA vez para todas: con mucho historial, hacerlo
    // en cada pregunta dejaba la página parada al corregir.
    function anotarResultados(indices) {
        indices = indices.filter(function (i) {
            var k = claveDe(questions[i]), est = esAcierto(i) ? 'ok' : 'ko';
            if (sinResponder(i) || memoBanco[k] === est) return false;
            memoBanco[k] = est; return true;
        });
        if (!indices.length) return;
        anotarRespuestas(indices);
        var b = banco(), cambia = false;
        indices.forEach(function (i) { if (anotarEnBanco(b, questions[i], i)) cambia = true; });
        if (cambia) guardarBanco(b);
    }
    // Con «corregir pregunta a pregunta» el alumno ya ve el resultado: se anota
    // enseguida, sin esperar a que corrija el examen entero.
    function anotarReveladas() {
        if (typeof instantFeedback === 'undefined' || !instantFeedback || evaluated) return;
        var vistas = [];
        questions.forEach(function (q, i) {
            var f = $('feed-' + i);
            if (f && f.style.display === 'block' && !sinResponder(i) && memoBanco[claveDe(q)] !== (esAcierto(i) ? 'ok' : 'ko')) vistas.push(i);
        });
        anotarResultados(vistas);
    }

    /* ── Favoritas (corazón). Se pueden desactivar en el supuesto (config.corazon:false, desde el editor
       de Python) o en el panel ⚙ de cada persona. ── */
    /* Justificado por defecto (enunciado, preguntas, justificaciones): se apaga por supuesto con
       config.justificar = {enunciado:false, pregunta:false, motivacion:false} desde el editor. */
    (function () {
        var j = (typeof EXAM_CONFIG !== 'undefined' && EXAM_CONFIG && EXAM_CONFIG.justificar) || {};
        var c = document.documentElement.classList;
        if (j.enunciado === false) c.add('no-just-enun');
        if (j.pregunta === false) c.add('no-just-preg');
        if (j.motivacion === false) c.add('no-just-mot');
    })();
    function corazonDisponible() { return !(typeof EXAM_CONFIG !== 'undefined' && EXAM_CONFIG && EXAM_CONFIG.corazon === false); }
    function aplicarCorazon() { document.documentElement.classList.toggle('sin-corazon', !corazonDisponible() || S.get('corazon', true) === false); }
    function pintarFav(i, b) {
        var q = questions[i]; if (!q) return;
        var on = !!(b || banco()).favoritas[claveDe(q)];
        var b = document.querySelector('#qcard-' + i + ' .btn-corazon');
        if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.querySelector('i').textContent = on ? '♥' : '♡'; b.title = on ? 'Quitar de favoritas' : 'Guardar en favoritas'; }
    }
    function alternarFav(i) {
        var q = questions[i]; if (!q) return;
        var b = banco(), k = claveDe(q);
        if (b.favoritas[k]) { delete b.favoritas[k]; b.borradas['v:' + k] = Date.now(); }
        else { b.favoritas[k] = { f: archivoDe(q), h: k.split(':')[1], t: corto(q), ts: Date.now() }; delete b.borradas['v:' + k]; }
        guardarBanco(b); pintarFav(i);
    }

    /* ── Marcar para más tarde y notas ── */
    function pintarMarca(i) {
        var on = marcas.has(i);
        var b = document.querySelector('#qcard-' + i + ' .btn-marcar');
        var n = $('nav-' + i);
        if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = on ? 'Marcada' : 'Marcar para más tarde'; }
        if (n) n.classList.toggle('marcada', on);
    }
    function alternarMarca(i) {
        var q = questions[i]; if (!q) return;
        var b = banco(), k = claveDe(q);
        if (marcas.has(i)) { marcas.delete(i); delete b.marcadas[k]; b.borradas['m:' + k] = Date.now(); }
        else { marcas.add(i); b.marcadas[k] = { f: archivoDe(q), h: k.split(':')[1], t: corto(q), ts: Date.now() }; delete b.borradas['m:' + k]; }
        guardarBanco(b); pintarMarca(i); guardar();
    }
    function marcasDelBanco() {
        var b = banco(); marcas = new Set();
        questions.forEach(function (q, i) { if (b.marcadas[claveDe(q)]) marcas.add(i); });
    }

    function pintarNota(i, b) {
        var q = questions[i]; if (!q) return;
        var n = (b || banco()).notas[claveDe(q)];
        var btn = document.querySelector('#qcard-' + i + ' .btn-nota');
        var caja = document.querySelector('#qcard-' + i + ' .nota-caja');
        if (btn) { btn.classList.toggle('on', !!n); btn.querySelector('span').textContent = n ? 'Nota' : 'Añadir nota'; }
        if (caja && n && !caja.value) { caja.value = n.txt; caja.hidden = false; }
    }
    function alternarNota(i) {
        var caja = document.querySelector('#qcard-' + i + ' .nota-caja'); if (!caja) return;
        caja.hidden = !caja.hidden;
        if (!caja.hidden) caja.focus();
    }
    function guardarNota(i, texto) {
        var q = questions[i]; if (!q) return;
        var b = banco(), k = claveDe(q);
        texto = texto.trim();
        if (texto) { b.notas[k] = { f: archivoDe(q), h: k.split(':')[1], t: corto(q), txt: texto, ts: Date.now() }; delete b.borradas['n:' + k]; }
        else if (b.notas[k]) { delete b.notas[k]; b.borradas['n:' + k] = Date.now(); }
        guardarBanco(b); pintarNota(i);
    }

    function decorar() {
        aplicarCorazon();
        var bco = banco();          // se lee una sola vez para todas las preguntas
        document.querySelectorAll('.question-card').forEach(function (card) {
            var i = parseInt(card.id.replace('qcard-', ''), 10);
            var h = card.querySelector('.q-header');
            if (isNaN(i) || !h || h.querySelector('.q-acciones')) return;
            var caja = document.createElement('div');
            caja.className = 'q-acciones';
            var b = document.createElement('button');
            b.type = 'button'; b.className = 'btn-marcar'; b.innerHTML = '<i aria-hidden="true">🚩</i><span>Marcar para más tarde</span>'; b.title = 'Marca la pregunta para repasarla o contestarla más tarde (tecla M)';
            b.setAttribute('aria-pressed', 'false');
            b.addEventListener('click', function (e) { e.stopPropagation(); alternarMarca(i); });
            var nb = document.createElement('button');
            nb.type = 'button'; nb.className = 'btn-nota'; nb.innerHTML = '<i aria-hidden="true">📝</i><span>Añadir nota</span>'; nb.title = 'Nota personal sobre esta pregunta (tecla N)';
            nb.addEventListener('click', function (e) { e.stopPropagation(); alternarNota(i); });
            caja.appendChild(b); caja.appendChild(nb); h.appendChild(caja);
            var ta = document.createElement('textarea');
            ta.className = 'nota-caja'; ta.hidden = true; ta.rows = 3;
            ta.placeholder = 'Tu nota personal sobre esta pregunta (solo se guarda en este navegador)';
            ta.setAttribute('aria-label', 'Nota personal de la pregunta ' + (i + 1));
            var t = null;
            ta.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { guardarNota(i, ta.value); }, 400); });
            ta.addEventListener('blur', function () { clearTimeout(t); guardarNota(i, ta.value); });
            h.parentNode.insertBefore(ta, h.nextSibling);
            pintarNota(i, bco);
            if (corazonDisponible() && !card.querySelector('.btn-corazon')) {
                var cb = document.createElement('button');
                cb.type = 'button'; cb.className = 'btn-corazon'; cb.innerHTML = '<i aria-hidden="true">♡</i>';
                cb.setAttribute('aria-label', 'Favorita (tecla H)');
                cb.addEventListener('click', function (e) { e.stopPropagation(); alternarFav(i); });
                caja.appendChild(cb); pintarFav(i, bco);
            }
        });
        marcas.forEach(pintarMarca);
    }

    /* ── Botones de después de corregir ── */
    function quitarBotonesExtra() {
        document.querySelectorAll('.btn-extra').forEach(function (b) { b.remove(); });
    }
    function botonExtra(id, texto, fn) {
        var zona = document.querySelector('.btn-zone');
        if (!zona) return;
        var b = document.createElement('button');
        b.id = id; b.className = 'btn btn-info btn-extra'; b.style.display = 'inline-flex'; b.textContent = texto;
        b.addEventListener('click', fn);
        var ref = $('restart-btn');
        zona.insertBefore(b, ref || zona.firstChild);
    }
    function limpiarCorreccion() {
        if (timerInt) clearInterval(timerInt);
        var viejo = $('inline-score-banner'); if (viejo) viejo.remove();
        $('overlay').classList.remove('show');
    }
    function repetirFalladas() {
        var f = questions.filter(function (q, i) { return !esAcierto(i); });
        if (!f.length) return;
        limpiarCorreccion();
        durCambiada = true;
        examDurationSeconds = Math.max(60, Math.round(durOrig * f.length / Math.max(1, QUESTIONS_BANK.length)));
        parcial = true;
        init('answers', f);
    }
    function intentoCompleto() { limpiarCorreccion(); init('default'); }

    // «supuesto.html?practicar=falladas|marcadas»: intento de práctica solo con esas preguntas.
    // Devuelve una promesa: true si ha arrancado la práctica.
    async function practicarDesdeUrl() {
        var m = /[?&]practicar=(falladas|marcadas|favoritas)/.exec(location.search);
        if (!m) return false;
        history.replaceState(null, '', location.pathname);
        var b = banco(), mapa = b[m[1]];
        var sub = QUESTIONS_BANK.filter(function (q) { return mapa[claveDe(q)]; });
        if (!sub.length) { aviso('No te quedan preguntas ' + m[1] + ' en este supuesto.'); return false; }
        var curso = S.get(K_CURSO, null);
        if (curso && !curso.parcial && !(await confirmar('Tienes un intento sin terminar',
                'Si practicas ahora, ese intento se sustituirá.', 'Practicar', 'Volver al intento'))) return false;
        if (timerInt) clearInterval(timerInt);
        durCambiada = true;
        examDurationSeconds = Math.max(60, Math.round(durOrig * sub.length / Math.max(1, QUESTIONS_BANK.length)));
        parcial = true;
        init('answers', sub);
        return true;
    }

    function alCorregir() {
        anotarResultados(questions.map(function (q, i) { return i; }));
        if (!parcial) registrar();
        borrarCurso();
        quitarBotonesExtra();
        if (parcial && !MEZCLA) botonExtra('completo-btn', '↩ Intento completo', intentoCompleto);
        var fall = questions.filter(function (q, i) { return !esAcierto(i); }).length;
        if (fall) botonExtra('falladas-btn', '↺ Repetir solo las falladas (' + fall + ')', repetirFalladas);
    }

    /* ── Resultado del intento (lo lee el menú) ── */
    function registrar() {
        var r; try { r = calcResultados(); } catch (e) { return; }
        var p = S.get(K_PROG, { intentos: 0 });
        var u = { fecha: Date.now(), pct: r.pct, puntos: r.puntos, max: r.max,
                  aciertos: r.aciertos, fallos: r.fallos, blancos: r.blancos, total: r.total,
                  seg: Math.max(0, examDurationSeconds - timeLeft) };
        p.intentos = (p.intentos || 0) + 1;
        p.ultima = u;
        p.hist = (p.hist || []).concat([u]).slice(-40);
        if (!p.mejor || u.pct > p.mejor.pct) p.mejor = u;
        S.set(K_PROG, p);
        if (!/firefox/i.test(navigator.userAgent)) S.conservar();
    }

    /* ── Intento a medias ── */
    // Al borrarlo se deja una lápida con la fecha para que la sincronización lo quite también en los otros dispositivos
    function borrarCurso() { if (MEZCLA) return; S.del(K_CURSO); S.set('cursoborr:' + ID, Date.now()); }
    function guardar() {
        anotarReveladas();
        if (MEZCLA || evaluated || !Object.keys(userAns).length) return;
        var q = questions.map(function (x) { return QUESTIONS_BANK.indexOf(x); });
        if (q.indexOf(-1) !== -1) return;
        var cards = [], ok = true;
        questions.forEach(function (x, i) {
            var c = $('qcard-' + i);
            if (!c || !c.dataset.opciones) { ok = false; return; }
            cards.push(c.dataset.opciones.split(',').map(Number));
        });
        if (!ok) return;
        S.set(K_CURSO, { v: 1, ts: Date.now(), n: QUESTIONS_BANK.length, q: q, o: cards, a: userAns,
                         cur: current, t: timeLeft, dur: examDurationSeconds, m: Array.from(marcas), parcial: parcial,
                         sv: typeof solucionVista !== 'undefined' ? Array.from(solucionVista) : [] });
    }

    function restaurar(st) {
        if (timerInt) clearInterval(timerInt);
        parcial = !!st.parcial;
        durCambiada = st.dur !== durOrig;
        examDurationSeconds = st.dur;
        // Cada pregunta vuelve con sus opciones en el mismo orden en que se dejó
        init('answers', st.q.map(function (i) { return QUESTIONS_BANK[i]; }), st.o);
        userAns = st.a;
        // Las preguntas cuya solución ya se vio siguen cerradas al continuar
        if (st.sv && typeof solucionVista !== 'undefined') st.sv.forEach(function (i) {
            solucionVista.add(i);
            var c = $('qcard-' + i); if (c) c.classList.add('solucion-vista');
        });
        timeLeft = st.t;
        $('timer-display').textContent = formatTime(timeLeft);
        if (typeof colorReloj === 'function') colorReloj();
        Object.keys(userAns).forEach(function (k) { pintarRespuesta(parseInt(k, 10)); });
        updateProgress();
        jump(Math.min(st.cur || 0, questions.length - 1), true);
    }

    function modalContinuar(st) {
        timerPaused = true;
        var resp = Object.keys(st.a).length;
        var m = Math.floor(st.t / 60), s = st.t % 60;
        var fondo = document.createElement('div');
        fondo.className = 'supc1-modal';
        fondo.innerHTML =
            '<div class="supc1-modal-caja" role="dialog" aria-modal="true">' +
            '<h3>Tienes un intento sin terminar</h3>' +
            '<p>Llevas <strong>' + resp + ' de ' + st.q.length + '</strong> preguntas respondidas y te quedan ' +
            '<strong>' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '</strong>.</p>' +
            '<div class="supc1-modal-botones"><button class="btn btn-primary" data-r="si">Continuar</button>' +
            '<button class="btn" data-r="no">Empezar de nuevo</button></div></div>';
        fondo.addEventListener('click', function (e) {
            var r = e.target.getAttribute && e.target.getAttribute('data-r');
            if (!r) return;
            fondo.remove();
            if (r === 'si') { try { restaurar(st); } catch (err) { borrarCurso(); } }
            else borrarCurso();
            timerPaused = false;
        });
        fondo.addEventListener('keydown', function (e) { if (e.key === 'Tab' && typeof atraparFoco === 'function') atraparFoco(e, fondo.firstChild); });
        document.body.appendChild(fondo);
        fondo.querySelector('[data-r="si"]').focus({ preventScroll: true });
    }

    /* Opciones del panel ⚙ que el editor puede ocultar o dejar activadas (config.panel). Sin dato = todo igual que siempre. */
    function opcionPanel(k) {
        var p = (typeof EXAM_CONFIG !== 'undefined' && EXAM_CONFIG && EXAM_CONFIG.panel) || {};
        return p[k] && typeof p[k] === 'object' ? p[k] : {};
    }
    S.opcionPanel = opcionPanel;

    /* ── Panel ⚙: tamaño de letra y tema oscuro ── */
    function ajustesVisuales() {
        var panel = $('settings-panel');
        if (!panel || $('row-visual')) return;
        var op = opcionPanel('fuente'), ot = opcionPanel('tema');
        if (op.visible === false && ot.visible === false) return;
        var fila = document.createElement('div');
        fila.className = 'settings-row'; fila.id = 'row-visual';
        fila.innerHTML =
            (op.visible === false ? '' : '<label>Tamaño de letra</label><div class="fuente-btns">' +
            '<button type="button" data-f="normal">A</button><button type="button" data-f="grande">A+</button>' +
            '<button type="button" data-f="enorme">A++</button></div>') +
            (ot.visible === false ? '' : '<div class="settings-check" style="margin-top:12px"><label><input type="checkbox" id="tema-oscuro-toggle">' +
            '<span>Tema oscuro</span></label></div>');
        panel.appendChild(fila);
        // «Empieza activado»: solo vale mientras la persona no haya elegido nada
        if (ot.activa === true && S.get('tema', null) === null) document.documentElement.setAttribute('data-tema', 'oscuro');
        var actual = S.get('fuente', 'normal');
        fila.querySelectorAll('[data-f]').forEach(function (b) {
            b.classList.toggle('on', b.dataset.f === actual);
            b.addEventListener('click', function () {
                S.setFuente(b.dataset.f);
                fila.querySelectorAll('[data-f]').forEach(function (x) { x.classList.toggle('on', x === b); });
            });
        });
        var t = $('tema-oscuro-toggle');
        if (t) {
            t.checked = document.documentElement.getAttribute('data-tema') === 'oscuro';
            t.addEventListener('change', function () { S.setTema(t.checked); });
        }
    }

    /* ── Enganches a los avisos del motor ── */
    // Al empezar un intento (antes de montarlo): un intento normal deshace lo de
    // la práctica (solo falladas…) y recupera la duración original.
    document.addEventListener('supc1:antes-inicio', function (e) {
        if (e.detail.modo !== 'answers') {
            parcial = MEZCLA;
            if (durCambiada) { examDurationSeconds = durOrig; durCambiada = false; }
        }
        marcas.clear(); memoBanco = {};
        yaEvaluado = false;
        quitarBotonesExtra();
    });
    document.addEventListener('supc1:inicio', function () {
        marcasDelBanco();
        document.body.classList.toggle('intento-parcial', parcial);
        decorar();
    });
    document.addEventListener('supc1:corregido', function () {
        if (yaEvaluado) return;
        yaEvaluado = true;
        alCorregir();
    });

    /* El intento a medias se guarda cuando cambia algo (respuesta, pregunta o
       marca) y al salir u ocultar la página, no cada 1,5 s: antes se escribía
       sin parar y, con la sincronización de Drive, cada escritura volvía a
       retrasar la subida. */
    document.addEventListener('supc1:respuesta', guardar);
    document.addEventListener('supc1:pregunta', guardar);
    document.addEventListener('supc1:salir', guardar);
    document.addEventListener('visibilitychange', function () { if (document.hidden) guardar(); });
    window.addEventListener('pagehide', guardar);

    // Al volver al menú con el examen a medias, el motor pregunta con este texto
    S.textoSalir = MEZCLA ? 'Lo que ya has visto corregido queda anotado; el resto de este repaso no se guarda.' : 'Vas a salir con el test a medias. Tu intento queda guardado y podrás continuarlo desde este mismo supuesto.';

    // API para app-uso.js (atajos de teclado, etc.)
    S.sup = { id: ID, mezcla: MEZCLA, archivo: archivoDe, huella: huella, clave: claveDe, corto: corto, marcar: alternarMarca, nota: alternarNota, favorita: alternarFav, aplicarCorazon: aplicarCorazon, corazonDisponible: corazonDisponible, esParcial: function () { return parcial; } };

    marcasDelBanco();
    decorar();
    ajustesVisuales();
    document.body.classList.toggle('intento-parcial', parcial);
    document.body.classList.toggle('es-repaso', DATOS_SUPUESTO.mezcla === 'repaso');
    practicarDesdeUrl().then(function (practicando) {
        if (practicando || MEZCLA) return;
        var st = S.get(K_CURSO, null);
        if (st && st.v === 1 && st.n === QUESTIONS_BANK.length && Date.now() - st.ts < TRES_DIAS &&
            !evaluated && st.q && st.o && st.q.length === st.o.length && st.q.every(function (i) { return QUESTIONS_BANK[i]; })) {
            modalContinuar(st);
        } else if (st) borrarCurso();
    });
})();
