# -*- coding: utf-8 -*-
"""
LOS TEMAS DEL PROGRAMA  (sin ventana)
═════════════════════════════════════
Lee «datos/temas-datos.js»: la lista de temas que se le puede poner a una pregunta (campo «tema») y si
ya se enseñan en la web «Cómo vas por temas» y «Simulacro a medida».
"""
import json
import re

ARCHIVO = "datos/temas-datos.js"
_ACTIVO = re.compile(r'("activo"\s*:\s*)(true|false)')


def leer_texto(texto):
    """→ {"activo": bool, "temas": [{"id", "nombre"}]}"""
    m = re.search(r"SUPC1_TEMAS\s*=\s*(\{.*\})\s*;", texto or "", re.S)
    d = json.loads(m.group(1)) if m else {}
    return {"activo": d.get("activo") is True, "temas": [t for t in d.get("temas") or [] if t.get("id")]}


def activar(texto, activo):
    """El mismo archivo con los temas a la vista en la web, o sin verse."""
    nuevo, n = _ACTIVO.subn(lambda m: m.group(1) + ("true" if activo else "false"), texto, count=1)
    if not n:
        raise ValueError("No encuentro «activo» en %s." % ARCHIVO)
    return nuevo
