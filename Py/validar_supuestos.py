#!/usr/bin/env python3
"""
VALIDADOR DE SUPUESTOS Y DEL MENÚ
Comprueba, sin abrir el navegador, que los supuestos de la carpeta «supuestos/» y
el menú (supuestos-datos.js) están bien. No necesita instalar nada.

    python Py/validar_supuestos.py            revisa todo el proyecto
    python Py/validar_supuestos.py T2I 0      solo esos supuestos
    python Py/validar_supuestos.py --plantillas   incluye las plantillas de Py/

Salida: ERROR = hay que arreglarlo (el programa termina con código 1)
        AVISO = conviene mirarlo, pero no impide publicar
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import menu_datos  # noqa: E402  (va junto a este archivo)
import revision  # noqa: E402
RE_JSON = re.compile(r'<script\b[^>]*\bid=["\']datos-supuesto["\'][^>]*>(.*?)</script>', re.S | re.I)
RE_MOTOR = re.compile(r'<meta\s+name=["\']motor-plantilla["\']\s+content=["\'](\d+)["\']', re.I)
RE_REFS = re.compile(r'(?:href|src)=["\']([^"\']+)["\']', re.I)
# Archivos que todo supuesto debe enlazar (en este orden relativo)
OBLIGATORIOS = ["css/base-supuesto.css", "js/motor-supuesto.js", "css/tema-supuesto.css", "js/prefs.js", "js/pwa.js", "datos/normas-datos.js",
                "config/telemetria-config.js", "js/app-supuesto.js", "js/app-uso.js", "js/app-subrayado.js", "css/subrayado.css", "js/app-telemetria.js", "js/app-impugnar.js", "config/impugnaciones-config.js"]

errores, avisos = [], []


def err(donde, msg):
    errores.append("ERROR  %s: %s" % (donde, msg))


def aviso(donde, msg):
    avisos.append("AVISO  %s: %s" % (donde, msg))


def validar_supuesto(ruta, motor_actual):
    nom = ruta.name
    html = ruta.read_text(encoding="utf-8")
    m = RE_JSON.search(html)
    if not m:
        err(nom, "no tiene el bloque de datos <script id=\"datos-supuesto\">")
        return None
    try:
        d = json.loads(m.group(1))
    except ValueError as e:
        err(nom, "el bloque de datos no es JSON válido (%s)" % e)
        return None

    mt = RE_MOTOR.search(html)
    motor = int(mt.group(1)) if mt else 0
    if motor < motor_actual and "noeditor" not in nom:
        aviso(nom, "usa el motor %d y la plantilla actual es la %d (ábrelo en el editor y guárdalo para ponerlo al día)" % (motor, motor_actual))

    # enlaces del <head> y del final de la página
    refs = RE_REFS.findall(html)
    for o in OBLIGATORIOS:
        if not any(r.endswith(o) for r in refs):
            err(nom, "falta enlazar %s (el diseño y las funciones nuevas no funcionarán)" % o)
    for r in refs:
        if re.match(r"^(https?:|//|#|mailto:|data:)", r) or r.startswith(("javascript:",)):
            continue
        if not (ruta.parent / r.split("?")[0].split("#")[0]).exists():
            err(nom, "el archivo enlazado «%s» no existe" % r)

    # Las reglas de los datos son las mismas que usa el editor (Py/revision.py).
    for h in revision.revisar(d, carpeta=ruta.parent):
        donde = nom if h.pregunta is None else "%s, pregunta %d" % (nom, h.pregunta + 1)
        texto = re.sub(r"^Pregunta \d+: ", "", h.texto)
        (err if h.nivel == "error" else aviso)(donde, texto[:1].lower() + texto[1:])

    # Ninguna pregunta debe mostrar menos de 4 opciones en el examen
    # (ni por tener menos opciones escritas ni por un «respuestas» que las recorte).
    glob_r = int((d.get("config") or {}).get("respuestas") or 0)
    if 0 < glob_r < 4:
        err(nom, "config.respuestas = %d: el examen mostraría menos de 4 opciones" % glob_r)
    for i, p in enumerate(d.get("preguntas") or [], 1):
        opciones = [o for o in (p.get("a") or []) if str(o).strip()]
        r = int(p.get("respuestas") or 0) or glob_r or len(opciones)
        if min(r, len(opciones)) < 4:
            err("%s, pregunta %d" % (nom, i),
                "solo se mostrarían %d opciones (tiene %d escritas, respuestas = %s); deben verse 4"
                % (min(r, len(opciones)), len(opciones), p.get("respuestas")))

    env = d.get("envio") or {}
    if not str(env.get("url", "")).startswith("https://docs.google.com/forms/"):
        aviso(nom, "envio.url no apunta a un formulario de Google (no se enviarán resultados)")
    return d, html


def validar_menu(supuestos):
    ruta = RAIZ / "datos" / "supuestos-datos.js"
    if not ruta.exists():
        err("supuestos-datos.js", "no existe")
        return
    try:
        menu = menu_datos.leer(ruta.read_text(encoding="utf-8"))
    except ValueError as e:
        err("supuestos-datos.js", str(e))
        return
    fichas = [(it, "examenes" if it["seccion"] == "examenes" else "%s/%s" % (it["seccion"], it["grupo"]))
              for it in menu_datos.aplanar(menu)]
    archivos = Counter(f["archivo"] for f, _ in fichas)
    refs = Counter(f.get("ref") for f, _ in fichas)
    for f, donde in fichas:
        a = f.get("archivo", "")
        p = "menú, %s (%s)" % (a, donde)
        for campo in ("archivo", "letra", "ref", "titulo", "desc"):
            if not str(f.get(campo, "")).strip():
                err(p, "falta «%s» (ábrelo en supuestos-datos.js, busca «%s» y rellena ese campo)" % (campo, a or "la línea sin archivo"))
        if archivos[a] > 1:
            err(p, "aparece más de una vez en el menú")
        if refs[f.get("ref")] > 1:
            aviso(p, "otra tarjeta tiene la misma referencia «%s»" % f.get("ref"))
        if len(str(f.get("letra", ""))) > 4:
            aviso(p, "el texto del círculo («%s») tiene más de 4 caracteres" % f.get("letra"))
        if not (RAIZ / "supuestos" / (a + ".html")).exists():
            err(p, "no existe supuestos/%s.html: o el nombre de «archivo» en supuestos-datos.js está mal escrito o falta subir ese .html a la carpeta supuestos/" % a)
        elif a in supuestos:
            d = supuestos[a][0]
            n = len(d.get("preguntas") or [])
            mm = re.search(r"(\d+)\s+preguntas", f.get("desc", ""))
            if mm and int(mm.group(1)) != n:
                aviso(p, "la descripción dice %s preguntas y el supuesto tiene %d" % (mm.group(1), n))
            mm = re.search(r"(\d+)\s+minutos", f.get("desc", ""))
            mi = (d.get("config") or {}).get("minutos")
            if mm and mi and float(mm.group(1)) != float(mi):
                aviso(p, "la descripción dice %s minutos y el supuesto tiene %s" % (mm.group(1), mi))
    en_menu = set(archivos)
    for a in sorted(supuestos):
        if a not in en_menu and (RAIZ / "supuestos" / (a + ".html")).exists():
            aviso(a + ".html", "no está en el menú: ejecuta «python Py/editor_supuestos.py --alta» para darlo de alta, o copia una línea en supuestos-datos.js")


def validar_sw():
    ruta = RAIZ / "sw.js"
    if not ruta.exists():
        err("sw.js", "no existe")
        return
    t = ruta.read_text(encoding="utf-8")
    m = re.search(r"const PRECACHE_BASE = \[(.*?)\];", t, re.S)
    if not m:
        err("sw.js", "no encuentro la lista PRECACHE_BASE")
        return
    lista = re.findall(r'"([^"]+)"', m.group(1))
    if "importScripts" not in t or "datos/supuestos-datos.js" not in t:
        err("sw.js", "debe cargar supuestos-datos.js con importScripts para guardar los supuestos sin conexión")
    for r in lista:
        if r != "./" and not (RAIZ / r).exists():
            err("sw.js", "PRECACHE incluye «%s», que no existe (la app no se instalaría)" % r)
    ya = {"supuestos/" + a + ".html" for a in menu_datos.archivos_del_menu(menu_datos.leer(
        (RAIZ / "datos" / "supuestos-datos.js").read_text(encoding="utf-8")))} if (RAIZ / "datos" / "supuestos-datos.js").exists() else set()
    for rel in ["index.html", "mi-estudio.html", "resultados/resultados.html"]:
        if (RAIZ / rel).exists() and rel not in lista:
            aviso("sw.js", "PRECACHE no incluye %s (no estará disponible sin conexión hasta visitarlo)" % rel)
    for p in sorted((RAIZ / "supuestos").glob("*.html")):
        rel = p.relative_to(RAIZ).as_posix()
        if rel not in ya:
            aviso("sw.js", "%s no está en el menú, así que tampoco se guarda sin conexión" % rel)
    for p in ["css/base-supuesto.css", "css/tema-supuesto.css", "css/tema-menu.css", "css/tema-resultados.css", "js/prefs.js", "js/pwa.js",
              "js/app-supuesto.js", "js/motor-supuesto.js", "js/app-uso.js", "js/app-subrayado.js", "css/subrayado.css", "js/app-menu.js", "js/app-estudio.js", "js/app-telemetria.js", "datos/normas-datos.js",
              "config/telemetria-config.js", "datos/supuestos-datos.js"]:
        if (RAIZ / p).exists() and p not in lista:
            aviso("sw.js", "PRECACHE no incluye %s" % p)
    fu = RAIZ / "fuentes" / "fuentes.css"
    if fu.exists():
        for u in re.findall(r"url\(([^)]+)\)", fu.read_text(encoding="utf-8")):
            if not (fu.parent / u.strip("'\"")).exists():
                err("fuentes/fuentes.css", "la fuente «%s» no existe" % u)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    con_plantillas = "--plantillas" in sys.argv
    plantilla = RAIZ / "Py" / "supuesto_plantilla_python.html"
    motor_actual = 0
    if plantilla.exists():
        mm = RE_MOTOR.search(plantilla.read_text(encoding="utf-8"))
        motor_actual = int(mm.group(1)) if mm else 0
    archivos = sorted((RAIZ / "supuestos").glob("*.html"))
    if args:
        quiere = {("supuesto_" + a if not a.startswith("supuesto_") else a) for a in args}
        archivos = [a for a in archivos if a.stem in quiere]
    if con_plantillas:
        archivos += sorted((RAIZ / "Py").glob("supuesto_plantilla_*.html"))
    resultados = {}
    for a in archivos:
        r = validar_supuesto(a, motor_actual)
        if r:
            resultados[a.stem] = r
    if not args:
        validar_menu(resultados)
        validar_sw()
    for linea in errores + avisos:
        print(linea)
    print("\n%d supuestos revisados · %d errores · %d avisos" % (len(archivos), len(errores), len(avisos)))
    return 1 if errores else 0


if __name__ == "__main__":
    sys.exit(main())
