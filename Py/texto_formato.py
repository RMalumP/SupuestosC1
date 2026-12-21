# -*- coding: utf-8 -*-
"""
TEXTO CON FORMATO Y DESCRIPCIÓN DE LOS CAMPOS  (sin ventana)
════════════════════════════════════════════════════════════
Parte del editor de supuestos. Lo usan el editor de escritorio (editor_comun.py) y el
editor web (puente_web.py), así que aquí no se puede usar tkinter.

  limpiar_texto, partir_parrafos   lo que se hace con cada cuadro al pasarlo a los datos
  equilibrar_etiquetas             repara el formato que cruza líneas o párrafos
  colgar_vineta, siguiente_vineta  listas pegadas de Word
  nUm, resumen                     números con coma y textos recortados para las listas
  CAMPOS_…                         rótulo visible, nombre técnico y HTML de cada campo
"""
import re

# Colores de rotulador: clase HTML → (color en la página, color en el editor)
RESALTADOS = [
    ("",          "Amarillo", "#ffe9a8"),
    ("mk-verde",  "Verde",    "#c9f0d2"),
    ("mk-azul",   "Azul",     "#cfe4fb"),
    ("mk-rosa",   "Rosa",     "#fbd0e2"),
]

# Tamaños de letra: clase HTML → (nombre visible, tamaño en el editor)
TAMANOS = [
    ("fs-xs",  "Muy pequeña",  8),
    ("fs-s",   "Pequeña",      9),
    ("fs-m",   "Normal",      10),
    ("fs-l",   "Grande",      12),
    ("fs-xl",  "Muy grande",  14),
    ("fs-xxl", "Enorme",      17),
]

# Tipografías: clase HTML → (nombre visible, fuente con la que se pinta en el
# editor, que es una aproximación: en la página salen las reales).
FUENTES = [
    ("ff-sans",   "Sans-serif (limpia)",          "Segoe UI"),
    ("ff-titulo", "Elegante (Playfair Display)",  "Palatino Linotype"),
    ("ff-mono",   "Máquina de escribir (mono)",   "Consolas"),
    ("ff-mano",   "Manuscrita (Caveat)",          "Segoe Script"),
]

# Clases que afectan a un PÁRRAFO entero (no a un trozo de línea)
CLASES_PARRAFO = {"al-j", "al-i", "sg-1", "sg-2", "sg-3", "cg"}

# Cualquier etiqueta HTML del texto (de apertura o de cierre).
RE_ETIQUETA_HTML = re.compile(r"</?\s*([a-zA-Z][a-zA-Z0-9]*)\b[^<>]*>")

RE_CLASE_HTML = re.compile(r"""class\s*=\s*["']([^"']*)["']""", re.I)

# Etiquetas que el editor sabe pintar y qué cambian del aspecto.
_EFECTO_ETIQUETA = {
    "b": "negrita", "strong": "negrita",
    "i": "cursiva", "em": "cursiva",
    "u": "subrayado",
    "s": "tachado", "del": "tachado", "strike": "tachado",
}

# Etiquetas que el editor sigue de apertura a cierre. <span> entra en la
# lista aunque no todos los <span> sean de formato: se apila igualmente
# (con estilo None) para que cada </span> cierre el suyo y no el de otro.
ETIQUETAS_FORMATO = set(_EFECTO_ETIQUETA) | {"mark", "span"}


def nivel_sangria(clases):
    """Nivel de sangría (0-3) que dicen unas clases."""
    return next((n for n in (3, 2, 1) if "sg-%d" % n in clases), 0)


def envoltorio_parrafo(linea):
    """Si TODA la línea está envuelta en un único <span> de párrafo
    (justificado y/o sangría) devuelve (clases, interior); si no, None."""
    cuerpo = linea.rstrip()
    m = re.match(r'^\s*<span class="([^"]*)">', cuerpo)
    if not m or not cuerpo.endswith("</span>"):
        return None
    clases = set(m.group(1).split())
    if not clases or not clases <= CLASES_PARRAFO:
        return None
    prof = 0
    for t in RE_ETIQUETA_HTML.finditer(cuerpo):
        if t.group(1).lower() != "span":
            continue
        if t.group(0).startswith("</"):
            prof -= 1
            if prof == 0 and t.end() != len(cuerpo):
                return None             # el span se cierra antes del final
        elif not t.group(0).endswith("/>"):
            prof += 1
    if prof != 0:
        return None
    return clases, cuerpo[m.end():-len("</span>")]


