/* PREGUNTAS DE TODOS LOS SUPUESTOS · las lee de sus páginas y las junta para practicar
   Lo usan «practicar.html» (elegir), «repaso.html» (hacerlo) y «Mi estudio» (cómo vas por temas). No hay ninguna
   lista aparte que mantener: siempre es lo publicado, y con la app instalada funciona sin conexión.
   La parte de las citas no toca el navegador y se prueba en Node. */
(function (raiz, fabrica) {
    if (typeof module === 'object' && module.exports) module.exports = fabrica(null);
    else fabrica(raiz);
})(typeof self !== 'undefined' ? self : this, function (W) {
    'use strict';

    /* ═══════════ Qué artículos cita un texto ═══════════
       Igual que «_citados» de Py/puente_herramientas.py (la prueba compara los dos): si se cambia uno, el otro también. */
    var SUFIJO = '(?:\\s*(?:bis|ter|qu[aá]ter|quinquies|sexies|septies|octies))?', L = 'A-Za-zÀ-ÖØ-öø-ÿ0-9_';
    var limpia = function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    // «sin_marcas» de Py/normas_enlaces.py: una cita con la numeración de la LGSS de 1994 cuenta como la del artículo de hoy
    var deHoy = function (_, n) { return 'artículo' + (n.indexOf('-') < 0 ? '' : 's') + ' ' + n.replace(/-/g, ' y ') + ' LGSS'; };
    // y una enlazada desde «Avisos» («art. 13)», sin decir la ley) la lleva en la marca: su código vale como apodo
    var DE_LEY = /<span class="ley-(BOE-A-\d{4}-\d+)">([\s\S]*?)<\/span>/g;
    function buscador(normas) {
        var boe = {}, nombre = {};
        (normas || []).forEach(function (n) { (n.siglas || []).forEach(function (s) { if (s && n.boe) { boe[s] = boe[n.boe] = n.boe; nombre[n.boe] = nombre[n.boe] || s; } }); });
        var siglas = Object.keys(boe).sort(function (a, b) { return b.length - a.length; }).map(limpia).join('|');
        var patron = siglas && new RegExp('(^|[^' + L + '])[Aa]rt(ículos?|s?\\.?)?\\.?\\s*(\\d(?:(?!(?<![' + L + '])art)[^;:]){0,45}?)(?<![' + L + '])(' + siglas + ')(?![' + L + '])', 'g');
        var articulo = new RegExp('(?:^|(,|(?<![' + L + '])(?:y|e|o|al?)(?![' + L + ']))\\s*)(\\d+)((?![' + L + '])' + SUFIJO + ')((?:\\.\\d+(?!\\d*\\/)|\\.?[a-zñ]\\)|\\.[a-zñ](?![' + L + ']))*)', 'gi');
        return function (texto) {
            var res = [], vistos = {}, m, x, t = String(texto || '').replace(/<span class="lgss-(\d+(?:-\d+)*)">[\s\S]*?<\/span>/g, deHoy).replace(DE_LEY, '$2 $1').replace(/<[^>]+>/g, '');
            if (!patron) return res;
            patron.lastIndex = 0;
            while ((m = patron.exec(t))) {
                var varios = /s$/.test((m[2] || '').replace(/\.+$/, '')), k = 0;
                articulo.lastIndex = 0;
                while ((x = articulo.exec(m[3]))) {
                    if (k++ && !(varios && x[1])) break;      // «art. 41.1 y 2»: el 2 es un apartado
                    var suf = x[3].trim().toLowerCase(), n = x[2] + (suf ? ' ' + suf : ''), clave = boe[m[4]] + '#' + n;
                    if (vistos[clave]) continue;
                    vistos[clave] = 1; res.push({ norma: boe[m[4]], sigla: nombre[m[4]] || m[4], n: n });
                }
            }
            return res;
        };
    }
    if (!W) return { buscador: buscador };

    /* ═══════════ Leer los supuestos ═══════════ */
    var S = W.SupC1, P = S.practica = {}, D = W.SUPUESTOS_DATOS || { lista: [] }, leidos = {};
    var LETRA_CLASE = /^[A-Za-z0-9_-]+$/;
    P.plano = function (t) { return String(t || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); };
    P.ficha = function (archivo) { return (D.lista || []).filter(function (it) { return it.archivo === archivo; })[0] || { archivo: archivo, titulo: archivo, letra: '' }; };
    P.visibles = (D.lista || []).filter(function (it) { return !it.oculto; }).map(function (it) { return it.archivo; });

    // → {archivo, datos, preguntas: [{archivo, i, q, clave, tema}]}; sin conexión y sin guardar, falla
    P.leer = function (archivo) {
        if (!LETRA_CLASE.test(archivo)) return Promise.reject(new Error('Nombre de supuesto no válido'));
        return leidos[archivo] = leidos[archivo] || fetch('supuestos/' + archivo + '.html').then(function (r) {
            if (!r.ok) throw new Error('No se ha podido leer ' + archivo + ' (' + r.status + ')');
            return r.text();
        }).then(function (html) {
            var m = /<script\b[^>]*\bid=["']datos-supuesto["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
            if (!m) throw new Error(archivo + ' no lleva datos');
            var d = JSON.parse(m[1]);
            return { archivo: archivo, datos: d, preguntas: (d.preguntas || []).map(function (q, i) {
                return { archivo: archivo, i: i, q: q, tema: q.tema || '', clave: archivo + ':' + S.huella(P.plano(q.q)) };
            }) };
        }).catch(function (e) { delete leidos[archivo]; throw e; });
    };
    // Varios a la vez. Los que no se pueden leer se saltan y se cuentan en «fallos»
    P.leerVarios = function (archivos) {
        var fallos = [];
        return Promise.all(archivos.map(function (a) { return P.leer(a).catch(function () { fallos.push(a); return null; }); }))
            .then(function (l) { l = l.filter(Boolean); l.fallos = fallos; return l; });
    };
    P.preguntas = function (l) { return l.reduce(function (t, s) { return t.concat(s.preguntas); }, []); };
    // Las que se repiten en varios supuestos, una sola vez
    P.sinRepetir = function (l) {
        var vistas = {};
        return l.filter(function (p) { var h = p.clave.split(':')[1]; if (vistas[h]) return false; vistas[h] = 1; return true; });
    };

    /* ═══════════ Artículos ═══════════ */
    var citar = null;
    P.citas = function (p) {
        citar = citar || buscador(W.NORMAS);
        return p.citas = p.citas || citar([p.q.law, p.q.tip, p.q.q].concat(p.q.a || []).join(' ; '));
    };
    P.nombreNorma = function (boe) { var n = (W.NORMAS || []).filter(function (x) { return x.boe === boe; })[0]; return n ? n.siglas[0] : boe; };

    /* ═══════════ Temas ═══════════ */
    var T = W.SUPC1_TEMAS || { activo: false, temas: [] };
    // Los ve todo el mundo cuando se activan en el editor; antes, solo quien entra con «?temas=ver» (el enlace del editor)
    if (/[?&]temas=ver\b/.test(location.search)) S.set('ver-temas', true);
    if (/[?&]temas=no\b/.test(location.search)) S.del('ver-temas');
    P.temas = T.temas || [];
    P.temasActivos = T.activo === true;
    P.temasVisibles = P.temasActivos || S.get('ver-temas', false) === true;
    P.nombreTema = function (id) { var t = P.temas.filter(function (x) { return x.id === id; })[0]; return t ? P.numeroTema(id) + ' · ' + t.nombre : id; };
    // «Tema 4», y «General 4» si es de la parte general: cada parte del programa empieza en el 1
    P.temaGeneral = function (id) { return id.charAt(0) === 'G'; };
    // Los temas del «Simulacro a medida»: de la parte específica, de la general o de las dos, según lo puesto en el editor
    P.enSimulacro = function (id) { return T.simulacro === 'todas' || P.temaGeneral(id) === (T.simulacro === 'general'); };
    P.numeroTema = function (id) { return (P.temaGeneral(id) ? 'General ' : 'Tema ') + id.slice(1); };
    // Nivel de una pregunta: el del grupo del menú donde está su supuesto. Los exámenes oficiales no tienen
    P.NIVELES = [['', 'Todos'], ['iniciales', 'Inicial'], ['avanzados', 'Avanzado']];
    P.nivel = function (p) { var g = P.ficha(p.archivo).grupo; return g === 'iniciales' || g === 'avanzados' ? g : ''; };
    P.deNivel = function (l, nivel) { return nivel ? l.filter(function (p) { return P.nivel(p) === nivel; }) : l; };
    // Desplegable «Nivel»: → {l: etiqueta con el select dentro, s: el select}
    P.elegirNivel = function (valor, al) {
        var l = document.createElement('label'), s = document.createElement('select'); l.textContent = 'Nivel ';
        P.NIVELES.forEach(function (n) { var o = document.createElement('option'); o.value = n[0]; o.textContent = n[1]; s.appendChild(o); });
        s.value = valor; s.addEventListener('change', function () { al(s.value); }); l.appendChild(s); return { l: l, s: s };
    };
    // Cómo ha ido la última vez con una pregunta: true, false o null si no se ha hecho
    var resp = {};
    P.ultima = function (p) {
        var c = p.clave.split(':'), r = resp[c[0]] = resp[c[0]] || S.get('resp:' + c[0], {}), x = r[c[1]];
        return x ? !!x[2] : null;
    };

    /* ═══════════ Juntarlas en un examen ═══════════
       preguntas: [{archivo, i, q}]; op: {titulo, ambito, minutos?, corregirAlMomento, barajar, porTipo} */
    P.barajar = function (l) { l = l.slice(); for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; } return l; };
    P.juntar = function (elegidas, leidas, op) {
        var de = {}; leidas.forEach(function (s) { de[s.archivo] = s.datos; });
        var img = function (l) { return (l || []).map(function (im) { return Object.assign({}, im, { src: /^(https?:|data:|\/)/.test(im.src || '') ? im.src : 'supuestos/' + im.src }); }); };
        var grupos = [], porClave = {}, enunciados = [], segundos = 0;
        elegidas.forEach(function (p) {
            var d = de[p.archivo], q = p.q, e = q.statementId && (d.enunciados || []).filter(function (x) { return String(x.id) === String(q.statementId); })[0];
            var bloque = (d.bloques || []).filter(function (b) { return b.id === q.bloqueId; })[0], teoria = !!bloque && bloque.tipo === 'test';
            var sid = e ? (p.archivo + '__' + e.id).replace(/[^A-Za-z0-9_-]/g, '') : null, f = P.ficha(p.archivo);
            if (sid && !porClave[sid]) {
                porClave[sid] = { teoria: false, l: [] }; grupos.push(porClave[sid]);
                enunciados.push(Object.assign({}, e, { id: sid, origen: p.archivo, factBlocks: (e.factBlocks || []).map(function (fb) { return Object.assign({}, fb, { imgs: img(fb.imgs) }); }) }));
            }
            var g = sid ? porClave[sid] : { teoria: teoria, l: [] }; if (!sid) grupos.push(g);
            var tag = P.plano(q.tag).replace(/^Pregunta\s+\d+\s*·?\s*/i, '');
            g.l.push(Object.assign({}, q, { statementId: sid, bloqueId: op.porTipo && teoria ? 'T' : 'P', origen: p.archivo, numero: p.i + 1, titulo: d.config.titulo, legislacion: d.config.ambito,
                tag: (f.letra ? f.letra + ' · ' : '') + f.titulo + (tag && tag !== f.titulo ? ' · ' + tag : ''), imgs: img(q.imgs), imgsLaw: img(q.imgsLaw) }));
            segundos += 60 * (parseFloat(d.config.minutos) || 30) / Math.max(1, (d.preguntas || []).length);
        });
        if (op.barajar) grupos = P.barajar(grupos);
        if (op.porTipo) grupos = grupos.filter(function (g) { return g.teoria; }).concat(grupos.filter(function (g) { return !g.teoria; }));
        var preguntas = grupos.reduce(function (t, g) { return t.concat(g.l); }, []);
        var bloque = function (id, titulo, color, tipo) { return { id: id, tipo: tipo, titulo: titulo, color: color, modo: 'individual', acierto: 1, fallo: 0.25, blanco: 0 }; };
        var bloques = [bloque('T', 'Teoría', '#e0ac4a', 'test'), bloque('P', op.porTipo ? 'Supuestos prácticos' : 'Repaso', '#8fc4d9', 'supuesto')]
            .filter(function (b) { return preguntas.some(function (q) { return q.bloqueId === b.id; }); });
        return {
            mezcla: op.corregirAlMomento ? 'repaso' : 'simulacro',
            config: { titulo: op.titulo, referencia: preguntas.length === 1 ? '1 pregunta' : 'Repaso', ambito: op.ambito || 'Preguntas de los supuestos publicados', minutos: op.minutos || Math.max(1, Math.ceil(segundos / 60)),
                      aptoPorcentaje: 50, respuestas: 4, logo: 'icons/logo.svg', logoAlt: 'Supuestos C1', organismo: 'Comunidad ECAP ASS C1' },
            interfaz: { botonCasa: { visible: true, texto: '🏠', titulo: 'Volver', url: op.volver || 'index.html' }, btnMenu: { visible: true, texto: '🏠 Volver' }, btnCorregir: { visible: true, texto: '✓ Terminar y corregir' },
                        btnEnviar: { visible: false }, opcionCorregir: { visible: true, activa: !!op.corregirAlMomento }, opcionRepetirOrden: { visible: false }, btnReintentar: { visible: true, texto: '🔀 Repetir estas mismas' } },
            bloques: bloques, enunciados: enunciados, preguntas: preguntas
        };
    };
    return P;
});
