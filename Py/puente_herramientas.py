# -*- coding: utf-8 -*-
"""
PUENTE CON EL EDITOR WEB: LAS HERRAMIENTAS  (sin ventana)
═════════════════════════════════════════════════════════
Lo que en el escritorio está en los menús Edición y Herramientas: buscar y reemplazar, importar y
exportar preguntas, plantillas, copiar de otro supuesto, repetidas, estadísticas, simulacros,
versiones anteriores, impugnaciones, poner todo al día, HTML autónomo y ayuda.

Funciona como puente_web.py. Lo que cambia el supuesto abierto son operaciones (se piden con
«operar», así que se deshacen igual que las demás); lo demás son funciones «publica».
"""
import csv as csv_
import difflib
import hashlib
import io
import json
import re
import tempfile
import unicodedata
from datetime import date
from functools import lru_cache
from pathlib import Path

import datos_html as dh
import estilo
import estructura
import exportar_autonomo
import herramientas_datos as herr
import ida_y_vuelta
import imagenes
import importar_word
import impugnaciones_datos as imp
import menu_datos
import normas_enlaces
import novedades_datos as nd
import piezas
import publicar as pub
import respuestas_datos
import revision
import simulacro
import sincronizar_local as sl
import temas_datos
import titulos_datos
from puente_web import RAIZ, _abierto, _alta_en_menu, _citadas, _con_cambios, _en_blanco, _en_proyecto, _entrada, _ficha_anterior, _menu, _normas, _plantilla, foto, huella, publica

WORD = RAIZ / "nuevas" / "importar.docx"      # aquí deja la página el Word elegido
_leidos = {}                                  # ruta → (huella, datos): no releer lo que no ha cambiado


def _leer(ruta):
    h = huella(ruta.read_bytes())
    if _leidos.get(ruta, ("",))[0] != h:
        _leidos[ruta] = (h, dh.leer_html(ruta)[0])
    return _leidos[ruta][1]


def _reescribir(ruta, datos):
    """Guarda un supuesto que no es el abierto. Ni su página ni sus imágenes cambian; su tarjeta del menú se pone al día."""
    destino = _en_proyecto(ruta)
    _viejos, modo, html = dh.leer_html(destino)
    ficha = _ficha_anterior(destino)
    dh.escribir_html(destino, html, datos, modo, copia=False)
    try:
        _alta_en_menu(destino.stem, datos, None, ficha)
    except (OSError, ValueError):
        pass                                      # sin menú que se pueda leer, lo dirá su guardado


def _todos(menos=None):
    """[(ruta, datos)] de los supuestos guardados que se pueden leer. Son para mirar, no para cambiar."""
    res = []
    for f in sorted((RAIZ / "supuestos").glob("*.html")):
        if menos and f.name == Path(menos).name:
            continue
        try:
            res.append((f, _leer(f)))
        except (OSError, ValueError):
            continue
    return res


def _titulo(ruta, datos):
    return (datos.get("config") or {}).get("titulo") or ruta.stem


def _rel(ruta):
    return ruta.relative_to(RAIZ).as_posix()


def operacion(funcion):
    estructura.OPERACIONES[funcion.__name__] = funcion
    return funcion


def _bloque(datos, i):
    """Bloque de destino y enunciado del que cuelga lo que llega de fuera."""
    b = estructura._uno(datos["bloques"], i, "ningún bloque")
    sid = datos["enunciados"][0]["id"] if b["tipo"] != "test" and datos["enunciados"] else None
    return b["id"], sid


# ── buscar y reemplazar ─────────────────────────────────────────────
@publica
def buscar(texto, sensible=False, entera=False, abierto=None, todos=True):
    """Dónde sale un texto, en todos los supuestos guardados o solo en el abierto: [{ruta, titulo, sitios: [{ruta, donde, veces, partes}]}].
    abierto: {ruta, datos} del que se está editando, que puede llevar cosas sin guardar (y no tener aún ruta)."""
    def ver(ruta, titulo, datos):
        hay = herr.encontrar(datos, texto, sensible, entera)
        return [{"ruta": ruta, "titulo": titulo, "sitios": [{"ruta": list(r), "donde": donde, "veces": veces, "partes": partes} for r, donde, veces, partes in hay]}] if hay else []
    if not todos:
        return ver(abierto["ruta"], str(abierto["datos"]["config"].get("titulo") or ""), abierto["datos"])
    return [x for f, d in _todos() for x in ver(_rel(f), _titulo(f, d), abierto["datos"] if abierto and abierto["ruta"] == _rel(f) else d)]


@publica
def operar_en_varios(operacion, de):
    """Una operación en supuestos guardados, sin abrirlos: {ruta: sus argumentos}. Si no se puede en uno, no se toca ninguno.
    → {hechos: {ruta: lo que devuelve la operación}, cambios}"""
    antes, leidos, hechos = foto(), [], {}
    for ruta, args in de.items():
        d = dh.leer_html(_en_proyecto(ruta))[0]
        hechos[ruta] = estructura.OPERACIONES[operacion](d, **args)
        leidos.append((ruta, d))
    for ruta, d in leidos:
        _reescribir(ruta, d)
    return _con_cambios(antes, {"hechos": hechos})


@operacion
def reemplazar(datos, texto, nuevo, sensible=False, solo=None, entera=False):
    n = herr.reemplazar(datos, texto, nuevo, sensible, solo=None if solo is None else {tuple(r) for r in solo}, entera=entera)
    if not n:
        raise estructura.NoSePuede("No hay nada que reemplazar.")
    return {"cuantas": n, "mensaje": "%d %s. Se puede deshacer." % (
        n, "sustitución hecha" if n == 1 else "sustituciones hechas")}


# ── repaso de estilo y reparto de las correctas ─────────────────────
@publica
def repaso_estilo(datos):
    """{reglas: [[clave, rótulo, se arregla solo]], hallazgos: [{ruta, donde, regla, antes, despues}]}"""
    return {"reglas": [[k, t, k not in estilo.A_MANO] for k, t in estilo.REGLAS.items()], "hallazgos": estilo.revisar(datos)}


@operacion
def corregir_estilo(datos, solo=None):
    n = estilo.corregir(datos, solo)
    if not n:
        raise estructura.NoSePuede("No hay nada que corregir.")
    return {"cuantas": n, "mensaje": "%d %s. Se puede deshacer." % (n, "texto corregido" if n == 1 else "textos corregidos")}


@operacion
def enlazar_citas(datos, cuales):
    """Enlaza al BOE citas que no dicen de qué ley son: [[pregunta, su sitio, código de la ley]]. El texto no cambia."""
    n = herr.enlazar_citas(datos, cuales, _normas())
    if not n:
        raise estructura.NoSePuede("La motivación ha cambiado: vuelve a abrir «Avisos».")
    return {"cuantas": n, "mensaje": "%s al BOE. El texto no cambia, y se puede deshacer." % ("Cita enlazada" if n == 1 else "%d citas enlazadas" % n)}


# Una respuesta que habla de las demás, o una motivación que las nombra por su letra: esas no se pueden mover
_NOMBRA = re.compile(r"\b(?:todas|ninguna|ambas|cualquiera|las (?:dos|tres))\b.{0,24}\b(?:anterior|opci|respuesta|correcta|incorrecta)"
                     r"|\b(?:opci[oó]n|respuesta|letra|apartado)(?:es|s)?\s+(?:n\.?º\s*)?[«“\"]?[a-g1-7]\b(?![.,]?\w)|\b(?:primera|segunda|tercera|cuarta|[uú]ltima) (?:opci[oó]n|respuesta)|\b[a-g]\)? y (?:la )?[a-g]\)?\b", re.I)


