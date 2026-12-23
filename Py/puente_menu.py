# -*- coding: utf-8 -*-
"""
PUENTE CON EL EDITOR WEB: LO QUE ES DE TODO EL PROYECTO  (sin ventana)
══════════════════════════════════════════════════════════════════════
Menú de inicio, apartados de la web, normas que se enlazan al BOE, novedades legislativas, borrar un supuesto y juntar los cambios hechos en
dos sitios. Funciona como puente_web.py: cada función «publica» se pide desde JavaScript.
"""
import shutil

import apartados_datos
import datos_html as dh
import estructura
import fusionar
import imagenes
import menu_datos as md
import normas_enlaces
import novedades_datos as nd
import respuestas_datos
from archivos import escribir_seguro
from puente_web import RAIZ, _con_cambios, _en_proyecto, _menu, foto, huella, publica

NORMAS = "datos/normas-datos.js"


# ── menú de inicio ──────────────────────────────────────────────────
#  El menú va y viene entero; no se escribe hasta «menu_guardar».
#  Lo elegido se nombra como en la ventana del escritorio: i:archivo · s:sección ·
#  g:sección/grupo · x:examenes
def _vista_menu(menu, sel=None):
    """Las filas que se dibujan y lo que falta por poner en el menú."""
    filas = []

    def items(clave, lista):
        for it in lista:
            filas.append({"sel": "i:" + it["archivo"], "nivel": 2, "titulo": it.get("titulo") or it["archivo"],
                          "letra": it.get("letra", ""), "ref": it.get("ref", ""), "desc": it.get("desc", ""),
                          "oculto": bool(it.get("oculto")), "donde": clave})

    for s in menu.get("secciones", []):
        filas.append({"sel": "s:" + s["id"], "nivel": 0, "titulo": s.get("titulo", s["id"])})
        for g in s.get("grupos", []):
            clave = "%s/%s" % (s["id"], g["id"])
            filas.append({"sel": "g:" + clave, "nivel": 1, "titulo": g.get("titulo", g["id"])})
            items(clave, g.get("items", []))
    filas.append({"sel": "x:examenes", "nivel": 0, "titulo": "Exámenes y simulacros"})
    items("examenes", menu.get("examenes", []))
    total, ocultos = md.contar(menu)
    return {"menu": menu, "filas": filas, "sel": sel, "total": total, "ocultos": ocultos,
            "faltan": md.sin_alta(menu, RAIZ / "supuestos"),
            "destinos": [{"clave": c, "texto": t} for c, t in md.destinos(menu)]}


@publica
def menu_leer():
    return _vista_menu(_menu()[2])


def _quieto(cambia):
    if not cambia:
        raise estructura.NoSePuede("Ya no se puede mover más.")


def _mover(menu, sel, paso):
    tipo, ident = sel[0], sel[2:]
    if tipo == "i":
        _quieto(md.mover(menu, ident, paso) or md.mover_vecino(menu, ident, paso))
    elif tipo in "sg":
        _quieto(md.mover_contenedor(menu, ident, paso))
    return sel


def _extremo(menu, sel, principio):
    _quieto(sel[0] == "i" and md.mover_extremo(menu, sel[2:], principio))
    return sel


def _mover_a(menu, sel, clave):
    md.mover_a(menu, sel[2:], clave)
    return sel


def _editar(menu, sel, campos, oculto):
    if len(str(campos.get("letra", "")).strip()) > 4:
        raise estructura.NoSePuede("El texto del círculo no puede pasar de 4 caracteres.")
    md.editar(menu, sel[2:], **campos)
    md.ocultar(menu, sel[2:], oculto)
    return sel


def _ocultar(menu, sel):
    _clave, lista, i = md.buscar(menu, sel[2:])
    md.ocultar(menu, sel[2:], not lista[i].get("oculto"))
    return sel


def _quitar(menu, sel):
    clave = md.buscar(menu, sel[2:])[0]
    md.quitar(menu, sel[2:])
    return "x:examenes" if clave == "examenes" else "g:" + clave


