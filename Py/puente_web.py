# -*- coding: utf-8 -*-
"""
PUENTE CON EL EDITOR WEB  (sin ventana)
═══════════════════════════════════════
El editor de la web (carpeta «editor/») ejecuta estos mismos archivos .py dentro del
navegador. La parte que dibuja la página está en JavaScript; todo lo que decide algo
(abrir, limpiar textos, revisar, guardar, dar de alta en el menú…) se pide aquí:

    llamar("comprobar", '{"datos": {…}}')  →  '{"ok": {…}}'  o  '{"error": "…"}'

Trabaja sobre una copia del proyecto con la misma forma que la del ordenador (la carpeta
que contiene «Py», «supuestos» y «datos»). En el navegador esa copia está en memoria:
nada llega a GitHub hasta que se pulsa «Publicar».

Se apoyan en este puente_menu.py (menú de inicio, normas y juntar cambios) y puente_herramientas.py
(lo de los menús Edición y Herramientas del escritorio).
No usa tkinter y se prueba sin navegador (tests/test_puente.py).
"""
import hashlib
import json
import re
import tempfile
import unicodedata
from functools import lru_cache
from pathlib import Path

import datos_html as dh
import estructura
import herramientas_datos as herr
import imagenes
import informe
import menu_datos
import temas_datos
import normas_enlaces
import novedades_datos
import operaciones
import publicar
import respuestas_datos
import revision
import texto_formato as tf

RAIZ = Path(__file__).resolve().parent.parent

# El supuesto abierto: de qué archivo viene, en qué formato y la página que lo envuelve.
_abierto = {"ruta": None, "modo": "json", "html": ""}
PUBLICAS = {}


def publica(funcion):
    PUBLICAS[funcion.__name__] = funcion
    return funcion


def llamar(nombre, argumentos="{}"):
    """Única puerta de entrada desde JavaScript: textos JSON de ida y de vuelta."""
    try:
        if nombre not in PUBLICAS:
            raise ValueError("No existe la función «%s»." % nombre)
        res = {"ok": PUBLICAS[nombre](**json.loads(argumentos))}
    except estructura.NoSePuede as err:
        res = {"error": str(err), "tipo": "aviso"}
    except Exception as err:                      # noqa: BLE001 — el fallo se enseña en la página
        texto = str(err) or type(err).__name__
        if not isinstance(err, (ValueError, OSError)):
            texto = "%s: %s" % (type(err).__name__, texto)
        res = {"error": texto, "tipo": "fallo"}
    return json.dumps(res, ensure_ascii=False)


# ── ayudas internas ─────────────────────────────────────────────────
def _entrada(datos):
    """JavaScript no distingue 1.0 de 1: se devuelven a decimal los números que en el
    archivo van con decimales, para que guardar sin tocar nada no cambie el archivo."""
    datos["config"]["aptoPorcentaje"] = min(100.0, max(0.0, dh.numero(datos["config"].get("aptoPorcentaje"), 50.0)))
    for b in datos["bloques"]:
        b["acierto"] = dh.numero(b.get("acierto"), 1.0)
        b["fallo"] = abs(dh.numero(b.get("fallo"), 0.0))
        b["blanco"] = abs(dh.numero(b.get("blanco"), 0.0))
    return datos


def _en_proyecto(ruta):
    """Ruta absoluta de un supuesto del proyecto. Solo vale «supuestos/NOMBRE.html»."""
    p = Path(str(ruta))
    if p.suffix.lower() != ".html" or p.parent.as_posix() != "supuestos" or not herr.RE_ID.fullmatch(p.stem):
        raise estructura.NoSePuede("El nombre del archivo solo puede llevar letras sin tilde, números, "
                                   "guion (-) y guion bajo (_).")
    return RAIZ / "supuestos" / p.name


def _normas():
    try:
        return normas_enlaces.leer(RAIZ / "datos" / "normas-datos.js")[1]
    except (OSError, ValueError):
        return []