@operacion
def repartir_correctas(datos):
    """Cambia de sitio las respuestas de las menos preguntas posibles para que la correcta no caiga siempre en la misma letra."""
    ps = datos["preguntas"]
    quietas, valen = 0, []
    cuenta = {}
    for n, q in enumerate(ps):
        if q.get("multiple") or len(q["correctas"]) != 1 or len(q["a"]) < 2:
            continue
        cuenta[q["correctas"][0]] = cuenta.get(q["correctas"][0], 0) + 1
        textos = [herr.RE_TAG.sub("", t) for t in q["a"]]
        if any(_NOMBRA.search(t) for t in textos) or _NOMBRA.search(herr.RE_TAG.sub("", (q.get("law") or "") + " " + (q.get("tip") or ""))):
            quietas += 1
        else:
            valen.append(n)
    movidas = 0
    while True:
        mejor = None
        for n in valen:
            c = ps[n]["correctas"][0]
            for a in range(len(ps[n]["a"])):
                gana = cuenta.get(c, 0) - cuenta.get(a, 0)
                if gana > 1 and (mejor is None or gana > mejor[0]):
                    mejor = (gana, n, c, a)
        if not mejor:
            break
        _, n, c, a = mejor
        estructura.respuesta_llevar(datos, n, c, a)
        cuenta[c] -= 1
        cuenta[a] = cuenta.get(a, 0) + 1
        valen.remove(n)
        movidas += 1
    if not movidas:
        raise estructura.NoSePuede("Ya están repartidas." if not quietas else
                                   "No se pueden repartir más: %d no se tocan porque una respuesta o la motivación nombra a las otras." % quietas)
    return {"cuantas": movidas, "mensaje": "%s: %s.%s Se puede deshacer." % (
        "Cambiada una pregunta" if movidas == 1 else "Cambiadas %d preguntas" % movidas,
        ", ".join("%s %d" % (dh.LETRAS[k], cuenta[k]) for k in sorted(cuenta) if cuenta[k]),
        " %d no se tocan porque nombran a otra respuesta." % quietas if quietas else "")}


# ── las fechas del caso ─────────────────────────────────────────────
_MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
_FECHA = re.compile(r"\b(?:(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})|(?:(\d{1,2})\.?[ºª]? de )?(%s)(?: (?:de|del)(?: año)? (\d{4}))?)\b"
                    % "|".join(_MESES + ["setiembre"]), re.I)


def _fechas_en(texto, anio=None):
    """[(fecha, si trae el día, cómo está escrita, posición)]. Sin año vale el último que se ha dicho; si no hay ninguno, no cuenta."""
    res = []
    for m in _FECHA.finditer(texto):
        d, mes, a, d2, nombre, a2 = m.groups()
        if nombre:
            nombre = nombre.lower().replace("setiembre", "septiembre")
            mes, d, a = _MESES.index(nombre) + 1, d2, a2
            if not d and not a:
                continue                                        # «en marzo», «mayo»: demasiado vago
        a = int(a) if a else anio
        if not a:
            continue
        anio = a
        try:
            res.append((date(a, int(mes), int(d or 1)), bool(d), m.group(0), m.start()))
        except ValueError:
            continue
    return res, anio


def _frase(texto, i):
    """La frase en la que está esa posición."""
    a = max((texto.rfind(x, 0, i) for x in (". ", "; ", "\n")), default=-1)
    b = min((k for k in (texto.find(x, i) for x in (". ", "; ", "\n")) if k >= 0), default=len(texto))
    t = texto[a + 1:b].strip(" .;")
    return t if len(t) <= 160 else t[:159].rstrip() + "…"


@publica
def fechas_del_caso(datos, i):
    """La línea de tiempo del enunciado y las fechas que se nombran en sus hechos, en orden:
    {fechas: [{fecha: AAAA-MM-DD, dia, dicho, texto, hecho, hito, rojo}], sueltas: hitos cuya fecha no se entiende}"""
    e = datos["enunciados"][i]
    res, sueltas, anio = [], 0, None
    for k, t in enumerate(e.get("timeline") or []):
        l, _ = _fechas_en(t.get("date") or "", anio)
        if not l:
            sueltas += 1
            continue
        f, dia, _dicho, _p = l[0]
        anio = f.year
        res.append({"fecha": f.isoformat(), "dia": dia, "dicho": t["date"], "texto": herr.RE_TAG.sub("", t.get("text") or ""),
                    "hecho": None, "hito": k, "rojo": bool(t.get("red"))})
    puestas = {x["fecha"] for x in res}
    anio = None
    for k, h in enumerate(e.get("factBlocks") or []):
        for par in h.get("paragraphs") or []:
            t = herr.RE_TAG.sub("", par).replace("&nbsp;", " ")
            l, anio = _fechas_en(t, anio)
            for f, dia, dicho, p in l:
                if f.isoformat() not in puestas:
                    puestas.add(f.isoformat())
                    res.append({"fecha": f.isoformat(), "dia": dia, "dicho": dicho, "texto": _frase(t, p), "hecho": k, "hito": None, "rojo": False})
    return {"fechas": sorted(res, key=lambda x: x["fecha"]), "sueltas": sueltas}


@operacion
def hitos_de_fechas(datos, i):
    """Pasa a la línea de tiempo las fechas de los hechos que aún no están en ella."""
    l = [x for x in fechas_del_caso(datos, i)["fechas"] if x["hito"] is None]
    if not l:
        raise estructura.NoSePuede("No hay fechas nuevas en los hechos.")
    linea = datos["enunciados"][i]["timeline"]
    for x in l:
        a, m, d = x["fecha"].split("-")
        linea.append({"date": "%s/%s/%s" % (d, m, a) if x["dia"] else "%s de %s" % (_MESES[int(m) - 1], a), "text": x["texto"], "red": False, "hidden": False})
    return {"mensaje": "%s a la línea de tiempo. Repasa los textos: salen en la web." % ("Pasada una fecha" if len(l) == 1 else "Pasadas %d fechas" % len(l))}


# ── importar, exportar, plantillas y copiar ─────────────────────────
@publica
def leer_word(negrita=True):
    """El texto del Word elegido, listo para la caja de «Importar»."""
    return importar_word.texto_para_importar(WORD, negrita)


@operacion
def importar(datos, texto, bloque, csv=False):
    bid, sid = _bloque(datos, bloque)
    nuevas, avisos = (herr.importar_csv if csv else herr.importar_texto)(texto, bid, sid)
    if not nuevas:
        raise estructura.NoSePuede("No se ha podido leer ninguna pregunta. " + " ".join(avisos[:4]))
    res = estructura.meter_preguntas(datos, nuevas)
    if sid:
        avisos.append("Se han colgado del enunciado %s; cámbialo en la pestaña 4 si hace falta." % sid)
    return dict(res, avisos=avisos, cuantas=len(nuevas),
                mensaje="Importadas %d preguntas en el bloque %s." % (len(nuevas), bid))


@publica
def supuesto_de_texto(titulo, referencia="", texto="", csv=False):
    """Los datos de un supuesto nuevo con ese título y las preguntas de un texto (o sin ninguna todavía)."""
    datos = _en_blanco()[0]
    datos["config"].update(titulo=titulo.strip(), **({"referencia": referencia} if referencia else {}))
    r = importar(datos, texto, 0, csv) if texto.strip() else {"avisos": [], "cuantas": 0}
    return {"datos": datos, "avisos": r["avisos"], "cuantas": r["cuantas"]}


@operacion
def pegar_pregunta(datos, i, texto):
    """Pegar en una pregunta vacía una entera (texto, a) b) c), «Correcta: b», «Motivación: …»). Si lo
    pegado trae varias, las demás se ponen detrás, en el mismo bloque y enunciado."""
    q = estructura._uno(datos["preguntas"], i, "ninguna pregunta")
    nuevas, avisos = herr.importar_texto(texto, q["bloqueId"], q["statementId"])
    if not nuevas:
        raise estructura.NoSePuede("No parece una pregunta con sus respuestas.")
    for k in ("q", "a", "correctas", "c", "multiple", "law", "tip"):
        q[k] = nuevas[0][k]
    datos["preguntas"][i + 1:i + 1] = nuevas[1:]
    sin = " " + " ".join(avisos) if avisos else ""
    return {"pregunta": i, "marcadas": [i],
            "mensaje": ("Pregunta pegada con sus %d respuestas." % len(q["a"]) if len(nuevas) == 1
                        else "Pegadas %d preguntas." % len(nuevas)) + sin}


