# -*- coding: utf-8 -*-
"""Exporta un supuesto como UN SOLO archivo HTML autónomo.

Mete dentro del HTML todo lo que el supuesto enlaza (motor, módulos, estilos,
fuentes e imágenes), para que funcione abierto en cualquier sitio sin las
carpetas de la web. No toca el supuesto original ni los HTML publicados.
Lo que solo tiene sentido en la web (service worker, manifiesto) se quita."""
import base64
import mimetypes
import re
from pathlib import Path

# Lo que en un archivo suelto no hace nada (o daría errores): se omite.
OMITIR = ("js/pwa.js",)

_RE_LINK_CSS = re.compile(r'<link\b[^>]*\brel=["\']stylesheet["\'][^>]*>', re.I)
_RE_LINK_OTRO = re.compile(r'<link\b[^>]*\brel=["\'](?:manifest|icon|apple-touch-icon)["\'][^>]*>\s*', re.I)
_RE_SCRIPT = re.compile(r'<script\b([^>]*)\bsrc=["\']([^"\']+)["\']([^>]*)>\s*</script>', re.I)
_RE_HREF = re.compile(r'\bhref=["\']([^"\']+)["\']', re.I)
_RE_URL = re.compile(r'url\(\s*(["\']?)([^)"\']+)\1\s*\)')
_RE_IMG = re.compile(r'(<img\b[^>]*\bsrc=)(["\'])([^"\']+)\2', re.I)
# Imágenes de los supuestos: no son etiquetas del HTML, van en los datos ("src": "img/…").
_RE_IMG_DATOS = re.compile(r'("src"\s*:\s*")((?:[^"\\]|\\.)+\.(?:png|jpe?g|gif|webp))(")', re.I)
_RE_PAGINA = re.compile(r'<script\b[^>]*\bsrc=["\']([^"\']*js/)pagina-supuesto\.js["\'][^>]*>\s*</script>', re.I)
_RE_LOGO = re.compile(r'("logo"\s*:\s*")((?:[^"\\]|\\.)+\.(?:png|jpe?g|gif|webp|svg))(")', re.I)


def _local(ref):
    return not re.match(r'^(?:[a-z]+:|//|#)', ref, re.I)


def _desplegar(html, carpeta):
    """La página la pone js/pagina-supuesto.js: en un archivo suelto se escribe entera, con su cuerpo y las
    etiquetas de sus scripts. Si ese módulo no está en el disco, se queda como estaba."""
    m = _RE_PAGINA.search(html)
    modulo = m and (Path(carpeta) / m.group(1) / "pagina-supuesto.js").resolve()
    if not m or not modulo.is_file():
        return html
    js = modulo.read_text(encoding="utf-8")
    cuerpo = re.search(r"var CUERPO = `(.*?)`;", js, re.S)
    rutas = re.search(r"var SCRIPTS = \[(.*?)\];", js, re.S)
    if not cuerpo or not rutas:
        raise ValueError("js/pagina-supuesto.js ha cambiado: no encuentro CUERPO o SCRIPTS.")
    raiz = m.group(1)[:-len("js/")]
    scripts = "\n".join('<script src="%s%s"></script>' % (raiz, r) for r in re.findall(r"'([^']+)'", rutas.group(1)))
    return html[:m.start()] + cuerpo.group(1) + scripts + html[m.end():]


def _data_uri(ruta):
    tipo = mimetypes.guess_type(str(ruta))[0] or {".woff2": "font/woff2", ".webp": "image/webp"}.get(
        ruta.suffix.lower(), "application/octet-stream")
    return "data:%s;base64,%s" % (tipo, base64.b64encode(ruta.read_bytes()).decode("ascii"))


def _css_en_linea(texto, carpeta):
    """Convierte los url(...) relativos de un CSS (fuentes, imágenes) en data: URIs."""
    def cambia(m):
        ref = m.group(2).strip()
        if not _local(ref) or ref.startswith("data:"):
            return m.group(0)
        ruta = (carpeta / ref.split("#")[0].split("?")[0]).resolve()
        return "url(%s)" % _data_uri(ruta) if ruta.is_file() else m.group(0)
    return _RE_URL.sub(cambia, texto)


