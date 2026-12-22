/* PUBLICAR · lleva a GitHub lo que se ha guardado en este navegador.
   Quien no sube a GitHub («propone») usa esta misma ventana para mandárselo a la maestra. */
import { h, ventana, confirmar, avisar, estado, entrada, campo, boton, vaciar, prefs, ocupado, casilla } from './ui.js';
import * as py from './py.js';
import * as proyecto from './proyecto.js';
import { doc, avisar as avisarDoc } from './documento.js';
import * as api from './api.js';
import { guardar, nombreDe, abrir } from './archivo.js';
import { rapido } from './aspecto.js';

const TIPOS = { nuevo: 'nuevo', modificado: 'cambiado', borrado: 'borrado' };
export const nombre = r => r === 'datos/supuestos-datos.js' ? 'Menú de inicio' : r === 'datos/normas-datos.js' ? 'Normas' : /^supuestos\/img\//.test(r) ? 'Imagen ' + r.split('/').slice(2).join('/') : /\.html$/.test(r) ? nombreDe(r) : r;
export const cuantos = () => [...proyecto.p.locales.keys()].filter(r => proyecto.estadoDe(r) === 'pendiente').length;
function sugerir(l) {
    const n = t => l.filter(x => x.tipo === t).length; if (l.length === 1 && l[0].tipo !== 'borrado') return 'Actualizo ' + l[0].ruta.split('/').pop();
    return 'Actualizo ' + l.length + ' archivos (' + n('nuevo') + ' nuevos, ' + n('modificado') + ' modificados, ' + n('borrado') + ' borrados)';
}

/* Se mira cada vez, no al cargar la página: entonces todavía no se sabe quién va a entrar */
const luego = () => api.quien().maestra ? 'La web no cambia hasta que la pases tú, en «Editores».' : 'La web no cambia hasta que lo revise quien la lleva.';