@publica
def exportar(datos, indices=None, csv=True):
    todas = datos["preguntas"]
    elegidas = todas if indices is None else [todas[i] for i in indices]
    return (herr.exportar_csv if csv else herr.exportar_texto)(elegidas)


@publica
def plantillas():
    return [{"nombre": n, "texto": p["q"], "opciones": p["a"]} for n, p in herr.PLANTILLAS.items()]


@operacion
def de_plantilla(datos, plantilla, i=None):
    if plantilla not in herr.PLANTILLAS:
        raise estructura.NoSePuede("No existe la plantilla «%s»." % plantilla)
    bid, sid = estructura.lugar_nuevo(datos, i)
    res = estructura.meter_preguntas(datos, [herr.pregunta_de_plantilla(plantilla, bid, sid)], i)
    return dict(res, mensaje="Pregunta nº %d creada: cambia los puntos suspensivos por lo tuyo." % (res["pregunta"] + 1))


@publica
def preguntas_de(ruta):
    return [{"n": n, "texto": p["q"], "opciones": len(p["a"])} for n, p in enumerate(_leer(_en_proyecto(ruta))["preguntas"])]


@operacion
def copiar_de(datos, ruta, indices, bloque):
    origen = _leer(_en_proyecto(ruta))["preguntas"]
    nuevas = [json.loads(json.dumps(origen[i])) for i in indices]
    if not nuevas:
        raise estructura.NoSePuede("Marca al menos una pregunta.")
    bid, sid = _bloque(datos, bloque)
    for p in nuevas:
        p.update(bloqueId=bid, statementId=sid, factIds=[])
    return dict(estructura.meter_preguntas(datos, nuevas), mensaje="Copiadas %d preguntas en el bloque %s." % (len(nuevas), bid))


# ── banco de preguntas y plantillas propias (piezas.py) ─────────────
@publica
def banco():
    return piezas.banco([(_rel(f), _titulo(f, d), d) for f, d in _todos()])


def _sacadas(elegidas):
    if not elegidas:
        raise estructura.NoSePuede("Marca al menos una pregunta.")
    return [(_leer(_en_proyecto(ruta)), n) for ruta, n in elegidas]


@operacion
def del_banco(datos, elegidas, con_caso=True):
    antes = len(datos["enunciados"])
    res, n, e = piezas.meter(datos, _sacadas(elegidas), con_caso), len(elegidas), len(datos["enunciados"]) - antes
    return dict(res, mensaje="%s%s." % ("Añadida 1 pregunta" if n == 1 else "Añadidas %d preguntas" % n,
                                        "" if not e else " con su enunciado" if e == 1 else " con %d enunciados" % e))


@publica
def banco_nuevo(elegidas, con_caso=True):
    datos = piezas.nuevo(_sacadas(elegidas), con_caso)
    return {k: datos[k] for k in ("config", "bloques", "enunciados", "preguntas")}


@publica
def pieza(datos, que, i):
    return piezas.sacar(datos, que, i)


@operacion
def poner_pieza(datos, que, pieza, i=None, con_preguntas=True):
    return piezas.poner(datos, que, pieza, i, con_preguntas)


# ── mirar el supuesto ───────────────────────────────────────────────
@publica
def estadisticas(datos):
    return herr.estadisticas(datos)


def nota(datos, examen):
    """El tanto por ciento de un examen {pregunta: acertada (o None, en blanco)}, como lo calcula la web
    (calcResultados, en js/motor-supuesto.js)."""
    bloques, partes = {b["id"]: b for b in datos["bloques"]}, {}
    for n, p in enumerate(datos["preguntas"]):
        b = bloques[p["bloqueId"]]
        if b.get("reserva"):
            continue
        acierto, fallo, blanco = (abs(float(b.get(k) or 0)) for k in ("acierto", "fallo", "blanco"))
        x = partes.setdefault(b["id"], [0, 0])
        x[0] += {True: acierto, False: -fallo, None: -blanco}[examen.get(n)]
        x[1] += acierto
    if datos["config"].get("puntosPorParte") and len(partes) > 1:      # cada parte vale lo mismo
        return 100 * sum(max(0, p / m) if m else 0 for p, m in partes.values()) / len(partes)
    puntos, maximo = (sum(x[k] for x in partes.values()) for k in (0, 1))
    return max(0, 100 * puntos / maximo) if maximo else 0


def _mas_larga(p):
    """La posición de la respuesta más larga, si hay una más larga que las demás; si no, None."""
    tam = [len(herr.RE_TAG.sub("", a)) for a in p.get("a") or []]
    mayor = max(tam, default=0)
    return tam.index(mayor) if tam.count(mayor) == 1 else None


def sin_leer(datos):
    """Lo que se saca marcando siempre la respuesta más larga (en blanco si no hay una más larga):
    {pct, apto: si con eso se aprueba, preguntas: las que se aciertan así}."""
    examen = {}
    for n, p in enumerate(datos["preguntas"]):
        k = _mas_larga(p)
        examen[n] = None if k is None else [k] == list(p.get("correctas") or [0])
    pct = nota(datos, examen) if examen else 0
    return {"pct": round(pct), "apto": pct >= dh.numero(datos["config"].get("aptoPorcentaje"), 50.0),
            "preguntas": [n for n, bien in examen.items() if bien]}


@publica
def estadisticas_numeros(datos):
    """Lo mismo que «estadisticas», en números, para dibujarlo."""
    ps = datos["preguntas"]
    letras, por_bloque, largos, larga = {}, [], [], []
    for n, p in enumerate(ps):
        for c in p.get("correctas") or [0]:
            letras[dh.LETRAS[c]] = letras.get(dh.LETRAS[c], 0) + 1
        tam = [len(herr.RE_TAG.sub("", a)) for a in p.get("a") or []]
        largos += tam
        c = (p.get("correctas") or [0])[0]
        otras = tam[:c] + tam[c + 1:]
        if c < len(tam) and otras and tam[c] > max(otras):
            larga.append(n)
    for b in datos["bloques"]:
        suyas = sum(1 for p in ps if p["bloqueId"] == b["id"])
        por_bloque.append({"id": b["id"], "titulo": b["titulo"], "preguntas": suyas,
                           "puntos": round(suyas * float(b.get("acierto") or 0), 2)})
    usadas = [x for x in dh.LETRAS if x in letras]
    if ps:                                        # A a D salen siempre, aunque alguna no se use
        usadas = [x for x in dh.LETRAS if x in letras or x in dh.LETRAS[:max(len(p["a"]) for p in ps)]]
    return {"preguntas": len(ps), "letras": [[x, letras.get(x, 0)] for x in usadas], "bloques": por_bloque,
            "enunciados": [{"id": e["id"], "titulo": e.get("title") or "", "preguntas": sum(
                1 for p in ps if p.get("statementId") == e["id"])} for e in datos["enunciados"]],
            "media": sum(largos) // max(1, len(largos)), "maxima": max(largos or [0]), "correctaMasLarga": larga, "sinLeer": sin_leer(datos),
            "sinMotivacion": [n for n, p in enumerate(ps) if not (p.get("law") or "").strip()],
            "sinConsejo": [n for n, p in enumerate(ps) if not (p.get("tip") or "").strip()],
            "multiples": [n for n, p in enumerate(ps) if p.get("multiple")]}


@publica
def repetidas(datos, ruta=None, otros=True):
    fuera = _todos(menos=ruta) if otros else []
    nombres = {f.stem: _titulo(f, d) for f, d in fuera}
    return [{"n": n - 1, "ruta": None if donde == "este" else "supuestos/%s.html" % donde,
             "donde": "esta misma página" if donde == "este" else nombres[donde], "m": m - 1,
             "parecido": round(r * 100), "texto": datos["preguntas"][n - 1]["q"]}
            for n, donde, m, r in herr.duplicados(datos, otras=[(f.stem, d) for f, d in fuera])]


