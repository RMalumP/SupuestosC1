/* PYTHON EN EL NAVEGADOR · se ejecuta aparte para que la página no se pare
   Carga Pyodide (Python compilado para navegadores) y los mismos .py del editor de escritorio.
   Este trabajador no conoce la sesión ni habla con el servidor: solo recibe archivos y datos. */
const PYODIDE = 'https://cdn.jsdelivr.net/npm/pyodide@314.0.8/';
/* tests/test_puente.py comprueba que no falta ni sobra ninguno */
const MODULOS = ['apartados_datos', 'archivos', 'datos_html', 'estilo', 'estructura', 'exportar_autonomo', 'fusionar', 'herramientas_datos', 'ida_y_vuelta', 'imagenes', 'importar_word', 'impugnaciones_datos', 'informe', 'menu_datos', 'normas_enlaces', 'novedades_datos', 'operaciones', 'piezas', 'publicar', 'puente_herramientas', 'puente_menu', 'puente_web', 'respuestas_datos', 'revision', 'simulacro', 'sincronizar_local', 'temas_datos', 'texto_formato', 'titulos_datos'];
const PROYECTO = '/proyecto/', FIJOS = ['Py/supuesto_plantilla_python.html'];
let py = null, puente = null;

const avance = texto => postMessage({ avance: texto });
const entera = r => r.startsWith('/') ? r : PROYECTO + r;
function escribir(ruta, bytes) {
    const p = entera(ruta); py.FS.mkdirTree(p.slice(0, p.lastIndexOf('/'))); py.FS.writeFile(p, bytes);
}
async function bajar(ruta) {
    const r = await fetch(new URL('../../' + ruta, import.meta.url), { cache: 'no-cache' });
    if (!r.ok) throw new Error('Falta el archivo ' + ruta + ' en la web (error ' + r.status + ').');
    return [ruta, new Uint8Array(await r.arrayBuffer())];
}
const acciones = {
    async arrancar() {
        avance('Bajando Python (solo la primera vez tarda un poco)…');
        const [archivos] = await Promise.all([
            Promise.all(MODULOS.map(m => 'Py/' + m + '.py').concat(FIJOS).map(bajar)),
            import(PYODIDE + 'pyodide.mjs').then(m => m.loadPyodide({ indexURL: PYODIDE })).then(p => { py = p; }, e => { throw new Error('No se ha podido bajar Python: ' + (e && e.message || e)); })
        ]);
        avance('Preparando el editor…');
        ['supuestos', 'datos', 'config'].forEach(d => py.FS.mkdirTree(PROYECTO + d));
        archivos.forEach(([r, b]) => escribir(r, b));
        py.runPython('import sys\nsys.path.insert(0, "' + PROYECTO + 'Py")');
        py.pyimport('puente_menu'); py.pyimport('puente_herramientas'); puente = py.pyimport('puente_web');
        return py.runPython('sys.version.split()[0]');
    },
    escribir({ archivos }) { archivos.forEach(([r, b]) => escribir(r, b)); },
    borrar({ rutas }) { rutas.forEach(r => { try { py.FS.unlink(entera(r)); } catch (e) { /* ya no estaba */ } }); },
    leer({ ruta }) { return py.FS.readFile(entera(ruta)); },
    llamar({ nombre, args }) { return puente.llamar(nombre, args); }
};
onmessage = async e => {
    const { id, accion, datos } = e.data;
    try { const r = await acciones[accion](datos || {}); postMessage({ id, ok: r }); } catch (err) { postMessage({ id, mal: String(err && err.message || err).slice(0, 600) }); }
};
