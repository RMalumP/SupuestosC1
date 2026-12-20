/* Migración automática del progreso guardado en la web antigua (rmalump.github.io).
   Al pasar a supuestosc1.com el navegador estrena almacenamiento vacío. La primera vez,
   esta página salta un instante al puente rmalump.github.io/migrar/, que lee las claves
   «supc1:*» del origen antiguo y vuelve aquí con ellas en el fragmento (#), que no se
   envía a ningún servidor. Solo añade claves que no existan: nunca pisa progreso nuevo. */
(function () {
  var DOMINIO = 'supuestosc1.com';
  var PUENTE = 'https://rmalump.github.io/Migrar/';
  var MARCA = 'supc1:migracion-github-2';   // nueva marca: reintenta quien pasó con la ruta rota
  var PREFIJO = '#supc1-migra=';
  try {
    var h = location.hostname.replace(/^www\./, '');
    if (h !== DOMINIO) return;
    var ls = window.localStorage;
    var hash = location.hash || '';
    if (ls.getItem(MARCA) && hash.indexOf(PREFIJO) !== 0) return;
    if (navigator.webdriver || /bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent)) return;

    if (hash.indexOf(PREFIJO) === 0) {
      var limpia = location.pathname + location.search;
      var carga = hash.slice(PREFIJO.length);
      ls.setItem(MARCA, new Date().toISOString());
      history.replaceState(null, '', limpia);
      if (!carga) return;                      // en la web antigua no había nada
      decodificar(carga).then(function (datos) {
        var n = 0;
        Object.keys(datos || {}).forEach(function (k) {
          if (k.indexOf('supc1:') !== 0 || k === MARCA) return;
          if (ls.getItem(k) === null) { ls.setItem(k, String(datos[k])); n++; }
        });
        if (n) location.reload();
      }).catch(function () {});
      return;
    }
    // Primera visita: marcar antes de salir (evita bucles si el puente falla) e ir al puente.
    ls.setItem(MARCA, 'pendiente');
    location.replace(PUENTE + '?vuelta=' + encodeURIComponent(location.href.split('#')[0]));
  } catch (e) { /* sin localStorage o modo privado: no hacer nada */ }

  function decodificar(txt) {
    var b64 = txt.replace(/-/g, '+').replace(/_/g, '/');
    var gz = b64.charAt(0) === 'z';
    var bin = atob(b64.slice(1));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (!gz) return Promise.resolve(JSON.parse(new TextDecoder().decode(bytes)));
    var s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(s).text().then(JSON.parse);
  }
})();