ORDEN_CLASES_PARRAFO = ("al-j", "al-i", "sg-1", "sg-2", "sg-3", "cg")


def envolver_parrafo(clases, interior):
    """Línea con su envoltorio de párrafo (o sin él, si no quedan clases).
    Una línea vacía con sangría conserva el envoltorio para poder escribir dentro."""
    clases = [c for c in ORDEN_CLASES_PARRAFO if c in clases]
    if not clases:
        return interior
    return '<span class="%s">%s</span>' % (" ".join(clases), interior)


RE_PAR_VACIO = re.compile(r"<([a-zA-Z][a-zA-Z0-9]*)\b[^<>]*>\s*</\1\s*>")


def solo_etiquetas(trozo):
    """De un trozo de texto deja SOLO las etiquetas HTML (y quita los pares
    que queden vacíos). Sirve para borrar lo que se VE sin romper el
    equilibrio de las marcas que están ocultas."""
    return quitar_pares_vacios("".join(m.group(0) for m in RE_ETIQUETA_HTML.finditer(trozo)))


def quitar_pares_vacios(texto):
    """Quita <b></b> y similares (de formato) que no encierran nada."""
    def fuera(m):
        return "" if m.group(1).lower() in ETIQUETAS_FORMATO else m.group(0)
    anterior = None
    while anterior != texto:
        anterior = texto
        texto = RE_PAR_VACIO.sub(fuera, texto)
    return texto


def _es_parrafo(etiqueta):
    m = RE_CLASE_HTML.search(etiqueta)
    return bool(m) and etiqueta[1:5].lower() == "span" and bool(set(m.group(1).split()) & CLASES_PARRAFO)


def equilibrar_etiquetas(texto):
    """Repara el formato que cruza líneas o párrafos, p. ej.
        <span class="sg-1">Tres. <b></span>\\n¿Cuáles?</b>
     →  <span class="sg-1">Tres. </span>\\n<b>¿Cuáles?</b>
    Cada línea queda con sus etiquetas cerradas: la negrita que sigue en la
    línea de abajo se reabre allí (dentro de su sangría, si la tiene), y una
    etiqueta que se cierra antes que otra abierta dentro cierra primero esa."""
    texto = str(texto or "")
    if "<" not in texto:
        return texto
    out, pila, pendientes = [], [], []      # pila: [(nombre, apertura, es_parrafo)]

    def abrir_pendientes():
        for nombre, ap in pendientes:
            out.append(ap)
            pila.append((nombre, ap, False))
        pendientes.clear()

    pos = 0
    for m in re.finditer(r"\n|" + RE_ETIQUETA_HTML.pattern, texto):
        trozo = texto[pos:m.start()]
        if trozo:
            abrir_pendientes()
            out.append(trozo)
        pos = m.end()
        tok = m.group(0)
        if tok == "\n":
            # Fin de línea: se cierra todo y lo que no es párrafo se reabre en la siguiente.
            seguir = [(n, ap) for n, ap, par in pila if not par]
            for n, _ap, _par in reversed(pila):
                out.append("</%s>" % n)
            pila.clear()
            pendientes.extend(seguir)
            out.append("\n")
            continue
        nombre = m.group(1).lower()
        if nombre not in ETIQUETAS_FORMATO or tok.endswith("/>"):
            abrir_pendientes()
            out.append(tok)
            continue
        if tok.startswith("</"):
            # ¿Era una etiqueta que aún no se había reabierto? Entonces sobra.
            for k in range(len(pendientes) - 1, -1, -1):
                if pendientes[k][0] == nombre:
                    del pendientes[k]
                    break
            else:
                k = next((i for i in range(len(pila) - 1, -1, -1) if pila[i][0] == nombre), None)
                if k is None:
                    continue                      # cierre suelto: fuera
                encima = pila[k + 1:]
                for n, _ap, _par in reversed(encima):
                    out.append("</%s>" % n)
                out.append(tok)
                cerrada = pila[k]
                del pila[k:]
                dentro = [(n, ap) for n, ap, par in encima if not par]
                if cerrada[2]:
                    pendientes[:0] = dentro       # se reabren después del párrafo
                else:
                    for n, ap in dentro:
                        out.append(ap)
                        pila.append((n, ap, False))
            continue
        par = _es_parrafo(tok)
        if not par:
            abrir_pendientes()
        out.append(tok)
        pila.append((nombre, tok, par))
    if texto[pos:]:
        abrir_pendientes()
        out.append(texto[pos:])
    for n, _ap, _par in reversed(pila):
        out.append("</%s>" % n)
    return quitar_pares_vacios("".join(out))