# ── versiones anteriores ────────────────────────────────────────────
@publica
def leer_version(datos, html):
    """Una versión de GitHub: sus datos y en qué se diferencia de lo que hay ahora en el editor."""
    suyos = _datos_de(html)
    return {"datos": suyos, "cambios": herr.comparar_versiones(_entrada(datos), suyos)}


def _datos_de(html):
    with tempfile.TemporaryDirectory() as carpeta:
        archivo = Path(carpeta) / "version.html"
        archivo.write_text(html, encoding="utf-8")
        return dh.leer_html(archivo)[0]


# Lo que es de la pregunta en sí. Dónde va (bloque, enunciado, hechos) es de ahora: el de entonces puede no existir ya
_DE_LA_PREGUNTA = ("q", "a", "c", "correctas", "multiple", "respuestas", "law", "tip", "imgs", "imgsLaw")


@publica
def pregunta_en_version(html, q, n):
    """Cómo era en esa versión la pregunta que ahora dice q y es la número n: {n, pregunta}, o None si no estaba."""
    suyas = _datos_de(html)["preguntas"]
    i = notas_situar({"preguntas": suyas}, {"x": {"q": q, "n": n}})["x"]
    return None if i is None else {"n": i, "pregunta": {k: suyas[i][k] for k in _DE_LA_PREGUNTA}}


@operacion
def poner_pregunta(datos, i, pregunta, mensaje):
    estructura._uno(datos["preguntas"], i, "ninguna pregunta").update({k: pregunta[k] for k in _DE_LA_PREGUNTA})
    return {"pregunta": i, "marcadas": [i], "mensaje": mensaje}


@operacion
def recuperar_pregunta(datos, pregunta, n=0):
    """Una pregunta de la papelera, otra vez en su sitio; si su bloque o su enunciado ya no están, en el primero."""
    p, cuantas = json.loads(json.dumps(pregunta)), len(datos["preguntas"])
    p.pop("_k", None)
    bid, sid = estructura.lugar_nuevo(datos, min(max(n - 1, 0), cuantas - 1) if cuantas else None)
    enun = next((e for e in datos["enunciados"] if e["id"] == p["statementId"]), None)
    if not any(b["id"] == p["bloqueId"] for b in datos["bloques"]) or (p["statementId"] and not enun):
        p.update(bloqueId=bid, statementId=sid, factIds=[])
    else:
        p["factIds"] = [x for x in p["factIds"] if enun and any(h["id"] == x for h in enun["factBlocks"])]
    if n <= 0 < cuantas:                                       # era la primera
        datos["preguntas"].insert(0, p)
        estructura.ordenar_preguntas(datos)
        donde = estructura._donde(datos, [p])
        res = {"pregunta": donde[0], "marcadas": donde}
    else:
        res = estructura.meter_preguntas(datos, [p], min(n, cuantas) - 1)
    return dict(res, mensaje="Recuperada: es la pregunta %d." % (res["pregunta"] + 1))


# Lo que ningún editor pone en un texto: si una página de otra persona lo trae, no se publica
_CODIGO = re.compile(r"<\s*(?!/?(?:b|i|u|s|em|strong|span|br|p|ul|ol|li|sub|sup|mark|a|table|tr|td|th|tbody|thead|div|small)\b)"
                     r"[a-z!/][^>]*>|\son\w+\s*=|javascript:", re.I)


def _textos(x):
    if isinstance(x, str):
        yield x
    for y in x.values() if isinstance(x, dict) else x if isinstance(x, list) else ():
        yield from _textos(y)


@publica
def revisar_pagina(html, web=None, ajena=True):
    """Un supuesto que manda otra persona, antes de pasarlo a la web, donde ahora está `web` (None si es nuevo).

    cambios  [{texto, detalle: [[qué, cómo estaba, cómo queda]]}]
    graves   lo que impide publicarlo, incluido el código que el editor no pone nunca
    html     la página que hay que publicar: el armazón es el nuestro y de la otra solo se cogen los datos
    ajena    False si es de una rama propia: ahí no se mira el código ni hace falta «html»"""
    with tempfile.TemporaryDirectory() as carpeta:
        def leer(t):
            archivo = Path(carpeta) / "pagina.html"
            archivo.write_text(t, encoding="utf-8")
            return dh.leer_html(archivo)

        suyos = leer(html)[0]
        nuestros, modo, base = leer(web) if web else (None, "json", _plantilla())
        if web and modo == "json" and _plantilla() and dh.version_motor(base) < dh.version_motor(_plantilla()):
            base = _plantilla()
        detalle = {}
        lineas = herr.comparar_versiones(nuestros, suyos, detalle) if web else [
            "Supuesto nuevo: «%s», con %d preguntas" % (suyos["config"].get("titulo", ""), len(suyos["preguntas"]))]
        graves = herr.errores_graves(suyos)
        raro = ajena and next((m.group(0) for t in _textos(suyos) for m in [_CODIGO.search(t)] if m), None)
        if raro:
            graves.append("lleva código que el editor no pone: %s" % raro.strip()[:80])
        return {"cambios": [{"texto": t.strip(), "detalle": detalle.get(k, [])} for k, t in enumerate(lineas)],
                "graves": graves,
                "html": dh.escribir_html(Path(carpeta) / "pagina.html", base, suyos, modo, copia=False)}


@operacion
def poner_datos(datos, nuevos, mensaje):
    datos.clear()
    datos.update(_entrada(nuevos))
    return {"mensaje": mensaje}


# ── simulacros ──────────────────────────────────────────────────────
def _fuentes(rutas):
    return [(_titulo(f, d), d) for f, d in _todos() if _rel(f) in rutas]


@publica
def simulacro_fuentes():
    res = []
    for f, d in _todos():
        teoria, casos = simulacro.piezas([(f.stem, d)])
        res.append({"ruta": _rel(f), "archivo": f.stem, "titulo": _titulo(f, d), "teoria": len(teoria), "casos": len(casos)})
    return res


@publica
def simulacro_contar(rutas):
    """Lo que hay para sortear, sin contar dos veces lo que se repite entre supuestos."""
    teoria, casos = simulacro.piezas(_fuentes(rutas))
    return {"teoria": len(teoria), "casos": len(casos), "preguntas": sum(len(c[2]) for c in casos)}


@publica
def simulacro_generar(rutas, teoria, casos, titulo="", semilla=None):
    datos, avisos = simulacro.generar(_fuentes(rutas), teoria, casos, semilla or None, titulo)
    if not datos["preguntas"]:
        raise estructura.NoSePuede("No ha salido ninguna pregunta: pide alguna de teoría o algún caso.")
    return {"datos": {k: datos[k] for k in ("config", "bloques", "enunciados", "preguntas")}, "avisos": avisos,
            "preguntas": len(datos["preguntas"]), "minutos": datos["config"]["minutos"]}


# ── impugnaciones ───────────────────────────────────────────────────
def _resuelta(f):
    """¿Está marcada la casilla «Resuelta» de la hoja? (TRUE, «sí», «x»…)"""
    v = pub.columna(f, "resuelta").strip().lower()
    return bool(v) and v not in ("false", "falso", "no", "0")


def _respuestas():
    """Lo contestado desde el editor: {clave: {respuesta, fecha}}"""
    f = RAIZ / respuestas_datos.ARCHIVO
    return respuestas_datos.leer_texto(f.read_text(encoding="utf-8")) if f.is_file() else {}


def _contestada(f, respuestas):
    """{web, respuesta, resuelta, aqui} de una fila: manda lo contestado en el editor («aqui») sobre la hoja."""
    clave = respuestas_datos.clave(f)
    mia = respuestas.get(clave)
    return {"web": clave, "aqui": mia is not None, "resuelta": mia is not None or _resuelta(f),
            "respuesta": mia.get("respuesta", "") if mia else pub.columna({k: v for k, v in f.items() if k == "respuesta"}, "respuesta")}


