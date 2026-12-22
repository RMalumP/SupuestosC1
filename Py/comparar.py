#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
RESUMEN PARA COMPARARSE CON LOS DEMÁS
═════════════════════════════════════
Lee el detalle de los exámenes corregidos (la hoja de Google) y escribe «datos/comparar-datos.js»,
que usa js/app-comparar.js al corregir: «Esta la acertó el 43 %», «Has superado a 6 de cada 10».

    python Py/comparar.py               baja la hoja y escribe el resumen
    python Py/comparar.py hoja.csv      con la hoja ya bajada

Lo ejecuta solo, cada semana, .github/workflows/comparar.yml. Solo guarda cuentas, nunca lo que
contestó cada uno, y solo de los supuestos con MINIMO exámenes o más.
"""
import json
import math
import re
import sys
import urllib.request
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import puente_herramientas as ph  # noqa: E402
import respuestas_datos  # noqa: E402

HOJA = ("https://docs.google.com/spreadsheets/d/19HZy6JZlljrvuEWdryuxWFqGHMf15qjsCVFe6OvLtLo"
        "/gviz/tq?tqx=out:csv&headers=1&gid=1312786762")
ARCHIVO = "datos/comparar-datos.js"
MINIMO = 20             # exámenes: con menos, un tanto por ciento no dice nada (y se podría saber de quién es)
MINIMO_PREGUNTA = 10    # respuestas a una pregunta
CABECERA = """/* CÓMO LES HA IDO A LOS DEMÁS · lo escribe Py/comparar.py cada semana con los exámenes corregidos.
   Solo cuentas, de los supuestos con %d exámenes o más. En cada uno:
   n: exámenes · notas: {tanto por ciento: cuántos} · preguntas: {huella del enunciado: [aciertos, respuestas]} */
""" % MINIMO


def huella_pregunta(texto):
    """La misma que usa la web para reconocer una pregunta (textoPlano y S.huella)."""
    return respuestas_datos.huella(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", texto or "")).strip())


def resumen(csv, datos, archivo):
    """{n, notas, preguntas} de un supuesto, o None si hay pocos exámenes."""
    preguntas, examenes = datos["preguntas"], {}
    for n, bien, k, _texto, examen in ph._repartir(ph._examenes_de(csv, datos["config"].get("titulo"), archivo), preguntas):
        # Una respuesta que ya no está entre las de ahora es de una pregunta que se ha cambiado: no cuenta
        if bien is None or k is not None or preguntas[n].get("multiple"):
            examenes.setdefault(examen, {})[n] = bien
    # Quien dejó más de la mitad en blanco solo estaba mirando
    validos = [e for e in examenes.values() if 2 * sum(b is not None for b in e.values()) >= len(preguntas)]
    if len(validos) < MINIMO:
        return None
    notas, por_pregunta = {}, {}
    for e in validos:
        pct = str(math.floor(ph.nota(datos, e) + 0.5))
        notas[pct] = notas.get(pct, 0) + 1
        for n, bien in e.items():
            if bien is not None:
                x = por_pregunta.setdefault(huella_pregunta(preguntas[n]["q"]), [0, 0])
                x[0] += bien
                x[1] += 1
    return {"n": len(validos), "notas": dict(sorted(notas.items(), key=lambda x: int(x[0]))),
            "preguntas": {h: x for h, x in por_pregunta.items() if x[1] >= MINIMO_PREGUNTA}}


def componer(csv, hoy=None):
    lineas = []
    for f, d in ph._todos():
        r = resumen(csv, d, f.stem)
        if r:
            lineas.append("  %s: %s" % (json.dumps(f.stem), json.dumps(r, separators=(",", ":"))))
    return "%sself.SUPC1_COMPARAR = {\n%s\n};\nself.SUPC1_COMPARAR_FECHA = \"%s\";\n" % (
        CABECERA, ",\n".join(lineas), hoy or date.today().isoformat())


def main(args):
    if args:
        csv = Path(args[0]).read_text(encoding="utf-8")
    else:
        with urllib.request.urlopen(HOJA, timeout=60) as r:
            csv = r.read().decode("utf-8")
    if not ph._hoja(csv):
        print("La hoja ha llegado vacía: no se toca el resumen.")
        return 1
    ruta = ph.RAIZ / ARCHIVO
    nuevo = componer(csv)
    sin_fecha = lambda t: t.rsplit("self.SUPC1_COMPARAR_FECHA", 1)[0]   # noqa: E731
    if ruta.is_file() and sin_fecha(ruta.read_text(encoding="utf-8")) == sin_fecha(nuevo):
        print("Sin cambios.")
        return 0
    ruta.write_text(nuevo, encoding="utf-8")
    print("Escrito %s: %d supuestos." % (ARCHIVO, nuevo.count('"notas"')))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
