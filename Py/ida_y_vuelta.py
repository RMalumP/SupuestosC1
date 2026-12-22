# -*- coding: utf-8 -*-
"""
BAJAR UN SUPUESTO COMPLETO, CAMBIARLO EN EL ORDENADOR Y VOLVER A TRAERLO  (sin ventana)
══════════════════════════════════════════════════════════════════════════════════════
preparar()  al archivo suelto de exportar_autonomo.py le pone los datos arriba del todo, para que se
            encuentren al abrirlo con un editor de texto, y una ficha con lo que hace falta a la vuelta:
            de qué supuesto es, cómo se llamaban sus imágenes (van dentro) y cómo era la página.
leer()      de ese archivo, ya cambiado, saca los datos con sus imágenes otra vez en su sitio.

Vuelven los datos (preguntas, enunciados, bloques, títulos, colores…). La página es una para todos los
supuestos (js/pagina-supuesto.js): si se ha tocado su HTML o su CSS, se avisa y eso no se trae.
"""
import base64
import hashlib
import json
import re
from pathlib import Path

import datos_html as dh
import imagenes

ID_FICHA = "supuesto-descargado"
_FICHA = re.compile(r'<script\b[^>]*\bid=["\']%s["\'][^>]*>(.*?)</script>\n?' % ID_FICHA, re.S | re.I)
_AVISO = """<!-- ════════ AQUÍ ESTÁ EL SUPUESTO: título, enunciados, preguntas, respuestas y motivaciones ════════
     Cambia los textos entre comillas. Las comillas de dentro de un texto se escriben \\" y «correctas» cuenta
     desde 0 (0 = A, 1 = B…). Guarda, ábrelo en el navegador para ver cómo queda y tráelo al editor con
     «Importar supuesto completo…». Lo de debajo de las preguntas es la página: lo que cambies ahí no se trae. -->
"""
_AVISO_FIN = "<!-- ════════ FIN DEL SUPUESTO · desde aquí es la página ════════ -->\n"
_DATA = re.compile(r"data:image/([a-z0-9.+-]+);base64,(.+)", re.I | re.S)
_EXTENSION = {"jpeg": ".jpg", "svg+xml": ".svg"}


def _sha(texto):
    return hashlib.sha256(texto if isinstance(texto, bytes) else texto.encode("utf-8")).hexdigest()[:20]


def huella_datos(datos):
    """La misma para los mismos datos, vengan del editor o de un archivo."""
    return _sha(dh.datos_a_json(dh.normalizar(json.loads(dh.datos_a_json(datos)))))


def _pagina(html):
    """Huella de la página sin los datos, el título ni los espacios (un editor de texto puede cambiarlos)."""
    html = _FICHA.sub("", dh.RE_BLOQUE_JSON.sub("", html))
    html = re.sub(r"<title>.*?</title>", "", html, count=1, flags=re.S | re.I)
    return _sha(re.sub(r"\s+", "", html))


def preparar(html, datos, ruta=None, fecha=""):
    """html: el archivo suelto. datos: los del editor, con las imágenes por su nombre."""
    bloque = dh.RE_BLOQUE_JSON.search(html)
    if not bloque:                                               # plantilla antigua: se baja tal cual
        return html
    dentro = dh.normalizar(json.loads(bloque.group(2)))
    nombres = {_sha(b["src"]): a["src"] for (_, a), (_, b) in zip(imagenes.todas(datos), imagenes.todas(dentro))
               if a.get("src") and b.get("src", "").startswith("data:")}
    logo = (datos.get("config") or {}).get("logo") or ""
    if dentro["config"].get("logo") != logo:
        nombres[_sha(dentro["config"]["logo"])] = logo
    html = html[:bloque.start()] + html[bloque.end():].lstrip("\n")
    sitio = html.index("<script")                                # antes de lo largo: programas, estilos y fuentes
    html = html[:sitio] + _AVISO + bloque.group(0) + "\n" + _AVISO_FIN + html[sitio:]
    ficha = {"archivo": Path(ruta).stem if ruta else "", "fecha": fecha, "datos": huella_datos(datos),
             "pagina": _pagina(html), "imagenes": nombres}
    texto = json.dumps(ficha, ensure_ascii=False).replace("<", "\\u003c")
    return html.replace(_AVISO_FIN, '%s<script type="application/json" id="%s">%s</script>\n' % (_AVISO_FIN, ID_FICHA, texto), 1)