@publica
def impugnacion_responder(web, respuesta, fecha):
    """Contesta una impugnación (o quita lo contestado, con respuesta=None). Sale en la web al publicar."""
    antes, l = foto(), _respuestas()
    if respuesta is None:
        l.pop(web, None)
    else:
        respuesta = respuesta.strip()
        if len(respuesta) > respuestas_datos.MAX_RESPUESTA:
            raise estructura.NoSePuede("La respuesta es demasiado larga (máximo %d letras)." % respuestas_datos.MAX_RESPUESTA)
        l[web] = {"respuesta": respuesta, "fecha": fecha}
    ruta = RAIZ / respuestas_datos.ARCHIVO
    if l or ruta.is_file():
        ruta.write_text(respuestas_datos.componer(l), encoding="utf-8")
    return _con_cambios(antes, {})


@publica
def impugnaciones(csv):
    """La hoja de Google, con el supuesto y la pregunta exacta de cada una."""
    filas, supuestos, res, contestadas = pub.leer_impugnaciones(csv), _todos(), [], _respuestas()
    for f in filas:
        ruta, n, parecido = imp.localizar(f, supuestos)
        res.append({"clave": imp.clave(f), "fecha": pub.columna(f, "marca", "fecha"), "supuesto": pub.columna(f, "supuesto"),
                    "ruta": _rel(ruta) if ruta else None, "n": n, "parecido": round(parecido * 100),
                    "pregunta": imp.texto_pregunta(f), "texto": pub.columna(f, "texto", "impugn", "motivo"),
                    "marcada": pub.columna(f, "marcada"), "correcta": pub.columna(f, "correcta"),
                    **_contestada(f, contestadas)})
    return res


@publica
def impugnaciones_de(csv, datos, ruta):
    """Las que son del supuesto abierto, con el número que tiene ahora cada pregunta: [{clave, n, texto, fecha}]."""
    archivo = _en_proyecto(ruta)
    nombres = {imp._plano(datos["config"].get("titulo")), archivo.stem.lower(), archivo.name.lower()}
    antes = _titulos_de_antes()
    res, contestadas = [], _respuestas()
    for f in pub.leer_impugnaciones(csv):
        suyo = pub.columna(f, "supuesto")
        if imp._plano(suyo) not in nombres and antes.get(titulos_datos.plano(suyo)) != archivo.stem:
            continue
        _r, n, _p = imp.localizar(f, [(archivo, datos)])
        if n is not None:
            res.append({"clave": imp.clave(f), "ruta": ruta, "n": n, "fecha": pub.columna(f, "marca", "fecha"),
                        "texto": pub.columna(f, "texto", "impugn", "motivo"), "marcada": pub.columna(f, "marcada"),
                        **_contestada(f, contestadas)})
    return res


# ── el tema de cada pregunta ────────────────────────────────────────
@publica
def temas_todos(abierto=None):
    """Las preguntas de todos los supuestos con su tema: {activo, simulacro, temas, preguntas: [{ruta, titulo, nivel, n, texto, ley, tema}]}.
    Las que no lo tienen llevan además «propuesto»: {tema, por} o None (tema_propuesto).
    abierto: {ruta, datos} del que se está editando, que manda sobre lo guardado."""
    res = temas_datos.leer_texto((RAIZ / temas_datos.ARCHIVO).read_text(encoding="utf-8"))
    res["preguntas"] = []
    niveles = {it["archivo"]: {"iniciales": "inicial", "avanzados": "avanzado"}.get(it.get("grupo"), "") for it in menu_datos.aplanar(_menu()[2])}
    for f, d in _todos():
        if abierto and abierto["ruta"] == _rel(f):
            d = abierto["datos"]
        res["preguntas"] += [{"ruta": _rel(f), "titulo": _titulo(f, d), "nivel": niveles.get(f.stem, ""), "n": n, "texto": p.get("q") or "",
                              "ley": " · ".join(x for x in (p.get("tag"), p.get("law")) if x)[:300], "tema": p.get("tema") or ""}
                             for n, p in enumerate(d["preguntas"])]
    if not all(x["tema"] for x in res["preguntas"]):
        con = _con_tema(abierto)
        for x, (ruta, n, arts, _tema) in zip(res["preguntas"], con):
            if not x["tema"]:
                x["propuesto"] = _proponer(con, ruta, n, arts)
    return res


# Se propone con las preguntas que ya tienen tema. Medido con las 446 de diciembre de 2026, quitando cada una y las que son
# iguales: sin contar su supuesto propone 270 y acierta 253 (94 %); contando las demás de su supuesto, 332 y 328 (99 %).
SEGURO, CASI_TODAS, MIN_SUPUESTO = 0.75, 0.8, 4


def _con_tema(abierto=None):
    """[(ruta, nº, artículos que cita, tema)] de todas las preguntas, en el orden de temas_todos."""
    normas, res = _normas(), []
    for f, d in _todos():
        if abierto and abierto["ruta"] == _rel(f):
            d = abierto["datos"]
        res += _suyas(_rel(f), d, normas)
    return res


def _suyas(ruta, datos, normas):
    return [(ruta, n, {(c["norma"], c["n"]): c["cita"] for c in _citados(" ; ".join(p.get(k) or "" for k in ("law", "tag", "q")), normas)},
             p.get("tema") or "") for n, p in enumerate(datos["preguntas"])]


def _proponer(con, ruta, n, arts):
    """{tema, por: el motivo} para una pregunta sin tema, o None si no está claro. Cada artículo que cita reparte un voto
    entre los temas de las preguntas de otros supuestos que también lo citan; si casi todas las demás del suyo son de un
    mismo tema, otro voto para ese."""
    votos, por, suyas = {}, {}, [t for r, k, _a, t in con if r == ruta and k != n and t]
    for a, cita in arts.items():
        temas = [t for r, _k, l, t in con if r != ruta and t and a in l]
        for t in set(temas):
            votos[t] = votos.get(t, 0) + temas.count(t) / (len(temas) + 0.5)
            por.setdefault(t, []).append((temas.count(t), cita))
    if len(suyas) >= MIN_SUPUESTO:
        t = max(sorted(set(suyas)), key=suyas.count)
        if suyas.count(t) >= CASI_TODAS * len(suyas):
            votos[t] = votos.get(t, 0) + 1
            por.setdefault(t, []).append((0, ""))
    if not votos:
        return None
    tema = max(sorted(votos), key=votos.get)
    if votos[tema] < 0.5 or votos[tema] < SEGURO * sum(votos.values()):
        return None
    cuantas, cita = max(por[tema])
    return {"tema": tema, "por": "casi todas las de este supuesto son de ese tema" if not cuantas else
            "%s también %s el %s" % ("otra pregunta de ese tema" if cuantas == 1 else "otras %d preguntas de ese tema" % cuantas,
                                     "cita" if cuantas == 1 else "citan", cita)}


@publica
def tema_propuesto(datos, i, ruta=None):
    """El tema que parece tener una pregunta del supuesto abierto: {tema, por} o None si no está claro."""
    suyas = _suyas(ruta, datos, _normas())
    return _proponer(suyas + [x for x in _con_tema() if x[0] != ruta], ruta, i, suyas[i][2])


@publica
def temas_poner(cuales, tema):
    """Pone el tema («» lo quita) a preguntas de supuestos guardados: {ruta: [número de pregunta]}."""
    antes = foto()
    for ruta, indices in cuales.items():
        archivo = _en_proyecto(ruta)
        datos, modo, html = dh.leer_html(archivo)
        for n in indices:
            estructura.poner_tema(estructura._uno(datos["preguntas"], n, "ninguna pregunta"), tema)
        dh.escribir_html(archivo, html, datos, modo, copia=False)
    return _con_cambios(antes, {})


@publica
def temas_activar(activo):
    """Enseña en la web, o esconde, lo que va por temas."""
    antes, ruta = foto(), RAIZ / temas_datos.ARCHIVO
    ruta.write_text(temas_datos.activar(ruta.read_text(encoding="utf-8"), activo), encoding="utf-8")
    return _con_cambios(antes, {})


@publica
def temas_simulacro(parte):
    """De qué temas es el «Simulacro a medida»: «especifica», «general» o «todas»."""
    antes, ruta = foto(), RAIZ / temas_datos.ARCHIVO
    ruta.write_text(temas_datos.simulacro(ruta.read_text(encoding="utf-8"), parte), encoding="utf-8")
    return _con_cambios(antes, {})


