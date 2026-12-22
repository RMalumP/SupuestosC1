/* GitHub de mentira, en memoria, con las direcciones que usa servidor/editor-worker.mjs.
   Lo usan tests/test_servidor_editor.mjs y el grupo «editor» de tests/run.js: así se prueba
   el servidor de verdad (el mismo archivo que va en Cloudflare) sin tocar el repositorio. */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
const huella = contenido => { const b = Buffer.from(contenido); return sha1(Buffer.concat([Buffer.from('blob ' + b.length + '\0'), b])); };

function crearGitHub(opciones) {
    const o = Object.assign({ repo: 'persona/web', principal: 'principal', token: 'permiso-de-prueba', archivos: {} }, opciones);
    const blobs = new Map(), arboles = new Map(), commits = new Map(), refs = new Map();
    const g = { o, blobs, arboles, commits, refs, peticiones: [], fallo: null };

    const guardarBlob = c => { const b = Buffer.from(c), s = huella(b); blobs.set(s, b); return s; };
    const guardarArbol = archivos => { const s = sha1(JSON.stringify(Object.entries(archivos).sort())); arboles.set(s, archivos); return s; };
    const guardarCommit = (arbol, padres, mensaje) => { const s = sha1(arbol + padres + mensaje + commits.size); commits.set(s, { arbol, padres, mensaje, fecha: new Date(Date.UTC(2026, 0, 1, 0, commits.size)).toISOString() }); return s; };

    g.huella = huella;
    g.archivos = rama => arboles.get(commits.get(refs.get(rama)).arbol);
    g.leer = (rama, ruta) => { const s = g.archivos(rama)[ruta]; return s && blobs.get(s); };
    /* Otra persona (u otro ordenador) sube algo por su cuenta */
    const antecesores = s => { const v = new Set(), cola = [s]; while (cola.length) { const x = cola.shift(); if (!v.has(x)) { v.add(x); cola.push(...commits.get(x).padres); } } return v; };
    g.cambiar = (rama, cambios, mensaje) => {
        const antes = refs.get(rama) || refs.get(o.principal), a = Object.assign({}, arboles.get(commits.get(antes).arbol));
        Object.keys(cambios).forEach(r => { if (cambios[r] === null) delete a[r]; else a[r] = guardarBlob(cambios[r]); });
        const c = guardarCommit(guardarArbol(a), [antes], mensaje || 'Cambio de fuera'); refs.set(rama, c); return c;
    };

    const ini = {}; Object.keys(o.archivos).forEach(r => { ini[r] = guardarBlob(o.archivos[r]); });
    refs.set(o.principal, guardarCommit(guardarArbol(ini), [], 'Inicio'));

    const json = (d, estado, cab) => new Response(JSON.stringify(d), { status: estado || 200, headers: Object.assign({ 'Content-Type': 'application/json' }, cab) });
    g.fetch = async (direccion, op) => {
        op = op || {};
        const u = new URL(direccion), metodo = op.method || 'GET', cab = new Headers(op.headers || {});
        if (u.hostname === 'docs.google.com') { g.peticiones.push(metodo + ' ' + u.href); const detalle = !/sheet=Impugnaciones/.test(u.href) && g.detalle, hoja = detalle ? detalle : g.hoja === undefined ? 'Marca temporal,ID,Supuesto,Pegunta,Impugnacion del usuario\n' : g.hoja; return new Response(hoja, { headers: { 'Content-Type': hoja.startsWith('<') ? 'text/html' : 'text/csv; charset=utf-8' } }); }
        if (u.hostname !== 'api.github.com') throw new Error('El servidor ha llamado a ' + u.hostname);
        g.peticiones.push(metodo + ' ' + u.pathname + u.search);
        if (g.fallo) { const f = g.fallo(metodo, u.pathname); if (f) return f; }
        if (cab.get('authorization') !== 'Bearer ' + o.token) return json({ message: 'Bad credentials' }, 401);
        const base = '/repos/' + o.repo;
        if (!u.pathname.startsWith(base)) return json({ message: 'Not Found' }, 404);
        const r = decodeURIComponent(u.pathname.slice(base.length)), crudo = /raw/.test(cab.get('accept') || '');
        const cuerpo = op.body ? JSON.parse(typeof op.body === 'string' ? op.body : Buffer.from(op.body).toString('utf8')) : null;
        let m;
        if (metodo === 'GET') {
            if (r === '') return json({ default_branch: o.principal });
            if (r === '/branches') return json([...refs.keys()].map(name => ({ name })));
            if ((m = /^\/git\/matching-refs\/heads\/(.*)$/.exec(r))) return json([...refs].filter(([n]) => n.startsWith(m[1])).map(([n, s]) => ({ ref: 'refs/heads/' + n, object: { sha: s } })));
            if ((m = /^\/git\/ref\/heads\/(.+)$/.exec(r))) return refs.has(m[1]) ? json({ object: { sha: refs.get(m[1]) } }) : json({ message: 'Not Found' }, 404);
            if ((m = /^\/git\/commits\/(\w+)$/.exec(r))) return commits.has(m[1]) ? json({ tree: { sha: commits.get(m[1]).arbol } }) : json({}, 404);
            if ((m = /^\/git\/trees\/(\w+)$/.exec(r))) { const a = arboles.get(commits.get(m[1]).arbol); return json({ tree: Object.keys(a).map(p => ({ path: p, type: 'blob', sha: a[p], size: blobs.get(a[p]).length })) }); }
            if ((m = /^\/git\/blobs\/(\w+)$/.exec(r))) return blobs.has(m[1]) && crudo ? new Response(blobs.get(m[1])) : json({}, 404);
            if ((m = /^\/contents\/(.+)$/.exec(r))) { const ref = u.searchParams.get('ref'), c = commits.get(refs.get(ref) || ref), s = c && arboles.get(c.arbol)[m[1]]; return s && crudo ? new Response(blobs.get(s)) : json({}, 404); }
            if ((m = /^\/compare\/(.+)\.\.\.(.+)$/.exec(r))) {
                const [a, b] = [refs.get(m[1]), refs.get(m[2])], deA = antecesores(a), nuevos = [...antecesores(b)].filter(s => !deA.has(s)), base = [...antecesores(b)].find(s => deA.has(s));
                const x = arboles.get(commits.get(base).arbol), y = arboles.get(commits.get(b).arbol), distintos = [...new Set(Object.keys(x).concat(Object.keys(y)))].filter(p => x[p] !== y[p]);
                return json({ merge_base_commit: { sha: base }, ahead_by: nuevos.length, files: distintos.map(p => ({ filename: p })), commits: nuevos.reverse().map(s => ({ commit: { message: commits.get(s).mensaje, committer: { date: commits.get(s).fecha } } })) });
            }
            if ((m = /^\/commits\/(\w+)$/.exec(r))) {
                const c = commits.get(m[1]); if (!c) return json({}, 404); const y = arboles.get(c.arbol), x = c.padres[0] ? arboles.get(commits.get(c.padres[0]).arbol) : {};
                return json({ parents: c.padres.map(sha => ({ sha })), files: [...new Set(Object.keys(x).concat(Object.keys(y)))].filter(p => x[p] !== y[p]).map(filename => ({ filename, status: !x[filename] ? 'added' : !y[filename] ? 'removed' : 'modified' })) });
            }
            if (r === '/commits') {
                const lista = []; let s = refs.get(u.searchParams.get('sha')); const p = u.searchParams.get('path');
                const de = x => { const y = arboles.get(commits.get(x).arbol); return y[p] || JSON.stringify(Object.entries(y).filter(([r]) => r.startsWith(p + '/')).sort()); };      // un archivo o una carpeta
                while (s) { const c = commits.get(s), padre = c.padres[0]; if (padre ? de(s) !== de(padre) : arboles.get(c.arbol)[p] || de(s) !== '[]') lista.push({ sha: s, parents: c.padres.map(sha => ({ sha })), commit: { message: c.mensaje, author: { name: 'Quien sube' }, committer: { date: c.fecha } } }); s = padre; }
                const n = +u.searchParams.get('per_page'), k = +u.searchParams.get('page'); return json(lista.slice((k - 1) * n, k * n));
            }
        }
        if (metodo === 'POST' && r === '/git/blobs') return json({ sha: guardarBlob(Buffer.from(cuerpo.content, cuerpo.encoding)) }, 201);
        if (metodo === 'POST' && r === '/git/trees') {
            const a = Object.assign({}, arboles.get(cuerpo.base_tree));
            for (const e of cuerpo.tree) {
                if (e.sha === null) { if (!a[e.path]) return json({ message: 'GitRPC::BadObjectState' }, 422); delete a[e.path]; }
                else if (e.sha) { if (!blobs.has(e.sha)) return json({}, 422); a[e.path] = e.sha; }
                else a[e.path] = guardarBlob(e.content);
            }
            return json({ sha: guardarArbol(a) }, 201);
        }
        if (metodo === 'POST' && r === '/git/commits') return json({ sha: guardarCommit(cuerpo.tree, cuerpo.parents, cuerpo.message) }, 201);
        if (metodo === 'POST' && r === '/git/refs') { const n = cuerpo.ref.replace('refs/heads/', ''); if (refs.has(n)) return json({}, 422); refs.set(n, cuerpo.sha); return json({}, 201); }
        if (metodo === 'PATCH' && (m = /^\/git\/refs\/heads\/(.+)$/.exec(r))) {
            if (cuerpo.force !== false || commits.get(cuerpo.sha).padres[0] !== refs.get(m[1])) return json({ message: 'Update is not a fast forward' }, 422);
            refs.set(m[1], cuerpo.sha); return json({});
        }
        return json({ message: 'Sin preparar: ' + metodo + ' ' + r }, 404);
    };
    return g;
}