def _anadir(menu, archivos, clave):
    for archivo in archivos:
        md.anadir(menu, md.ficha(archivo, dh.leer_html(RAIZ / "supuestos" / (archivo + ".html"))[0]), clave)
    return "i:" + archivos[-1]


def _contenedor(funcion, prefijo):
    def hacer(menu, **args):
        try:
            return prefijo + funcion(menu, **args)
        except ValueError as err:
            raise estructura.NoSePuede(str(err)) from err
    return hacer


def _renombrar(menu, sel, titulo):
    md.renombrar(menu, sel[2:], titulo)
    return sel


def _borrar_vacio(menu, sel):
    try:
        md.eliminar_contenedor(menu, sel[2:])
    except ValueError as err:
        raise estructura.NoSePuede(str(err)) from err


def _ordenar(menu, sel, por):
    clave = md.buscar(menu, sel[2:])[0] if sel[0] == "i" else sel[2:]
    if not md.ordenar(menu, clave, por):
        raise estructura.NoSePuede("Ya estaba en ese orden.")
    return sel


OPERACIONES_MENU = {
    "mover": _mover, "extremo": _extremo, "mover_a": _mover_a, "editar": _editar, "ocultar": _ocultar,
    "quitar": _quitar, "anadir": _anadir, "renombrar": _renombrar, "borrar": _borrar_vacio, "ordenar": _ordenar,
    "seccion": _contenedor(lambda menu, titulo: md.crear_seccion(menu, titulo), "s:"),
    "grupo": _contenedor(lambda menu, seccion, titulo: md.crear_grupo(menu, seccion, titulo), "g:"),
}


@publica
def menu_operar(menu, operacion, **args):
    if operacion not in OPERACIONES_MENU:
        raise ValueError("No existe la operación «%s»." % operacion)
    return _vista_menu(menu, OPERACIONES_MENU[operacion](menu, **args))


@publica
def menu_ficha(menu, archivo):
    """La tarjeta de un supuesto en el menú y la que saldría de sus datos ahora mismo."""
    _clave, lista, i = md.buscar(menu, archivo)
    it = lista[i]

    def partida(f):
        preguntas, minutos, otros = md.partir_desc(f.get("desc", ""))
        return {"letra": f.get("letra", ""), "ref": f.get("ref", ""), "titulo": f.get("titulo", ""),
                "desc": f.get("desc", ""), "preguntas": preguntas, "minutos": minutos, "otros": otros}
    try:
        suya = partida(md.ficha(archivo, dh.leer_html(RAIZ / "supuestos" / (archivo + ".html"))[0]))
    except (OSError, ValueError):
        suya = None
    return {"ahora": dict(partida(it), oculto=bool(it.get("oculto"))), "supuesto": suya}


@publica
def menu_guardar(menu, dentro=None):
    """Escribe el menú. dentro: {archivo: {minutos, referencia, titulo}} que van también al supuesto."""
    antes = foto()
    for archivo, campos in (dentro or {}).items():
        ruta = _en_proyecto("supuestos/%s.html" % archivo)
        datos, modo, html = dh.leer_html(ruta)
        datos["config"].update({k: v for k, v in campos.items() if v})
        dh.escribir_html(ruta, html, datos, modo, copia=False)
    ruta, texto, _anterior = _menu()
    if md.escribir_texto(texto, menu) != texto:
        dh.escribir_menu(ruta, texto, menu)
    return _con_cambios(antes, {})


@publica
def menu_ocultar(archivo, oculto):
    """Oculta o enseña un supuesto en el menú de la web, sin abrir la ventana del menú."""
    antes = foto()
    ruta, texto, menu = _menu()
    if not md.ocultar(menu, archivo, oculto):
        raise estructura.NoSePuede("Ese supuesto no está en el menú.")
    if md.escribir_texto(texto, menu) != texto:
        dh.escribir_menu(ruta, texto, menu)
    return _con_cambios(antes, {})