# ── qué preguntas se fallan más ─────────────────────────────────────
def _mismo_titulo(a, b):
    """¿Es el mismo supuesto aunque después se le hayan corregido tildes o una errata en el título?
    Palabra por palabra: «Tema 2» no es «Tema 2 inicial», ni «Supuesto 1» es «Supuesto 2»."""
    a, b = (re.findall(r"\w+", "".join(c for c in unicodedata.normalize("NFD", imp._plano(t)) if not unicodedata.combining(c)))
            for t in (a, b))
    return bool(a) and len(a) == len(b) and all(
        x == y or (min(len(x), len(y)) >= 5 and difflib.SequenceMatcher(None, x, y, autojunk=False).ratio() >= 0.9)
        for x, y in zip(a, b))


@lru_cache(maxsize=3)
def _hoja(texto):
    """Las filas de la hoja del detalle: [{cabecera: valor}]. Google deja al final columnas repetidas y vacías de
    cuando se cambió el formulario («Pregunta 8» trece veces): vale la que tiene algo escrito."""
    filas = [f for f in csv_.reader(io.StringIO(texto)) if any(c.strip() for c in f)]
    res = []
    for f in filas[1:]:
        fila = {}
        for c, v in zip(filas[0], f):
            c, v = c.strip().lower(), v.strip()
            if v or c not in fila:
                fila[c] = v
        res.append(fila)
    return res


def _titulos_de_antes():
    f = RAIZ / titulos_datos.ARCHIVO
    return titulos_datos.leer_texto(f.read_text(encoding="utf-8")) if f.is_file() else {}


def _examenes_de(csv, titulo, archivo=""):
    """Las filas de la hoja que son de ese supuesto: por el archivo que lleva el envío o, en las de antes,
    por el título (el de ahora o los que ha tenido)."""
    antes, vistos, res = _titulos_de_antes(), {}, []
    for f in _hoja(csv):
        t = pub.columna(f, "nombre supuesto", "supuesto")
        if t not in vistos:
            solo, suyo = titulos_datos.separar(t)
            suyo = suyo or antes.get(titulos_datos.plano(solo), "")
            vistos[t] = suyo == archivo if suyo and archivo else _mismo_titulo(solo, titulo)
        if vistos[t]:
            res.append(f)
    return res


def _repartir(filas, preguntas):
    """Lo que se contestó en cada examen, puesto en la pregunta que es ahora: [(n, bien, opción, texto, examen)].

    La hoja solo dice «Pregunta 5: Incorrecta: lo que marcó». Se reconoce por el texto de la respuesta: así, si
    después se ha cambiado el orden o la que se da por buena, los exámenes de antes siguen contando donde toca."""
    opciones = [[imp._plano(a) for a in q["a"]] for q in preguntas]
    donde = {}
    for n, l in enumerate(opciones):
        for k, t in enumerate(l):
            donde.setdefault(t, set()).add((n, k))
    vistos = {}

    def buscar(n, t):
        if (n, t) not in vistos:
            plano, res = imp._plano(t), None
            sitios = donde.get(plano, ())
            aqui = [x for x in sitios if x[0] == n]
            if aqui or len(sitios) == 1:
                res = aqui[0] if aqui else next(iter(sitios))
            elif plano and n < len(opciones):
                r, k = max(((difflib.SequenceMatcher(None, plano, o, autojunk=False).ratio(), k)
                            for k, o in enumerate(opciones[n])), default=(0, None))
                res = (n, k) if r >= 0.85 else None
            vistos[(n, t)] = res
        return vistos[(n, t)]

    casillas, votos = [], {}
    for examen, f in enumerate(filas):
        for nombre, v in f.items():
            m, v = re.fullmatch(r"(?:pregunta )?(\d+)", nombre), (v or "").strip()
            if not m or not v:
                continue
            n, (que, _, texto) = int(m.group(1)) - 1, v.partition(":")
            bien = {"correcta": True, "incorrecta": False}.get(que.strip().lower())
            sitio = buscar(n, texto.strip()) if bien is not None and texto.strip() else None
            if sitio:
                votos.setdefault(n, []).append(sitio[0])
            casillas.append((n, bien, texto.strip(), sitio, examen))
    ahora = {n: max(set(l), key=l.count) for n, l in votos.items()}
    for n, bien, texto, sitio, examen in casillas:
        k = sitio[1] if sitio else None
        n = sitio[0] if sitio else ahora.get(n, n)
        if n < len(preguntas):
            if k is not None and not preguntas[n].get("multiple"):
                bien = k in preguntas[n]["correctas"]
            yield n, bien, k, texto, examen


MIN_DUDOSA = 8          # con menos fallos no se sospecha de nadie


def _recuento(filas, datos):
    """[{n, aciertos, fallos, blancos, marcada, veces, opcion, dudosa}]: «dudosa» si casi todos fallan y marcan lo mismo."""
    preguntas = datos["preguntas"]
    res = [{"n": n, "aciertos": 0, "fallos": 0, "blancos": 0, "marcada": "", "veces": 0, "opcion": None, "dudosa": False}
           for n in range(len(preguntas))]
    marcadas = [{} for _ in preguntas]
    for n, bien, k, texto, _examen in _repartir(filas, preguntas):
        res[n]["blancos" if bien is None else "aciertos" if bien else "fallos"] += 1
        if bien is False:
            clave = texto if k is None else k
            marcadas[n][clave] = marcadas[n].get(clave, 0) + 1
    for x, m in zip(res, marcadas):
        if not m:
            continue
        clave = max(m, key=m.get)
        x["veces"], x["opcion"] = m[clave], clave if isinstance(clave, int) else None
        x["marcada"] = preguntas[x["n"]]["a"][clave] if isinstance(clave, int) else clave
        x["dudosa"] = bool(x["opcion"] is not None and x["fallos"] >= MIN_DUDOSA and x["fallos"] >= 0.7 * (x["fallos"] + x["aciertos"])
                           and x["veces"] >= 0.6 * x["fallos"] and x["veces"] > 1.5 * x["aciertos"])
        if x["dudosa"]:
            x["clave"] = "dudosa:" + hashlib.sha1((imp._plano(preguntas[x["n"]]["q"]) + "|" + imp._plano(x["marcada"])).encode()).hexdigest()[:16]
    return res


@publica
def falladas(csv, datos, ruta=""):
    """Cómo ha ido cada pregunta en los exámenes hechos (la hoja del envío automático del detalle).
    {"examenes": cuántos, "filas": lo de _recuento}"""
    filas = _examenes_de(csv, datos["config"].get("titulo"), Path(ruta or "").stem)
    return {"examenes": len(filas), "filas": _recuento(filas, datos)}


# ── las leyes que se citan ──────────────────────────────────────────
_SUFIJO = r"(?:\s*(?:bis|ter|qu[aá]ter|quinquies|sexies|septies|octies))?"
_ARTICULO = re.compile(r"(?:^|(?P<otro>,|\b[ye]\b|\bo\b|\ba[l]?\b)\s*)(?P<n>\d+)(?P<suf>\b" + _SUFIJO + r")(?P<apartado>(?:\.\d+(?!\d*/)|\.?[a-zñ]\)|\.[a-zñ]\b(?!\w))*)", re.I)
_MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
_AL_DIA = re.compile(r"\ba (\d{1,2})(?:\.?º)? de (" + "|".join(_MESES) + r")(?: (?:de|del) (\d{4}))?", re.I)


