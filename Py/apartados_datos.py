# -*- coding: utf-8 -*-
"""
APARTADOS DE LA WEB: qué se ve y qué se ha añadido a mano  (sin ventana)
════════════════════════════════════════════════════════════════════════
Lo que se puede ocultar de la portada, «Mi estudio», «Practicar» e «Impugnaciones y foro», y los apartados
propios (un título, un texto y, si se quiere, un enlace). Se guarda en «datos/supuestos-datos.js», en su
bloque APARTADOS, porque ese archivo ya lo cargan todas esas páginas. En la web lo aplica js/apartados.js:
cada pieza que se puede ocultar lleva en su HTML data-apartado="página:nombre".
"""
import json
import re
import unicodedata

VACIO = {"ocultos": [], "propios": []}
_BLOQUE = re.compile(r"[ \t]*// >>> APARTADOS.*?// <<< APARTADOS[^\n]*\n\n?", re.S)
_DATOS = re.compile(r"G\.SUPC1_APARTADOS = (.*?);\s*\n\s*// <<< APARTADOS", re.S)
_ANTES_DE = re.compile(r"[ \t]*/\* A partir de aquí no hace falta tocar nada")

# (id, nombre, de qué depende): si se oculta «estudio:resumen», lo que cuelga de él tampoco se ve
PAGINAS = [
    ("portada", "Portada", "index.html", [
        ("portada:guia", "Cómo funciona esta app", None),
        ("portada:hoy", "Aviso «Hoy te tocan preguntas»", None),
        ("portada:practicar", "Practicar", None),
        ("portada:estudio", "Mi estudio", None),
        ("portada:resultados", "Ver resultados", None),
        ("portada:impugnaciones", "Impugnaciones y foro", None),
        ("portada:novedades", "Novedades legislativas", None),
        ("portada:calculadora", "Calculadora básica", None),
        ("portada:plazos", "Calculadora de plazos", None),
        ("portada:sugerencias", "Sugerencias y fallos", None)]),
    ("estudio", "Mi estudio", "mi-estudio.html", [
        ("estudio:sincronizar", "Guardar en Google Drive", None),
        ("estudio:resumen", "Pestaña Resumen", None),
        ("estudio:cifras", "Cifras de arriba", "estudio:resumen"),
        ("estudio:evolucion", "Mi evolución", "estudio:resumen"),
        ("estudio:copia", "Copia de seguridad", "estudio:resumen"),
        ("estudio:repasar", "Pestaña Repasar", None),
        ("estudio:guardadas", "Pestaña Guardadas", None),
        ("estudio:favoritas", "Favoritas", "estudio:guardadas"),
        ("estudio:marcadas", "Marcadas y notas", "estudio:guardadas"),
        ("estudio:subrayados", "Pestaña Subrayados", None),
        ("estudio:impugnaciones", "Pestaña Impugnaciones", None)]),
    ("practicar", "Practicar", "practicar.html", [
        ("practicar:hoy", "Repaso de hoy", None),
        ("practicar:articulo", "Por artículo", None)]),
    ("impugnaciones", "Impugnaciones y foro", "impugnaciones/impugnaciones.html", [
        ("impugnaciones:como", "Cómo funciona", None),
        ("impugnaciones:resueltas", "Pestaña Resueltas", None),
        ("impugnaciones:foro", "Pestaña Foro", None)]),
]
FIJOS = [i for _p, _n, _f, l in PAGINAS for i, _t, _d in l]
# Dónde puede ir uno propio: «sitio» → cómo se llama. Los que acaban en «:nueva» llevan su propio título
SITIOS = [
    ("portada:resultados-y-estudio", "Portada · en «Resultados y estudio»"),
    ("portada:otras-herramientas", "Portada · en «Otras herramientas»"),
    ("portada:nueva", "Portada · en una sección nueva"),
    ("estudio:nueva", "Mi estudio · en una pestaña nueva"),
    ("estudio:resumen", "Mi estudio · en la pestaña Resumen"),
    ("estudio:repasar", "Mi estudio · en la pestaña Repasar"),
    ("estudio:guardadas", "Mi estudio · en la pestaña Guardadas"),
    ("practicar:final", "Practicar · al final"),
    ("impugnaciones:final", "Impugnaciones y foro · al final"),
]
_LIMITES = {"titulo": 80, "texto": 3000, "enlace": 500, "boton": 40, "letra": 4, "seccion": 60}


def leer(texto):
    """El bloque APARTADOS de supuestos-datos.js (vacío si todavía no lo tiene)."""
    m = _DATOS.search(texto or "")
    d = json.loads(m.group(1)) if m else {}
    return {"ocultos": list(d.get("ocultos") or []), "propios": [dict(x) for x in d.get("propios") or []]}