def limpiar_texto(valor):
    """Limpia un texto SIN perder los saltos de línea (Enter): quita los
    espacios sobrantes de cada línea y las líneas en blanco del principio
    y del final, y no deja más de una línea en blanco seguida."""
    crudo = equilibrar_etiquetas(str(valor or "").replace("\r\n", "\n").replace("\r", "\n"))
    lineas = [colgar_vineta(" ".join(l.split()) if "\t" not in l else l.strip())
              for l in crudo.split("\n")]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lineas).strip("\n"))


# Una línea de lista pegada de Word: viñeta o número, TABULADOR y el texto.
# En la página el tabulador se ve como un espacio y las líneas de debajo
# quedan pegadas al margen, debajo de la viñeta. Se convierte en una lista con
# «sangría francesa»: la viñeta va aparte y todo el texto queda alineado.
RE_VINETA = re.compile(r"^([•·▪◦‣○●■□►▸✓✔\-–—*]|\(?\d{1,3}[.)º°]?\)?|\(?[a-zA-Z][.)])\t+\s*(\S.*)$")

RE_VI = re.compile(r'<span class="vi">(.*?)</span>')


def siguiente_vineta(vineta):
    """«3.» → «4.», «b)» → «c)», «•» → «•» (el tabulador final se conserva)."""
    if vineta.endswith("\t"):
        return siguiente_vineta(vineta.rstrip("\t")) + "\t"
    m = re.match(r"^(\(?)(\d+)(.*)$", vineta)
    if m:
        return "%s%d%s" % (m.group(1), int(m.group(2)) + 1, m.group(3))
    m = re.match(r"^(\(?)([a-yA-Y])(\W*)$", vineta)
    if m:
        return m.group(1) + chr(ord(m.group(2)) + 1) + m.group(3)
    return vineta


def colgar_vineta(linea):
    """«•<TAB>texto» → <span class="cg"><span class="vi">•<TAB></span>texto</span>,
    respetando la sangría o el justificado que ya tuviera la línea."""
    if "\t" not in linea or 'class="vi"' in linea:
        return linea                      # sin tabulador, o ya convertida
    env = envoltorio_parrafo(linea)
    clases, interior = (set(env[0]), env[1]) if env else (set(), linea.strip())
    m = RE_VINETA.match(interior)
    if not m:
        return re.sub(r"[ \t]+", " ", linea).strip()
    clases.add("cg")
    # El tabulador se queda dentro de la viñeta: en el editor separa la viñeta
    # del texto y en la página no se ve (la viñeta tiene su propio ancho).
    interior = '<span class="vi">%s\t</span>%s' % (m.group(1), re.sub(r"[ \t]+", " ", m.group(2)))
    return envolver_parrafo(clases, interior)


def partir_parrafos(valor):
    """Cada línea escrita con Enter pasa a ser un párrafo (las líneas en
    blanco sobran). Si un formato (negrita, justificado…) abarca varias
    líneas, se cierra al final de cada párrafo y se reabre en el siguiente,
    para que ninguna etiqueta quede partida por la mitad."""
    parrafos, abiertas = [], []              # abiertas: [(nombre, etiqueta completa)]
    for linea in str(valor or "").replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        linea = linea.strip()
        prefijo = "".join(ap for _n, ap in abiertas)
        for m in RE_ETIQUETA_HTML.finditer(linea):
            nombre, entero = m.group(1).lower(), m.group(0)
            if nombre not in ETIQUETAS_FORMATO:
                continue
            if entero.startswith("</"):
                for k in range(len(abiertas) - 1, -1, -1):
                    if abiertas[k][0] == nombre:
                        del abiertas[k]
                        break
            elif not entero.endswith("/>"):
                abiertas.append((nombre, entero))
        if not RE_ETIQUETA_HTML.sub("", linea).strip():
            continue                          # línea vacía (o solo etiquetas)
        cierre = "".join("</%s>" % n for n, _ap in reversed(abiertas))
        parrafos.append(colgar_vineta(prefijo + linea + cierre))
    return parrafos


def nUm(x):
    """Número con coma decimal y sin decimales inútiles: 1.0 → "1"; 0.33 → "0,33"."""
    r = round(float(x), 2)
    entero = int(r)
    return (str(entero) if r == entero else ("%.2f" % r).rstrip("0").rstrip(".")).replace(".", ",")


