# -*- coding: utf-8 -*-
"""
Lectura y escritura de datos/normas-datos.js (las normas que la plantilla enlaza al BOE).

Cada norma tiene:
  · siglas  → los «apodos» con los que se cita en las motivaciones (RIA, RD 84/1996…)
  · boe     → el identificador «BOE-A-…» de boe.es
  · nota    → comentario libre (solo para reconocerla en la lista)

Detrás de las normas, el mismo archivo puede llevar las novedades legislativas puestas a mano
(novedades_datos.py): al escribir las normas se dejan como estaban.
"""

import re
from pathlib import Path

import novedades_datos
from archivos import escribir_seguro

ARCHIVO = Path(__file__).resolve().parent.parent / "datos" / "normas-datos.js"

_CABECERA_POR_DEFECTO = """/* ════════════════════════════════════════════════════════════════
   NORMAS PARA LOS ENLACES AUTOMÁTICOS
   En la motivación de cada respuesta, las citas del tipo «art. 12 de la LGSS»
   se convierten en un enlace al artículo en el BOE (texto consolidado).
   Para añadir otra norma, añade una línea con sus siglas y su identificador
   del BOE (el «BOE-A-…» que sale en la dirección de la norma en boe.es).
   Una cita solo se enlaza si lleva «art.» o «artículo», un número y, a
   continuación (a menos de 45 caracteres), una de las siglas.
════════════════════════════════════════════════════════════════ */
"""

_RE_ENTRADA = re.compile(
    r'\{\s*siglas:\s*\[(?P<sig>[^\]]*)\]\s*,\s*boe:\s*"(?P<boe>[^"]+)"\s*\}\s*,?'
    r'(?:[ \t]*//[ \t]*(?P<nota>[^\n]*))?')
_RE_BOE = re.compile(r'BOE-[A-Z]-\d{4}-\d+', re.I)


def extraer_boe(texto):
    """Devuelve el «BOE-A-…» que haya en un texto o en una dirección web (o None)."""
    m = _RE_BOE.search(texto or "")
    return m.group(0).upper() if m else None


def partir_siglas(texto):
    """'RIA, RD 84/1996' → ['RIA', 'RD 84/1996'] (sin vacíos ni repetidos)."""
    vistas, salida = set(), []
    for s in re.split(r"[,;\n]", texto or ""):
        s = s.strip().strip('"\'')
        if s and s.lower() not in vistas:
            vistas.add(s.lower())
            salida.append(s)
    return salida


def leer(ruta=ARCHIVO):
    """→ (cabecera, [ {siglas, boe, nota}, … ]). Si el archivo no existe, lista vacía."""
    ruta = Path(ruta)
    if not ruta.is_file():
        return _CABECERA_POR_DEFECTO, []
    return leer_texto(ruta.read_text(encoding="utf-8"))


def leer_texto(texto):
    corte = texto.find("window.NORMAS")
    cabecera = texto[:corte] if corte > 0 else _CABECERA_POR_DEFECTO
    normas = []
    for m in _RE_ENTRADA.finditer(texto[max(corte, 0):]):
        normas.append({
            "siglas": re.findall(r'"([^"]*)"', m.group("sig")),
            "boe": m.group("boe"),
            "nota": (m.group("nota") or "").strip(),
        })
    return cabecera, normas


def poner(normas, i, siglas, boe, nota=""):
    """Añade una norma (i = None) o cambia la que está en `i`, a partir de lo escrito en los
    cuadros. Devuelve su posición; si algo no vale, ValueError con la explicación."""
    lista, codigo = partir_siglas(siglas), extraer_boe(boe)
    if not lista:
        raise ValueError("Escribe al menos un apodo (p. ej. RD 84/1996).")
    if not codigo:
        raise ValueError("No encuentro un código «BOE-A-…» en lo que has pegado.\n"
                         "Pega la dirección de la norma en boe.es o el código.")
    usados = {sg.lower() for k, n in enumerate(normas) if k != i for sg in n["siglas"]}
    repetidos = [sg for sg in lista if sg.lower() in usados]
    if repetidos:
        raise ValueError("Estos apodos ya los usa otra norma: %s" % ", ".join(repetidos))
    ficha = {"siglas": lista, "boe": codigo, "nota": str(nota or "").strip()}
    if i is None:
        normas.append(ficha)
        return len(normas) - 1
    normas[i] = ficha
    return i


def componer(normas, cabecera=_CABECERA_POR_DEFECTO, novedades=None):
    """El texto completo de normas-datos.js. `novedades`: las puestas a mano (novedades_datos.leer_a_mano)."""
    lineas = []
    for i, n in enumerate(normas):
        sig = ", ".join('"%s"' % s.replace('"', "'") for s in n["siglas"])
        cuerpo = '{ siglas: [%s], boe: "%s" }' % (sig, n["boe"])
        coma = "," if i < len(normas) - 1 else ""
        nota = ("   // " + n["nota"]) if n.get("nota") else ""
        lineas.append("    " + cuerpo + coma + nota)
    return "%swindow.NORMAS = [\n%s\n];\n%s" % (cabecera, "\n".join(lineas), novedades_datos.componer_a_mano(novedades or {}))


def escribir(normas, cabecera=_CABECERA_POR_DEFECTO, ruta=ARCHIVO, novedades=None):
    """Sin `novedades`, se quedan las que ya tenga el archivo."""
    if novedades is None and Path(ruta).is_file():
        novedades = novedades_datos.leer_a_mano(Path(ruta).read_text(encoding="utf-8"))
    escribir_seguro(ruta, componer(normas, cabecera, novedades))