def escribir(texto, datos):
    """El mismo archivo con ese bloque puesto al día. El resto no se toca."""
    sin = _BLOQUE.sub("", texto, count=1)
    if not datos["ocultos"] and not datos["propios"]:
        return sin
    m = _ANTES_DE.search(sin)
    if not m:
        raise ValueError("No reconozco el final de datos/supuestos-datos.js.")
    propios = ",\n".join("    " + json.dumps(x, ensure_ascii=False) for x in datos["propios"])
    bloque = ("  // >>> APARTADOS: lo que no se ve de la web y lo añadido a mano (editor → «Apartados de la web»)\n"
              '  G.SUPC1_APARTADOS = {"ocultos": %s, "propios": [%s]};\n  // <<< APARTADOS\n\n'
              % (json.dumps(datos["ocultos"], ensure_ascii=False), "\n" + propios + "\n  " if propios else ""))
    return sin[:m.start()] + bloque + sin[m.start():]


def enlace_bueno(enlace):
    """Una dirección https:// (o http://) o una página de la propia web. Nada de «javascript:»."""
    e = str(enlace or "").strip()
    if not e:
        return ""
    if re.fullmatch(r"https?://[^\s<>\"']+", e, re.I):
        return e
    primera = re.split(r"[/?#]", e)[0]
    if re.fullmatch(r"[\w-]+(\.[\w-]+)+", primera) and not primera.lower().endswith(".html") and re.fullmatch(r"[^\s<>\"']+", e):
        return "https://" + e                                    # «www.boe.es/buscar», sin el https://
    if re.fullmatch(r"(?!/)[\w./-]+([?#][^\s<>\"':]*)?", e):
        return e
    raise ValueError("El enlace tiene que empezar por https:// o ser una página de la web, como practicar.html.")


def _nuevo_id(titulo, usados):
    t = unicodedata.normalize("NFKD", titulo).encode("ascii", "ignore").decode("ascii").lower()
    base = re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:40] or "apartado"
    n, i = base, 2
    while n in usados:
        n, i = "%s-%d" % (base, i), i + 1
    return n


def _pos(datos, ident):
    i = next((i for i, x in enumerate(datos["propios"]) if x["id"] == ident), None)
    if i is None:
        raise ValueError("Ese apartado ya no está.")
    return i


def ocultar(datos, ident, oculto):
    """Oculta o enseña uno de los de siempre («estudio:copia») o uno propio («propio:mi-apartado»)."""
    if ident.startswith("propio:"):
        x = datos["propios"][_pos(datos, ident[7:])]
        x.pop("oculto", None)
        if oculto:
            x["oculto"] = True
        return
    if ident not in FIJOS:
        raise ValueError("No conozco el apartado «%s»." % ident)
    quedan = set(datos["ocultos"]) - {ident} | ({ident} if oculto else set())
    datos["ocultos"] = [i for i in FIJOS if i in quedan]


def poner(datos, campos, ident=None):
    """Añade uno propio (sin ident) o cambia el que ya está. Devuelve su id."""
    x = {k: str(campos.get(k) or "").strip()[:n] for k, n in _LIMITES.items()}
    x["enlace"] = enlace_bueno(x["enlace"])
    sitio = campos.get("sitio")
    if sitio not in dict(SITIOS):
        raise ValueError("Elige dónde va el apartado.")
    if not x["titulo"]:
        raise ValueError("Ponle un título.")
    if not x["texto"] and not x["enlace"]:
        raise ValueError("Escribe un texto o pon un enlace: si no, el apartado saldría vacío.")
    if sitio == "portada:nueva" and not x["seccion"]:
        raise ValueError("Escribe el título de la sección nueva.")
    if sitio != "portada:nueva":
        x["seccion"] = ""
    if not sitio.startswith("portada:"):
        x["letra"] = ""
    i = None if ident is None else _pos(datos, ident)
    nuevo = {"id": ident or _nuevo_id(x["titulo"], {p["id"] for p in datos["propios"]}), "sitio": sitio}
    nuevo.update({k: v for k, v in x.items() if v})
    if i is None:
        datos["propios"].append(nuevo)
    else:
        if datos["propios"][i].get("oculto"):
            nuevo["oculto"] = True
        datos["propios"][i] = nuevo
    return nuevo["id"]


def quitar(datos, ident):
    datos["propios"].pop(_pos(datos, ident))


def mover(datos, ident, paso):
    """Lo sube o lo baja entre los propios de su misma página. Devuelve False si ya está en el borde."""
    l, i = datos["propios"], _pos(datos, ident)
    pagina = l[i]["sitio"].split(":")[0]
    j = i + paso
    while 0 <= j < len(l) and l[j]["sitio"].split(":")[0] != pagina:
        j += paso
    if not 0 <= j < len(l):
        return False
    l[i], l[j] = l[j], l[i]
    return True


def vista(datos):
    """Lo que dibuja la ventana del editor."""
    sitios = dict(SITIOS)
    return {"sitios": [list(s) for s in SITIOS], "paginas": [{
        "id": p, "nombre": n, "archivo": f,
        "fijos": [{"id": i, "nombre": t, "de": de, "oculto": i in datos["ocultos"]} for i, t, de in l],
        "propios": [dict(x, oculto=bool(x.get("oculto")), donde=sitios.get(x["sitio"], x["sitio"]).split(" · ", 1)[-1])
                    for x in datos["propios"] if x["sitio"].split(":")[0] == p]} for p, n, f, l in PAGINAS]}