def _citados(texto, normas):
    """Los artículos que cita un texto: [{norma, sigla, n: «305 bis», apartado: «2», cita}], sin repetir."""
    reglas, nombre = normas_enlaces.apodos(normas)
    if not reglas:
        return []
    siglas = "|".join(re.escape(s) for s in sorted(reglas, key=len, reverse=True))
    patron = re.compile(r"\b[Aa]rt(ículos?|s?\.?)?\.?\s*(\d(?:(?!\bart)[^;:]){0,45}?)\b(" + siglas + r")(?![\wÀ-ÿ])")
    res, vistos = [], set()
    for m in patron.finditer(normas_enlaces.sin_marcas(texto)):
        varios = (m[1] or "").rstrip(".").endswith("s")
        for k, x in enumerate(_ARTICULO.finditer(m[2])):
            if k and not (varios and x["otro"]):              # «art. 41.1 y 2»: el 2 es un apartado
                break
            n = re.sub(r"\s+", " ", x["n"] + (" " + x["suf"].strip().lower() if x["suf"].strip() else ""))
            clave = (reglas[m[3]], n)
            if clave not in vistos:
                vistos.add(clave)
                ap = (re.match(r"\.(\d+)", x["apartado"]) or ["", ""])[1]
                sigla = nombre.get(m[3], m[3])                    # en las enlazadas desde «Avisos», m[3] es el código
                res.append({"norma": clave[0], "sigla": sigla, "n": n, "apartado": ap, "cita": "art. %s %s" % (n, sigla)})
    return res


def _al_dia(ambito, hoy=None):
    """«Legislación a 5 de septiembre de 2026» → «20260905». Sin año, el último en que esa fecha ya había pasado."""
    m, hoy = _AL_DIA.search(ambito or ""), hoy or date.today()
    if not m:
        return ""
    dia = "%02d%02d" % (_MESES.index(m[2].lower()) + 1, int(m[1]))
    return (m[3] or str(hoy.year - (dia > hoy.strftime("%m%d")))) + dia


@publica
def citas_de(texto, ambito=""):
    """Los artículos que cita una motivación y a qué fecha dice estar el supuesto."""
    return {"citas": _citados(texto, _normas()), "fecha": _al_dia(ambito)}


def _citas_de(p, normas):
    return _citados(" ; ".join([p.get("law") or "", p.get("tip") or "", p.get("q") or ""] + p["a"]), normas)


def _clave_web(f, p):
    """Cómo se llama una pregunta en la web: S.sup.clave (js/app-supuesto.js)."""
    return f.stem + ":" + respuestas_datos.huella(re.sub(r"\s+", " ", re.sub(r"<[^>]*>", " ", p.get("q") or "")).strip())


def _claves_revisada(f, p):
    """Con qué clave se anota que sigue bien aunque haya cambiado la ley: la de sus letras y sus números, para que corregir una
    coma, una tilde o una mayúscula no la vuelva a dejar pendiente. Detrás, la de antes, que se sigue respetando."""
    return [f.stem + ":" + respuestas_datos.huella(respuestas_datos.letras(p.get("q"))), _clave_web(f, p)]


def _clave_vieja(f, p):
    """La de lo que se dio por mirado cuando se guardaba en el servidor del editor y no en la web: se sigue respetando."""
    return hashlib.sha1((_rel(f) + p["q"]).encode("utf-8")).hexdigest()[:12]


def _corto(q):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", q)).strip()[:400]


def _a_mano():
    f = RAIZ / "datos" / "normas-datos.js"
    return nd.leer_a_mano(f.read_text(encoding="utf-8") if f.is_file() else "")


@publica
def citas_de_todos():
    """Todas las preguntas guardadas que citan algún artículo:
    {normas: [{boe, nombre}], preguntas: [{ruta, titulo, fecha, n, clave, huellas, texto, citas}],
     revisadas: {ley: {bloque: {huella: fecha}}}, desde: {«ley/bloque/publicado»: cuándo ha cambiado}}"""
    normas, res = _normas(), []
    for f, d in _todos():
        fecha = _al_dia(d["config"].get("ambito"))
        for n, p in enumerate(d["preguntas"]):
            citas = _citas_de(p, normas)
            if citas:
                res.append({"ruta": _rel(f), "titulo": _titulo(f, d), "fecha": fecha, "n": n, "texto": _corto(p["q"]), "citas": citas,
                            "clave": _clave_vieja(f, p), "huellas": _claves_revisada(f, p)})
    desde = {"%s/%s/%s" % (norma, x["bloque"], x["fecha"]): x["desde"] for (norma, _n), l in nd.por_articulo(nd.leer_robot(RAIZ)).items() for x in l}
    return {"revisadas": {k: v["revisadas"] for k, v in _a_mano().items() if v.get("revisadas")}, "desde": desde, "normas": [{"boe": n["boe"], "nombre": n["siglas"][0], "nota": n.get("nota", "")} for n in normas if n.get("boe")], "preguntas": res}


@publica
def normas_citadas():
    """Las que citan las preguntas por su número y no están en «Normas», las más citadas primero:
    [{cita: «RD 625/2014», siglas: las formas de citarla, boe: su código o "" si no se sabe, preguntas: cuántas la citan}]"""
    normas, codigos, de = _normas(), _citadas(), {}
    puestas, siglas = {n["boe"] for n in normas}, {s for n in normas for s in n["siglas"]}
    for f, d in _todos():
        for n, p in enumerate(d["preguntas"]):
            for _escrita, c in normas_enlaces.numeradas(" ; ".join(p.get(k) or "" for k in ("law", "tip", "q"))):
                boe = codigos.get(c) or ""
                if boe not in puestas and boe not in normas_enlaces.DEROGADAS and c not in siglas:
                    x = de.setdefault(boe or c, {"cita": c, "siglas": [], "boe": boe, "preguntas": set()})      # «RDL 8/2015» y «RDLeg 8/2015» son la misma
                    x["siglas"] += [s for s in normas_enlaces.siglas_de(c) if s not in x["siglas"]]
                    x["preguntas"].add((f.name, n))
    return sorted((dict(x, preguntas=len(x["preguntas"])) for x in de.values()), key=lambda x: (not x["boe"], -x["preguntas"], x["cita"]))


# ── lo que queda por mirar, en todos los supuestos ──────────────────
_ETIQUETA = re.compile(r"(?<!\S)#([\w-]{2,30})")          # las etiquetas propias van en la nota: «Mirar el plazo #difícil»


def _fecha_del_examen(cfg):
    """La que dice el título o el ámbito de un examen («26 de octubre de 2025»), AAAA-MM-DD, o "" si no la dice."""
    for k in ("titulo", "ambito"):
        l = [f for f, con_dia, _dicha, _i in _fechas_en(cfg.get(k) or "")[0] if con_dia]
        if l:
            return l[0].isoformat()
    return ""


def _con_fecha(ambito, fecha):
    """El ámbito con «Legislación a 26 de octubre de 2025» (fecha: AAAA-MM-DD) al final. Si ya la dice, se cambia por esa.
    La misma fecha escrita con números, que es la del examen, sobra: ya la dice el título."""
    dia = date.fromisoformat(fecha)
    larga, ambito = "%d de %s de %d" % (dia.day, _MESES[dia.month - 1], dia.year), (ambito or "").strip()
    if _AL_DIA.search(ambito):
        return _AL_DIA.sub("a " + larga, ambito, count=1)
    partes = [x for x in re.split(r"\s*·\s*", ambito) if x and x != dia.strftime("%d/%m/%Y")]
    return " · ".join(partes + ["Legislación a " + larga])


@operacion
def poner_fecha(datos, fecha):
    """A qué fecha está la legislación del supuesto abierto."""
    datos["config"]["ambito"] = _con_fecha(datos["config"].get("ambito"), fecha)
    return {}


def _por_la_ley(f, d, normas, cambios, a_mano, abierta):
    """«leyes» y «sinFecha» de pendientes()."""
    fecha, res = _al_dia(d["config"].get("ambito")), []
    if not fecha:
        return {"leyes": [], "sinFecha": [{"n": None, "propuesta": _fecha_del_examen(d["config"])}] if any(_citas_de(p, normas) for p in d["preguntas"]) else []}
    for n, p in enumerate(d["preguntas"]):
        l = nd.cambiados(_citas_de(p, normas), fecha, cambios)
        if l:
            claves, antes = _claves_revisada(f, p), _clave_vieja(f, p)
            l = [x for x in l if not any(nd.revisada(a_mano, x["norma"], x["bloque"], x["fecha"], c) for c in claves)
                 and abierta("ley:%s:%s:%s:%s" % (x["norma"], x["bloque"], x["fecha"], antes))]
        if l:
            res.append({"n": n, "clave": claves[0], "texto": _corto(p["q"]), "cambios": l})
    return {"leyes": res, "sinFecha": []}


