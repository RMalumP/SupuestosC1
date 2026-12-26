# -*- coding: utf-8 -*-
"""
LO QUE SE CONTESTA A LAS IMPUGNACIONES  (sin ventana)
═════════════════════════════════════════════════════
Lee y escribe «datos/impugnaciones-datos.js»: una línea por impugnación contestada desde el editor de
la web. Está en la web, así que la respuesta sale a la vez que el arreglo. Las que se marcaron como
«Resuelta» en la hoja de Google siguen valiendo; si están en los dos sitios manda este archivo.

La clave es el ID de la impugnación o, en las antiguas que no lo traen, la misma huella que calcula la
web (S.claveImpug en js/impug-hoja.js): si se cambia una, hay que cambiar la otra.
"""
import json
import re
import unicodedata

import publicar as pub

ARCHIVO = "datos/impugnaciones-datos.js"
MAX_RESPUESTA = 3000
CABECERA = """/* RESPUESTAS A LAS IMPUGNACIONES · las escribe el editor de la web («Pendiente → Impugnaciones»).
   Una línea por impugnación contestada: su ID, lo que se contesta y el día. Una respuesta vacía la da
   por resuelta sin decir nada. */
"""
_ID = re.compile(r"[A-Za-z0-9]{6,40}")


def leer_texto(texto):
    """→ {clave: {respuesta, fecha}}. Con el archivo estropeado da error: así no se escribe encima y se pierde lo contestado."""
    m = re.search(r"SUPC1_RESPUESTAS\s*=\s*(\{.*\})\s*;", texto or "", re.S)
    if not m and (texto or "").strip():
        raise ValueError("El archivo de respuestas a las impugnaciones está mal escrito.")
    d = json.loads(m.group(1)) if m else {}
    return {str(k)[:60]: {"respuesta": str(v.get("respuesta", ""))[:MAX_RESPUESTA], "fecha": str(v.get("fecha", ""))[:10]}
            for k, v in d.items() if isinstance(v, dict)}


def componer(respuestas):
    lineas = ["  %s: %s" % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False)) for k, v in respuestas.items()]
    return CABECERA + "self.SUPC1_RESPUESTAS = {\n" + ",\n".join(lineas) + ("\n" if lineas else "") + "};\n"


def _norma(t):
    """Como S.normHoja: minúsculas, sin tildes y con los espacios juntos."""
    t = "".join(c for c in unicodedata.normalize("NFD", str(t or "")) if not "\u0300" <= c <= "\u036f")
    return re.sub(r"\s+", " ", t).strip().lower()


def _base36(n):
    s = ""
    while n:
        n, r = divmod(n, 36)
        s = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + s
    return s or "0"


def letras(q):
    """Las letras y los números de una pregunta, para reconocerla aunque se corrija una coma o una tilde: «letras» de js/app-cambios.js."""
    return re.sub(r"[\W_]", "", unicodedata.normalize("NFD", re.sub(r"<[^>]*>", " ", q or ""))).lower()


def huella(texto):
    """La misma que S.huella (js/prefs.js)."""
    m = 0xFFFFFFFF
    h1, h2 = 0xDEADBEEF, 0x41C6CE57
    b = texto.encode("utf-16-le")
    for i in range(0, len(b), 2):
        c = b[i] | b[i + 1] << 8
        h1, h2 = (h1 ^ c) * 2654435761 & m, (h2 ^ c) * 1597334677 & m
    h1 = ((h1 ^ h1 >> 16) * 2246822507 & m) ^ ((h2 ^ h2 >> 13) * 3266489909 & m)
    h2 = ((h2 ^ h2 >> 16) * 2246822507 & m) ^ ((h1 ^ h1 >> 13) * 3266489909 & m)
    return _base36(4294967296 * (2097151 & h2) + h1)


def clave(fila):
    ident = pub.columna({k: v for k, v in fila.items() if k == "id"}, "id").strip()
    return ident if _ID.fullmatch(ident) else "F" + huella(
        _norma(pub.columna(fila, "marca", "fecha")) + "|" + _norma(pub.columna(fila, "texto", "impugn", "motivo")))
