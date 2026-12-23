# -*- coding: utf-8 -*-
"""
CAMBIOS DE ESTRUCTURA DEL SUPUESTO  (sin ventana)
═════════════════════════════════════════════════
Parte del editor web (puente_web.py). Lo que en el editor de escritorio hacen los botones
Añadir, Duplicar, Borrar, Subir y Bajar de las pestañas 2, 3 y 4, con las mismas reglas:

  · el examen tiene siempre al menos un bloque;
  · las preguntas se guardan en el orden de sus bloques;
  · la teoría no lleva enunciado, y un vínculo del modo foco solo vale si el hecho existe.

Cada operación recibe los datos y los cambia. Devuelve un diccionario con lo que hay que
seleccionar después («bloque», «enunciado», «hecho», «hito», «pregunta», «marcadas») y,
si procede, un «mensaje». OPERACIONES es la lista de las que se pueden pedir por su nombre.
"""
import copy
import re

import herramientas_datos as herr
import operaciones
from datos_html import (COLOR_SUPUESTO, COLOR_TEST, MAX_OPCIONES, MIN_OPCIONES, bloque_hechos_vacio,
                        bloque_vacio, enunciado_vacio, hito_vacio, nuevo_id_hecho)


class NoSePuede(ValueError):
    """La operación no procede; el texto se enseña tal cual."""


def _libre(usados, letra):
    n = 1
    while ("%s%d" % (letra, n)) in usados:
        n += 1
    return "%s%d" % (letra, n)


def _uno(lista, i, que):
    if not isinstance(i, int) or not 0 <= i < len(lista):
        raise NoSePuede("No hay %s seleccionado." % que)
    return lista[i]


def _mover(lista, i, paso):
    j = i + paso
    if not (0 <= i < len(lista) and 0 <= j < len(lista)):
        return i
    lista[i], lista[j] = lista[j], lista[i]
    return j


# ── reglas que se cumplen siempre ───────────────────────────────────
def ordenar_preguntas(datos):
    """Las preguntas, en el orden del examen: bloque a bloque."""
    orden = {b["id"]: i for i, b in enumerate(datos["bloques"])}
    datos["preguntas"].sort(key=lambda q: orden.get(q["bloqueId"], 0))


def ajustar(datos):
    """Lo mismo que hace el editor de escritorio al volcar la ventana a los datos."""
    ids = {b["id"] for b in datos["bloques"]}
    hechos = {e["id"]: {h["id"] for h in e["factBlocks"]} for e in datos["enunciados"]}
    for q in datos["preguntas"]:
        if q["bloqueId"] not in ids:
            q["bloqueId"] = datos["bloques"][0]["id"]
        if operaciones.tipo_de_bloque(datos, q["bloqueId"]) == "test":
            q["statementId"] = None
        propios = hechos.get(q["statementId"] or "", set())
        q["factIds"] = [x for x in q.get("factIds") or [] if x in propios]
    ordenar_preguntas(datos)


# ── bloques ─────────────────────────────────────────────────────────
def bloque_anadir(datos, tipo="supuesto"):
    datos["bloques"].append(bloque_vacio(tipo, _libre({b["id"] for b in datos["bloques"]}, "B")))
    return {"bloque": len(datos["bloques"]) - 1,
            "mensaje": "Bloque de %s añadido. Ahora añade sus preguntas en la pestaña 4."
                       % ("teoría" if tipo == "test" else "supuesto")}


def bloque_duplicar(datos, i):
    b = _uno(datos["bloques"], i, "ningún bloque")
    copia = copy.deepcopy(b)
    copia["id"] = _libre({x["id"] for x in datos["bloques"]}, "B")
    copia["titulo"] = b["titulo"] + " (copia)"
    datos["bloques"].insert(i + 1, copia)
    return {"bloque": i + 1}


def bloque_borrar(datos, i):
    """Borra el bloque y también sus preguntas."""
    b = _uno(datos["bloques"], i, "ningún bloque")
    if len(datos["bloques"]) == 1:
        raise NoSePuede("El examen necesita al menos un bloque.")
    datos["preguntas"] = [q for q in datos["preguntas"] if q["bloqueId"] != b["id"]]
    del datos["bloques"][i]
    return {"bloque": max(0, i - 1), "pregunta": 0}


