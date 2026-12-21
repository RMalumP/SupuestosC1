# -*- coding: utf-8 -*-
"""
INFORME DE «COMPROBAR»  (sin ventana)
═════════════════════════════════════
Parte del editor de supuestos. El texto que enseña la pestaña 6: el resumen del
supuesto, sus bloques con la puntuación y lo que ha encontrado revision.revisar().
Lo usan el editor de escritorio (pestana_comprobar.py) y el de la web (puente_web.py).
"""
from datos_html import TEMA_DEFECTO
from texto_formato import nUm


def texto(d, errores, avisos):
    """El informe completo, listo para enseñar en letra de ancho fijo."""
    lineas = ["REVISIÓN DEL SUPUESTO", "=" * 60, ""]
    lineas.append("Título      : %s" % d["config"]["titulo"])
    lineas.append("Referencia  : %s" % d["config"]["referencia"])
    lineas.append("Duración    : %s minutos" % d["config"]["minutos"])
    lineas.append("Enunciados  : %d" % len(d["enunciados"]))
    lineas.append("Preguntas   : %d" % len(d["preguntas"]))
    lineas.append("APTO desde  : %s%% de la puntuación" % nUm(d["config"]["aptoPorcentaje"]))
    general = d["config"].get("respuestas", 0)
    lineas.append("Respuestas  : %s"
                  % ("las que tenga escritas cada pregunta" if not general
                     else "%d por pregunta (el resto se sortean)" % general))
    multiples = sum(1 for q in d["preguntas"] if q.get("multiple"))
    propias = sum(1 for q in d["preguntas"] if q.get("respuestas"))
    if multiples or propias:
        lineas.append("              %d de respuesta múltiple · %d con nº propio de respuestas"
                      % (multiples, propias))
    cambiados = [c for c in TEMA_DEFECTO if d["tema"][c] != TEMA_DEFECTO[c]]
    lineas.append("Colores     : %s"
                  % ("los originales de la plantilla" if not cambiados
                     else "%d cambiados (%s)" % (len(cambiados), ", ".join(cambiados))))
    lineas.append("")
    lineas.append("BLOQUES (en el orden en que salen)")
    lineas.append("-" * 60)
    maximo_total = 0.0
    for i, b in enumerate(d["bloques"], 1):
        suyas = [q for q in d["preguntas"] if q["bloqueId"] == b["id"]]
        maximo = len(suyas) * b["acierto"]
        maximo_total += maximo
        lineas.append("  %d. [%s] %s  (%s)" % (i, b["id"], b["titulo"],
                                               "teoría" if b["tipo"] == "test" else "supuesto"))
        lineas.append("     %d preguntas · máximo %s puntos" % (len(suyas), nUm(maximo)))
        lineas.append("     +%s por acierto · −%s por fallo · −%s en blanco"
                      % (nUm(b["acierto"]), nUm(b["fallo"]), nUm(b["blanco"])))
        lineas.append("     empiezan %s (%s) · en el aleatorio salen %s"
                      % ("todas seguidas" if b["modo"] == "cadena" else "de una en una",
                         "el alumno puede cambiarlo" if b.get("opcionUnaEnUna", True)
                         else "sin casilla en el panel: no se puede cambiar",
                         "todas" if not b["porIntento"] else "%d al azar" % b["porIntento"]))
        if b["tipo"] != "test":
            con_foco = sum(1 for q in suyas if q.get("factIds"))
            lineas.append("     barra del bloque %s · %s"
                          % ("encima del enunciado"
                             if b.get("cabeceraSobreEnunciado", True) is not False
                             else "delante de la primera pregunta",
                             "sin preguntas vinculadas al modo foco" if not con_foco
                             else "%d pregunta(s) vinculadas al modo foco" % con_foco))
    lineas.append("  ----------------------------------------")
    lineas.append("  Puntuación máxima del examen: %s puntos" % nUm(maximo_total))
    lineas.append("  APTO a partir de %s puntos"
                  % nUm(maximo_total * d["config"]["aptoPorcentaje"] / 100.0))
    lineas.append("")
    if errores:
        lineas.append("ERRORES QUE HAY QUE CORREGIR (%d)" % len(errores))
        lineas.append("-" * 60)
        lineas += ["  ✗ " + x for x in errores]
        lineas.append("")
    if avisos:
        lineas.append("AVISOS (revisables, no impiden guardar) (%d)" % len(avisos))
        lineas.append("-" * 60)
        lineas += ["  ! " + x for x in avisos]
        lineas.append("")
    if not errores and not avisos:
        lineas.append("✓ Todo correcto: el supuesto está listo para guardarse.")
    return "\n".join(lineas)
