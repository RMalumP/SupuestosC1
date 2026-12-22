/* IMÁGENES de un bloque de hechos, de una pregunta o de una motivación (imagenes.py)
   Una imagen recién elegida se deja en la copia de Python y en los datos lleva «origen»;
   al guardar, Python la reparte a supuestos/img/NOMBRE/ y le pone su «src». */
import { h, campo, boton, entrada, estado, elegir } from './ui.js';
import * as py from './py.js';
import { def } from './documento.js';

export const nuevas = new Map();                                    // origen → bytes (para los borradores)
const urls = new Map();                                              // lo que se enseña en miniatura
const extension = n => (/\.[a-z0-9]+$/i.exec(n) || [''])[0].toLowerCase();
const nombre = im => (im.origen || im.src || '').split('/').pop();
const tipo = n => 'image/' + ({ '.jpg': 'jpeg', '.jpeg': 'jpeg', '.svg': 'svg+xml' }[extension(n)] || extension(n).slice(1));

export { miniatura as direccion };
async function miniatura(im) {
    const k = im.origen || 'supuestos/' + im.src; if (urls.has(k)) return urls.get(k);
    let bytes = nuevas.get(k);
    if (!bytes) { try { bytes = await py.leer(k); } catch (e) { return null; } }
    const u = URL.createObjectURL(new Blob([bytes], { type: tipo(k) })); urls.set(k, u); return u;
}
export function olvidar() { urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); }

/* Una foto del móvil pesa varios megas: se ofrece dejarla en un tamaño razonable */
async function reducir(archivo) {
    const foto = await createImageBitmap(archivo), k = Math.min(1, 1600 / Math.max(foto.width, foto.height)), c = document.createElement('canvas');
    c.width = Math.round(foto.width * k); c.height = Math.round(foto.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(foto, 0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
    return b && b.size < archivo.size ? new File([b], archivo.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : archivo;
}
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.round(n / 1024) + ' KB';
async function preparar(archivo) {
    if (archivo.size > def.imagenes.pesoAviso && extension(archivo.name) !== '.gif') {
        const chica = await reducir(archivo).catch(() => archivo);
        if (chica !== archivo) {
            const r = await elegir('La imagen pesa mucho', '«' + archivo.name + '» pesa ' + kb(archivo.size) + ' y tardaría en cargar con datos móviles.\n\nReducida se queda en ' + kb(chica.size) + '.', [{ texto: 'Dejarla como está', valor: 'no' }, { texto: 'Reducirla', valor: 'si', clase: 'principal' }]);
            if (r === null) return null; if (r === 'si') archivo = chica;
        }
    }
    return { src: '', pie: '', origen: await guardarNueva(archivo.name, new Uint8Array(await archivo.arrayBuffer())) };
}
/* Deja una imagen que aún no es de ningún supuesto en la copia de Python → su «origen» */
export async function guardarNueva(nombre_, bytes) {
    const origen = '/proyecto/nuevas/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '/' + nombre_.replace(/[\\/]/g, '-');
    await py.escribir([[origen, bytes]]); nuevas.set(origen, bytes); return origen;
}

/* lista() → las imágenes ahora mismo; poner(lista) las cambia en los datos.
   El recuadro no se ve mientras no haya ninguna; con «elegir()» se abre el selector de archivos y con
   «anadir(archivos)» entran las pegadas o soltadas. */
export function imagenes({ titulo, ayuda, tecnico, lista, poner }) {
    const max = def.imagenes.maximo, filas = h('div.imgs'), cuenta = h('span.menudo');
    const cambiar = l => { poner(l); pintar(); el.hidden = !l.length; };
    async function anadir(archivos) {
        const buenas = archivos.filter(Boolean).filter(a => def.imagenes.extensiones.includes(extension(a.name))), libres = max - (lista() || []).length;
        for (const a of buenas.slice(0, libres)) { const im = await preparar(a); if (im) cambiar((lista() || []).concat(im)); }
        const sobran = buenas.length - Math.max(0, libres), raros = archivos.length - buenas.length;
        if (sobran > 0 || raros) estado((sobran > 0 ? 'Caben ' + max + ' imágenes por recuadro. ' : '') + (raros ? raros + ' archivo(s) no son PNG, JPG, GIF ni WebP.' : ''), 'mal');
    }
    const elegirArchivo = h('input', { type: 'file', accept: def.imagenes.extensiones.join(','), multiple: true, hidden: true, onchange: e => { const a = [...e.target.files]; e.target.value = ''; anadir(a); } });
    const mas = boton('＋ Añadir imagen…', () => elegirArchivo.click());
    function pintar() {
        const l = lista() || []; cuenta.textContent = l.length + ' de ' + max; mas.disabled = l.length >= max;
        filas.replaceChildren(...l.map((im, i) => {
            const foto = h('img', { alt: im.pie || nombre(im), hidden: true }), aviso = h('span.menudo', '…');
            miniatura(im).then(u => { if (u) { foto.src = u; foto.hidden = false; aviso.remove(); } else aviso.textContent = 'No encuentro el archivo'; });
            const mover = paso => { const n = l.slice(); [n[i], n[i + paso]] = [n[i + paso], n[i]]; cambiar(n); };
            return h('div.img', h('div.img-foto', foto, aviso), h('div.img-datos', h('code', nombre(im)), im.origen && h('span.menudo', 'nueva: se copia al guardar'),
                entrada(im.pie, v => { im.pie = v.trim(); poner(lista()); }, { placeholder: 'Pie de la imagen (opcional)', 'aria-label': 'Pie de la imagen ' + (i + 1) }),
                h('div.botones', boton('▲', () => mover(-1), { disabled: i === 0, 'aria-label': 'Subir la imagen' }), boton('▼', () => mover(1), { disabled: i === l.length - 1, 'aria-label': 'Bajar la imagen' }), boton('Quitar', () => cambiar(l.filter(x => x !== im)), { clase: 'rojo' }))));
        }));
    }
    const el = campo({ titulo, ayuda, tecnico: tecnico || 'imgs[]  →  <figure class="sup-img">', control: h('div.zona-imgs', filas, h('div.fila', mas, cuenta, elegirArchivo)) });
    pintar(); el.hidden = !(lista() || []).length; el.anadir = anadir; el.elegir = () => elegirArchivo.click();
    el.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    el.addEventListener('drop', e => { if (e.dataTransfer.files.length) { e.preventDefault(); anadir([...e.dataTransfer.files]); } });
    return el;
}
/* Las imágenes sin guardar que usan esos datos (van con el borrador) */
export function deBorrador(datos) {
    const t = JSON.stringify(datos); return [...nuevas].filter(([r]) => t.includes(JSON.stringify(r).slice(1, -1)));
}
export async function recuperar(lista) { (lista || []).forEach(([r, b]) => nuevas.set(r, b)); await py.escribir(lista || []); }