export async function publicar() {
    const maestra = api.quien().maestra, LUEGO = luego(), manda = !!proyecto.p.quien.propone, VERBO = manda ? 'Enviar' : 'Publicar', verbo = VERBO.toLowerCase(), AHI = manda ? 'lo que ya has enviado' : 'esa rama';
    if (doc.sucio || doc.solo) { if (!await guardar({ callado: true })) return; }      // el guardado automático no quita las imágenes que sobran ni avisa de los errores
    if (!proyecto.p.locales.size) return estado('No hay nada que ' + verbo + ': está todo ' + (manda ? 'enviado' : 'publicado') + '.');
    const destinos = proyecto.destinos().sort((a, b) => (b.clave === 'principal') - (a.clave === 'principal')), prefe = prefs.leer('destino', destinos[0].clave); let clave = destinos.some(d => d.clave === prefe) ? prefe : destinos[0].clave, destino = null, filas = [], marcadas = new Set(), tocado = false, turno = 0;
    const TEXTO = { envio: () => ['A quien lleva la web', 'Lo revisa y decide qué se publica. No se sube nada a GitHub.'], dia: r => ['Dejarlo para revisar', LUEGO + ' Se guarda en la rama ' + r + '.'], actual: r => ['Dejarlo en la rama con la que trabajas', LUEGO + ' Es ' + r + '.'], principal: () => ['Que salga en la web', 'Se ve en uno o dos minutos. Si te arrepientes, podrás volver atrás.'] };
    const lista = h('div.archivos'), aviso = h('p.menudo', { role: 'status' }), mensaje = entrada('', () => { tocado = true; }, { maxlength: 200 });
    const version = casilla('Subir el número de versión (quien tenga la web instalada verá el aviso de «Actualizar»)', prefs.leer('subirVersion', true), v => prefs.poner('subirVersion', v));
    const radios = h('div.opciones', { role: 'radiogroup', 'aria-label': 'Dónde' }, destinos.map(d => h('label.casilla.dos-lineas', h('input', { type: 'radio', name: 'destino', checked: d.clave === clave, onchange: () => { clave = d.clave; rotular(); mirar(); } }), h('span', h('b', TEXTO[d.clave](d.rama)[0]), h('small', TEXTO[d.clave](d.rama)[1])))));
    const bPublicar = boton('', () => subir(), { clase: 'principal' }), rotular = () => { bPublicar.textContent = manda ? VERBO : clave === 'principal' ? 'Publicar en la web' : 'Dejar para revisar'; }; rotular();
    const v = ventana({ titulo: VERBO, ancho: 'ancha', cuerpo: [h('h3', manda ? '¿A quién?' : '¿Dónde?'), radios, h('h3', 'Archivos'), lista, aviso, manda ? campo({ titulo: 'Mensaje (qué has cambiado)', control: mensaje }) : h('details', h('summary', 'Más opciones'), h('div.parte', campo({ titulo: 'Qué has cambiado (queda en el historial)', control: mensaje }), version))], botones: [{ texto: 'Cerrar', valor: null }, bPublicar] });

    async function mirar() {
        const yo = ++turno; bPublicar.disabled = true; aviso.textContent = manda ? 'Mirando qué has enviado ya…' : 'Mirando si ha cambiado algo…'; aviso.className = 'menudo';
        try {
            const d = await proyecto.mirar(destinos.find(x => x.clave === clave).rama); if (yo !== turno) return;
            destino = d; filas = proyecto.pendientes(d); marcadas = new Set(filas.filter(f => !f.ya && !f.choca).map(f => f.ruta)); pintar();
        } catch (e) { if (yo === turno) fallar(e.message); }
    }
    const fallar = t => { aviso.textContent = t; aviso.className = 'error'; bPublicar.disabled = false; };
    function pintar() {
        vaciar(lista, filas.map(f => h('div.archivo', { clase: f.choca ? 'choca' : f.ya ? 'ya' : '' },
            h('label.casilla', h('input', { type: 'checkbox', checked: marcadas.has(f.ruta), disabled: f.ya, onchange: e => { if (e.target.checked) marcadas.add(f.ruta); else marcadas.delete(f.ruta); resumir(); } }), h('span', h('b', nombre(f.ruta)), h('small', f.ya ? (manda ? 'ya enviado' : clave === 'principal' ? 'ya está en la web' : 'ya está para revisar') : TIPOS[f.tipo], f.junta && !f.choca && !f.ya && ' · se junta con lo que ha cambiado en ' + AHI, f.choca && (f.junta ? ' · cambiado en los dos sitios (' + f.choques.join('; ') + '): si lo marcas, en eso se queda lo tuyo' : manda ? ' · enviaste otra cosa desde otro ordenador: si lo marcas, se queda lo de aquí' : ' · también ha cambiado en esa rama: si lo marcas, se queda lo tuyo')))),
            boton('Descartar', () => descartar(f.ruta), { clase: 'enlace', title: 'Tirar este cambio y volver a lo publicado' + (manda ? ' (y retirarlo de lo enviado)' : '') })))); resumir();
    }
    function resumir() {
        const l = filas.filter(f => marcadas.has(f.ruta)); if (!tocado) mensaje.value = l.length ? sugerir(l) : '';
        bPublicar.disabled = !l.length; aviso.className = 'menudo'; aviso.textContent = !filas.length ? 'Nada que ' + verbo + '.' : l.length ? l.length + (l.length === 1 ? ' archivo' : ' archivos') + ' de ' + filas.length + '.' : 'Marca lo que quieras ' + verbo + '.';
    }
    async function descartar(ruta) {
        if (!await confirmar('Descartar', 'Se pierde el cambio de «' + nombre(ruta) + '» y se vuelve a lo publicado.' + (manda ? ' Si ya lo habías enviado, se retira.' : ''), 'Descartar', true)) return;
        try { await (/\.html$/.test(ruta) ? proyecto.descartarSupuesto(ruta) : proyecto.descartar([ruta])); avisarDoc('estado'); if (doc.ruta === ruta && proyecto.huellaAqui(ruta)) await abrir(ruta, true); await mirar(); } catch (e) { fallar(e.message); }
    }
    async function subir(repetido) {
        let rutas = filas.filter(f => marcadas.has(f.ruta)).map(f => f.ruta); if (!rutas.length) return;
        rutas = proyecto.conImagenes(rutas, filas.filter(f => !f.ya));
        if (!repetido) {
            const malos = [];
            for (const r of rutas.filter(x => /^supuestos\/[^/]+\.html$/.test(x) && proyecto.huellaAqui(x))) { try { (await py.llamar('graves', { ruta: r })).forEach(x => malos.push(nombreDe(r) + ': ' + x)); } catch (e) { malos.push(nombreDe(r) + ': ' + e.message); } }
            if (malos.length) return fallar('Hay errores graves; arréglalos antes de ' + verbo + '. ' + malos.slice(0, 6).join('  ·  ') + (malos.length > 6 ? '  …' : ''));
            const pisa = filas.filter(f => f.choca && rutas.includes(f.ruta));
            if (pisa.length && !await confirmar('Se van a sustituir cambios', 'Esto ha cambiado también en ' + (manda ? AHI : '«' + destino.rama + '»') + ' y se quedará lo de aquí:\n\n' + pisa.map(f => '· ' + nombre(f.ruta)).join('\n\n'), VERBO + ' lo mío', true)) return;
        }
        bPublicar.disabled = true;
        try {
            const r = await ocupado(manda ? 'Enviando…' : 'Publicando…', decir => proyecto.publicar({ destino, rutas, mensaje: mensaje.value.trim() || sugerir(filas.filter(f => rutas.includes(f.ruta))), subirVersion: version.firstChild.checked, avance: decir }));
            if (!manda) prefs.poner('destino', clave); avisarDoc('estado'); v.cerrar(null); hecho(r, clave);
        } catch (e) {
            // Alguien ha publicado mientras tanto: se vuelve a mirar y, si no toca lo mismo, se sigue solo
            if (e.codigo === 'ha_cambiado' && !repetido) { const antes = marcadas; await mirar(); if (!filas.some(f => f.choca && antes.has(f.ruta))) { marcadas = new Set([...antes].filter(r => filas.some(f => f.ruta === r && !f.ya))); pintar(); if (marcadas.size) return subir(true); } }
            fallar(e.message);
        }
    }
    mirar();
}
async function atras(r, v) {
    if (!await confirmar('Volver atrás', 'La web vuelve a quedar como estaba antes de esta publicación.\n\nLo que has cambiado no se pierde: sigue aquí, sin publicar.', 'Volver atrás', true)) return;
    try { await ocupado('Volviendo a lo de antes…', () => proyecto.volverAtras(r)); v.cerrar(null); avisarDoc('estado'); estado('La web vuelve a como estaba. Tus cambios siguen aquí, sin publicar.'); } catch (e) { estado(e.message, 'mal'); avisar('No se ha podido volver atrás', e.message); }
}
function hecho(r, clave) {
    if (clave === 'envio') return estado('Enviado. Lo verá quien lleva la web; si lo publica, aquí saldrá como publicado.');
    if (r.sinCambios) return estado('No había nada que publicar: ya estaba igual.');
    const web = clave === 'principal', n = r.version ? ' Versión ' + r.version.despues + '.' : '';
    const v = ventana({ titulo: web ? 'Publicado' : 'Guardado para revisar', cuerpo: [h('p', web ? 'Los cambios están en camino: la web se actualiza en uno o dos minutos.' + n : 'Está en la rama «' + r.rama + '».' + n + ' ' + luego()), h('p', h('a', { href: r.enlace, target: '_blank', rel: 'noopener' }, 'Ver el cambio en GitHub'))], botones: [web && { texto: 'Volver atrás…', al: () => atras(r, v) }, { texto: 'Entendido', valor: true, clase: 'principal' }].filter(Boolean) });
    v.cerrada.then(x => { if (x && rapido()) close(); });      // venía de la web a arreglar una pregunta: se vuelve allí
}