@publica
def menu_restaurar(archivo, original):
    """Deja la tarjeta de un supuesto como está en `original` (el menú de GitHub), o la quita si
    allí no estaba. Se usa al descartar sus cambios: sin esto quedaría un enlace a nada."""
    antes = foto()
    ruta, texto, menu = _menu()
    estaba = md.buscar(md.leer(original), archivo)
    hay = md.buscar(menu, archivo)
    if estaba:
        clave, lista, i = estaba
        if hay:
            hay[1][hay[2]] = lista[i]
        else:
            md.lista_de(menu, clave).insert(i, lista[i])
    elif hay:
        md.quitar(menu, archivo)
    if md.escribir_texto(texto, menu) != texto:
        dh.escribir_menu(ruta, texto, menu)
    return _con_cambios(antes, {})


# ── apartados de la web ─────────────────────────────────────────────
@publica
def apartados_leer():
    return apartados_datos.vista(apartados_datos.leer((RAIZ / dh.ARCHIVO_MENU).read_text(encoding="utf-8")))


@publica
def apartados_cambiar(operacion, **args):
    """ocultar(ident, oculto) · poner(campos, ident) · quitar(ident) · mover(ident, paso)"""
    if operacion not in ("ocultar", "poner", "quitar", "mover"):
        raise ValueError("No existe la operación «%s»." % operacion)
    antes, ruta = foto(), RAIZ / dh.ARCHIVO_MENU
    texto = ruta.read_text(encoding="utf-8")
    datos = apartados_datos.leer(texto)
    try:
        r = getattr(apartados_datos, operacion)(datos, **args)
    except ValueError as err:
        raise estructura.NoSePuede(str(err)) from err
    if r is False:
        raise estructura.NoSePuede("Ya no se puede mover más.")
    escribir_seguro(ruta, apartados_datos.escribir(texto, datos))
    return _con_cambios(antes, dict(apartados_datos.vista(datos), id=r if operacion == "poner" else None))


# ── borrar un supuesto del todo ─────────────────────────────────────
@publica
def borrar_supuesto(ruta):
    """Quita la página, sus imágenes y su tarjeta del menú. En GitHub no pasa nada hasta publicar."""
    destino = _en_proyecto(ruta)
    antes = foto()
    if destino.is_file():
        destino.unlink()
    shutil.rmtree(imagenes.carpeta_de(destino), ignore_errors=True)
    ruta_menu, texto, menu = _menu()
    if md.quitar(menu, destino.stem):
        dh.escribir_menu(ruta_menu, texto, menu)
    return _con_cambios(antes, {})


# ── normas ──────────────────────────────────────────────────────────
@publica
def normas_leer():
    return normas_enlaces.leer(RAIZ / NORMAS)[1]


def _con_normas(cambio):
    antes = foto()
    cabecera, normas = normas_enlaces.leer(RAIZ / NORMAS)
    try:
        i = cambio(normas)
    except ValueError as err:
        raise estructura.NoSePuede(str(err)) from err
    normas_enlaces.escribir(normas, cabecera, RAIZ / NORMAS)
    return _con_cambios(antes, {"normas": normas, "i": i})


@publica
def norma_poner(i, siglas, boe, nota="", general=None):
    return _con_normas(lambda normas: normas_enlaces.poner(normas, i, siglas, boe, nota, general))


@publica
def normas_anadir(nuevas):
    """Varias de una vez: [{siglas, boe}]. O entran todas o no entra ninguna."""
    def cambio(normas):
        for n in nuevas:
            normas_enlaces.poner(normas, None, ", ".join(n["siglas"]), n["boe"])
    return _con_normas(cambio)


@publica
def norma_quitar(i):
    return _con_normas(lambda normas: normas.pop(i) and None)