def resumen(texto, largo=60):
    """Primera línea recortada, para las listas laterales. Las etiquetas de
    formato (<b>, <mark>, <span class="fs-l">…) se quitan: en la lista
    estorban más que ayudan."""
    t = " ".join(RE_ETIQUETA_HTML.sub("", str(texto or "")).split())
    return t if len(t) <= largo else t[:largo - 1] + "…"


CAMPOS_CONFIG = [
    ("titulo", "Título del supuesto",
     "config.titulo",
     '<title> · <h1 id="inst-title"> · <h1 id="print-title-h1">',
     "Se ve como titular grande de la cabecera, en la pestaña del navegador y en la hoja "
     "de impresión. También es el nombre con el que se envían los resultados."),

    ("referencia", "Referencia / expediente",
     "config.referencia",
     '<span class="meta-pill" id="meta-referencia">',
     "Píldora pequeña de la cabecera (la última de la fila)."),

    ("ambito", "Ámbito / legislación aplicable",
     "config.ambito",
     '<span class="meta-pill" id="meta-legislacion"> · <p id="print-title-sub">',
     "Píldora de la cabecera con la normativa vigente y subtítulo de la hoja impresa."),

    ("minutos", "Tiempo por defecto (minutos)",
     "config.minutos",
     '<span class="meta-pill" id="meta-minutos"> · <span id="timer-display">',
     "Píldora «N MINUTOS» y tiempo con el que arranca el cronómetro. "
     "El alumno puede cambiarlo luego desde el panel ⚙ de la página."),

    ("logo", "Imagen del encabezado (logotipo)",
     "config.logo",
     '<img id="inst-logo" class="logo-img">',
     "Dirección de la imagen que corona la cabecera. Puede ser una dirección de "
     "internet o un archivo de la propia carpeta (por ejemplo «img/logo.png»). "
     "Si se deja vacía, no se muestra ninguna imagen."),

    ("logoAlt", "Texto alternativo de la imagen",
     "config.logoAlt",
     '<img id="inst-logo" alt="…">',
     "Lo que se lee si la imagen no carga, y lo que dicta un lector de pantalla."),

    ("organismo", "Línea del organismo",
     "config.organismo",
     '<div class="organismo" id="inst-organismo">',
     "Línea pequeña en mayúsculas que va justo encima del título, bajo el logotipo. "
     "Si se deja vacía, no se muestra."),

    ("aptoPorcentaje", "Porcentaje de puntos para ser APTO",
     "config.aptoPorcentaje",
     '<div class="score-verdict">',
     "Sobre la puntuación máxima del examen (sumando todos los bloques). Si el "
     "resultado llega a ese porcentaje, el marcador dice APTO; si no, NO APTO."),
]

CAMPOS_BLOQUE = [
    ("id", "Identificador interno del bloque",
     "bloques[].id",
     '.nav-box.blq-XX  ·  <div class="block-header" id="bhdr-XX">',
     "NO se ve en la página. Es el código (B1, B2…) con el que cada pregunta se "
     "asigna a este bloque."),

    ("titulo", "Nombre del bloque",
     "bloques[].titulo",
     '<span class="nav-group-label">  ·  <div class="block-header"> → <h3>',
     "Se ve arriba, delante de las casillas de este bloque, y en la barra que "
     "encabeza sus preguntas."),
]

CAMPOS_ENUNCIADO = [
    ("id", "Identificador interno del enunciado",
     "enunciados[].id",
     '<section class="statement" id="stmt-XX">',
     "NO se ve en la página. Es el código (E1, E2…) con el que cada pregunta se "
     "engancha a este bloque de hechos."),

    ("number", "Número de la insignia",
     "enunciados[].number",
     '<div class="exp-number">',
     "Cuadro con el número que aparece a la izquierda del título del expediente."),

    ("title", "Título del expediente",
     "enunciados[].title",
     '<div class="statement-title-block"> → <h2>',
     "Titular del bloque de hechos, encima de la narración."),

    ("ref", "Código de referencia del expediente",
     "enunciados[].ref",
     '<span class="ref"> → «REF: …»',
     "Línea pequeña bajo el título del expediente."),

    ("ambito", "Materias que abarca",
     "enunciados[].ambito",
     '<span class="ref"> → «· ÁMBITO: …»',
     "Continuación de esa misma línea pequeña."),
]
