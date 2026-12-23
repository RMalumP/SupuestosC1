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

Y en la línea de una ley, con su código:

    "BOE-A-2015-11724": {"solo": true, "revisadas": {"a169": {"supuesto_1:1xk2…": "20261021"}}}

  · solo       de esta ley solo se avisa si cambia un artículo que citan las preguntas
  · revisadas  por artículo (bloque del BOE), las preguntas que se han mirado tras un cambio y siguen bien: la pregunta se
               nombra como en la web (S.sup.clave en js/app-supuesto.js) y la fecha es la de publicación del último cambio mirado

Va en ese archivo, y no en uno propio, porque el servidor del editor ya deja publicarlo.
"""
import json
import re

AUTOMATICO = "datos/boe-datos.js"
ANTERIORES = "datos/boe-anteriores.js"     # lo publicado antes de RECIENTES: solo lo carga novedades.html
DESDE, RECIENTES = "20240101", "20260601"  # desde cuándo se guarda, y desde cuándo sale nada más entrar
MAX_TEXTO = 1500
WEB = "web"                                     # lo que es de toda la página, en lo puesto a mano: {"web": {"partes": "todas"}}
PARTES = ("especifica", "general", "todas")     # de qué leyes salen las novedades; sin nada, la primera
CODIGO = re.compile(r"BOE-A-\d{4}-\d{1,6}")
_A_MANO = re.compile(r"window\.NOVEDADES\s*=\s*(\{.*\})\s*;", re.S)

CABECERA = """/* LO QUE HA CAMBIADO EN EL BOE · lo escribe solo Py/novedades_boe.py (GitHub Actions). No lo cambies a mano:
   para añadir, comentar u ocultar una novedad está el editor («Novedades legislativas»).
   Una línea por norma que cambia algo de las que se estudian, o puesta a mano. Lo publicado antes de «desde» está en boe-anteriores.js.
     mirado: último día anotado · citadas: las que citan los supuestos por su número, con su código del BOE (vacío, si no se ha encontrado)
     solo: leyes de las que solo se avisa si cambia un artículo citado · partes: de qué parte del temario salen (se elige en el editor) · fuera: las leyes de la otra
     cambia: [{norma, sigla, dice (el «Análisis» del BOE), nueva, pendiente (el BOE aún no ha puesto al día el texto de la ley), arts: [[bloque del BOE, nombre, en vigor desde, artículo, preguntas que lo citan]]}] */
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
    return {"mirado": d.get("mirado") or "", "citadas": d.get("citadas") or {}, "solo": d.get("solo") or [], "partes": d.get("partes") or PARTES[0], "fuera": d.get("fuera") or [], "novedades": d.get("novedades") or {}}


def leer_robot(raiz, todo=False):
    """todo: también lo anterior a RECIENTES."""
    f, g = raiz / AUTOMATICO, raiz / ANTERIORES
    res = leer(f.read_text(encoding="utf-8") if f.is_file() else "")
    if todo and g.is_file():
        res["novedades"] = dict(leer(g.read_text(encoding="utf-8").replace("SUPC1_BOE_ANTES", "SUPC1_BOE", 1))["novedades"], **res["novedades"])
    return res


def partir(d):
    """(texto de boe-datos.js, texto de boe-anteriores.js). Las que no tienen fecha, con las recientes."""
    antes = {k: v for k, v in d["novedades"].items() if (v.get("fecha") or RECIENTES) < RECIENTES}
    return componer(dict(d, novedades={k: v for k, v in d["novedades"].items() if k not in antes})), (
        "/* Novedades legislativas anteriores a las de boe-datos.js, desde el 1 de enero de 2024. Lo escribe solo Py/novedades_boe.py; no lo cambies a mano */\n"
        'self.SUPC1_BOE_ANTES = {\n"novedades": {\n%s}\n};\n' % _lineas(antes))


def _lineas(novedades):
    orden = sorted(novedades.items(), key=lambda x: (x[1].get("fecha", ""), x[0]), reverse=True)
    lineas = "".join("  %s: %s,\n" % (_linea(k), _linea(v)) for k, v in orden)
    return lineas[:-2] + "\n" if lineas else ""


def componer(d):
    return '%sself.SUPC1_BOE = {\n"mirado": %s,\n"desde": %s,\n"citadas": %s,\n"solo": %s,\n"partes": %s,\n"fuera": %s,\n"novedades": {\n%s}\n};\n' % (
        CABECERA, _linea(d["mirado"]), _linea(RECIENTES), _linea(d["citadas"]), _linea(d.get("solo") or []), _linea(d.get("partes") or PARTES[0]), _linea(d.get("fuera") or []), _lineas(d["novedades"]))


# ── lo puesto a mano ────────────────────────────────────────────────
def leer_a_mano(texto):
    m = _A_MANO.search(texto or "")
    d = json.loads(m.group(1)) if m else {}
    return {k: v for k, v in d.items() if (k == WEB or CODIGO.fullmatch(k)) and isinstance(v, dict)}


def componer_a_mano(d):
    """El trozo que va al final de normas-datos.js; sin nada puesto, no se escribe."""
    if not d:
        return ""
    return ("\n/* Novedades legislativas: lo puesto a mano en el editor y las preguntas ya revisadas (Py/novedades_datos.py) */\n"
            "window.NOVEDADES = {\n%s\n};\n" % ",\n".join("  %s: %s" % (_linea(k), _linea(v)) for k, v in d.items()))


def codigo_de(texto):
    m = CODIGO.search(str(texto or "").upper())
    if not m:
        raise ValueError("No encuentro un código «BOE-A-…» en lo que has pegado.\n"
                         "Pega la dirección de la norma en boe.es o su código.")
    return m.group(0)