def _citadas():
    """Las normas que citan los supuestos por su número, con su código del BOE: {«RD 625/2014»: «BOE-A-…»}."""
    f = RAIZ / novedades_datos.AUTOMATICO
    return _leer_citadas(f, f.stat().st_mtime_ns if f.is_file() else 0)


@lru_cache(maxsize=1)
def _leer_citadas(ruta, _cuando):                 # se pide cada vez que se para de escribir
    return normas_enlaces.leer_citadas(ruta)


def _plantilla():
    base = RAIZ / "Py" / dh.PLANTILLA_BASE
    return base.read_text(encoding="utf-8") if base.is_file() else None


def _menu():
    ruta = RAIZ / dh.ARCHIVO_MENU
    return ruta, *menu_datos.leer_archivo(ruta)


def huella(contenido):
    """La misma huella que pone git (y GitHub) a un archivo: sirve para saber si dos son iguales."""
    return hashlib.sha1(b"blob %d\0" % len(contenido) + contenido).hexdigest()


def _publicables():
    """Los archivos que el editor web puede cambiar, tal como están ahora en la copia."""
    rutas = list((RAIZ / "supuestos").glob("*.html")) + list((RAIZ / "datos").glob("*.js"))
    rutas += [p for p in (RAIZ / "supuestos" / imagenes.CARPETA).rglob("*")
              if p.suffix.lower() in imagenes.EXTENSIONES]
    return [p for p in rutas if p.is_file()]


@publica
def foto():
    """{ruta: huella} de lo que hay en la copia (para saber qué ha cambiado)."""
    return {p.relative_to(RAIZ).as_posix(): huella(p.read_bytes()) for p in _publicables()}


def _con_cambios(antes, res):
    """Añade a un resultado los archivos tocados: {ruta: huella, o None si se ha borrado}."""
    ahora = foto()
    res["cambios"] = {r: ahora.get(r) for r in sorted(set(antes) | set(ahora)) if antes.get(r) != ahora.get(r)}
    return res


# ── qué hay en el proyecto y cómo se llama cada cosa ────────────────
def _temas():
    f = RAIZ / temas_datos.ARCHIVO
    return temas_datos.leer_texto(f.read_text(encoding="utf-8"))["temas"] if f.is_file() else []


@publica
def definiciones():
    """Rótulos, ayudas, valores de serie y topes: la página se dibuja con los mismos
    textos que el editor de escritorio."""
    return {
        "temas": _temas(), "camposConfig": tf.CAMPOS_CONFIG, "camposBloque": tf.CAMPOS_BLOQUE,
        "camposEnunciado": tf.CAMPOS_ENUNCIADO, "camposTema": dh.CAMPOS_TEMA,
        "temaDefecto": dh.TEMA_DEFECTO, "justificarDefecto": dh.JUSTIFICAR_DEFECTO,
        "respuestasExamen": dh.RESPUESTAS_EXAMEN, "logoDefecto": dh.LOGO_POR_DEFECTO,
        "colorSupuesto": dh.COLOR_SUPUESTO, "colorTest": dh.COLOR_TEST,
        "minOpciones": dh.MIN_OPCIONES, "maxOpciones": dh.MAX_OPCIONES,
        "opcionesPorDefecto": dh.OPCIONES_POR_DEFECTO, "letras": dh.LETRAS,
        "resaltados": tf.RESALTADOS, "tamanos": tf.TAMANOS, "fuentes": tf.FUENTES,
        "camposCabecera": dh.CAMPOS_CABECERA, "camposBotonera": dh.CAMPOS_BOTONERA,
        "camposEstado": dh.CAMPOS_ESTADO, "interfazDefecto": dh.INTERFAZ_DEFECTO,
        "panelDefecto": dh.PANEL_DEFECTO, "camposEnvio": dh.CAMPOS_ENVIO,
        "camposEnvioBloque": dh.CAMPOS_ENVIO_BLOQUE, "camposEnvioDetalle": dh.CAMPOS_ENVIO_DETALLE,
        "casillasDetalle": dh.ENTRADAS_PREGUNTA_DETALLE,
        "maxCrear": operaciones.MAX_CREAR, "plantilla": dh.PLANTILLA_BASE,
        "imagenes": {"maximo": imagenes.MAXIMO, "extensiones": imagenes.EXTENSIONES,
                     "pesoAviso": imagenes.PESO_AVISO},
    }