def bloque_mover(datos, i, paso):
    _uno(datos["bloques"], i, "ningún bloque")
    nuevo = _mover(datos["bloques"], i, paso)
    ordenar_preguntas(datos)
    return {"bloque": nuevo, "mensaje": "Orden de los bloques: %s"
                                        % " → ".join(b["titulo"] for b in datos["bloques"])}


def bloque_renombrar(datos, i, nuevo):
    """Cambia el identificador del bloque y el de sus preguntas. Los caracteres raros se
    quitan, y si ya lo usa otro bloque se le añade una «x»."""
    b = _uno(datos["bloques"], i, "ningún bloque")
    antiguo = b["id"]
    nuevo = re.sub(r"[^A-Za-z0-9_-]", "", str(nuevo or "").strip()) or antiguo
    otros = {x["id"] for x in datos["bloques"] if x is not b}
    while nuevo in otros:
        nuevo += "x"
    if nuevo != antiguo:
        for q in datos["preguntas"]:
            if q["bloqueId"] == antiguo:
                q["bloqueId"] = nuevo
    b["id"] = nuevo
    return {"bloque": i}


def bloque_tipo(datos, i, tipo):
    """Cambia entre supuesto y teoría. Al pasar a teoría sus preguntas sueltan el enunciado."""
    b = _uno(datos["bloques"], i, "ningún bloque")
    if tipo not in ("supuesto", "test"):
        raise NoSePuede("Tipo de bloque desconocido.")
    if b["tipo"] == tipo:
        return {"bloque": i}
    b["tipo"] = tipo
    if b["color"] in (COLOR_SUPUESTO, COLOR_TEST):      # el color de serie sigue al tipo
        b["color"] = COLOR_TEST if tipo == "test" else COLOR_SUPUESTO
    b["modo"] = "cadena" if tipo == "test" else "individual"
    ajustar(datos)
    return {"bloque": i}


def bloque_cuantas(datos, i, n):
    """Cuántas preguntas lleva el bloque: las que sobran pasan al principio del siguiente, y las que faltan
    vienen de él. El último se las cambia con el anterior."""
    bloques, b = datos["bloques"], _uno(datos["bloques"], i, "ningún bloque")
    if len(bloques) == 1:
        raise NoSePuede("Hace falta otro bloque con el que repartirlas.")
    ultimo = i == len(bloques) - 1
    otro = bloques[i - 1 if ultimo else i + 1]
    if otro["tipo"] != b["tipo"]:
        raise NoSePuede("«%s» no es del mismo tipo: las preguntas se cambian de bloque en su ficha." % otro["titulo"])
    suyas, las = ([q for q in datos["preguntas"] if q["bloqueId"] == x["id"]] for x in (b, otro))
    n = max(0, int(n))
    sobran, faltan = max(0, len(suyas) - n), max(0, n - len(suyas))
    if faltan > len(las):
        raise NoSePuede("En «%s» no quedan más preguntas que pasar." % otro["titulo"])
    for q in suyas[:sobran] if ultimo else suyas[len(suyas) - sobran:]:
        q["bloqueId"] = otro["id"]
    for q in las[len(las) - faltan:] if ultimo else las[:faltan]:
        q["bloqueId"] = b["id"]
    ordenar_preguntas(datos)
    return {"bloque": i}


def bloque_a_todos(datos, i):
    """Pone en los demás bloques los puntos y las opciones de este (no el nombre, el tipo, el color ni la reserva)."""
    b = _uno(datos["bloques"], i, "ningún bloque")
    for x in datos["bloques"]:
        x.update({k: b[k] for k in ("acierto", "fallo", "blanco", "porIntento", "modo", "opcionUnaEnUna",
                                    "cabeceraSobreEnunciado") if k in b})
    return {"bloque": i, "mensaje": "Los demás bloques llevan ya los puntos y las opciones de «%s»." % b["titulo"]}


# ── enunciados ──────────────────────────────────────────────────────
def enunciado_anadir(datos):
    ident = _libre({e["id"] for e in datos["enunciados"]}, "E")
    e, c = enunciado_vacio(ident), datos["config"]        # nada de textos de ejemplo que se puedan acabar publicando
    e.update(title="Enunciado %d" % (len(datos["enunciados"]) + 1), ref=c.get("referencia") or "", ambito=c.get("ambito") or "")
    datos["enunciados"].append(e)
    return {"enunciado": len(datos["enunciados"]) - 1, "hecho": 0, "hito": 0,
            "mensaje": "Enunciado %s añadido." % ident}