/* El almacén (KV de Cloudflare) de mentira */
function crearAlmacen() {
    const m = new Map(), fichas = new Map(), leer = (k, tipo) => !m.has(k) ? null : tipo === 'json' ? JSON.parse(m.get(k)) : tipo === 'arrayBuffer' ? new Uint8Array(Buffer.from(m.get(k))).buffer : m.get(k);
    return {
        m, fichas, get: async (k, tipo) => leer(k, tipo), delete: async k => { m.delete(k); fichas.delete(k); },
        getWithMetadata: async k => ({ value: leer(k), metadata: fichas.get(k) || null }),
        put: async (k, v, o) => { const f = o && o.metadata; if (f && Buffer.byteLength(JSON.stringify(f)) > 1024) throw new Error('metadata de más de 1024 bytes'); m.set(k, ArrayBuffer.isView(v) || v instanceof ArrayBuffer ? Buffer.from(v) : String(v)); if (f) fichas.set(k, JSON.parse(JSON.stringify(f))); else fichas.delete(k); },
        list: async o => { const todas = [...m.keys()].filter(k => k.startsWith(o.prefix)).sort(), i = +(o.cursor || 0), n = 1000, fin = i + n >= todas.length; return { keys: todas.slice(i, i + n).map(name => Object.assign({ name }, fichas.has(name) && { metadata: fichas.get(name) })), list_complete: fin, cursor: fin ? undefined : String(i + n) }; }
    };
}

/* Los archivos del proyecto que ve el editor, más uno que NO debe ver */
function archivosDelProyecto(raiz, carpetas) {
    const res = { 'index.html': 'portada' };
    const mirar = d => fs.readdirSync(path.join(raiz, d), { withFileTypes: true }).forEach(e => {
        const r = d + '/' + e.name; if (e.isDirectory()) mirar(r); else res[r] = fs.readFileSync(path.join(raiz, r));
    });
    (carpetas || ['supuestos', 'datos', 'config']).forEach(mirar);
    return res;
}
module.exports = { crearGitHub, crearAlmacen, archivosDelProyecto, huella };