def por_traer(html, carpeta, raiz):
    """Lo que enlaza la página y no está en el disco, como rutas desde «raiz». En el editor de la web los
    estilos, el motor y las fuentes se bajan cuando hacen falta. Las fuentes de una hoja de estilos solo
    se conocen cuando la hoja ya está: hay que volver a preguntar después de traerla."""
    carpeta, raiz, res = Path(carpeta), Path(raiz).resolve(), []
    html = _desplegar(html, carpeta)

    def mirar(ref, desde):
        ref = ref.strip().split("?")[0].split("#")[0]
        if not ref or not _local(ref):
            return None
        ruta = (desde / ref).resolve()
        if ruta.is_file():
            return ruta
        if raiz in ruta.parents and ruta.relative_to(raiz).as_posix() not in res:
            res.append(ruta.relative_to(raiz).as_posix())
        return None

    for m in _RE_SCRIPT.finditer(html):
        if not any(m.group(2).endswith(o) for o in OMITIR):
            mirar(m.group(2), carpeta)
    for m in _RE_LINK_CSS.finditer(html):
        h = _RE_HREF.search(m.group(0))
        ruta = mirar(h.group(1), carpeta) if h else None
        if ruta:
            for u in _RE_URL.finditer(ruta.read_text(encoding="utf-8")):
                mirar(u.group(2), ruta.parent)
    for m in _RE_IMG.finditer(html):
        mirar(m.group(3), carpeta)
    for m in _RE_LOGO.finditer(html):
        mirar(m.group(2), carpeta)
    return res


def exportar_html(html, carpeta):
    """Devuelve el HTML con todo lo enlazado metido dentro.
    carpeta: la del supuesto, desde la que se resuelven las rutas relativas."""
    carpeta = Path(carpeta)
    html = _desplegar(html, carpeta)
    faltan = []

    def ruta_de(ref):
        return (carpeta / ref.split("?")[0].split("#")[0]).resolve()

    def omitir(ref):
        return any(ref.replace("\\", "/").endswith(o) for o in OMITIR)

    def css(m):
        h = _RE_HREF.search(m.group(0))
        if not h or not _local(h.group(1)):
            return m.group(0)
        ruta = ruta_de(h.group(1))
        if not ruta.is_file():
            faltan.append(h.group(1))
            return m.group(0)
        texto = _css_en_linea(ruta.read_text(encoding="utf-8"), ruta.parent)
        return "<style>/* %s */\n%s\n</style>" % (h.group(1), texto.replace("</style", "<\\/style"))

    def script(m):
        ref = m.group(2)
        if not _local(ref):
            return m.group(0)
        if omitir(ref):
            return ""
        ruta = ruta_de(ref)
        if not ruta.is_file():
            faltan.append(ref)
            return ""
        js = ruta.read_text(encoding="utf-8").replace("</script", "<\\/script")
        return "<script>/* %s */\n%s\n</script>" % (ref, js)

    def img(m):
        ref = m.group(3)
        if not _local(ref) or ref.startswith("data:"):
            return m.group(0)
        ruta = ruta_de(ref)
        return m.group(1) + m.group(2) + _data_uri(ruta) + m.group(2) if ruta.is_file() else m.group(0)

    def img_datos(m):
        ref = m.group(2)
        if not _local(ref):
            return m.group(0)
        ruta = ruta_de(ref)
        if not ruta.is_file():
            faltan.append(ref)
            return m.group(0)
        return m.group(1) + _data_uri(ruta) + m.group(3)

    html = _RE_LOGO.sub(img_datos, html)
    html = _RE_IMG_DATOS.sub(img_datos, html)     # antes de meter los scripts: solo toca los datos
    html = _RE_LINK_OTRO.sub("", html)
    html = _RE_LINK_CSS.sub(css, html)
    html = _RE_SCRIPT.sub(script, html)
    html = _RE_IMG.sub(img, html)
    html = re.sub(r'(<style>)(.*?)(</style>)', lambda m: m.group(1) + _css_en_linea(m.group(2), carpeta) + m.group(3), html, flags=re.S)
    return html, faltan


def exportar_archivo(origen, destino):
    """Lee el supuesto «origen» (un .html de la web) y escribe «destino» autónomo."""
    origen = Path(origen)
    html, faltan = exportar_html(origen.read_text(encoding="utf-8"), origen.parent)
    Path(destino).write_text(html, encoding="utf-8")
    return faltan
