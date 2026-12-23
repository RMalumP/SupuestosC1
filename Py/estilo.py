# -*- coding: utf-8 -*-
"""
REPASO DE ESTILO  (sin ventana)
═══════════════════════════════
Lo que se escapa al escribir y no es un error de datos: espacios de más, comillas de tres clases, tildes que
faltan, palabras repetidas, respuestas con punto y sin punto, signos sin cerrar y la correcta que se adivina
por ser mucho más larga; y los títulos escritos todo en mayúsculas. Lo usa el editor de la web (puente_herramientas.py).

    revisar(datos)         →  [{ruta, donde, regla, antes, despues}]     «despues» es None si hay que arreglarlo a mano
    corregir(datos, solo)  →  cuántos textos ha cambiado                 solo: [[ruta, regla]…] o None (todo)
    Los títulos en mayúsculas los propone, pero el editor no los marca: hay que mirar que los nombres queden bien.

Solo se toca el texto que se lee: las etiquetas HTML se quedan como están.
"""
import re

from herramientas_datos import RE_TAG, poner_en, sitios

REGLAS = {"espacios": "Espacios de más", "comillas": "Comillas «españolas»", "tildes": "Tildes que faltan",
          "repetidas": "Palabras repetidas", "punto": "Unas respuestas con punto final y otras sin él",
          "mayusculas": "Títulos todo en mayúsculas", "cierre": "Signos sin abrir o sin cerrar", "larga": "La correcta se adivina: es mucho más larga"}
A_MANO = ("cierre", "larga")

_TILDES = {}
for _p in ("artículo artículos régimen también según día días además después través ningún algún así aquí número números "
           "máximo máxima máximos máximas mínimo mínima mínimos mínimas único única únicos únicas jurídico jurídica jurídicos "
           "jurídicas económico económica económicos económicas código códigos cónyuge cónyuges víctima víctimas crédito "
           "créditos interés línea líneas público pública públicos públicas técnico técnica médico médica periódica "
           "autónomo autónoma autónomos autónomas podrá podrán tendrá tendrán deberá deberán habrá estará estarán").split():
    _TILDES[_p.translate(str.maketrans("áéíóú", "aeiou"))] = _p
for _p in ("publico publica publicos publicas").split():      # también son del verbo «publicar»
    _TILDES.pop(_p, None)
_PALABRA = re.compile(r"[^\W\d_]+")
_ION = re.compile(r"^(.*[csCS])([iI])([oO])([nN])$")


def _trozos(html):
    """El texto partido en [visible, etiqueta, visible, …]."""
    return re.split(r"(<[^<>]*>)", html)


def _en_lo_visible(html, fn):
    t = _trozos(html)
    return "".join(x if i % 2 else fn(x) for i, x in enumerate(t))


def _espacios(html):
    antes = ""                     # cómo acaba lo de antes de la etiqueta: «la <b>ley</b> , que»

    def uno(t):
        nonlocal antes
        t = re.sub(r" {2,}", " ", t)
        if antes and re.match(r"[\w)»%€]", antes):
            t = re.sub(r"^ +(?=[,;:.)»?!](?![.\d]))", "", t)
        antes = t[-1:] or antes
        t = re.sub(r"(?<=[\w)»%€]) +(?=[,;:.)»?!](?![.\d]))", "", t)
        return re.sub(r"(?<=[«(¿¡]) +", "", t)
    return _en_lo_visible(html, uno)


def _comillas(html):
    visible = RE_TAG.sub("", html)
    if visible.count('"') % 2 or visible.count("“") != visible.count("”"):
        return html
    dentro, abierta = 0, []

    def uno(t):
        nonlocal dentro
        res = []
        for c in t:
            if c == "«":
                dentro += 1
            elif c == "»":
                dentro -= 1
            elif c == "“" or (c == '"' and not (abierta and abierta[-1][0] == '"')):
                abierta.append((c, dentro > 0))
                c = "“" if dentro > 0 else "«"
            elif c in '"”' and abierta:
                c = "”" if abierta.pop()[1] else "»"
            res.append(c)
        return "".join(res)
    return _en_lo_visible(html, uno)


def _como(modelo, palabra):
    return palabra.upper() if modelo.isupper() else palabra[0].upper() + palabra[1:] if modelo[0].isupper() else palabra


def _tildes(html):
    def palabra(m):
        p = m.group(0)
        if p.lower() in _TILDES:
            return _como(p, _TILDES[p.lower()])
        x = _ION.match(p)
        return x.group(1) + x.group(2) + ("Ó" if x.group(3) == "O" else "ó") + x.group(4) if x and len(p) > 4 else p
    return _en_lo_visible(html, lambda t: _PALABRA.sub(palabra, t))