def enunciado_duplicar(datos, i):
    copia = copy.deepcopy(_uno(datos["enunciados"], i, "ningún enunciado"))
    copia["id"] = _libre({e["id"] for e in datos["enunciados"]}, "E")
    datos["enunciados"].insert(i + 1, copia)
    return {"enunciado": i + 1, "hecho": 0, "hito": 0}


def enunciado_borrar(datos, i):
    """Borra el enunciado; sus preguntas se quedan sueltas (sin hechos)."""
    e = _uno(datos["enunciados"], i, "ningún enunciado")
    del datos["enunciados"][i]
    if not any(x["id"] == e["id"] for x in datos["enunciados"]):
        for q in datos["preguntas"]:
            if q["statementId"] == e["id"]:
                q["statementId"] = None
                q["factIds"] = []
    return {"enunciado": max(0, i - 1), "hecho": 0, "hito": 0}


def enunciado_mover(datos, i, paso):
    _uno(datos["enunciados"], i, "ningún enunciado")
    return {"enunciado": _mover(datos["enunciados"], i, paso)}


def enunciado_renombrar(datos, i, nuevo):
    e = _uno(datos["enunciados"], i, "ningún enunciado")
    error = herr.error_id_enunciado(datos, e, nuevo)
    if error:
        raise NoSePuede(error)
    cuantas = herr.renombrar_enunciado(datos, e, nuevo.strip())
    return {"enunciado": i, "mensaje": "Enunciado renombrado a %s (%d pregunta(s) actualizadas)."
                                       % (e["id"], cuantas)}


# ── bloques de hechos e hitos de un enunciado ───────────────────────
def hecho_anadir(datos, i):
    e = _uno(datos["enunciados"], i, "ningún enunciado")
    h = bloque_hechos_vacio(nuevo_id_hecho(e))
    h["title"] = "Hecho %d" % (len(e["factBlocks"]) + 1) if e["factBlocks"] else "Hechos"
    e["factBlocks"].append(h)
    return {"enunciado": i, "hecho": len(e["factBlocks"]) - 1}


def hecho_borrar(datos, i, k):
    """Borra el bloque de hechos; las preguntas vinculadas pierden ese vínculo."""
    e = _uno(datos["enunciados"], i, "ningún enunciado")
    h = _uno(e["factBlocks"], k, "ningún bloque de hechos")
    del e["factBlocks"][k]
    for q in datos["preguntas"]:
        if q["statementId"] == e["id"] and h["id"] in q.get("factIds", []):
            q["factIds"] = [x for x in q["factIds"] if x != h["id"]]
    return {"enunciado": i, "hecho": max(0, k - 1)}


def hecho_mover(datos, i, k, paso):
    e = _uno(datos["enunciados"], i, "ningún enunciado")
    _uno(e["factBlocks"], k, "ningún bloque de hechos")
    return {"enunciado": i, "hecho": _mover(e["factBlocks"], k, paso)}


def hito_anadir(datos, i):
    e = _uno(datos["enunciados"], i, "ningún enunciado")
    e["timeline"].append(dict(hito_vacio(), date="", text=""))
    return {"enunciado": i, "hito": len(e["timeline"]) - 1}


def hito_borrar(datos, i, k):
    e = _uno(datos["enunciados"], i, "ningún enunciado")
    _uno(e["timeline"], k, "ningún hito")
    del e["timeline"][k]
    return {"enunciado": i, "hito": max(0, k - 1)}


def hito_mover(datos, i, k, paso):
    e = _uno(datos["enunciados"], i, "ningún enunciado")
    _uno(e["timeline"], k, "ningún hito")
    return {"enunciado": i, "hito": _mover(e["timeline"], k, paso)}


# ── preguntas ───────────────────────────────────────────────────────
def _donde(datos, nuevas):
    """Dónde han quedado unas preguntas después de ordenar por bloque."""
    return [i for i, p in enumerate(datos["preguntas"]) if any(p is n for n in nuevas)]


def meter_preguntas(datos, nuevas, tras=None):
    """Inserta `nuevas` detrás de la pregunta `tras` (None = al final) y ordena por bloque."""
    destino = tras + 1 if isinstance(tras, int) and 0 <= tras < len(datos["preguntas"]) \
        else len(datos["preguntas"])
    datos["preguntas"][destino:destino] = nuevas
    ordenar_preguntas(datos)
    donde = _donde(datos, nuevas)
    return {"pregunta": donde[0], "marcadas": donde}