@publica
def pendientes(impugnadas="", estados=None, examenes="", notas=None):
    """Lo que hay que mirar en cada supuesto guardado: errores, impugnaciones, preguntas dudosas y notas.

    impugnadas, examenes   las hojas de Google, o "" si no se han podido bajar
    estados                lo que ya se ha decidido: {clave: {estado}}
    notas                  {supuesto: {id: {q, n, nota…}}}
    → {ruta: {titulo, preguntas, avisos, errores | impugnaciones | dudosas | notas | etiquetas: [{n, texto…}],
            leyes: [{n, clave, cambios: [{norma, sigla, n, bloque, fecha: publicado, desde}]}] preguntas con algún artículo
                   cambiado después de la fecha del supuesto y sin revisar; sinFecha: [{n: None, propuesta: la del examen o ""}] si cita
                   leyes y no dice a qué fecha está,
            sinLeer: [{pct, cuantas}] si se aprueba marcando siempre la respuesta más larga}}"""
    abierta = lambda clave: ((estados or {}).get(clave) or {}).get("estado", "pendiente") == "pendiente"   # noqa: E731
    normas, res = _normas(), {}
    cambios, a_mano = nd.por_articulo(nd.leer_robot(RAIZ)), _a_mano()
    for f, d in _todos():
        hallazgos = revision.revisar(d, normas=normas, carpeta=RAIZ / "supuestos", citadas=_citadas())
        dudosas = _recuento(_examenes_de(examenes, d["config"].get("titulo"), f.stem), d) if examenes else []
        l = (notas or {}).get(f.stem) or {}
        donde = notas_situar(d, l) if l else {}
        larga = sin_leer(d)
        res[_rel(f)] = {
            "titulo": _titulo(f, d), "preguntas": len(d["preguntas"]), "avisos": len(revision.avisos(hallazgos)),
            "errores": [{"n": h.pregunta, "texto": h.texto} for h in hallazgos if h.nivel == "error"],
            "dudosas": [{"n": x["n"], "clave": x["clave"], "texto": x["marcada"], "veces": x["veces"], "fallos": x["fallos"], "aciertos": x["aciertos"]}
                        for x in dudosas if x["dudosa"] and abierta(x["clave"])],
            "notas": [{"n": donde[k], "texto": _ETIQUETA.sub("", x.get("nota", "")).strip(), "quien": x.get("quien", "")}
                      for k, x in l.items() if _ETIQUETA.sub("", x.get("nota", "")).strip()],
            "etiquetas": [{"n": donde[k], "texto": t.lower()} for k, x in l.items() for t in _ETIQUETA.findall(x.get("nota", ""))],
            "sinLeer": [{"n": None, "pct": larga["pct"], "cuantas": len(larga["preguntas"])}] if larga["apto"] else [],
            "impugnaciones": [], **_por_la_ley(f, d, normas, cambios, a_mano, abierta)}
    for x in impugnaciones(impugnadas) if impugnadas else []:
        if x["ruta"] in res and abierta(x["clave"]) and not x["resuelta"]:
            res[x["ruta"]]["impugnaciones"].append({"n": x["n"], "clave": x["clave"], "texto": x["texto"], "fecha": x["fecha"]})
    return res


# ── notas de revisión ───────────────────────────────────────────────
@publica
def notas_situar(datos, notas):
    """A qué pregunta corresponde cada nota ({id: {q, n, …}}), aunque el texto haya cambiado algo: {id: n o None}."""
    textos = [imp._plano(p.get("q")) for p in datos["preguntas"]]
    res = {}
    for ident, x in notas.items():
        q, n = imp._plano(x.get("q")), x.get("n") or 0
        iguales = [i for i, t in enumerate(textos) if t[:len(q)] == q and (q or not t)]
        if iguales:
            res[ident] = min(iguales, key=lambda i: abs(i - n))
            continue
        parecido = [(difflib.SequenceMatcher(None, q, t[:max(len(q), 1)], autojunk=False).ratio(), -abs(i - n), i)
                    for i, t in enumerate(textos) if t]
        mejor = max(parecido, default=(0, 0, None))
        res[ident] = mejor[2] if mejor[0] >= 0.6 else None
    return res


# ── poner todo al día ───────────────────────────────────────────────
@publica
def atrasados():
    return ["supuestos/" + n for n in sl.paginas_atrasadas(RAIZ)]


@publica
def poner_al_dia():
    """Rehace con la plantilla actual las páginas de versiones anteriores. No toca ni una pregunta."""
    antes = foto()
    hechos, saltados = sl.poner_al_dia(RAIZ)
    return _con_cambios(antes, {"hechos": [n for n, _v, _m in hechos],
                                "saltados": [{"archivo": n, "motivo": m} for n, m in saltados]})


# ── el supuesto completo, en un solo archivo ────────────────────────
@publica
def autonomo(datos=None, ausentes=(), ruta=None, fecha=""):
    """El supuesto en un solo archivo, que se abre sin la web y se puede volver a traer (ida_y_vuelta.py).
    Sin datos, la plantilla con sus textos de muestra. Si le falta algo de la web (motor, estilos, fuentes) devuelve
    {"traer": [rutas]}: la página lo baja y vuelve a pedirlo; lo que no exista viene en `ausentes`."""
    base, modo = _abierto["html"], _abierto["modo"]
    if datos is None:
        datos, modo, base = dh.leer_html(RAIZ / "Py" / dh.PLANTILLA_BASE)
    _entrada(datos)
    estructura.ajustar(datos)
    d, faltan = imagenes.para_vista(datos, RAIZ / "supuestos", incrustar=True)
    with tempfile.TemporaryDirectory() as carpeta:
        html = dh.escribir_html(Path(carpeta) / "autonomo.html", base, d, modo, copia=False)
    traer = [r for r in exportar_autonomo.por_traer(html, RAIZ / "supuestos", RAIZ) if r not in ausentes]
    if traer:
        return {"traer": traer}
    html, sin = exportar_autonomo.exportar_html(html, RAIZ / "supuestos")
    return {"html": ida_y_vuelta.preparar(html, datos, ruta, fecha), "faltan": sin + faltan}


@publica
def leer_completo(html, abierto=None):
    """Un supuesto completo traído del ordenador, y en qué se diferencia del que hay en el editor.
    abierto: {"ruta", "datos"} del que está abierto, que puede llevar cambios sin guardar."""
    res = ida_y_vuelta.leer(html, RAIZ / "nuevas")
    ruta = RAIZ / "supuestos" / (res["archivo"] + ".html")
    res.update(ruta=None, cambios=[], cambiadoAqui=False, titulo=res["datos"]["config"].get("titulo") or "Supuesto sin título")
    if res["archivo"] and ruta.is_file():
        rel = _rel(ruta)
        aqui = _entrada(abierto["datos"]) if abierto and abierto.get("ruta") == rel else _leer(ruta)
        res.update(ruta=rel, cambios=herr.comparar_versiones(aqui, res["datos"]),
                   cambiadoAqui=bool(res["huella"]) and ida_y_vuelta.huella_datos(aqui) != res["huella"])
    return res


# ── ayuda ───────────────────────────────────────────────────────────
@publica
def ayuda(texto, pestana=0):
    """INSTRUCCIONES.txt por apartados, y cuál toca con la pestaña abierta (0 a 6; None = la del editor web)."""
    secciones = [{"titulo": t, "cuerpo": c} for t, c in pub.secciones_ayuda(texto)]
    if pestana is None:
        return {"secciones": secciones, "i": next((k for k, s in enumerate(secciones) if "EN LA WEB" in s["titulo"]), 0)}
    titulo, cuerpo = pub.ayuda_para(texto, pestana)
    i = next((k for k, s in enumerate(secciones) if s["titulo"] == titulo), None)
    if i is None:
        secciones.insert(0, {"titulo": titulo, "cuerpo": cuerpo})
    return {"secciones": secciones, "i": i or 0}
