# -*- coding: utf-8 -*-
"""
DE QUÉ SUPUESTO ES CADA RESULTADO  (sin ventana)
════════════════════════════════════════════════
Los dos envíos a Google (el resultado con nombre y el detalle al corregir) llevan el título del
supuesto y, detrás, su archivo entre corchetes: «Los otros Alcántara. [supuesto_1]». Así, si se
cambia el título, sus resultados no se parten en dos.

Lo que se mandó antes de eso solo tiene el título: «datos/titulos-datos.js» dice de qué archivo era
cada uno. Esa lista está cerrada: para un supuesto nuevo no hay que apuntar nada.
La página de resultados hace lo mismo en resultados/resultados.html.
"""
import json
import re
import unicodedata

ARCHIVO = "datos/titulos-datos.js"
_CODIGO = re.compile(r"\s*\[([\w-]{1,80})\]\s*$", re.ASCII)


def plano(titulo):
    """Sin mayúsculas, tildes, signos ni espacios de más, para comparar títulos."""
    t = "".join(c for c in unicodedata.normalize("NFD", str(titulo or "")) if not unicodedata.combining(c))
    return " ".join(re.findall(r"[a-z0-9]+", t.lower()))


def leer_texto(texto):
    """→ {título, plano: archivo}"""
    m = re.search(r"SUPC1_TITULOS\s*=\s*(\{.*\})\s*;", texto or "", re.S)
    return {plano(t): archivo for archivo, l in (json.loads(m.group(1)) if m else {}).items() for t in l}


def separar(titulo):
    """«Los otros Alcántara. [supuesto_1]» → («Los otros Alcántara.», «supuesto_1»); sin corchetes, el archivo es ''."""
    m = _CODIGO.search(titulo or "")
    return (titulo[:m.start()].strip(), m.group(1)) if m else ((titulo or "").strip(), "")
