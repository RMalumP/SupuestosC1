# -*- coding: utf-8 -*-
"""
BANCO DE PREGUNTAS Y PLANTILLAS PROPIAS  (sin ventana)
══════════════════════════════════════════════════════
Lo usa solo el editor de la web, para no volver a escribir lo que ya está hecho:

  · BANCO: las preguntas de todos los supuestos en una lista, sin repetidas. Las elegidas se
    añaden a un supuesto; las de un caso práctico pueden traerse su enunciado.
  · PLANTILLAS PROPIAS: un enunciado, un bloque o una pregunta que se guardan para otra vez.

Lo que se trae es siempre una copia: cambiarlo después no toca el supuesto del que salió.
"""
import copy
import json

import datos_html
import estructura
import operaciones
import simulacro

QUE = ("enunciado", "bloque", "pregunta")


def _de_su_caso(datos, pregunta):
    """El enunciado del que cuelga una pregunta, o None si es suelta o de teoría."""
    if operaciones.tipo_de_bloque(datos, pregunta.get("bloqueId")) == "test":
        return None
    return next((e for e in datos["enunciados"] if e["id"] == pregunta.get("statementId")), None)


# ── el banco ────────────────────────────────────────────────────────
def banco(fuentes):
    """De [(ruta, título, datos)], una fila por pregunta distinta. «veces» son los sitios donde sale."""
    filas = {}
    for ruta, titulo, datos in fuentes:
        for n, p in enumerate(datos["preguntas"]):
            e = _de_su_caso(datos, p)
            caso = simulacro._plano(e["title"]) if e else ""
            huella = (simulacro._plano(p["q"]), tuple(simulacro._plano(a) for a in p["a"]), caso)
            if not huella[0]:
                continue
            sitio = {"ruta": ruta, "titulo": titulo, "n": n}
            if huella in filas:
                filas[huella]["veces"].append(sitio)
                continue
            filas[huella] = {
                "ruta": ruta, "titulo": titulo, "n": n, "caso": (e["title"] or "Enunciado %s" % e["id"]) if e else None,
                "teoria": e is None, "texto": p["q"], "opciones": list(p["a"]),
                "bien": list(p.get("correctas") or [p.get("c", 0)]), "ley": p.get("law") or "", "veces": [sitio]}
    return list(filas.values())


def _bloque_para(datos, tipo, modelos):
    """El primer bloque de ese tipo o, si no hay, uno nuevo que puntúa como el del supuesto de donde viene."""
    for b in datos["bloques"]:
        if b["tipo"] == tipo:
            return b["id"]
    ident = estructura._libre({b["id"] for b in datos["bloques"]}, "B")
    datos["bloques"].append(simulacro._bloque_como([("", m) for m in modelos], tipo, ident))
    return ident


def _poner_enunciado(datos, e):
    """Añade una copia del enunciado, o aprovecha el que ya esté igual. Devuelve su identificador."""
    def igual(x):
        return json.dumps({k: v for k, v in x.items() if k not in ("id", "number")}, sort_keys=True, ensure_ascii=False)
    for x in datos["enunciados"]:
        if igual(x) == igual(e):
            return x["id"]
    copia = copy.deepcopy(e)
    copia["id"] = estructura._libre({x["id"] for x in datos["enunciados"]}, "E")
    copia["number"] = str(len(datos["enunciados"]) + 1)
    datos["enunciados"].append(copia)
    return copia["id"]


def meter(datos, sacadas, con_caso=True):
    """Copia en `datos` las preguntas de [(datos de donde salen, n.º)]. Las de un caso van a un bloque de
    supuesto con su enunciado; las sueltas, a uno de teoría. Devuelve lo mismo que meter_preguntas."""
    modelos, nuevas = [], []
    for origen, _n in sacadas:
        if not any(m is origen for m in modelos):
            modelos.append(origen)
    for origen, n in sacadas:
        p = copy.deepcopy(estructura._uno(origen["preguntas"], n, "ninguna pregunta"))
        e = _de_su_caso(origen, p) if con_caso else None
        if e:
            p.update(bloqueId=_bloque_para(datos, "supuesto", modelos), statementId=_poner_enunciado(datos, e))
        else:
            p.update(bloqueId=_bloque_para(datos, "test", modelos), statementId=None, factIds=[])
        nuevas.append(p)
    return estructura.meter_preguntas(datos, nuevas)


# ── plantillas propias ──────────────────────────────────────────────
def _sin_locales(x):
    """Quita las imágenes que todavía no están guardadas en ningún supuesto. Devuelve cuántas eran."""
    quitadas = 0
    if isinstance(x, dict):
        for k, v in x.items():
            if k in ("imgs", "imgsLaw") and isinstance(v, list):
                buenas = [im for im in v if not (isinstance(im, dict) and im.get("origen"))]
                quitadas += len(v) - len(buenas)
                x[k] = buenas
            else:
                quitadas += _sin_locales(v)
    elif isinstance(x, list):
        quitadas = sum(_sin_locales(v) for v in x)
    return quitadas