# ── novedades legislativas ──────────────────────────────────────────
@publica
def novedades_leer():
    """→ {mirado, recientes: desde cuándo sale en la página nada más entrar, partes: de qué leyes salen (especifica, general o todas), lista, leyes: [{boe, sigla, nota, solo, veces, citada: en cuántas cambia algo que citan las preguntas}]}"""
    robot, a_mano = nd.leer_robot(RAIZ, todo=True), nd.leer_a_mano((RAIZ / NORMAS).read_text(encoding="utf-8"))
    leyes, normas = [], normas_enlaces.leer(RAIZ / NORMAS)[1]
    for n in normas:
        suyas = [c for x in robot["novedades"].values() for c in x["cambia"] if c["norma"] == n["boe"]]
        leyes.append({"boe": n["boe"], "sigla": n["siglas"][0], "nota": n["nota"], "general": bool(n.get("general")), "solo": bool((a_mano.get(n["boe"]) or {}).get("solo")),
                      "veces": len(suyas), "citada": sum(any(a[4] for a in c["arts"]) for c in suyas)})
    return {"mirado": robot["mirado"], "recientes": nd.RECIENTES, "partes": nd.partes(a_mano), "lista": nd.lista(robot, a_mano, normas), "leyes": sorted(leyes, key=lambda x: (not x["solo"], -x["veces"]))}


def _con_novedades(cambio):
    """Cambia lo puesto a mano y dice qué archivo ha quedado tocado: cambio(a_mano) → lo que se añade a la respuesta."""
    antes, ruta = foto(), RAIZ / NORMAS
    cabecera, normas = normas_enlaces.leer(ruta)
    a_mano = nd.leer_a_mano(ruta.read_text(encoding="utf-8"))
    try:
        mas = cambio(a_mano)
    except ValueError as err:
        raise estructura.NoSePuede(str(err)) from err
    normas_enlaces.escribir(normas, cabecera, ruta, a_mano)
    return _con_cambios(antes, dict(novedades_leer(), **mas))


@publica
def novedad_cambiar(codigo, puesta=None, texto=None, oculta=None):
    """Añade una novedad con su código del BOE (o su dirección), la comenta, la oculta o la quita."""
    def cambio(a_mano):
        c = nd.codigo_de(codigo)
        nd.cambiar(a_mano, c, **{k: v for k, v in (("puesta", puesta), ("texto", texto), ("oculta", oculta)) if v is not None})
        return {"codigo": c}
    return _con_novedades(cambio)


@publica
def novedades_de_ley(norma, solo):
    """De esta ley, avisar solo si cambia un artículo que citan las preguntas."""
    return _con_novedades(lambda a_mano: nd.cambiar(a_mano, nd.codigo_de(norma), solo=bool(solo)) or {})


@publica
def novedades_de_partes(partes):
    """De qué leyes salen las novedades, aquí y en la web: «especifica», «general» o «todas»."""
    def cambio(a_mano):
        if partes not in nd.PARTES:
            raise ValueError("Esa parte no existe.")
        nd.cambiar(a_mano, nd.WEB, partes="" if partes == nd.PARTES[0] else partes)
        return {}
    return _con_novedades(cambio)


@publica
def preguntas_revisadas(marcas):
    """Siguen bien aunque haya cambiado un artículo que citan: [{norma, bloque, fecha, clave}] (novedades_datos.revisar)."""
    return _con_novedades(lambda a_mano: nd.revisar(a_mano, marcas) or {})


# ── el mismo archivo cambiado en dos sitios ─────────────────────────
@publica
def juntar(ruta, base, suyo, mio):
    """Junta lo de GitHub («suyo») y lo de aquí («mio»), partiendo de «base»."""
    texto, choques = {dh.ARCHIVO_MENU: fusionar.menus, NORMAS: fusionar.normas,
                      respuestas_datos.ARCHIVO: fusionar.respuestas}[ruta](base, suyo, mio)
    return {"texto": texto, "huella": huella(texto.encode("utf-8")), "choques": choques}