@publica
def supuestos():
    """La lista de «Abrir»: cada supuesto con su título y el sitio del menú donde está. Las preguntas y el día en
    que salió son los de su tarjeta del menú («» si no los lleva): no se abre ningún supuesto."""
    _ruta, _texto, menu = _menu()
    en_menu = {}
    nombres = dict(menu_datos.destinos(menu))
    for clave, lista in dh.listas_del_menu(menu):
        for it in lista:
            if it.get("archivo"):
                en_menu[it["archivo"]] = dict(it, grupo=nombres.get(clave, clave))
    res = []
    presentes = {p.stem for p in (RAIZ / "supuestos").glob("*.html")}
    orden = [a for a in en_menu if a in presentes] + sorted(presentes - set(en_menu))
    for archivo in orden:
        it = en_menu.get(archivo, {})
        res.append({"ruta": "supuestos/%s.html" % archivo, "archivo": archivo,
                    "titulo": it.get("titulo") or archivo, "ref": it.get("ref") or "",
                    "desc": it.get("desc") or "", "preguntas": menu_datos.partir_desc(it.get("desc"))[0],
                    "publicado": it.get("publicado") or "", "grupo": it.get("grupo") or "Sin poner en el menú",
                    "oculto": bool(it.get("oculto")), "enMenu": archivo in en_menu})
    return res


@publica
def destinos_menu():
    return [{"clave": c, "texto": t} for c, t in menu_datos.destinos(_menu()[2])]


# ── abrir y empezar ─────────────────────────────────────────────────
def _en_el_menu(ruta):
    """Si el supuesto está oculto en el menú de la web (None si no está en el menú) y cómo se llama allí."""
    try:
        sitio = menu_datos.buscar(_menu()[2], Path(ruta).stem) if ruta else None
    except (OSError, ValueError):
        sitio = None
    it = sitio[1][sitio[2]] if sitio else {}
    return {"oculto": bool(it.get("oculto")) if sitio else None, "enMenu": it.get("titulo") or ""}


def _abierto_como(ruta, datos):
    plantilla = _plantilla()
    return {"ruta": ruta, "datos": datos, "modo": _abierto["modo"], **_en_el_menu(ruta),
            "atrasado": bool(_abierto["modo"] == "json" and plantilla
                             and dh.version_motor(_abierto["html"]) < dh.version_motor(plantilla))}


@publica
def abrir(ruta):
    datos, modo, html = dh.leer_html(_en_proyecto(ruta))
    _abierto.update(ruta=ruta, modo=modo, html=html)
    return _abierto_como(ruta, datos)


def _en_blanco():
    """(datos, modo, html) de la plantilla, sin preguntas."""
    base = RAIZ / "Py" / dh.PLANTILLA_BASE
    if not base.is_file():
        raise ValueError("Falta la plantilla «%s»." % dh.PLANTILLA_BASE)
    datos, modo, html = dh.leer_html(base)
    vacio = dh.datos_vacios()
    datos.update(preguntas=[], enunciados=[], bloques=vacio["bloques"], config=vacio["config"])
    return datos, modo, html


@publica
def nuevo(datos=None):
    """Supuesto en blanco sobre la plantilla; con `datos`, los de una copia o un simulacro."""
    en_blanco, modo, html = _en_blanco()
    datos = dict(en_blanco, **datos) if datos else en_blanco
    _abierto.update(ruta=None, modo=modo, html=html)
    return _abierto_como(None, datos)


