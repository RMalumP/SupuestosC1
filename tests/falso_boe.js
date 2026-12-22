/* BOE DE MENTIRA para las pruebas: el servicio de datos abiertos de legislación consolidada, con sus dos respuestas en XML.
   Todas las normas tienen los artículos 1 a 400, de 2015; «cambios» dice cuáles han cambiado después: {'BOE-A-…/305': ['20261020', 'texto nuevo']} */
'use strict';
exports.crearBoe = () => {
    const b = { cambios: {}, peticiones: [], caido: false }, xml = (t, estado) => new Response('<?xml version="1.0" encoding="utf-8"?><response><status><code>' + (estado || 200) + '</code><text>ok</text></status><data>' + t + '</data></response>', { status: estado || 200, headers: { 'Content-Type': 'application/xml' } });
    b.fetch = async (direccion, op) => {
        const u = new URL(direccion.url || direccion); b.peticiones.push(u.pathname); if (b.caido) throw new Error('sin conexión'); const m = /^\/datosabiertos\/api\/legislacion-consolidada\/id\/(BOE-A-\d{4}-\d+)\/texto\/(?:(indice)|bloque\/a(\d+)(bis)?)$/.exec(u.pathname);
        if (!m || new Headers(op.headers).get('accept') !== 'application/xml' || +m[3] > 400) return xml('', 404); const c = n => b.cambios[m[1] + '/' + n];
        if (m[2]) return xml('<bloque><id>no</id><titulo>[preambulo]</titulo><fecha_actualizacion>20151031</fecha_actualizacion></bloque>' + Array.from({ length: 400 }, (_, i) => '<bloque><id>a' + (i + 1) + '</id><titulo>Artículo ' + (i + 1) + '</titulo><fecha_actualizacion>' + (c(i + 1) ? c(i + 1)[0] : '20151031') + '</fecha_actualizacion><url>https://www.boe.es/x</url></bloque>').join(''));
        const n = m[3], v = (fecha, dos) => '<version id_norma="' + m[1] + '" fecha_publicacion="' + fecha + '" fecha_vigencia="' + fecha + '"><p class="articulo">Artículo ' + n + '. De mentira.</p><p class="parrafo">1. El primer apartado del artículo ' + n + ' no cambia.</p><p class="parrafo">2. ' + dos + '</p><p class="parrafo">a) Con una letra.</p><blockquote><p class="nota_pie">Nota del BOE.</p></blockquote></version>';
        return xml('<bloque id="a' + n + '" tipo="precepto" titulo="Artículo ' + n + '">' + v('20160102', 'El plazo será de diez días &amp; punto.') + (c(n) ? v(c(n)[0], c(n)[1]) : '') + '</bloque>');
    };
    return b;
};
