/* EL TEMA · antes de pintar nada: el elegido en el editor; si no, el de la web; si no, el del aparato */
(function () {
    'use strict';
    function leer(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    var t = leer('editor:tema') || leer('supc1:tema') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro');
    document.documentElement.setAttribute('data-tema', t === 'oscuro' ? 'oscuro' : 'claro');
})();
/* SI EL EDITOR NO ARRANCA
   Justo después de publicar una versión nueva, el navegador puede tener guardados unos archivos de la
   anterior y mezclarlos con los nuevos. Entonces no encajan y se quedaría en «Abriendo el editor…»:
   aquí se bajan todos otra vez y se recarga la página, una sola vez. */
(function () {
    'use strict';
    var K = 'editor:otra-vez', hecho = false;
    function parado() { return document.querySelector('#app > .arranque'); }
    function reciente() { try { return Date.now() - (+sessionStorage.getItem(K) || 0) < 60000; } catch (e) { return true; } }
    function otraVez() {
        var p = parado(); if (!p || hecho) return; hecho = true;
        if (reciente()) { p.textContent = 'El editor no ha podido abrirse. Espera un minuto y recarga la página.'; return; }
        try { sessionStorage.setItem(K, String(Date.now())); } catch (e) { /* no se repetirá: «reciente» da que sí */ }
        p.textContent = 'Poniendo al día el editor…'; var aqui = new URL('js/', location.href).href;
        var mios = performance.getEntriesByType('resource').map(function (r) { return r.name; }).filter(function (u, i, l) { return u.indexOf(aqui) === 0 && l.indexOf(u) === i; });
        Promise.all(mios.map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () { /* se verá al recargar */ }); })).then(function () { location.reload(); });
    }
    addEventListener('error', otraVez, true);                 // un archivo que falta o que no encaja con los demás
    addEventListener('unhandledrejection', otraVez);
})();