def _cuantas(n):
    return "%d %s" % (n, "pregunta" if n == 1 else "preguntas")


def sacar(datos, que, i):
    """{titulo, detalle, datos: {bloques, enunciados, preguntas}, sinImagenes} de esa parte del supuesto."""
    if que == "enunciado":
        e = estructura._uno(datos["enunciados"], i, "ningún enunciado")
        ps = [p for p in datos["preguntas"] if p.get("statementId") == e["id"]]
        bloques = [b for b in datos["bloques"] if ps and b["id"] == ps[0]["bloqueId"]]
        res = {"titulo": e["title"], "detalle": _cuantas(len(ps)), "enunciados": [e]}
    elif que == "bloque":
        b = estructura._uno(datos["bloques"], i, "ningún bloque")
        ps, bloques = [p for p in datos["preguntas"] if p["bloqueId"] == b["id"]], [b]
        usados = {p.get("statementId") for p in ps}
        es = [e for e in datos["enunciados"] if e["id"] in usados]
        res = {"titulo": b["titulo"], "enunciados": es, "detalle": _cuantas(len(ps)) + (
            " y %d %s" % (len(es), "enunciado" if len(es) == 1 else "enunciados") if es else "")}
    elif que == "pregunta":
        p = estructura._uno(datos["preguntas"], i, "ninguna pregunta")
        ps, bloques = [p], []
        res = {"titulo": simulacro.RE_TAG.sub("", p["q"])[:80].strip(), "detalle": "%d respuestas" % len(p["a"]), "enunciados": []}
    else:
        raise estructura.NoSePuede("De eso no se puede hacer una plantilla.")
    pieza = copy.deepcopy({"bloques": bloques, "enunciados": res.pop("enunciados"), "preguntas": ps})
    return dict(res, datos=pieza, sinImagenes=_sin_locales(pieza))


def poner(datos, que, pieza, i=None, con_preguntas=True):
    """Añade una copia de la plantilla. `i`: la pregunta abierta, para una plantilla de pregunta."""
    pieza = copy.deepcopy(pieza)
    preguntas = pieza.get("preguntas") or []
    if que == "pregunta" and preguntas:
        bid, sid = estructura.lugar_nuevo(datos, i)
        preguntas[0].update(bloqueId=bid, statementId=sid, factIds=[])
        res = estructura.meter_preguntas(datos, preguntas[:1], i)
        return dict(res, mensaje="Pregunta nº %d puesta desde la plantilla." % (res["pregunta"] + 1))
    if que == "enunciado" and pieza.get("enunciados"):
        e = pieza["enunciados"][0]
        e["id"] = estructura._libre({x["id"] for x in datos["enunciados"]}, "E")
        e["number"] = str(len(datos["enunciados"]) + 1)
        datos["enunciados"].append(e)
        if con_preguntas and preguntas:
            bid = _bloque_para(datos, "supuesto", [pieza])
            for p in preguntas:
                p.update(bloqueId=bid, statementId=e["id"])
            estructura.meter_preguntas(datos, preguntas)
        return {"enunciado": len(datos["enunciados"]) - 1, "hecho": 0, "hito": 0, "mensaje": "Enunciado %s puesto desde la plantilla%s." % (
            e["id"], ", con " + _cuantas(len(preguntas)) if con_preguntas and preguntas else "")}
    if que == "bloque" and pieza.get("bloques"):
        b = pieza["bloques"][0]
        nuevo = simulacro._bloque_como([("", pieza)], b["tipo"], estructura._libre({x["id"] for x in datos["bloques"]}, "B"))
        datos["bloques"].append(nuevo)
        if con_preguntas:
            ids = {e["id"]: _poner_enunciado(datos, e) for e in pieza.get("enunciados") or []}
            for p in preguntas:
                p.update(bloqueId=nuevo["id"], statementId=ids.get(p.get("statementId")))
            estructura.meter_preguntas(datos, preguntas)
        return {"bloque": len(datos["bloques"]) - 1, "mensaje": "Bloque «%s» puesto desde la plantilla%s." % (
            nuevo["titulo"], ", con " + _cuantas(len(preguntas)) if con_preguntas and preguntas else "")}
    raise estructura.NoSePuede("Esa plantilla está vacía.")


def nuevo(sacadas, con_caso=True):
    """Los datos de un supuesto nuevo con las preguntas elegidas."""
    d = datos_html.datos_vacios()
    d["bloques"] = []
    meter(d, sacadas, con_caso)
    d["config"]["titulo"] = "Supuesto nuevo"
    d["config"]["minutos"] = max(10, 5 * round(len(d["preguntas"]) * 2 / 5))
    return d
