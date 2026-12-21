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
import json
import re
import tempfile
from pathlib import Path

import datos_html as dh
import estructura
import exportar_autonomo
import herramientas_datos as herr
import imagenes
import importar_word
import impugnaciones_datos as imp
import publicar as pub
import simulacro
import sincronizar_local as sl
from puente_web import RAIZ, _abierto, _con_cambios, _en_proyecto, _entrada, _plantilla, foto, huella, publica

WORD = RAIZ / "nuevas" / "importar.docx"      # aquí deja la página el Word elegido
_leidos = {}                                  # ruta → (huella, datos): no releer lo que no ha cambiado


def _leer(ruta):
    h = huella(ruta.read_bytes())
    if _leidos.get(ruta, ("",))[0] != h:
        _leidos[ruta] = (h, dh.leer_html(ruta)[0])
    return _leidos[ruta][1]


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
def buscar(datos, texto, sensible=False):
    return [{"ruta": list(ruta), "donde": donde, "frag": frag}
            for _n, ruta, donde, frag in herr.buscar(datos, texto, sensible)]


@operacion
def reemplazar(datos, texto, nuevo, sensible=False, solo=None):
    n = herr.reemplazar(datos, texto, nuevo, sensible, solo=None if solo is None else {tuple(r) for r in solo})
    if not n:
        raise estructura.NoSePuede("No hay nada que reemplazar.")
    return {"cuantas": n, "mensaje": "%d %s. Se puede deshacer." % (
        n, "sustitución hecha" if n == 1 else "sustituciones hechas")}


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


# ── mirar el supuesto ───────────────────────────────────────────────
@publica
def estadisticas(datos):
    return herr.estadisticas(datos)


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
    with tempfile.TemporaryDirectory() as carpeta:
        archivo = Path(carpeta) / "version.html"
        archivo.write_text(html, encoding="utf-8")
        suyos = dh.leer_html(archivo)[0]
    return {"datos": suyos, "cambios": herr.comparar_versiones(_entrada(datos), suyos)}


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
@publica
def impugnaciones(csv):
    """La hoja de Google, con el supuesto y la pregunta exacta de cada una."""
    filas, supuestos, res = pub.leer_impugnaciones(csv), _todos(), []
    for f in filas:
        ruta, n, parecido = imp.localizar(f, supuestos)
        res.append({"clave": imp.clave(f), "fecha": pub.columna(f, "marca", "fecha"), "supuesto": pub.columna(f, "supuesto"),
                    "ruta": _rel(ruta) if ruta else None, "n": n, "parecido": round(parecido * 100),
                    "pregunta": imp.texto_pregunta(f), "texto": pub.columna(f, "texto", "impugn", "motivo"),
                    "marcada": pub.columna(f, "marcada"), "correcta": pub.columna(f, "correcta"),
                    "respuesta": pub.columna(f, "respuesta")})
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


# ── HTML autónomo ───────────────────────────────────────────────────
@publica
def autonomo(datos, ausentes=()):
    """El supuesto en un solo archivo. Si le falta algo de la web (motor, estilos, fuentes) devuelve
    {"traer": [rutas]}: la página lo baja y vuelve a pedirlo; lo que no exista viene en `ausentes`."""
    _entrada(datos)
    estructura.ajustar(datos)
    d, faltan = imagenes.para_vista(datos, RAIZ / "supuestos", incrustar=True)
    with tempfile.TemporaryDirectory() as carpeta:
        html = dh.escribir_html(Path(carpeta) / "autonomo.html", _abierto["html"], d, _abierto["modo"], copia=False)
    traer = [r for r in exportar_autonomo.por_traer(html, RAIZ / "supuestos", RAIZ) if r not in ausentes]
    if traer:
        return {"traer": traer}
    html, sin = exportar_autonomo.exportar_html(html, RAIZ / "supuestos")
    return {"html": html, "faltan": sin + faltan}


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