def _repetidas(html):
    return _en_lo_visible(html, lambda t: re.sub(r"\b([a-záéíóúüñ]{2,}) +\1\b", r"\1", t))


def _con_punto(html, poner):
    if poner:
        return html.rstrip() + "."
    return re.sub(r"\.((?:<[^<>]*>|\s)*)$", r"\1", html)


_ABREVIADO = re.compile(r"(?:\b(?:etc|art|arts|núm|S\.[A-Z]|[A-Z])|\.)\.$")
_ARREGLOS = {"comillas": _comillas, "espacios": _espacios, "tildes": _tildes, "repetidas": _repetidas}


def _puntos(datos):
    """{ruta de la respuesta: texto corregido} de las que no terminan como la mayoría de las de su pregunta."""
    res = {}
    for n, q in enumerate(datos["preguntas"]):
        fines = [RE_TAG.sub("", t).rstrip() for t in q["a"]]
        con = [t.endswith(".") for t in fines]
        if len(fines) < 3 or not all(fines) or sum(con) * 2 == len(con) or all(con) or not any(con):
            continue
        poner = sum(con) * 2 > len(con)
        for k, t in enumerate(fines):
            if con[k] != poner and (t[-1] not in ":;?!…" if poner else not _ABREVIADO.search(t)):
                res[("preguntas", n, "a", k)] = _con_punto(q["a"][k], poner)
    return res


# ── títulos todo en mayúsculas ──
# Lo que sigue en mayúsculas: siglas que se leen como una palabra, números romanos, lo que no tiene vocales (LGSS, RD…) y una
# letra suelta al final («Parte B»). Lo demás se escribe como en el resto del supuesto: «Alcántara», «Seguridad Social».
_SIGLAS = set("IT IP IPA IPT IPP GI IMV BOE SEPE INSS TGSS ITSS IMSERSO ISM TRLGSS LGSS LISOS LEC LECO LPAC LRJS ET EBEP TREBEP CE RETA REA "
              "SETA AT EP ERE ERTE FOGASA MEI SMI IPREM IPC IRPF IVA CNAE CCC NAF DNI NIE NIF UE EEE ETT MUFACE ISFAS MUGEJU SOVI TS TC".split())


def _en_mayusculas(html):
    letras = [c for c in RE_TAG.sub("", html) if c.isalpha()]
    return len(letras) > 3 and all(c.isupper() for c in letras)


def _como_se_escribe(datos):
    """{palabra en minúsculas: «Alcántara»} con las que, en mitad de una frase, van siempre con mayúscula."""
    propias, corrientes = {}, set()
    for _ruta, _donde, t in sitios(datos):
        t = RE_TAG.sub("", t or "")
        if _en_mayusculas(t):
            continue
        for m in _PALABRA.finditer(t):
            p = m.group(0)
            if p[0].islower():
                corrientes.add(p)
            elif re.search(r"[\w,;] $", t[max(0, m.start() - 2):m.start()]):
                propias.setdefault(p.lower(), p)
    return {k: v for k, v in propias.items() if k not in corrientes and len(k) > 1}


def _normal(html, propias):
    empieza = True

    def palabra(m):
        nonlocal empieza
        p, min_, antes, sigue = m.group(0), m.group(0).lower(), m.string[:m.start()].rstrip(), m.string[m.end():]
        inicio = empieza or antes[-1:] in (".", "·", "?", "!", "|", "—")
        empieza = False
        if len(p) == 1 and min_ in "aeouy" and re.match(r"\s+\w", sigue):
            q = min_
        elif len(p) == 1 or p in _SIGLAS or re.fullmatch(r"[IVX]+", p) or not re.search(r"[AEIOUÁÉÍÓÚÜY]", p):
            return p
        else:
            q = propias.get(min_, min_)
        # «seguridad social» es corriente en «altas a la Seguridad Social»: se mira la pareja
        if min_ == "seguridad" and re.match(r"\s+SOCIAL\b", sigue) or min_ == "social" and antes.endswith("SEGURIDAD"):
            q = min_.capitalize()
        return q[0].upper() + q[1:] if inicio else q
    return _en_lo_visible(html, lambda t: _PALABRA.sub(palabra, t))