# ── textos ──────────────────────────────────────────────────────────
@publica
def limpiar(texto):
    return tf.limpiar_texto(texto)


@publica
def parrafos(texto):
    """La narración de los hechos: cada Intro es un párrafo."""
    return tf.partir_parrafos(texto)


@publica
def siguiente_vineta(vineta):
    return tf.siguiente_vineta(vineta)


@publica
def citas_boe(texto):
    return [{"cita": c, "url": u} for c, _a, _s, u in herr.enlaces_boe(texto, _normas())]


# ── listas y cambios de estructura ──────────────────────────────────
def _revisar(datos, buenas=(), parecidas=False):
    """→ (los hallazgos, lo mismo para la página, las claves de los que ya no salen). De los avisos se dice además:
      clave   con qué se apunta «Está bien así». Los de `buenas` ya no salen. No cambia al corregir una coma o una tilde de la pregunta
      cita    de una cita que no se enlazará, lo que se puede hacer con ella: herr.citas_por_enlazar. Las del mismo grupo en la misma
              pregunta tienen la misma clave
      otra    en una pregunta parecida, el número de la otra desde 0"""
    normas, preguntas, stem = _normas(), datos["preguntas"], Path(_abierto["ruta"] or "").stem
    lista = revision.revisar(datos, normas=normas, parecidas=parecidas, carpeta=RAIZ / "supuestos", citadas=_citadas())
    citas, letras = {}, lambda n: respuestas_datos.letras(preguntas[n].get("q"))   # noqa: E731
    for x in herr.citas_por_enlazar(datos, normas) if any(h.corto == "cita sin norma" for h in lista) else []:
        citas.setdefault((x["n"], x["cita"][:50]), []).append(x)
    res, juntas = [], {}
    for h in lista:
        x = {"nivel": h.nivel, "pregunta": h.pregunta, "texto": h.texto}
        res.append(x)
        if h.nivel == "error":
            continue
        suya, otra = re.search(r"la cita «(.*)» no lleva ninguna norma", h.texto), re.fullmatch(r"parecida a la (\d+)", h.corto)
        sobre = [stem, h.corto or h.texto] + ([] if h.pregunta is None else [letras(h.pregunta)])
        if suya and citas.get((h.pregunta, suya[1])):
            x["cita"] = citas[(h.pregunta, suya[1])].pop(0)
            sobre.append(x["cita"]["grupo"])
            juntas.setdefault((h.pregunta, x["cita"]["grupo"]), []).append(suya[1])
        elif otra:
            x["otra"] = int(otra[1]) - 1
            sobre[1:] = ["parecidas"] + sorted([letras(h.pregunta), letras(x["otra"])])
        elif h.pregunta is not None:
            sobre.append(re.sub(r"^Pregunta \d+", "", h.texto))
        x["clave"] = sobre
    for x in res:
        if "clave" in x:
            suyas = juntas.get((x["pregunta"], x["cita"]["grupo"])) if "cita" in x else None
            x["clave"] = "aviso:" + respuestas_datos.huella("|".join(x["clave"] + (suyas or [])))
    quedan = [i for i, x in enumerate(res) if x.get("clave") not in buenas]
    return [lista[i] for i in quedan], [res[i] for i in quedan], sorted({x["clave"] for x in res if x.get("clave") in buenas})


@publica
def lista_preguntas(datos, filtro="Todas", texto="", buenas=()):
    """Las filas de la lista de preguntas y todo lo que hay que mirar en el supuesto.

    Se pide cada vez que se para de escribir: aquí no se buscan preguntas parecidas entre sí, que
    es lento (eso lo hace «comprobar»)."""
    _entrada(datos)
    hallazgos, para_ver, _callados = _revisar(datos, buenas)
    filtros = operaciones.opciones_de_filtro(datos)
    if filtro not in filtros:
        filtro = "Todas"
    visibles = set(operaciones.filtrar(datos, filtro, texto, hallazgos))
    problemas = {}
    for x in para_ver:
        if x["pregunta"] is not None:
            problemas.setdefault(str(x["pregunta"]), []).append(x)
    return {"filas": [f for f in operaciones.filas(datos, hallazgos) if f["n"] in visibles],
            "filtros": filtros, "filtro": filtro, "total": len(datos["preguntas"]), "problemas": problemas,
            "hallazgos": para_ver}


