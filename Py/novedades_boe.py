#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
QUÉ HA CAMBIADO EN EL BOE
═════════════════════════
Mira en el servicio de datos abiertos del BOE (público, gratis y sin contraseña) si ha cambiado alguna de
las leyes que se estudian, desde el 1 de enero de 2024, y lo escribe en «datos/boe-datos.js» (de junio de 2026 en adelante) y
«datos/boe-anteriores.js» (lo de antes), que es lo que enseña novedades.html.

    python Py/novedades_boe.py            lo que falte
    python Py/novedades_boe.py --todo     todo otra vez, desde cero (con las leyes de ahora, unos diez minutos)

Lo ejecuta solo, cada día, .github/workflows/novedades.yml.

Qué leyes mira: las de «Normas» (datos/normas-datos.js) y las que citan las preguntas con su número
(«RD 625/2014») aunque no estén ahí; el código de esas se busca en el BOE una vez y se guarda.

Qué pide de cada una: su «Análisis» (la última pestaña de la ley en boe.es), que dice qué norma la ha cambiado
y en qué. Si hay algo reciente pide además el índice y los artículos cambiados, para enlazarlos, saber desde
cuándo valen y qué preguntas los citan. Al final añade lo puesto a mano en el editor (Py/novedades_datos.py).

El BOE tarda unos días en poner al día el texto de una ley. Para no esperar, mira también el sumario de los últimos
días: si una disposición general dice que cambia alguna de las nuestras, sale como «pendiente de consolidar»
hasta que el «Análisis» de la ley ya la nombre.
"""
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import normas_enlaces  # noqa: E402
import novedades_datos as nd  # noqa: E402
import puente_herramientas as ph  # noqa: E402
import puente_web  # noqa: E402
from archivos import escribir_seguro  # noqa: E402

CONSOLIDADA = "https://www.boe.es/datosabiertos/api/legislacion-consolidada"
DOCUMENTO = "https://www.boe.es/diario_boe/xml.php?id="
SUMARIO = "https://www.boe.es/datosabiertos/api/boe/sumario/"
RECIENTE = 45               # días en que se vuelven a mirar los artículos: el BOE puede tardar en incorporar un cambio
DIAS_SUMARIO = 4            # hoy y los tres anteriores: el BOE dice a qué afecta una norma unas horas después de publicarla
CADA_CUANTO_ANOTAR = 7      # días: sin novedades no se toca el archivo, salvo una vez por semana (así se ve que sigue mirando)
INTENTOS, PAUSA = 4, 0.2
_ARTICULO = re.compile(r"art(?:[ií]culo|\.)? (\d+)(?: ?(bis|ter|qu[aá]ter|quinquies|sexies|septies|octies|nonies|decies))?\b", re.I)
_CAMBIA = re.compile(r"MODIFICA|DEROGA|AÑADE|SUPRIME|SUSTITUYE|PRORROGA|ACTUALIZA|DEJA|CORR|CONFORMIDAD|DESARROLLA", re.I)
_MODIFICA = re.compile(r"MODIFICA|DEROGA|AÑADE|SUPRIME|SUSTITUYE|PRORROGA|ACTUALIZA|DEJA|CORR", re.I)       # lo que cambia el texto de una ley
_VERBO = re.compile(r"\b(?:MODIFICA|DEROGA|AÑADE|SUPRIME|SUSTITUYE|PRORROGA|ACTUALIZA)\b")
_YA_MODIFICA = re.compile(r"^.*?(?:se modifica|se deroga|de modificación)|^(?!.*(?:se modifica|se deroga|de modificación)).*", re.I | re.S)      # deja lo que va detrás
_SOLO_TRAMITE = re.compile(r"^(Recurso|Cuestión|Conflicto|SE PUBLICA)", re.I)
# Cómo se citan las normas por su número → cómo se escribe aquí; y qué rangos del BOE valen para cada una
_TIPOS = [(r"real decreto[- ]ley|rd[- ]?ley|rdl", "RDL"), (r"real decreto legislativo|rd ?legislativo|rdlegv?o?|rdlg", "RDLeg"),
          (r"ley orgánica|lo", "LO"), (r"real decreto|rd", "RD"), (r"ley", "Ley"), (r"orden", "Orden")]
_RANGOS = {"RDL": ("Real Decreto-ley", "Real Decreto Legislativo"), "RDLeg": ("Real Decreto Legislativo",),      # «RDL» se usa para los dos
           "LO": ("Ley Orgánica",), "RD": ("Real Decreto",), "Ley": ("Ley",), "Orden": ("Orden",)}
_CITADA = re.compile(r"\b(%s)\s+((?:[A-Z]{2,4}/)?\d{1,4}/(?:19|20)\d{2})\b" % "|".join(t[0] for t in _TIPOS), re.I)


class NoEsta(Exception):
    """El BOE contesta que no tiene eso."""


# ── hablar con el BOE ───────────────────────────────────────────────
def pedir(url):
    """El XML de una dirección del BOE, ya leído. Lo pasajero (a ratos contesta «Server-unavailable!») se intenta otra vez."""
    for intento in range(INTENTOS):
        try:
            time.sleep(PAUSA)
            r = urllib.request.Request(url, headers={"Accept": "application/xml", "User-Agent": "novedades-legislativas"})
            with urllib.request.urlopen(r, timeout=30) as res:
                return ET.fromstring(res.read())
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raise NoEsta(url) from None
            fallo = e
        except (OSError, ET.ParseError) as e:
            fallo = e
        if intento < INTENTOS - 1:
            time.sleep(2 ** intento * 2)
    raise OSError("el BOE no contesta bien (%s)" % fallo)


def _de(e, nombre):
    """Un dato de un elemento, venga como hijo o como atributo."""
    h = e.find(nombre)
    return " ".join("".join(h.itertext()).split() if h is not None else (e.get(nombre) or "").split())


def frase(relacion, texto):
    """Lo que dice el BOE, en minúsculas y sin repetir quién lo cambia: «SE MODIFICA» + «, con efectos de…, el art. 177, por
    Real Decreto-ley 42/2026, de 24 de noviembre» → «Se modifica, con efectos de…, el art. 177»."""
    t = re.sub(r"(?:,? por|:) (?=(?:Ley|Real|Orden|Resoluci|Sentencia|Reforma|Decreto|Acuerdo)[^;]*$)[^;]*$", "", texto.replace("[sic]", ""))
    t = re.sub(r"\bSE [A-ZÁÉÍÓÚÑ]+(?: (?:SIN EFECTO|DE CONFORMIDAD|EN RELACIÓN))?|\bCORRECCIÓN\b", lambda m: m[0].lower(), relacion + " " + t)
    t = re.sub(r"\s+", " ", re.sub(r"\s+([,;.:])", r"\1", t)).strip(" .,;")
    t = re.sub(r"\b(se (?:modifica|añade|deroga|suprime))(?=(?:,[^,;]*,| con efectos[^,;]*,)? (?:los|las|determinad[oa]s)\b)", r"\1n", t)      # «se modifica los arts.»
    return (t[:1].upper() + t[1:])[:600]


def analisis(norma, pide):
    """{quién: qué dice el BOE que le hace} de las referencias posteriores de una norma."""
    res = {}
    for p in pide("%s/id/%s/analisis" % (CONSOLIDADA, norma)).iter("posterior"):
        quien, relacion = _de(p, "id_norma"), _de(p, "relacion")
        if nd.CODIGO.fullmatch(quien) and not _SOLO_TRAMITE.match(relacion):
            res.setdefault(quien, []).append(frase(relacion, _de(p, "texto")))
    return {k: ". ".join(v) for k, v in res.items()}


def indice(norma, pide):
    """[(bloque, título, AAAAMMDD en que se publicó su última redacción)]"""
    x = pide("%s/id/%s/texto/indice" % (CONSOLIDADA, norma))
    res = [(_de(b, "id"), _de(b, "titulo"), _de(b, "fecha_actualizacion")[:8]) for b in x.iter("bloque")]
    return [b for b in res if b[0] and b[1]]                  # sin título van la nota inicial y la firma


def versiones(norma, bloque, pide):
    """[(quién lo cambió, publicado, en vigor desde)] de un artículo o disposición."""
    x = pide("%s/id/%s/texto/bloque/%s" % (CONSOLIDADA, norma, bloque))
    return [(v.get("id_norma") or "", (v.get("fecha_publicacion") or "")[:8],
             (v.get("fecha_vigencia") or v.get("fecha_publicacion") or "")[:8]) for v in x.iter("version")]


def documento(codigo, pide):
    """{titulo, fecha, vigor, dice: {norma: qué le hace}, modifica: [normas], leida: si el BOE ya dice a qué afecta}
    de cualquier norma publicada, esté consolidada o no."""
    x = pide(DOCUMENTO + codigo)
    m = x.find(".//metadatos")
    if m is None or not _de(m, "titulo") or not _de(m, "fecha_publicacion"):
        raise NoEsta(codigo)
    dice, modifica = {}, []
    for a in x.iter("anterior"):
        if _MODIFICA.search(_de(a, "palabra")):
            modifica.append(a.get("referencia") or "")
        if _CAMBIA.search(_de(a, "palabra")):
            dice.setdefault(a.get("referencia") or "", []).append(" ".join([_de(a, "palabra").capitalize(), _VERBO.sub(lambda m: m[0].lower(), _de(a, "texto")).replace(" ,", ",").lstrip(", ")]))
    return {"titulo": _de(m, "titulo").rstrip("."), "fecha": _de(m, "fecha_publicacion")[:8],
            "vigor": _de(m, "fecha_vigencia")[:8], "dice": {k: ". ".join(v)[:600] for k, v in dice.items()},
            "modifica": modifica, "leida": x.find(".//anterior") is not None}


def sumario(dia, pide):
    """Los códigos de las disposiciones generales (sección I) de un día. Los días sin BOE, ninguno."""
    try:
        x = pide(SUMARIO + dia.strftime("%Y%m%d"))
    except NoEsta:
        return []
    l = [_de(i, "identificador") for s in x.iter("seccion") if s.get("codigo") == "1" for i in s.iter("item")]
    return [c for c in l if nd.CODIGO.fullmatch(c)]


def buscar(citada, pide):
    """«RD 625/2014» → su código. "" si no está consolidada, si no es del Estado o si hay más de una."""
    tipo, numero = citada.split(" ", 1)
    consulta = json.dumps({"query": {"query_string": {"query": 'numero_oficial:"%s"' % numero}}})
    x = pide(CONSOLIDADA + "?" + urllib.parse.urlencode({"query": consulta, "limit": 50}))
    hay = [_de(i, "identificador") for i in x.iter("item")
           if _de(i, "ambito") == "Estatal" and _de(i, "rango") in _RANGOS[tipo] and _de(i, "numero_oficial") == numero]
    return hay[0] if len(hay) == 1 and nd.CODIGO.fullmatch(hay[0]) else ""


# ── lo que dicen los supuestos ──────────────────────────────────────
def nombre_corto(titulo):
    """«Artículo 305. Extensión del campo…» → «Artículo 305»."""
    t = re.sub(r"^art(?:[ií]culo)?\.? (?=\d)", "Artículo ", titulo.strip("[] "), flags=re.I).split(". ")[0].rstrip(". ")
    return (t[:1].upper() + t[1:])[:90]


def numero(titulo):
    """«Artículo 305 bis» → «305 bis», como lo escriben las citas de los supuestos. "" si no es un artículo."""
    m = _ARTICULO.match(titulo.strip("[] "))
    return " ".join(x.lower().replace("á", "a") for x in m.groups() if x) if m else ""


def _a_la_vista():
    return {it["ruta"] for it in puente_web.supuestos() if it["enMenu"] and not it["oculto"]}


def citas():
    """{(norma, «305 bis»): cuántas preguntas a la vista en la web lo citan}"""
    vista, de = _a_la_vista(), {}
    for p in ph.citas_de_todos()["preguntas"]:
        if p["ruta"] in vista:
            for c in p["citas"]:
                de.setdefault((c["norma"], c["n"]), set()).add(p["texto"])      # repetida en dos supuestos cuenta una vez
    return {k: len(v) for k, v in de.items()}


def numeradas(texto):
    """Las normas que un texto cita por su número: «Real Decreto 625/2014» → {"RD 625/2014"}"""
    res = set()
    for m in _CITADA.finditer(re.sub(r"<[^>]+>", "", texto or "")):
        tipo = next(t for p, t in _TIPOS if re.fullmatch(p, " ".join(m[1].lower().split())))
        if ("/" in m[2][:5] and m[2][0].isalpha()) == (tipo == "Orden"):         # las órdenes, y solo ellas, llevan siglas delante
            res.add("%s %s" % (tipo, m[2].upper()))
    return res


def citadas():
    """Las de todas las preguntas a la vista: en el enunciado, la motivación y el consejo (una respuesta falsa puede citar cualquier cosa)."""
    vista, res = _a_la_vista(), set()
    for f, d in ph._todos():
        if "supuestos/" + f.name in vista:
            for p in d["preguntas"]:
                res |= numeradas(" ; ".join(p.get(k) or "" for k in ("law", "tip", "q")))
    return sorted(res)


# ── el trabajo ──────────────────────────────────────────────────────
def _orden(codigo):
    return tuple(int(x) for x in codigo.split("-")[2:])


class Mirada:
    def __init__(self, antes, normas, cuantas, a_mano, pide, hoy, todo):
        self.pide, self.cuantas, self.a_mano, self.fallos = pide, cuantas, a_mano, []
        self.hoy, self.tope = hoy, nd.DESDE
        self.reciente = (hoy - timedelta(days=RECIENTE)).strftime("%Y%m%d")
        self.puestas = [k for k, v in a_mano.items() if v.get("puesta")]
        self.previo, self.antes = antes, {"novedades": {}, "citadas": {}} if todo else antes
        self.siglas = {n["boe"]: n["siglas"][0] for n in normas}
        self.fichas = {}                     # código → {titulo, fecha, vigor}
        self.cambia = {}                     # código → {norma: {"dice", "nueva", "arts": {bloque: [nombre, vigor, número]}}}
        self.posicion = {}
        self.numeros = {c: n["boe"] for n in normas for s in n["siglas"] for c in numeradas(s)}      # «RD 84/1996» → código

    def ficha(self, codigo):
        """Título y fechas de una norma: lo que ya se sabía o lo que diga el BOE."""
        if codigo not in self.fichas:
            x = self.antes["novedades"].get(codigo)
            self.fichas[codigo] = {k: x.get(k, "") for k in ("titulo", "fecha", "vigor")} if x and x.get("titulo") else documento(codigo, self.pide)
        return self.fichas[codigo]

    def poner(self, codigo, norma):
        return self.cambia.setdefault(codigo, {}).setdefault(norma, {"arts": {}})

    def resolver(self, numeros):
        """El código de las citadas por su número que no están en «Normas»."""
        res = {}
        for c in numeros:
            codigo = self.antes["citadas"].get(c)
            if codigo is None or not codigo and int(c[-4:]) >= self.hoy.year - 1:       # una reciente puede no estar todavía
                try:
                    codigo = buscar(c, self.pide)
                except (OSError, NoEsta) as e:
                    self.fallos.append((c, str(e)))
                    continue
            res[c] = codigo
            if codigo and codigo not in normas_enlaces.DEROGADAS:
                self.numeros.setdefault(c, codigo)
                self.siglas.setdefault(codigo, c)
        return res

    def norma(self, norma):
        """Todo lo que le ha pasado a una norma desde nd.DESDE."""
        antes = {k: c for k, x in self.antes["novedades"].items() for c in x["cambia"] if c["norma"] == norma}
        dicen, nuevo = analisis(norma, self.pide), False
        for codigo in sorted((k for k in dicen if _orden(k)[0] >= int(self.tope[:4])), key=_orden, reverse=True):
            fecha = self.ficha(codigo)["fecha"]
            if fecha < self.tope:
                break                                          # van en orden: las demás son más antiguas
            c = self.poner(codigo, norma)
            c["dice"], c["arts"] = dicen[codigo], {a[0]: a[1:4] for a in antes.get(codigo, {}).get("arts", [])}
            nuevo = nuevo or codigo not in antes or fecha >= self.reciente
        if _orden(norma)[0] >= int(self.tope[:4]) and self.ficha(norma)["fecha"] >= self.tope:
            self.poner(norma, norma)["nueva"] = True
        if nuevo:
            self.articulos(norma)

    def articulos(self, norma):
        """Qué artículos ha cambiado cada una. Se mira uno a uno, y no «desde la última vez», porque la fecha del índice es la de
        publicación: puede entrar hoy un cambio publicado antes que otro que ya estaba."""
        bloques = indice(norma, self.pide)
        self.posicion[norma] = {b[0]: i for i, b in enumerate(bloques)}
        desde = max(self.tope, self.fichas[norma]["fecha"] + "0" if norma in self.cambia.get(norma, {}) else "")      # la redacción original no es un cambio
        ya = {(i, self.fichas[k]["fecha"]) for k, de in self.cambia.items() for i in de.get(norma, {"arts": {}})["arts"]}
        for ident, titulo, fecha in bloques:
            if fecha < desde or (ident, fecha) in ya:
                continue
            try:
                vs = versiones(norma, ident, self.pide)
            except NoEsta:
                continue
            for quien, publicado, vigor in vs:
                if publicado >= self.tope and quien != norma and nd.CODIGO.fullmatch(quien):
                    self.ficha(quien)
                    self.poner(quien, norma)["arts"][ident] = [nombre_corto(titulo), vigor, numero(titulo)]

    def sin_consolidar(self):
        """Lo publicado estos días, y lo que ya se anotó, que cambia una de las nuestras y todavía no está en su «Análisis»."""
        miradas = set()
        try:
            for hace in range(DIAS_SUMARIO):
                for codigo in sumario(self.hoy - timedelta(days=hace), self.pide):
                    try:
                        d = documento(codigo, self.pide)
                    except NoEsta:
                        continue                               # recién publicada, sin su ficha todavía
                    miradas.add(codigo)
                    # El mismo día puede no decir aún a qué afecta: mientras tanto, lo que nombre el título
                    del_titulo = [] if d["leida"] or _SOLO_TRAMITE.match(d["titulo"]) else [self.numeros.get(n) for n in numeradas(_YA_MODIFICA.sub("", d["titulo"]))]
                    for norma in d["modifica"] or del_titulo:
                        self.pendiente(codigo, norma, d["dice"].get(norma, ""), d)
        except OSError as e:
            self.fallos.append(("Sumario del BOE", str(e)))
        for codigo, x in self.antes["novedades"].items():      # si en mes y medio el BOE no la ha incorporado, es que no tocaba el texto
            for c in x["cambia"]:
                if c.get("pendiente") and codigo not in miradas and x["fecha"] >= self.reciente:
                    self.pendiente(codigo, c["norma"], c.get("dice", ""), x)

    def pendiente(self, codigo, norma, dice, ficha):
        if norma in self.siglas and norma not in self.cambia.get(codigo, {}):
            self.fichas.setdefault(codigo, {k: ficha[k] for k in ("titulo", "fecha", "vigor")})
            self.poner(codigo, norma).update(dice=dice, pendiente=True)

    def dejar(self, norma):
        """No se ha podido mirar: se queda lo que hubiera."""
        for de in self.cambia.values():
            de.pop(norma, None)
        for codigo, x in self.previo["novedades"].items():
            for c in x["cambia"]:
                if c["norma"] == norma and x["fecha"] >= self.tope:
                    self.fichas.setdefault(codigo, {k: x.get(k, "") for k in ("titulo", "fecha", "vigor")})
                    self.cambia.setdefault(codigo, {})[norma] = dict(c, arts={a[0]: a[1:4] for a in c["arts"]})

    def puesta(self, codigo):
        """Una puesta a mano: a cuáles de las nuestras cambia lo dice ella misma, aunque el BOE aún no las haya puesto al día."""
        x = self.antes["novedades"].get(codigo) or {}
        if x.get("puesta") and codigo not in self.fichas:
            self.ficha(codigo)
            for c in x["cambia"]:
                if c["norma"] in self.siglas:
                    self.poner(codigo, c["norma"]).setdefault("dice", c.get("dice", ""))
        elif not x.get("puesta") or codigo not in self.cambia:
            d = documento(codigo, self.pide)
            self.fichas[codigo] = d
            for norma, dice in d["dice"].items():
                if norma in self.siglas:
                    self.poner(codigo, norma).setdefault("dice", dice)
        self.cambia.setdefault(codigo, {})

    def novedades(self):
        res = {}
        for codigo, de in self.cambia.items():
            if not de and codigo not in self.puestas:
                continue
            f, cambia = self.fichas[codigo], []
            for norma in (n for n in self.siglas if n in de):
                c, orden = de[norma], self.posicion.get(norma, {})
                x = {"norma": norma, "sigla": self.siglas[norma]}
                x.update({k: c[k] for k in ("dice", "nueva", "pendiente") if c.get(k)})
                x["arts"] = [[i] + a + [self.cuantas.get((norma, a[2]), 0) if a[2] else 0]
                             for i, a in sorted(c["arts"].items(), key=lambda y: orden.get(y[0], 0))]
                cambia.append(x)
            n = res[codigo] = {"titulo": f["titulo"], "fecha": f["fecha"], "vigor": f["vigor"], "cambia": cambia}
            n.update(nd.de_la_web(self.a_mano.get(codigo, {})))
        return res


def mirar(antes, normas, cuantas, a_mano=None, numeros=(), pide=pedir, hoy=None, todo=False):
    """→ (lo de ahora, [(qué, por qué no se ha podido mirar)], cuántas normas han fallado del todo)"""
    hoy = hoy or date.today()
    m, mal = Mirada(antes, normas, cuantas, a_mano or {}, pide, hoy, todo), 0
    de_normas = list(m.siglas)
    citadas_ = m.resolver(numeros)
    for norma in list(m.siglas):
        try:
            m.norma(norma)
        except (OSError, NoEsta) as e:
            m.dejar(norma)
            if norma in de_normas or not isinstance(e, NoEsta):
                m.fallos.append((m.siglas[norma], str(e) if not isinstance(e, NoEsta) else "el BOE no la tiene consolidada"))
                mal += norma in de_normas
    m.sin_consolidar()
    for codigo in m.puestas:
        try:
            m.puesta(codigo)
        except (OSError, NoEsta) as e:
            m.fallos.append((codigo, "puesta a mano, no se ha encontrado en el BOE (%s)" % e))
    return {"mirado": hoy.isoformat(), "citadas": citadas_, "solo": nd.con_solo(m.a_mano), "partes": nd.partes(m.a_mano),
            "fuera": sorted(set(nd.fuera(m.a_mano, normas, m.siglas)) | (set(normas_enlaces.DEROGADAS) & set(citadas_.values()))), "novedades": m.novedades()}, m.fallos, mal


def hay_que_escribir(antes, ahora):
    if dict(antes, mirado="") != dict(ahora, mirado=""):
        return True
    try:
        return (date.fromisoformat(ahora["mirado"]) - date.fromisoformat(antes["mirado"])).days >= CADA_CUANTO_ANOTAR
    except ValueError:
        return True


def main(args):
    antes = nd.leer_robot(ph.RAIZ, todo=True)
    normas = [n for n in normas_enlaces.leer()[1] if nd.CODIGO.fullmatch(n["boe"])]
    a_mano = nd.leer_a_mano(normas_enlaces.ARCHIVO.read_text(encoding="utf-8"))
    ahora, fallos, mal = mirar(antes, normas, citas(), a_mano, citadas(), todo="--todo" in args)
    for quien, motivo in fallos:
        print("::warning::%s: %s" % (quien, motivo))
    if normas and mal == len(normas):
        print("::error::No se ha podido mirar ninguna norma: no se toca nada.")
        return 1
    if not hay_que_escribir(antes, ahora):
        print("Sin novedades.")
        return 0
    for archivo, texto in zip((nd.AUTOMATICO, nd.ANTERIORES), nd.partir(ahora)):
        escribir_seguro(ph.RAIZ / archivo, texto)
    print("Escrito %s: %d novedades, mirando %d normas y %d citadas en los supuestos." % (
        nd.AUTOMATICO, len(ahora["novedades"]), len(normas), sum(bool(x) for x in ahora["citadas"].values())))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
