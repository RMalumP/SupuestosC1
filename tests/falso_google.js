/* Un Google de mentira para las pruebas: da accesos a Drive y dice de quién son. Contesta como el de verdad
   a lo que preguntan servidor/editor-worker.mjs (tokeninfo, about) y servidor/worker.mjs (token). */
'use strict';
const fs = require('fs'), path = require('path');
const CLIENTE = /clientId:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, '..', 'config', 'sync-config.js'), 'utf8'))[1];
const HOSTS = ['oauth2.googleapis.com', 'www.googleapis.com'], DRIVE = 'https://www.googleapis.com/auth/drive.appdata';

function crearGoogle() {
    const g = { accesos: new Map(), codigos: new Map(), permisos: new Map(), caido: false, peticiones: [] }; let n = 0;
    const json = (j, estado) => new Response(JSON.stringify(j), { status: estado || 200, headers: { 'Content-Type': 'application/json' } });
    /* un acceso de una hora de esa cuenta, dado a esta web (o a otra aplicación) */
    g.acceso = (correo, cliente) => { const t = 'ya29.de-mentira-' + String(++n).padStart(8, '0'); g.accesos.set(t, { correo, cliente: cliente || CLIENTE }); return t; };
    g.codigo = correo => { const c = 'codigo-' + (++n); g.codigos.set(c, correo); return c; };
    g.es = url => HOSTS.includes(new URL(url).hostname);
    g.fetch = async (u, op) => {
        const url = new URL(u), o = op || {}, b = new URLSearchParams(o.body || ''), cab = new Headers(o.headers), dado = (cab.get('Authorization') || '').replace(/^Bearer /, ''); g.peticiones.push(url.pathname);
        if (g.caido) throw new TypeError('sin red');
        if (url.pathname === '/tokeninfo') { const a = g.accesos.get(b.get('access_token')); return a ? json({ azp: a.cliente, aud: a.cliente, scope: DRIVE, exp: '9999999999', expires_in: '3500', access_type: 'offline' }) : json({ error: 'invalid_token', error_description: 'Invalid Value' }, 400); }
        if (url.pathname === '/drive/v3/about') { const a = g.accesos.get(dado); return a ? json({ user: { emailAddress: a.correo } }) : json({ error: { code: 401 } }, 401); }
        if (url.pathname === '/token') {
            const correo = b.get('grant_type') === 'refresh_token' ? g.permisos.get(b.get('refresh_token')) : g.codigos.get(b.get('code')); if (!correo) return json({ error: 'invalid_grant' }, 400);
            const r = { access_token: g.acceso(correo), expires_in: 3599, scope: DRIVE, token_type: 'Bearer' }; if (b.get('code')) { g.codigos.delete(b.get('code')); r.refresh_token = '1//permiso-' + (++n); g.permisos.set(r.refresh_token, correo); } return json(r);
        }
        return json({ error: 'ruta' }, 404);
    };
    return g;
}
module.exports = { crearGoogle, CLIENTE };
