# -*- coding: utf-8 -*-
"""
Lectura y escritura de datos/normas-datos.js (las normas que la plantilla enlaza al BOE).

Cada norma tiene:
  · siglas  → los «apodos» con los que se cita en las motivaciones (RIA, RD 84/1996…)
  · boe     → el identificador «BOE-A-…» de boe.es
  · general → true si es de la parte general del temario (sin nada, de la específica)
  · nota    → comentario libre (solo para reconocerla en la lista)

Detrás de las normas, el mismo archivo puede llevar las novedades legislativas puestas a mano
(novedades_datos.py): al escribir las normas se dejan como estaban.
"""

import re
from pathlib import Path

import novedades_datos
from archivos import escribir_seguro

ARCHIVO = Path(__file__).resolve().parent.parent / "datos" / "normas-datos.js"
CITADAS = Path(__file__).resolve().parent.parent / novedades_datos.AUTOMATICO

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
    r'\{\s*siglas:\s*\[(?P<sig>[^\]]*)\]\s*,\s*boe:\s*"(?P<boe>[^"]+)"\s*(?P<general>,\s*general:\s*true\s*)?\}\s*,?'
    r'(?:[ \t]*//[ \t]*(?P<nota>[^\n]*))?')
_RE_BOE = re.compile(r'BOE-[A-Z]-\d{4}-\d+', re.I)

# Cómo se cita una norma por su número → cómo se abrevia aquí y su nombre entero. Reconoce lo mismo que
# Py/novedades_boe.py, que no se carga en el editor web (la prueba compara los dos)
_TIPOS = [(r"real decreto[- ]ley|rd[- ]?ley|rdl", "RDL", "Real Decreto-ley"),
          (r"real decreto legislativo|rd ?legislativo|rdlegv?o?|rdlg", "RDLeg", "Real Decreto Legislativo"),
          (r"ley orgánica|lo", "LO", "Ley Orgánica"), (r"real decreto|rd", "RD", "Real Decreto"), (r"ley", "Ley", ""), (r"orden", "Orden", "")]
_NUMERADA = re.compile(r"\b(%s)\s+((?:[A-Z]{2,4}/)?\d{1,4}/(?:19|20)\d{2})\b" % "|".join(t[0] for t in _TIPOS), re.I)
# «PJC7297/2026» (un 7 en vez de la barra), «PJC297/2026», «PJC-297-2026»: sin «Orden» delante, solo si van tres letras y pegadas
_ORDEN = re.compile(r"\b(?:[Oo]rden\s+(?:[Mm]inisterial\s+)?([A-Z]{2,4})([\s/.-]*)|([A-Z]{3}))(\d{1,5})\s?([/.-])\s?((?:19|20)\d{2})\b")


def extraer_boe(texto):
    """Devuelve el «BOE-A-…» que haya en un texto o en una dirección web (o None)."""
    m = _RE_BOE.search(texto or "")
    return m.group(0).upper() if m else None


def partir_siglas(texto):
    """'RIA, RD 84/1996' → ['RIA', 'RD 84/1996'] (sin vacíos ni repetidos). «Ley 19/2021» y «ley 19/2021» no son
    lo mismo: al enlazar se distinguen las mayúsculas."""
    salida = []
    for s in re.split(r"[,;\n]", texto or ""):
        s = s.strip().strip('"\'')
        if s and s not in salida:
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
            **({"general": True} if m.group("general") else {}),
        })
    return cabecera, normas


def poner(normas, i, siglas, boe, nota="", general=None):
    """Añade una norma (i = None) o cambia la que está en `i`, a partir de lo escrito en los
    cuadros. Devuelve su posición; si algo no vale, ValueError con la explicación.
    general: si es de la parte general; None, como estuviera."""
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
    if general if general is not None else i is not None and normas[i].get("general"):
        ficha["general"] = True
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
        cuerpo = '{ siglas: [%s], boe: "%s"%s }' % (sig, n["boe"], ", general: true" if n.get("general") else "")
        coma = "," if i < len(normas) - 1 else ""
        nota = ("   // " + n["nota"]) if n.get("nota") else ""
        lineas.append("    " + cuerpo + coma + nota)
    return "%swindow.NORMAS = [\n%s\n];\n%s" % (cabecera, "\n".join(lineas), novedades_datos.componer_a_mano(novedades or {}))


def escribir(normas, cabecera=_CABECERA_POR_DEFECTO, ruta=ARCHIVO, novedades=None):
    """Sin `novedades`, se quedan las que ya tenga el archivo."""
    if novedades is None and Path(ruta).is_file():
        novedades = novedades_datos.leer_a_mano(Path(ruta).read_text(encoding="utf-8"))
    escribir_seguro(ruta, componer(normas, cabecera, novedades))