def _mayusculas(datos):
    """{ruta del título: cómo queda} de los que están escritos todo en mayúsculas."""
    l = [(ruta, t) for ruta, _donde, t in sitios(datos) if t and ruta[-1] in ("titulo", "title") and _en_mayusculas(t)]
    propias = _como_se_escribe(datos) if l else {}
    return {ruta: n for ruta, t in l for n in [_normal(t, propias)] if n != t}


_LETRA = re.compile(r"(?:^|[\s.,;:«“/(-])\w{1,3}[.ºª]{0,2}\)")         # «a)», «1.º)», «147.2.c)»: puede cerrar un paréntesis o no


def _cierre(html):
    """¿Queda algún signo sin su pareja? Los paréntesis de «a)» y «305.2.b)» no la necesitan."""
    t = RE_TAG.sub("", html)
    abren, cierran, letras = t.count("("), t.count(")"), len(_LETRA.findall(t))
    return any(t.count(a) != t.count(b) for a, b in ("¿?", "¡!", "«»")) or not cierran - letras <= abren <= cierran


def _larga(q):
    largos = [len(RE_TAG.sub("", t)) for t in q["a"]]
    if len(q["correctas"]) != 1 or len(largos) < 3:
        return False
    c = q["correctas"][0]
    return largos[c] >= max(largos[:c] + largos[c + 1:]) + 40 and largos[c] >= 1.8 * max(largos[:c] + largos[c + 1:])


def _trozo(antes, despues):
    """Lo que cambia, con unas palabras alrededor."""
    a, b = RE_TAG.sub("", antes), RE_TAG.sub("", despues)
    i = next((k for k, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
    j = next((k for k in range(min(len(a), len(b)) - i) if a[-1 - k] != b[-1 - k]), min(len(a), len(b)) - i)
    desde, sigue = max(0, i - 40), min(j, 30)
    corta = lambda t: ("…" if desde else "") + t[desde:len(t) - j + sigue].replace("\n", " ") + ("…" if j > sigue else "")   # noqa: E731
    return tuple(t if len(t) <= 200 else t[:199] + "…" for t in (corta(a), corta(b)))


def revisar(datos):
    res = []
    puntos, titulos = _puntos(datos), _mayusculas(datos)
    for ruta, donde, texto in sitios(datos):
        if not texto or ruta[-1] in ("date", "ref"):
            continue
        for regla, arreglo in _ARREGLOS.items():
            nuevo = arreglo(texto)
            if nuevo != texto:
                a, b = _trozo(texto, nuevo)
                res.append({"ruta": list(ruta), "donde": donde, "regla": regla, "antes": a, "despues": b})
        if ruta in puntos:
            plano = RE_TAG.sub("", texto).rstrip()
            res.append({"ruta": list(ruta), "donde": donde, "regla": "punto", "antes": "…" + plano[-40:],
                        "despues": "…" + RE_TAG.sub("", puntos[ruta]).rstrip()[-41:]})
        if ruta in titulos:
            res.append({"ruta": list(ruta), "donde": donde, "regla": "mayusculas", "antes": RE_TAG.sub("", texto), "despues": RE_TAG.sub("", titulos[ruta])})
        if _cierre(texto):
            res.append({"ruta": list(ruta), "donde": donde, "regla": "cierre", "antes": RE_TAG.sub("", texto)[:140], "despues": None})
    for n, q in enumerate(datos["preguntas"]):
        if _larga(q):
            c = q["correctas"][0]
            res.append({"ruta": ["preguntas", n, "a", c], "donde": "P%d · opción %s" % (n + 1, "ABCDEFG"[c]), "regla": "larga",
                        "antes": RE_TAG.sub("", q["a"][c])[:140], "despues": None})
    orden = list(REGLAS)
    return sorted(res, key=lambda x: orden.index(x["regla"]))


def corregir(datos, solo=None):
    quiere = None if solo is None else {(tuple(r), regla) for r, regla in solo}
    vale = lambda ruta, regla: quiere is None or (ruta, regla) in quiere   # noqa: E731
    n = 0
    for ruta, _donde, texto in list(sitios(datos)):
        if not texto or ruta[-1] in ("date", "ref"):
            continue
        nuevo = texto
        for regla, arreglo in _ARREGLOS.items():
            if vale(ruta, regla):
                nuevo = arreglo(nuevo)
        if nuevo != texto:
            poner_en(datos, ruta, nuevo)
            n += 1
    for regla, arreglo in (("punto", _puntos), ("mayusculas", _mayusculas)):
        for ruta, nuevo in arreglo(datos).items():
            if vale(ruta, regla):
                poner_en(datos, ruta, nuevo)
                n += 1
    return n