@publica
def operar(datos, operacion, **args):
    """Añadir, duplicar, borrar, mover… (estructura.py). Devuelve los datos y qué seleccionar."""
    if operacion not in estructura.OPERACIONES:
        raise ValueError("No existe la operación «%s»." % operacion)
    _entrada(datos)
    ir = estructura.OPERACIONES[operacion](datos, **args)
    return {"datos": datos, "ir": ir}


@publica
def sugerir_hechos(datos, i):
    q = datos["preguntas"][i]
    enun = next((e for e in datos["enunciados"] if e["id"] == q.get("statementId")), None)
    return [{"id": ident, "por": palabras[:3]} for ident, _peso, palabras in herr.sugerir_hechos(q, enun)]


# ── comprobar y ver ─────────────────────────────────────────────────
@publica
def comprobar(datos, buenas=()):
    _entrada(datos)
    estructura.ajustar(datos)
    hallazgos, para_ver, callados = _revisar(datos, buenas, parecidas=True)
    errores, avisos = revision.errores(hallazgos), revision.avisos(hallazgos)
    return {"texto": informe.texto(datos, errores, avisos), "errores": len(errores), "avisos": len(avisos),
            "hallazgos": para_ver, "callados": callados}


@publica
def ver_datos(datos):
    """El JSON que se guardará, legible."""
    return dh.datos_a_json(_entrada(datos)).replace("\\u003c", "<")


@publica
def vista_previa(datos):
    """La página del supuesto con los cambios sin guardar. Lleva sus imágenes dentro y NO
    envía resultados a ningún formulario, aunque se corrija el examen."""
    _entrada(datos)
    estructura.ajustar(datos)
    d, faltan = imagenes.para_vista(datos, RAIZ / "supuestos", incrustar=True)
    d["envio"]["url"] = ""
    d["envioDetalle"]["url"] = ""
    with tempfile.TemporaryDirectory() as carpeta:
        html = dh.escribir_html(Path(carpeta) / "previa.html", _abierto["html"], d, _abierto["modo"], copia=False)
    return {"html": html, "faltan": faltan}


# ── guardar ─────────────────────────────────────────────────────────
@publica
def nombre_sugerido(titulo):
    texto = str(titulo or "").lower()
    for a, b in zip("áéíóúüñ", "aeiouun"):
        texto = texto.replace(a, b)
    limpio = "".join(c if c.isascii() and c.isalnum() else "_" for c in texto)
    return ("_".join(t for t in limpio.split("_") if t) or "supuesto")[:48]