def cambiar(a_mano, codigo, **que):
    """Pone o quita «puesta», «texto» u «oculta» de una novedad, o «solo» de una ley. Lo vacío no se escribe."""
    if "texto" in que:
        que["texto"] = str(que["texto"] or "").strip()[:MAX_TEXTO]
    ficha = {k: v for k, v in dict(a_mano.get(codigo) or {}, **que).items() if v}
    if ficha:
        a_mano[codigo] = ficha
    else:
        a_mano.pop(codigo, None)


def de_la_web(ficha):
    """De la ficha puesta a mano, lo que sale en novedades.html: sin lo que es de la ley."""
    return {k: ficha[k] for k in ("puesta", "texto", "oculta") if k in ficha}


def con_solo(a_mano):
    return sorted(k for k, v in a_mano.items() if v.get("solo"))


def partes(a_mano):
    p = (a_mano.get(WEB) or {}).get("partes")
    return p if p in PARTES else PARTES[0]


def fuera(a_mano, normas, mas=()):
    """Las leyes que no salen, por ser de la otra parte del temario. mas: otras que se miran y no están en «Normas» (cuentan como específicas)."""
    p, generales = partes(a_mano), {n["boe"] for n in normas if n.get("general")}
    return sorted(generales) if p == "especifica" else [] if p == "todas" else sorted(({n["boe"] for n in normas} | set(mas)) - generales)


def que_se_ve(novedad, solo, fuera_=()):
    """Lo que se enseña de lo que cambia una norma, sin las leyes de la otra parte ni las de solo avisar si cambia algo citado.
    None: nada, y no hace falta avisar de ella. Igual que S.novedades (js/app-menu.js): si se cambia una, la otra también."""
    cambia = novedad.get("cambia") or []
    queda = [c for c in cambia if c["norma"] not in fuera_ and (c["norma"] not in solo or c.get("nueva") or any(a[4] for a in c["arts"]))]
    return queda if queda or not cambia else cambia if novedad.get("puesta") or novedad.get("texto") else None


def lista(robot, a_mano, normas=()):
    """Lo que se ve en el editor, de lo más nuevo a lo más antiguo. Primero lo que falta por buscar en el BOE."""
    res, solo, no = [], con_solo(a_mano), fuera(a_mano, normas, robot["citadas"].values())
    for codigo in dict.fromkeys(list(a_mano) + list(robot["novedades"])):
        r, m = robot["novedades"].get(codigo), a_mano.get(codigo) or {}
        ve = que_se_ve(dict(m, cambia=(r or {}).get("cambia")), solo, no)
        if (r or m.get("puesta")) and ve is not None:
            res.append({"codigo": codigo, "titulo": (r or {}).get("titulo") or codigo, "fecha": (r or {}).get("fecha") or "",
                        "cambia": ve, "buscada": bool(r), "puesta": bool(m.get("puesta")),
                        "texto": m.get("texto") or "", "oculta": bool(m.get("oculta"))})
    return sorted(res, key=lambda x: (not x["buscada"], x["fecha"], x["codigo"]), reverse=True)


# ── lo que afecta a las preguntas ───────────────────────────────────
def plano(n):
    return n.lower().replace("á", "a")


def por_articulo(robot):
    """{(ley, «305 bis»): [{bloque, fecha: publicado, desde}]}. «desde» es cuándo ha cambiado de verdad para una pregunta: al
    entrar en vigor o, si se publicó con efectos anteriores, al publicarse. Igual que js/app-cambios.js."""
    res = {}
    for x in robot["novedades"].values():
        for c in x["cambia"]:
            for bloque, _nombre, vigor, n, _cuantas in c["arts"]:
                if n:
                    res.setdefault((c["norma"], plano(n)), []).append({"bloque": bloque, "fecha": x["fecha"], "desde": max(vigor, x["fecha"])})
    return res


def cambiados(citas, fecha, cambios):
    """De los artículos que cita una pregunta, los cambiados después de la fecha de su supuesto: cada uno con su último cambio."""
    res = []
    for c in citas:
        l = [x for x in cambios.get((c["norma"], plano(c["n"])), []) if x["desde"] > fecha]
        if l:
            res.append(dict(c, **max(l, key=lambda x: (x["fecha"], x["desde"]))))
    return res


def revisada(a_mano, norma, bloque, fecha, clave):
    """¿Se ha mirado ya esa pregunta con ese cambio, o con otro posterior?"""
    return ((a_mano.get(norma) or {}).get("revisadas") or {}).get(bloque, {}).get(clave, "") >= fecha


def revisar(a_mano, marcas):
    """Anota que unas preguntas siguen bien: [{norma, bloque, fecha, clave}]"""
    for m in marcas:
        if not (CODIGO.fullmatch(m["norma"]) and re.fullmatch(r"\d{8}", m["fecha"]) and m["bloque"] and m["clave"]):
            raise ValueError("Falta algún dato de la pregunta revisada.")
        if not revisada(a_mano, **m):
            a_mano.setdefault(m["norma"], {}).setdefault("revisadas", {}).setdefault(m["bloque"], {})[m["clave"]] = m["fecha"]


def juntar_revisadas(base, suyo, mio):
    """Las marcas de los dos sitios. Si la misma está en ambos, la más reciente; la que alguno ha quitado, se va."""
    b, s, m = ({(q, k): f for q, de in (x or {}).items() for k, f in de.items()} for x in (base, suyo, mio))
    res = {}
    for q, k in dict.fromkeys(list(s) + list(m)):
        if (q, k) not in b or (q, k) in s and (q, k) in m:
            res.setdefault(q, {})[k] = max(s.get((q, k), ""), m.get((q, k), ""))
    return res