def lugar_nuevo(datos, i):
    """(bloque, enunciado) que hereda una pregunta nueva: los de la seleccionada."""
    if isinstance(i, int) and 0 <= i < len(datos["preguntas"]):
        bid, sid = datos["preguntas"][i]["bloqueId"], datos["preguntas"][i]["statementId"]
    else:
        bid = datos["bloques"][0]["id"]
        sid = datos["enunciados"][0]["id"] if datos["enunciados"] else None
    return bid, None if operaciones.tipo_de_bloque(datos, bid) == "test" else sid


def pregunta_anadir(datos, i=None, cuantas=1, respuestas=None):
    if not isinstance(cuantas, int) or not 1 <= cuantas <= operaciones.MAX_CREAR:
        raise NoSePuede("Se pueden crear de 1 a %d preguntas de una vez." % operaciones.MAX_CREAR)
    if respuestas is not None and (not isinstance(respuestas, int)
                                   or not MIN_OPCIONES <= respuestas <= MAX_OPCIONES):
        raise NoSePuede("Una pregunta lleva de %d a %d respuestas." % (MIN_OPCIONES, MAX_OPCIONES))
    bid, sid = lugar_nuevo(datos, i)
    nuevas = operaciones.preguntas_nuevas(sid, bid, cuantas, respuestas)
    for q in nuevas:                  # vacías de verdad: en la web cada recuadro dice lo que hay que escribir en él
        q["q"], q["a"] = "", [""] * len(q["a"])
    res = meter_preguntas(datos, nuevas, i)
    d = res["marcadas"]
    res["mensaje"] = ("Pregunta nº %d añadida al bloque %s." % (d[0] + 1, bid) if len(d) == 1 else
                      "%d preguntas (nº %d a %d) añadidas al bloque %s, con %d respuestas cada una."
                      % (len(d), d[0] + 1, d[-1] + 1, bid, len(nuevas[0]["a"])))
    return res


def pregunta_duplicar(datos, indices):
    copias = operaciones.duplicar_varias(datos["preguntas"], indices)
    if not copias:
        raise NoSePuede("No hay ninguna pregunta marcada.")
    ordenar_preguntas(datos)
    return {"pregunta": copias[0], "marcadas": copias,
            "mensaje": "%d preguntas duplicadas." % len(copias) if len(copias) > 1 else "Pregunta duplicada."}


def pregunta_borrar(datos, indices):
    n = operaciones.borrar_varias(datos["preguntas"], indices)
    if not n:
        raise NoSePuede("No hay ninguna pregunta marcada.")
    return {"pregunta": max(0, min(indices) - 1), "marcadas": [],
            "mensaje": ("Pregunta borrada." if n == 1 else "%d preguntas borradas." % n) + " Se puede deshacer."}


def pregunta_mover(datos, indices, paso):
    nuevos = operaciones.mover_varias(datos["preguntas"], indices, paso)
    if nuevos is None:
        raise NoSePuede("Ya está en el borde de su bloque. Para cambiarla de bloque usa el "
                        "desplegable «Bloque».")
    return {"pregunta": nuevos[0], "marcadas": nuevos}


def pregunta_bloque(datos, i, bloque_id):
    """Cambia la pregunta de bloque: pasa a su sitio en el orden del examen."""
    q = _uno(datos["preguntas"], i, "ninguna pregunta")
    q["bloqueId"] = bloque_id
    ajustar(datos)
    return {"pregunta": _donde(datos, [q])[0]}


def pregunta_enunciado(datos, i, statement_id):
    q = _uno(datos["preguntas"], i, "ninguna pregunta")
    q["statementId"] = statement_id or None
    ajustar(datos)
    return {"pregunta": _donde(datos, [q])[0]}


def pregunta_llevar(datos, indices, junto, despues=False):
    """Arrastrar en la lista: deja las preguntas `indices` antes (o después) de la pregunta `junto`,
    en su mismo bloque y con su mismo enunciado."""
    ps = datos["preguntas"]
    meta = _uno(ps, junto, "ninguna pregunta")
    suyas = [ps[i] for i in sorted(set(indices)) if 0 <= i < len(ps)]
    if not suyas:
        raise NoSePuede("No hay ninguna pregunta marcada.")
    if any(q is meta for q in suyas):
        return {"pregunta": min(indices), "marcadas": sorted(set(indices))}
    resto = [q for q in ps if not any(q is s for s in suyas)]
    sitio = next(i for i, q in enumerate(resto) if q is meta) + (1 if despues else 0)
    for q in suyas:
        q["bloqueId"], q["statementId"] = meta["bloqueId"], meta["statementId"]
    ps[:] = resto[:sitio] + suyas + resto[sitio:]
    ajustar(datos)
    d = _donde(datos, suyas)
    return {"pregunta": d[0], "marcadas": d,
            "mensaje": "Movida al nº %d." % (d[0] + 1) if len(d) == 1 else "Movidas %d preguntas." % len(d)}