# ── las citas con la numeración de una ley anterior ─────────────────
# El examen oficial copia reglamentos que citan la LGSS de 1994. El texto se deja como está y el enlace va al artículo de hoy:
# <span class="lgss-22-29">artículos 19.1.c) y 26.4 del texto refundido de la Ley General…</span>. Igual en js/app-uso.js y js/practica-datos.js
_DE_HOY = re.compile(r'<span class="lgss-(\d+(?:-\d+)*)">.*?</span>', re.S)
# Una cita que no dice de qué ley es («art. 13)») y se ha enlazado desde «Avisos»: el texto se queda como está y la ley va en la
# marca, <span class="ley-BOE-A-2015-11724">art. 13</span>. Aquí se lee «art. 13 BOE-A-2015-11724»: el código vale como apodo. Igual en los dos .js
_DE_LEY = re.compile(r'<span class="ley-(BOE-A-\d{4}-\d+)">(.*?)</span>', re.S)
_MARCA = re.compile("%s|%s|<[^>]+>" % (_DE_HOY.pattern, _DE_LEY.pattern), re.S)
DEROGADAS = ("BOE-A-1994-14960",)                # la LGSS de 1994: no se propone para «Normas»


def con_sitio(html):
    """El texto sin etiquetas y, de cada letra, en qué sitio del html está. En las citas marcadas pone la ley y los artículos
    de hoy, «artículos 22 y 29 LGSS», y su sitio es None: ya están enlazadas."""
    html, texto, sitio, i = html or "", [], [], 0
    for m in _MARCA.finditer(html):
        texto.append(html[i:m.start()])
        sitio += range(i, m.start())
        nueva = ""
        if m[1]:
            n = m[1].split("-")
            nueva = "artículo%s %s LGSS" % ("s" if len(n) > 1 else "", " y ".join(n))
        elif m[2]:
            nueva = "%s %s" % (re.sub(r"<[^>]+>", "", m[3]), m[2])
        texto.append(nueva)
        sitio += [None] * len(nueva)
        i = m.end()
    return "".join(texto) + html[i:], sitio + list(range(i, len(html)))


def sin_marcas(html):
    return con_sitio(html)[0]


def apodos(normas):
    """({apodo: código del BOE}, {código: su primer apodo}). El código también vale como apodo: es lo que llevan las citas marcadas."""
    de, nombre = {}, {}
    for n in normas or []:
        siglas = [s for s in n.get("siglas") or [] if s]
        if siglas and n.get("boe"):
            nombre.setdefault(n["boe"], siglas[0])
            de.update({s: n["boe"] for s in siglas})
            de[n["boe"]] = n["boe"]
    return de, nombre


# ── las que se citan por su número ──────────────────────────────────
def numeradas(texto):
    """[(cómo está escrita, «RD 625/2014»)] de las normas que un texto cita por su número, sin repetir."""
    res = {}
    for m in _NUMERADA.finditer(re.sub(r"<[^>]+>", "", texto or "")):
        tipo = next(t for p, t, _n in _TIPOS if re.fullmatch(p, " ".join(m[1].lower().split())))
        if ("/" in m[2][:5] and m[2][0].isalpha()) == (tipo == "Orden"):         # las órdenes, y solo ellas, llevan siglas delante
            res.setdefault(m[0], "%s %s" % (tipo, m[2].upper()))
    return list(res.items())


def siglas_de(citada):
    """«RD 625/2014» → las formas de citarla: [«RD 625/2014», «Real Decreto 625/2014»]"""
    tipo, numero = citada.split(" ", 1)
    entero = next(n for _p, t, n in _TIPOS if t == tipo)
    return [citada] + (["%s %s" % (entero, numero)] if entero else [])


def leer_citadas(ruta=CITADAS):
    """{«RD 625/2014»: su código del BOE}, lo que ha encontrado el robot de las novedades. "" si no lo ha encontrado."""
    try:
        return novedades_datos.leer(Path(ruta).read_text(encoding="utf-8"))["citadas"]
    except (OSError, ValueError):
        return {}


def conocidas(normas, citadas=None):
    """Las que se sabe que existen, por su número: las de «Normas» y las citadas que están en el BOE."""
    res = {c for c, boe in (citadas or {}).items() if boe}
    for n in normas or []:
        res |= {c for _e, c in numeradas(" ; ".join(n.get("siglas") or []))}
    return res


def mal_escritas(texto, sabidas):
    """[(cómo está escrita, cuál debe de ser o "")] de las normas con el número o el rango mal. `sabidas`: las de conocidas()."""
    res = {}
    for m in _ORDEN.finditer(re.sub(r"<[^>]+>", "", texto or "")):
        letras, numero, anio = m[1] or m[3], m[4], m[6]
        if m[1] and (m[2], m[5]) == ("/", "/") and " " not in m[0].split(None, 1)[1]:
            continue                                                             # bien escrita
        suya = [c for c in sabidas if re.fullmatch(r"Orden %s/\d+/%s" % (letras, anio), c) and numero.endswith(c.split("/")[1])]
        if suya or m[1]:                                                         # «STS123/2020» puede ser cualquier cosa
            res[m[0]] = max(suya, key=len, default="")
    for escrita, c in numeradas(texto):
        tipo, numero = c.split(" ", 1)
        # «RDL» se usa para los decretos leyes y para los legislativos: solo se distinguen de los RD
        otros = {"RD": ("RDLeg", "RDL"), "RDL": ("RD",), "RDLeg": ("RD",)}.get(tipo, ())
        iguales = (tipo,) if tipo == "RD" else ("RDL", "RDLeg")
        if otros and not any("%s %s" % (t, numero) in sabidas for t in iguales):
            suya = next((x for x in ("%s %s" % (t, numero) for t in otros) if x in sabidas), None)
            if suya:
                res[escrita] = suya
    return list(res.items())