def _roto(html, bloque, err):
    """El error de JSON, dicho con la línea del archivo que se ve en un editor de texto."""
    linea = html.count("\n", 0, bloque.start(2)) + err.lineno
    texto = html.split("\n")[linea - 1].strip()[:120]
    return ValueError("Los datos tienen un error de escritura en la línea %d del archivo%s\n\nSuele ser una coma o unas comillas "
                      "que faltan o sobran ahí o en la línea de antes." % (linea, ":\n\n" + texto if texto else "."))


def leer(html, carpeta_nuevas):
    """→ {datos, archivo, fecha, huella, paginaCambiada, imagenes: [rutas de las nuevas], faltan}
    Las imágenes que venían dentro recuperan su nombre; las que se han puesto en el ordenador se dejan en
    carpeta_nuevas y llevan «origen», como las recién elegidas en el editor."""
    html = html.lstrip("\ufeff").replace("\r\n", "\n")
    bloque = dh.RE_BLOQUE_JSON.search(html)
    m = _FICHA.search(html)
    try:
        ficha = json.loads(m.group(1)) if m else {}
    except ValueError:
        ficha = {}
    if bloque:
        try:
            datos = json.loads(bloque.group(2))
        except json.JSONDecodeError as err:
            raise _roto(html, bloque, err) from None
        if not isinstance(datos, dict) or not isinstance(datos.get("preguntas"), list) or not isinstance(datos.get("config"), dict):
            raise ValueError("En ese archivo falta la parte «config» o la de «preguntas».")
        datos = dh.normalizar(datos)
    else:
        datos = dh.leer_texto(html)[0]
    nombres, nuevas, faltan = ficha.get("imagenes") or {}, [], []
    logo = str(datos["config"].get("logo") or "")
    if logo.startswith("data:"):
        datos["config"]["logo"] = nombres.get(_sha(logo), logo)
    for donde, im in imagenes.todas(datos):
        src = im.get("src") or ""
        if not src.startswith("data:"):
            if not src.startswith(imagenes.CARPETA + "/"):
                faltan.append("%s: %s" % (donde, imagenes.nombre_de(im)))
            continue
        if _sha(src) in nombres:
            im["src"] = nombres[_sha(src)]
            continue
        dentro = _DATA.fullmatch(src.strip())
        ext = dentro and _EXTENSION.get(dentro.group(1).lower(), "." + dentro.group(1).lower())
        im["src"] = ""
        if ext not in imagenes.EXTENSIONES:
            faltan.append("%s: imagen de un tipo que no vale" % donde)
            continue
        try:
            contenido = base64.b64decode(re.sub(r"\s+", "", dentro.group(2)), validate=True)
        except ValueError:
            faltan.append("%s: imagen dañada" % donde)
            continue
        destino = Path(carpeta_nuevas) / _sha(contenido) / ("imagen%d%s" % (len(nuevas) + 1, ext))
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(contenido)
        im["origen"] = destino.as_posix()
        nuevas.append(im["origen"])
    archivo = str(ficha.get("archivo") or "")
    return {"datos": datos, "archivo": archivo if re.fullmatch(r"[A-Za-z0-9_-]+", archivo) else "", "fecha": str(ficha.get("fecha") or ""),
            "huella": str(ficha.get("datos") or ""), "paginaCambiada": bool(ficha.get("pagina")) and ficha["pagina"] != _pagina(html),
            "imagenes": nuevas, "faltan": faltan}