def poner_tema(pregunta, tema):
    """El tema del programa (datos/temas-datos.js). Sin tema, la pregunta no lleva el campo."""
    if tema:
        pregunta["tema"] = str(tema).strip()
    else:
        pregunta.pop("tema", None)


def preguntas_cambiar(datos, indices, bloque_id=None, statement_id=None, tag=None, tema=None):
    """Cambia varias a la vez. Lo que venga a None no se toca; statement_id «» las deja sueltas y tema «», sin tema."""
    suyas = [datos["preguntas"][i] for i in sorted(set(indices)) if 0 <= i < len(datos["preguntas"])]
    if not suyas:
        raise NoSePuede("No hay ninguna pregunta marcada.")
    if bloque_id is not None and bloque_id not in {b["id"] for b in datos["bloques"]}:
        raise NoSePuede("No existe el bloque «%s»." % bloque_id)
    if statement_id and statement_id not in {e["id"] for e in datos["enunciados"]}:
        raise NoSePuede("No existe el enunciado «%s»." % statement_id)
    for q in suyas:
        if bloque_id is not None:
            q["bloqueId"] = bloque_id
        if statement_id is not None:
            q["statementId"] = statement_id or None
        if tag is not None:
            q["tag"] = str(tag).strip()
        if tema is not None:
            poner_tema(q, tema)
    ajustar(datos)
    d = _donde(datos, suyas)
    return {"pregunta": d[0], "marcadas": d, "mensaje": "%s. Se puede deshacer." % ("Una pregunta cambiada" if len(d) == 1 else "%d preguntas cambiadas" % len(d))}


def _llevar(lista, i, a):
    """Arrastrar: saca el elemento `i` y lo deja en el puesto `a` (contando ya sin él)."""
    x = _uno(lista, i, "ningún elemento")
    a = max(0, min(a, len(lista) - 1))
    lista.insert(a, lista.pop(i))
    return next(k for k, y in enumerate(lista) if y is x)


def bloque_llevar(datos, i, a):
    i = _llevar(datos["bloques"], i, a)
    ordenar_preguntas(datos)
    return {"bloque": i}


def enunciado_llevar(datos, i, a):
    return {"enunciado": _llevar(datos["enunciados"], i, a), "hecho": 0, "hito": 0}


def hecho_llevar(datos, i, k, a):
    return {"enunciado": i, "hecho": _llevar(_uno(datos["enunciados"], i, "ningún enunciado")["factBlocks"], k, a)}


def hito_llevar(datos, i, k, a):
    return {"enunciado": i, "hito": _llevar(_uno(datos["enunciados"], i, "ningún enunciado")["timeline"], k, a)}


def respuesta_llevar(datos, i, k, a):
    """Cambia de sitio una respuesta; la correcta sigue siendo la misma."""
    q = _uno(datos["preguntas"], i, "ninguna pregunta")
    orden = list(range(len(q["a"])))
    _llevar(orden, k, a)
    q["a"] = [q["a"][j] for j in orden]
    q["correctas"] = sorted(orden.index(c) for c in q["correctas"] if c in orden) or [0]
    q["c"] = q["correctas"][0]
    return {"pregunta": i}


OPERACIONES = {f.__name__: f for f in (
    bloque_anadir, bloque_duplicar, bloque_borrar, bloque_mover, bloque_renombrar, bloque_tipo,
    enunciado_anadir, enunciado_duplicar, enunciado_borrar, enunciado_mover, enunciado_renombrar,
    hecho_anadir, hecho_borrar, hecho_mover, hito_anadir, hito_borrar, hito_mover,
    pregunta_anadir, pregunta_duplicar, pregunta_borrar, pregunta_mover, pregunta_bloque,
    pregunta_enunciado, pregunta_llevar, preguntas_cambiar, bloque_llevar, bloque_cuantas, bloque_a_todos,
    enunciado_llevar, hecho_llevar, hito_llevar, respuesta_llevar)}