@publica
def proponer_alta(titulo):
    """Lo que toca a un supuesto nuevo según su título, siguiendo a los que ya hay:
    «Tema 7 inicial…» → supuesto_tema7I, círculo T7I, en los iniciales por temas. Nunca un nombre ocupado."""
    plano = "".join(c for c in unicodedata.normalize("NFD", str(titulo or "").lower()) if not unicodedata.combining(c))
    nivel = "I" if re.search(r"\binicial(es)?\b", plano) else ""
    m = re.match(r"\W*(?:supuesto\s+)?(tema|supuesto)\s+(\d{1,2})\b", plano)
    if m and m.group(1) == "tema":
        n = m.group(2)
        nombre, letra, clave, ref = "supuesto_tema" + n + nivel, "T" + n + nivel, "temas", "Tema %s %s" % (n, "inicial" if nivel else "avanzado")
    elif m:
        n = m.group(2)
        nombre, letra, clave, ref = "supuesto_" + n + nivel, nivel + n, "generales", "S%s%s" % (n.zfill(2 if nivel else 3), nivel)
    else:
        examen = re.search(r"\b(examen|simulacro)\b", plano)
        nombre = nombre_sugerido(titulo)
        letra = "".join(p[0] for p in re.findall(r"[a-z0-9]+", plano) if len(p) > 3 or p.isdigit())[:3].upper() or "?"
        clave, ref = "examenes" if examen else "generales", ""
    if clave != "examenes":
        clave += "/iniciales" if nivel else "/avanzados"
    archivos = {f.stem.lower() for f in (RAIZ / "supuestos").glob("*.html")} | {a.lower() for a in menu_datos.archivos_del_menu(_menu()[2])}
    base, k = nombre, 1
    while nombre.lower() in archivos:
        k += 1
        nombre = "%s_%d" % (base, k)
    return {"nombre": nombre, "letra": letra if k == 1 else (letra[:3] + str(k))[:4], "clave": clave, "referencia": ref}


@publica
def antes_de_guardar(datos, ruta):
    """Lo que hay que preguntar antes de escribir (en el escritorio son los avisos del guardado)."""
    destino = _en_proyecto(ruta)
    _entrada(datos)
    plantilla = _plantilla()
    archivo = destino.stem
    try:
        grupo = dh.grupo_en_menu(_menu()[2], archivo)
    except (OSError, ValueError):
        grupo = None
    return {
        "graves": herr.errores_graves(datos),
        "atrasado": bool(_abierto["modo"] == "json" and plantilla
                         and dh.version_motor(_abierto["html"]) < dh.version_motor(plantilla)),
        "pierdeBloques": bool(_abierto["modo"] != "json" and dh.bloques_se_pierden(datos)),
        "existe": destino.is_file() and ruta != _abierto["ruta"],
        "enMenu": bool(grupo),
        "letra": archivo.replace("supuesto_", "").upper()[:4],
    }


def _ficha_anterior(destino):
    """La tarjeta que salía de los datos que había guardados, o {} si no había."""
    try:
        return dh.ficha_menu(destino.stem, dh.leer_html(destino)[0])
    except (OSError, ValueError):
        return {}


def _alta_en_menu(archivo, datos, menu_nuevo, antes):
    """Pone al día la tarjeta del supuesto en el menú de inicio, o lo da de alta donde se diga.

    De la tarjeta solo se cambia lo que haya cambiado en el supuesto (`antes` es la que salía de
    lo guardado): así un título o una referencia retocados en el menú no se pierden al guardar."""
    ruta, texto, menu = _menu()
    grupo = dh.grupo_en_menu(menu, archivo)
    if grupo:
        ficha = dh.ficha_menu(archivo, datos)
        for it in dh.lista_de_grupo(menu, grupo):
            if it.get("archivo") == archivo:
                it.update({k: v for k, v in ficha.items() if k != "letra" and (k not in it or v != antes.get(k))})
                if "imagenes" not in ficha:
                    it.pop("imagenes", None)
        estado = "actualizado"
    elif menu_nuevo:
        letra = (str(menu_nuevo.get("letra") or "").strip() or "?")[:4]
        dh.lista_de_grupo(menu, menu_nuevo["clave"]).append(dh.ficha_menu(archivo, datos, letra))
        menu_datos.ocultar(menu, archivo, bool(menu_nuevo.get("oculto")))
        estado = "añadido"
    else:
        return "sin añadir"
    if menu_datos.escribir_texto(texto, menu) != texto:
        dh.escribir_menu(ruta, texto, menu)
    return estado


