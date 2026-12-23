# -*- coding: utf-8 -*-
"""
NOVEDADES LEGISLATIVAS  (sin ventana)
═════════════════════════════════════
Lo que enseña novedades.html está en «datos/boe-datos.js». Lo escribe solo Py/novedades_boe.py, en
GitHub Actions, con lo que encuentra en el BOE y con lo que se ha puesto a mano en el editor.

Lo puesto a mano va en «datos/normas-datos.js», detrás de las normas («window.NOVEDADES»):

    "BOE-A-2026-1234": {"puesta": true, "texto": "Lo que cambia para la oposición", "oculta": true}

  · puesta   se ha añadido con su código del BOE; el título, la fecha y a qué normas cambia los busca el robot
  · texto    el comentario que sale en la web (también en una que haya encontrado el robot)
  · oculta   no se ve en la web

Va en ese archivo, y no en uno propio, porque el servidor del editor ya deja publicarlo.
"""
import json
import re

AUTOMATICO = "datos/boe-datos.js"
MAX_TEXTO = 1500
CODIGO = re.compile(r"BOE-A-\d{4}-\d{1,6}")
_A_MANO = re.compile(r"window\.NOVEDADES\s*=\s*(\{.*\})\s*;", re.S)

CABECERA = """/* LO QUE HA CAMBIADO EN EL BOE · lo escribe solo Py/novedades_boe.py (GitHub Actions). No lo cambies a mano:
   para añadir, comentar u ocultar una novedad está el editor («Novedades legislativas»).
   Una línea por norma que cambia algo de las que se estudian en los últimos doce meses, o puesta a mano.
     mirado: último día anotado · citadas: las que citan los supuestos por su número, con su código del BOE (vacío, si no se ha encontrado)
     cambia: [{norma, sigla, dice (el «Análisis» del BOE), nueva, arts: [[bloque del BOE, nombre, en vigor desde, artículo, preguntas que lo citan]]}] */
"""


def _linea(x):
    return json.dumps(x, ensure_ascii=False).replace("</", "<\\/")


# ── lo que escribe el robot ─────────────────────────────────────────
def leer(texto):
    """→ {mirado, citadas: {«RD 625/2014»: código}, novedades: {código: {titulo, fecha, cambia, …}}}"""
    m = re.search(r"SUPC1_BOE\s*=\s*(\{.*\})\s*;", texto or "", re.S)
    if not m and (texto or "").strip():
        raise ValueError("El archivo %s está mal escrito." % AUTOMATICO)
    d = json.loads(m.group(1)) if m else {}
    return {"mirado": d.get("mirado") or "", "citadas": d.get("citadas") or {}, "novedades": d.get("novedades") or {}}


def componer(d):
    orden = sorted(d["novedades"].items(), key=lambda x: (x[1].get("fecha", ""), x[0]), reverse=True)
    lineas = "".join("  %s: %s,\n" % (_linea(k), _linea(v)) for k, v in orden)
    return '%sself.SUPC1_BOE = {\n"mirado": %s,\n"citadas": %s,\n"novedades": {\n%s}\n};\n' % (
        CABECERA, _linea(d["mirado"]), _linea(d["citadas"]), lineas[:-2] + "\n" if lineas else "")


# ── lo puesto a mano ────────────────────────────────────────────────
def leer_a_mano(texto):
    m = _A_MANO.search(texto or "")
    d = json.loads(m.group(1)) if m else {}
    return {k: v for k, v in d.items() if CODIGO.fullmatch(k) and isinstance(v, dict)}


def componer_a_mano(d):
    """El trozo que va al final de normas-datos.js; sin nada puesto, no se escribe."""
    if not d:
        return ""
    return ("\n/* Novedades legislativas añadidas, comentadas u ocultadas en el editor (Py/novedades_datos.py) */\n"
            "window.NOVEDADES = {\n%s\n};\n" % ",\n".join("  %s: %s" % (_linea(k), _linea(v)) for k, v in d.items()))


def codigo_de(texto):
    m = CODIGO.search(str(texto or "").upper())
    if not m:
        raise ValueError("No encuentro un código «BOE-A-…» en lo que has pegado.\n"
                         "Pega la dirección de la norma en boe.es o su código.")
    return m.group(0)


def cambiar(a_mano, codigo, **que):
    """Pone o quita «puesta», «texto» u «oculta» de una novedad. Lo vacío no se escribe."""
    if "texto" in que:
        que["texto"] = str(que["texto"] or "").strip()[:MAX_TEXTO]
    ficha = {k: v for k, v in dict(a_mano.get(codigo) or {}, **que).items() if v}
    if ficha:
        a_mano[codigo] = ficha
    else:
        a_mano.pop(codigo, None)


def lista(robot, a_mano):
    """Lo que se ve en el editor, de lo más nuevo a lo más antiguo. Primero lo que falta por buscar en el BOE."""
    res = []
    for codigo in dict.fromkeys(list(a_mano) + list(robot["novedades"])):
        r, m = robot["novedades"].get(codigo), a_mano.get(codigo) or {}
        if r or m.get("puesta"):
            res.append({"codigo": codigo, "titulo": (r or {}).get("titulo") or codigo, "fecha": (r or {}).get("fecha") or "",
                        "cambia": (r or {}).get("cambia") or [], "buscada": bool(r), "puesta": bool(m.get("puesta")),
                        "texto": m.get("texto") or "", "oculta": bool(m.get("oculta"))})
    return sorted(res, key=lambda x: (not x["buscada"], x["fecha"], x["codigo"]), reverse=True)
