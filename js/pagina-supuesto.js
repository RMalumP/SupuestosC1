/* LA PÁGINA DEL EXAMEN · cabecera, reloj, botones y ventanas de un supuesto, en un solo sitio.
   Cada archivo de «supuestos/» lleva solo sus datos («datos-supuesto») y enlaza este módulo, que pone la página y
   carga después el motor y lo demás, en orden. Lo que se cambie aquí cambia en todos a la vez, sin rehacerlos.
   «repaso.html», que junta preguntas de varios supuestos, no lleva datos: llama a SupC1.montarExamen(datos).
   El aspecto está en css/base-supuesto.css, css/pagina-supuesto.css y css/tema-supuesto.css.
   Py/exportar_autonomo.py lee de aquí CUERPO y SCRIPTS para hacer el supuesto de un solo archivo. */
(function () {
    'use strict';
    var S = window.SupC1 = window.SupC1 || {};
    var raiz = new URL('../', document.currentScript.src).href;
    var CUERPO = `
<nav id="nav-header">
    <div id="nav-boxes"></div>
    <div id="nav-contador" aria-live="off"><span id="nav-actual">1/1</span><small id="nav-respondidas"></small></div>
    <button id="fold-btn" class="home-btn" onclick="togglePlegado()"
            title="Plegar: ver solo el bloque actual" aria-label="Plegar bloques"
            style="display:none;">⌃</button>
    <button id="home-btn-top" class="home-btn" onclick="goHome()"
            title="Volver al menú principal" aria-label="Volver al menú principal">🏠</button>
    <div class="settings-wrap">
        <button id="settings-toggle" onclick="toggleSettings()" title="Configuración del temporizador" aria-label="Configuración" aria-expanded="false" aria-controls="settings-panel">⚙</button>
        <div id="settings-panel">
            <div class="settings-title" id="settings-title">Configuración</div>
            <div class="settings-row" id="row-tiempo">
                <label for="time-input"><span id="lbl-tiempo">Duración del examen (mm:ss)</span></label>
                <div class="time-edit-line">
                    <input type="text" id="time-input" placeholder="30:00">
                    <button class="btn-mini" onclick="applyTimer()">Aplicar</button>
                </div>
            </div>
            <div class="settings-row settings-check" id="row-corregir">
                <label>
                    <input type="checkbox" id="instant-feedback-toggle" onchange="toggleInstantFeedback(this.checked)">
                    <span id="lbl-corregir">Corregir pregunta a pregunta</span>
                </label>
            </div>
            <div class="settings-row" id="row-una">
                <label><span id="lbl-una">Ver las preguntas de una en una</span></label>
                <div id="una-por-bloque"></div>
            </div>
            <div class="settings-row settings-check settings-sub" id="row-foco">
                <label>
                    <input type="checkbox" id="foco-toggle" onchange="toggleModoFoco(this.checked)">
                    <span id="lbl-foco">Modo foco: solo los hechos de cada pregunta</span>
                </label>
            </div>
            <div class="settings-row settings-check" id="row-qtags">
                <label>
                    <input type="checkbox" id="hide-qtags-toggle" onchange="toggleHideQTags(this.checked)">
                    <span id="lbl-qtags">Ocultar etiquetas de pregunta (q-tag)</span>
                </label>
            </div>
        </div>
    </div>
</nav>
<div id="timer" onclick="toggleTimerPause()" title="Clic para pausar / reanudar" role="button" tabindex="0" aria-label="Tiempo restante. Pulsa para pausar o reanudar">
    <span class="timer-label">TIEMPO RESTANTE</span>
    <span id="timer-display">30:00</span>
</div>
<div class="container">
    <div id="print-title" style="text-align:center; margin-bottom:24px; font-family:'Playfair Display',serif;">
        <h1 id="print-title-h1" style="font-size:1.4rem; color:#3d2a20;"></h1>
        <p id="print-title-sub" style="font-size:0.85rem; color:#555; margin-top:4px;"></p>
        <p id="print-fecha" style="font-size:0.8rem; color:#777; margin-top:4px;"></p>
    </div>
    <header class="inst-header">
        <img id="inst-logo" class="logo-img" src="" alt="">
        <div class="organismo" id="inst-organismo"></div>
        <h1 id="inst-title"></h1>
        <div class="meta-strip">
            <span class="meta-pill" id="meta-preguntas"></span>
            <span class="meta-pill" id="meta-minutos"></span>
            <span class="meta-pill" id="meta-legislacion"></span>
            <span class="meta-pill" id="meta-referencia"></span>
        </div>
    </header>
    <div class="progress-bar-wrap">
        <div class="progress-bar-fill" id="progress-fill" style="width:0%"></div>
    </div>
    <div id="quiz-container"></div>
    <div class="btn-zone" id="btn-zone">
        <button id="prev-btn" class="btn btn-primary" onclick="move(-1)">← Anterior</button>
        <button id="next-btn" class="btn btn-primary" onclick="move(1)">Siguiente →</button>
        <button id="check-btn"   class="btn btn-danger"   onclick="evaluateExam()">✓ Corregir Expediente</button>
        <button id="print-btn"   class="btn btn-success"  onclick="printResults()">🖨 Imprimir / PDF</button>
        <button id="restart-btn" class="btn btn-info"     onclick="openRandomModal()">🔀 Nuevo Intento (Aleatorio)</button>
        <button id="send-btn"    class="btn btn-send"     onclick="enviarResultados()">📤 Enviar Resultados</button>
        <button id="home-btn-bottom" class="btn btn-info" style="display:none;" onclick="goHome()">🏠 Volver al Menú Principal</button>
        <button id="more-btn" class="btn btn-info" type="button" onclick="toggleMasAcciones()" aria-expanded="false" aria-controls="btn-zone">⋯ Más</button>
    </div>
</div>
<div id="overlay" role="dialog" aria-modal="true" aria-labelledby="overlay-title">
    <button id="overlay-close" onclick="closeOverlay()" title="Cerrar" aria-label="Cerrar">✕</button>
    <div class="overlay-content">
        <div id="gremlin-wrap">
          <svg id="gremlin-svg" viewBox="0 0 220 200" xmlns="http://www.w3.org/2000/svg">
            <rect x="50" y="100" width="110" height="70" rx="6" fill="#1e293b" stroke="#475569" stroke-width="2"/>
            <rect x="58" y="108" width="94" height="52" rx="3" id="screen-glow" fill="#0ea5e9" opacity="0.85"/>
            <path d="M85 120 L105 108 L115 125 L130 112 L120 135 L100 128 Z" fill="#fff" opacity="0.15"/>
            <text x="80" y="140" font-size="10" fill="white" font-family="monospace" font-weight="bold">ERROR!</text>
            <rect x="96" y="170" width="28" height="8" rx="2" fill="#334155"/>
            <rect x="88" y="177" width="44" height="5" rx="2" fill="#475569"/>
            <g id="cable">
                <path d="M200 155 Q175 160 155 155 Q135 150 110 158" stroke="#94a3b8" stroke-width="3" fill="none" stroke-linecap="round"/>
                <rect x="196" y="149" width="14" height="12" rx="2" fill="#64748b" stroke="#94a3b8" stroke-width="1"/>
                <rect x="200" y="145" width="3" height="6" rx="1" fill="#94a3b8"/>
                <rect x="205" y="145" width="3" height="6" rx="1" fill="#94a3b8"/>
            </g>
            <g id="gremlin-body">
                <ellipse cx="112" cy="80" rx="28" ry="32" fill="#4ade80"/>
                <ellipse cx="112" cy="85" rx="18" ry="20" fill="#86efac"/>
                <ellipse cx="112" cy="48" rx="26" ry="24" fill="#4ade80"/>
                <ellipse cx="88" cy="45" rx="10" ry="16" fill="#4ade80" transform="rotate(-20, 88, 45)"/>
                <ellipse cx="136" cy="45" rx="10" ry="16" fill="#4ade80" transform="rotate(20, 136, 45)"/>
                <ellipse cx="88" cy="45" rx="5" ry="10" fill="#f9a8d4" transform="rotate(-20, 88, 45)"/>
                <ellipse cx="136" cy="45" rx="5" ry="10" fill="#f9a8d4" transform="rotate(20, 136, 45)"/>
                <g id="eye-l">
                    <ellipse cx="103" cy="46" rx="7" ry="8" fill="white"/>
                    <ellipse cx="103" cy="48" rx="4" ry="4" fill="#dc2626"/>
                    <ellipse cx="104" cy="47" rx="1.5" ry="1.5" fill="white"/>
                </g>
                <g id="eye-r">
                    <ellipse cx="121" cy="46" rx="7" ry="8" fill="white"/>
                    <ellipse cx="121" cy="48" rx="4" ry="4" fill="#dc2626"/>
                    <ellipse cx="122" cy="47" rx="1.5" ry="1.5" fill="white"/>
                </g>
                <path d="M96 38 Q100 34 108 36" stroke="#166534" stroke-width="2.5" fill="none" stroke-linecap="round"/>
                <path d="M128 36 Q120 34 116 38" stroke="#166534" stroke-width="2.5" fill="none" stroke-linecap="round"/>
                <ellipse cx="112" cy="54" rx="4" ry="3" fill="#16a34a"/>
                <circle cx="110" cy="54" r="1" fill="#15803d"/>
                <circle cx="114" cy="54" r="1" fill="#15803d"/>
                <path d="M100 61 Q112 70 124 61" stroke="#166534" stroke-width="2.5" fill="none" stroke-linecap="round"/>
                <rect x="106" y="61" width="4" height="5" rx="1" fill="white"/>
                <rect x="112" y="61" width="4" height="5" rx="1" fill="white"/>
                <path d="M84 75 Q70 60 60 70" stroke="#4ade80" stroke-width="8" stroke-linecap="round" fill="none"/>
                <path d="M140 75 Q160 60 170 80" stroke="#4ade80" stroke-width="8" stroke-linecap="round" fill="none"/>
                <circle cx="60" cy="70" r="8" fill="#4ade80"/>
                <path d="M54 65 L50 58" stroke="#4ade80" stroke-width="5" stroke-linecap="round"/>
                <path d="M56 63 L53 55" stroke="#4ade80" stroke-width="5" stroke-linecap="round"/>
                <path d="M60 62 L58 54" stroke="#4ade80" stroke-width="5" stroke-linecap="round"/>
                <path d="M100 110 Q95 130 92 140" stroke="#4ade80" stroke-width="10" stroke-linecap="round" fill="none"/>
                <path d="M124 110 Q129 130 132 140" stroke="#4ade80" stroke-width="10" stroke-linecap="round" fill="none"/>
                <ellipse cx="92" cy="143" rx="10" ry="6" fill="#16a34a"/>
                <ellipse cx="132" cy="143" rx="10" ry="6" fill="#16a34a"/>
                <path d="M138 100 Q155 90 158 105 Q161 115 148 112" stroke="#4ade80" stroke-width="6" stroke-linecap="round" fill="none"/>
            </g>
          </svg>
        </div>
        <h1 id="overlay-title">¡TIEMPO AGOTADO!</h1>
        <p class="sub" id="overlay-msg">El tiempo del examen ha concluido. El gremlin ha tirado del cable.<br>A continuación se muestra la corrección completa con motivación legal.</p>
        <div class="score-banner" id="score-banner" style="display:none;"></div>
        <div class="ov-botones">
            <button class="btn btn-danger" id="ov-corr-btn" style="display:inline-flex;" onclick="showCorrectionPanel()">✓ Ver Corrección Completa</button>
            <button class="btn btn-success" id="ov-print-btn" style="display:inline-flex;" onclick="printResults()">🖨 Imprimir / PDF</button>
            <button class="btn btn-info" id="ov-restart-btn" style="display:inline-flex;" onclick="openRandomModal()">🔀 Repetir (Aleatorio)</button>
            <button class="btn btn-send" id="ov-send-btn" style="display:inline-flex;" onclick="enviarResultados()">📤 Enviar Resultados</button>
            <button class="btn btn-info" id="ov-home-btn" style="display:inline-flex;" onclick="goHome()">🏠 Menú Principal</button>
        </div>
        <div id="correction-panel"></div>
    </div>
</div>
<div id="random-modal" onclick="if (event.target === this) closeRandomModal();">
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="rnd-titulo">
        <h3 id="rnd-titulo">🔀 Nuevo intento aleatorio</h3>
        <p id="rnd-sub">¿Cómo quieres repetir el expediente?</p>
        <button class="btn btn-modal-a" id="rnd-answers" onclick="confirmRestart('answers')">🔁 Mismas preguntas y mismo orden<br><small style="font-weight:400;opacity:0.8;">solo cambia el orden de las respuestas</small></button>
        <button class="btn btn-modal-b" id="rnd-order" onclick="confirmRestart('order')">🎲 Mismas preguntas en otro orden<br><small style="font-weight:400;opacity:0.8;">salen todas, barajadas dentro de su bloque y su enunciado</small></button>
        <button class="btn" onclick="closeRandomModal()">Cancelar</button>
    </div>
</div>
`;
    var SCRIPTS = ['js/motor-supuesto.js', 'datos/normas-datos.js', 'config/telemetria-config.js', 'config/impugnaciones-config.js',
                   'config/sync-config.js', 'js/app-supuesto.js', 'js/app-sync.js', 'js/app-uso.js', 'js/app-subrayado.js',
                   'js/app-telemetria.js', 'js/app-impugnar.js'];

    // «sin»: los que no se cargan (la vista previa del editor los pone en window.SUPC1_SIN)
    function montar(sin) {
        document.body.insertAdjacentHTML('beforeend', CUERPO);
        SCRIPTS.forEach(function (ruta) {
            if ((sin && sin.test(ruta)) || document.querySelector('script[src$="' + ruta + '"]')) return;
            var s = document.createElement('script'); s.src = raiz + ruta; s.async = false;      // en orden, uno detrás de otro
            document.body.appendChild(s);
        });
    }

    S.montarExamen = function (datos) {
        var json = document.createElement('script');
        json.type = 'application/json'; json.id = 'datos-supuesto'; json.textContent = JSON.stringify(datos);
        document.body.appendChild(json);
        montar(/telemetria/);        // no es un intento: no se cuenta
    };

    if (document.getElementById('datos-supuesto')) montar(window.SUPC1_SIN);
})();