@publica
def guardar_solo(datos):
    """El guardado automático: escribe el supuesto abierto en su archivo sin preguntar nada.

    Solo vale para un supuesto que ya existe y con la página al día. Las imágenes que ya no se usan
    se dejan donde están, por si se deshace; las retira «guardar», que es lo que se hace al publicar.
    «imagenes» dice qué nombre le ha tocado a cada imagen nueva: {origen: src}."""
    ruta = _abierto["ruta"]
    plantilla = _plantilla()
    if not ruta or _abierto["modo"] != "json" or (
            plantilla and dh.version_motor(_abierto["html"]) < dh.version_motor(plantilla)):
        raise estructura.NoSePuede("Este supuesto hay que guardarlo a mano.")
    destino = _en_proyecto(ruta)
    antes = foto()
    _entrada(datos)
    estructura.ajustar(datos)
    nuevas = [(im, im["origen"]) for _donde, im in imagenes.todas(datos) if im.get("origen")]
    ficha_antes = _ficha_anterior(destino)
    imagenes.repartir(datos, destino, ruta_anterior=destino, raiz=RAIZ, retirar=False)
    _abierto["html"] = dh.escribir_html(destino, _abierto["html"], datos, _abierto["modo"], copia=False)
    try:
        _alta_en_menu(destino.stem, datos, None, ficha_antes)
    except (OSError, ValueError):
        pass                                      # lo dirá el guardado de verdad
    return _con_cambios(antes, {"imagenes": {o: im["src"] for im, o in nuevas if im.get("src")}})


@publica
def guardar(datos, ruta, al_dia=True, plantilla_nueva=False, menu=None):
    """Escribe el supuesto en la copia del proyecto, como «Guardar» en el escritorio.

    al_dia: si la página es de una versión anterior de la plantilla, rehacerla con la actual.
    plantilla_nueva: pasar un supuesto de la plantilla antigua a la nueva.
    menu: {"clave": sección/grupo, "letra": círculo, "oculto": que no se vea todavía} para dar de alta uno que no está."""
    destino = _en_proyecto(ruta)
    antes = foto()
    _entrada(datos)
    estructura.ajustar(datos)
    plantilla = _plantilla()
    if plantilla and (plantilla_nueva or (al_dia and _abierto["modo"] == "json" and
                                          dh.version_motor(_abierto["html"]) < dh.version_motor(plantilla))):
        _abierto.update(html=plantilla, modo="json")
    anterior = RAIZ / _abierto["ruta"] if _abierto["ruta"] else None
    ficha_antes = _ficha_anterior(destino)
    _copiadas, _retiradas, faltan = imagenes.repartir(datos, destino, ruta_anterior=anterior, raiz=RAIZ)
    _abierto["html"] = dh.escribir_html(destino, _abierto["html"], datos, _abierto["modo"], copia=False)
    _abierto["ruta"] = ruta
    try:
        en_menu = _alta_en_menu(destino.stem, datos, menu, ficha_antes)
    except (OSError, ValueError) as err:
        en_menu = "error: %s" % err
    return _con_cambios(antes, dict(_abierto_como(ruta, datos), faltanImagenes=faltan, menu=en_menu))


# ── publicar ────────────────────────────────────────────────────────
@publica
def graves(ruta):
    """Los errores que impiden publicar un supuesto ya guardado."""
    return herr.errores_graves(dh.leer_html(_en_proyecto(ruta))[0])


@publica
def version_siguiente(textos):
    """El config/version.js que toca al publicar: el número más alto de los que hay, más uno."""
    with tempfile.TemporaryDirectory() as carpeta:
        raiz = Path(carpeta)
        (raiz / "config").mkdir()
        archivo = raiz / "config" / "version.js"

        def numero(texto):
            archivo.write_text(texto, encoding="utf-8")
            v = publicar.version_actual(raiz)
            return tuple(int(x) for x in v[1:].split(".")) if v else (-1, -1)

        archivo.write_text(max(textos, key=numero), encoding="utf-8")
        antes, despues = publicar.subir_version(raiz)
        return {"antes": antes, "despues": despues, "texto": archivo.read_text(encoding="utf-8")}
