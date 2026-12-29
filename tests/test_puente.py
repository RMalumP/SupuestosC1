# -*- coding: utf-8 -*-
"""Pruebas del puente del editor web (Py/puente_web.py, puente_menu.py y puente_herramientas.py), sin navegador.
Se ejecutan con:  python3 tests/test_puente.py"""
import ast
import copy
import importlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


def modulos_necesarios(inicio=("puente_menu", "puente_herramientas")):
    """Los .py del proyecto que hacen falta para el puente, siguiendo los import."""
    hechos, cola = set(), list(inicio)
    while cola:
        nombre = cola.pop()
        if nombre in hechos:
            continue
        hechos.add(nombre)
        arbol = ast.parse((RAIZ / "Py" / (nombre + ".py")).read_text(encoding="utf-8"))
        for n in ast.walk(arbol):
            nombres = [a.name for a in n.names] if isinstance(n, ast.Import) else \
                [n.module] if isinstance(n, ast.ImportFrom) and n.module else []
            cola += [x for x in nombres if (RAIZ / "Py" / (x + ".py")).is_file()]
    return hechos


def setUpModule():
    """Copia del proyecto con solo lo que tendrá el navegador, y el puente cargado desde ella."""
    global puente, COPIA
    COPIA = Path(tempfile.mkdtemp(prefix="puente_"))
    (COPIA / "Py").mkdir()
    for m in modulos_necesarios():
        shutil.copy(RAIZ / "Py" / (m + ".py"), COPIA / "Py")
    shutil.copy(RAIZ / "Py" / "supuesto_plantilla_python.html", COPIA / "Py")
    for c in ("supuestos", "datos", "config"):
        shutil.copytree(RAIZ / c, COPIA / c)
    sys.path.insert(0, str(COPIA / "Py"))
    importlib.import_module("puente_menu")
    importlib.import_module("puente_herramientas")
    puente = importlib.import_module("puente_web")
    assert puente.RAIZ == COPIA.resolve()


def tearDownModule():
    shutil.rmtree(COPIA, ignore_errors=True)


def como_js(x):
    """Lo que devolvería JavaScript: JSON.parse + JSON.stringify deja 1.0 en 1."""
    if isinstance(x, float) and x == int(x):
        return int(x)
    if isinstance(x, dict):
        return {k: como_js(v) for k, v in x.items()}
    if isinstance(x, list):
        return [como_js(v) for v in x]
    return x


def llamar(nombre, **args):
    r = json.loads(puente.llamar(nombre, json.dumps(como_js(args))))
    if "error" in r:
        raise AssertionError(r["error"])
    return r["ok"]


def fallo(nombre, **args):
    return json.loads(puente.llamar(nombre, json.dumps(args))).get("error", "")


class SinVentana(unittest.TestCase):
    def test_no_importa_tkinter(self):
        """En el navegador no hay tkinter: ningún módulo del puente puede pedirlo."""
        for m in modulos_necesarios():
            texto = (RAIZ / "Py" / (m + ".py")).read_text(encoding="utf-8")
            for n in ast.walk(ast.parse(texto)):
                if isinstance(n, (ast.Import, ast.ImportFrom)):
                    nombres = [a.name for a in n.names] + [getattr(n, "module", "") or ""]
                    self.assertFalse(any(x.split(".")[0] == "tkinter" for x in nombres), m)

    def test_la_pagina_baja_los_que_hacen_falta(self):
        import re
        js = (RAIZ / "editor" / "js" / "py-worker.js").read_text(encoding="utf-8")
        lista = re.findall(r"'(\w+)'", re.search(r"MODULOS = \[(.*?)\]", js).group(1))
        self.assertEqual(sorted(lista), sorted(modulos_necesarios()))

    def test_se_carga_en_limpio(self):
        r = subprocess.run([sys.executable, "-c", "import sys; sys.modules['tkinter'] = None; import puente_menu"],
                           cwd=COPIA / "Py", capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


class AbrirYGuardar(unittest.TestCase):
    def setUp(self):
        self.antes = {p: p.read_bytes() for d in ("supuestos", "datos") for p in (COPIA / d).rglob("*") if p.is_file()}

    def tearDown(self):
        for d in ("supuestos", "datos"):
            for p in list((COPIA / d).rglob("*")):
                if p.is_file() and p not in self.antes:
                    p.unlink()
        for p, b in self.antes.items():
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(b)

    def test_ida_y_vuelta_de_todos(self):
        """Abrir y guardar sin tocar nada deja los mismos datos, aunque pasen por JavaScript."""
        import datos_html as dh
        for s in llamar("supuestos"):
            d = llamar("abrir", ruta=s["ruta"])
            res = llamar("guardar", datos=d["datos"], ruta=s["ruta"])
            otra = dh.leer_html(COPIA / s["ruta"])[0]
            original = dh.normalizar(json.loads(dh.RE_BLOQUE_JSON.search(
                self.antes[COPIA / s["ruta"]].decode("utf-8")).group(2)))
            self.assertEqual(otra, original, s["ruta"])
            self.assertLessEqual(set(res["cambios"]), {s["ruta"], "datos/supuestos-datos.js"})
            # Los decimales se escriben como los escribe el editor de escritorio
            destino = COPIA / "escritorio.html"
            dh.escribir_html(destino, self.antes[COPIA / s["ruta"]].decode("utf-8"), original, "json", copia=False)
            de_escritorio = dh.RE_BLOQUE_JSON.search(destino.read_text(encoding="utf-8")).group(2)
            de_web = dh.RE_BLOQUE_JSON.search((COPIA / s["ruta"]).read_text(encoding="utf-8")).group(2)
            self.assertEqual(de_web, de_escritorio, s["ruta"])
            destino.unlink()

    def test_guardar_dos_veces_no_cambia_nada(self):
        ruta = "supuestos/supuesto_1.html"
        d = llamar("abrir", ruta=ruta)["datos"]
        d = llamar("guardar", datos=d, ruta=ruta)["datos"]
        self.assertEqual(llamar("guardar", datos=d, ruta=ruta)["cambios"], {})

    def test_la_tarjeta_del_menu_sigue_al_supuesto(self):
        import menu_datos
        ruta = "supuestos/supuesto_1.html"
        d = llamar("abrir", ruta=ruta)["datos"]
        d["config"]["titulo"] = "Un título distinto"
        res = llamar("guardar", datos=d, ruta=ruta)
        self.assertEqual(res["menu"], "actualizado")
        self.assertIn("datos/supuestos-datos.js", res["cambios"])
        menu = menu_datos.leer_archivo(COPIA / "datos" / "supuestos-datos.js")[1]
        _clave, lista, i = menu_datos.buscar(menu, "supuesto_1")
        self.assertEqual(lista[i]["titulo"], "Un título distinto")

    def test_lo_retocado_en_el_menu_se_respeta(self):
        import menu_datos
        archivo, ruta = COPIA / "datos" / "supuestos-datos.js", "supuestos/supuesto_1.html"
        ficha = lambda: (lambda m: m[1][m[2]])(menu_datos.buscar(menu_datos.leer_archivo(archivo)[1], "supuesto_1"))
        d = llamar("abrir", ruta=ruta)["datos"]
        d = llamar("guardar", datos=d, ruta=ruta)["datos"]
        texto, menu = menu_datos.leer_archivo(archivo)
        _c, lista, i = menu_datos.buscar(menu, "supuesto_1")
        lista[i].update(titulo="Título del menú", ref="Ref. del menú")
        import datos_html
        datos_html.escribir_menu(archivo, texto, menu)
        d["config"]["referencia"] = "REF NUEVA"
        llamar("guardar", datos=d, ruta=ruta)
        self.assertEqual((ficha()["titulo"], ficha()["ref"]), ("Título del menú", "REF NUEVA"))

    def test_supuesto_nuevo(self):
        d = llamar("nuevo")
        self.assertIsNone(d["ruta"])
        self.assertEqual((d["datos"]["preguntas"], len(d["datos"]["bloques"])), ([], 1))
        r = llamar("operar", datos=d["datos"], operacion="enunciado_anadir")
        r = llamar("operar", datos=r["datos"], operacion="pregunta_anadir", cuantas=2, respuestas=3)
        datos = r["datos"]
        self.assertEqual([len(q["a"]) for q in datos["preguntas"]], [3, 3])
        self.assertEqual(datos["preguntas"][0]["statementId"], "E1")
        ruta = "supuestos/supuesto_prueba.html"
        previo = llamar("antes_de_guardar", datos=datos, ruta=ruta)
        self.assertFalse(previo["existe"])
        self.assertFalse(previo["enMenu"])
        self.assertEqual(previo["letra"], "PRUE")
        res = llamar("guardar", datos=datos, ruta=ruta, menu={"clave": "examenes", "letra": "Z9"})
        self.assertEqual(res["menu"], "añadido")
        self.assertEqual(set(res["cambios"]), {ruta, "datos/supuestos-datos.js"})
        ficha = next(s for s in llamar("supuestos") if s["archivo"] == "supuesto_prueba")
        self.assertEqual(ficha["grupo"], "Exámenes y simulacros")
        self.assertTrue(llamar("antes_de_guardar", datos=datos, ruta="supuestos/supuesto_1.html")["existe"])

    def test_nombres_de_archivo(self):
        d = llamar("nuevo")["datos"]
        for mala in ("../index.html", "supuestos/../index.html", "supuestos/a b.html", "supuestos/x.js",
                     "datos/x.html", "/etc/x.html", "supuestos/ñ.html", "supuestos/.html"):
            self.assertIn("nombre del archivo", fallo("guardar", datos=d, ruta=mala), mala)
        self.assertEqual(llamar("nombre_sugerido", titulo="Examen nº 3: Dirección & más"), "examen_n_3_direccion_mas")
        self.assertEqual(llamar("nombre_sugerido", titulo=""), "supuesto")

    def test_lo_que_se_propone_a_uno_nuevo(self):
        de = lambda t: tuple(llamar("proponer_alta", titulo=t).values())   # noqa: E731
        self.assertEqual(de("Tema 9 Inicial. Prestaciones"), ("supuesto_tema9I", "T9I", "temas/iniciales", "Tema 9 inicial"))
        self.assertEqual(de("SUPUESTO TEMA 11. Otro"), ("supuesto_tema11", "T11", "temas/avanzados", "Tema 11 avanzado"))
        self.assertEqual(de("Tema 7. La acción protectora"), ("supuesto_tema7_2", "T72", "temas/avanzados", "Tema 7 avanzado"))
        self.assertEqual(de("Supuesto 4 · Los Alcántara"), ("supuesto_4", "4", "generales/avanzados", "S004"))
        self.assertEqual(de("Supuesto 5 inicial"), ("supuesto_5I", "I5", "generales/iniciales", "S05I"))
        self.assertEqual(de("Simulacro de Navidad 2026"), ("simulacro_de_navidad_2026", "SN2", "examenes", ""))
        self.assertEqual(de(""), ("supuesto", "?", "generales/avanzados", ""))
        claves = [x["clave"] for x in llamar("destinos_menu")]
        self.assertTrue({"temas/iniciales", "generales/avanzados", "examenes"} <= set(claves))

    def test_supuesto_nuevo_con_sus_preguntas(self):
        texto = "1) ¿Una?\na) no\nb) *sí\n\n2) ¿Otra?\na) *a\nb) b"
        r = llamar("supuesto_de_texto", titulo=" Tema 9 inicial ", referencia="Tema 9 inicial", texto=texto)
        self.assertEqual((r["cuantas"], len(r["datos"]["preguntas"]), r["datos"]["config"]["titulo"], r["datos"]["config"]["referencia"]),
                         (2, 2, "Tema 9 inicial", "Tema 9 inicial"))
        self.assertEqual(llamar("supuesto_de_texto", titulo="Vacío")["datos"]["preguntas"], [])
        self.assertIn("No se ha podido leer", fallo("supuesto_de_texto", titulo="X", texto="nada"))
        d = llamar("nuevo", datos=r["datos"])["datos"]
        llamar("guardar", datos=d, ruta="supuestos/supuesto_tema9I.html", menu={"clave": "temas/iniciales", "letra": "T9I", "oculto": True})
        x = next(x for x in llamar("supuestos") if x["archivo"] == "supuesto_tema9I")
        self.assertEqual((x["oculto"], x["enMenu"], x["ref"]), (True, True, "Tema 9 inicial"))
        llamar("borrar_supuesto", ruta="supuestos/supuesto_tema9I.html")

    def test_imagenes_nuevas_y_retiradas(self):
        png = b"\x89PNG\r\n\x1a\n" + b"0" * 40
        subida = COPIA / "subidas"
        subida.mkdir(exist_ok=True)
        (subida / "Nómina 1.png").write_bytes(png)
        ruta = "supuestos/supuesto_1.html"
        d = llamar("abrir", ruta=ruta)["datos"]
        d["preguntas"][0]["imgs"] = [{"src": "", "alt": "Nómina", "origen": str(subida / "Nómina 1.png")}]
        previa = llamar("vista_previa", datos=d)
        self.assertIn("data:image/png;base64,", previa["html"])
        res = llamar("guardar", datos=d, ruta=ruta)
        foto = "supuestos/img/supuesto_1/nomina-1.png"
        self.assertEqual(res["cambios"][foto], puente.huella(png))
        self.assertEqual(res["datos"]["preguntas"][0]["imgs"][0]["src"], "img/supuesto_1/nomina-1.png")
        d = res["datos"]
        d["preguntas"][0]["imgs"] = []
        self.assertIsNone(llamar("guardar", datos=d, ruta=ruta)["cambios"][foto])

    def test_pagina_atrasada(self):
        import datos_html as dh
        ruta = "supuestos/supuesto_1.html"
        p = COPIA / ruta
        version = dh.version_motor(p.read_text(encoding="utf-8"))
        viejo = dh.RE_MOTOR.sub(lambda m: m.group(0).replace(str(version), "1"), p.read_text(encoding="utf-8"), count=1)
        p.write_text(viejo, encoding="utf-8")
        d = llamar("abrir", ruta=ruta)
        self.assertTrue(d["atrasado"])
        self.assertTrue(llamar("antes_de_guardar", datos=d["datos"], ruta=ruta)["atrasado"])
        self.assertTrue(llamar("guardar", datos=d["datos"], ruta=ruta, al_dia=False)["atrasado"])
        self.assertFalse(llamar("guardar", datos=d["datos"], ruta=ruta, al_dia=True)["atrasado"])
        self.assertEqual(dh.version_motor(p.read_text(encoding="utf-8")), version)

    def test_vista_previa_no_envia_resultados(self):
        import datos_html as dh
        d = llamar("abrir", ruta="supuestos/supuesto_EX03E.html")["datos"]
        self.assertTrue(d["envio"]["url"] or d["envioDetalle"]["url"])
        html = llamar("vista_previa", datos=d)["html"]
        dentro = json.loads(dh.RE_BLOQUE_JSON.search(html).group(2))
        self.assertEqual((dentro["envio"]["url"], dentro["envioDetalle"]["url"]), ("", ""))


class Estructura(unittest.TestCase):
    def datos(self):
        d = llamar("abrir", ruta="supuestos/supuesto_1.html")["datos"]
        for op in ("bloque_anadir", "bloque_anadir"):
            r = llamar("operar", datos=d, operacion=op, tipo="test")
            d = r["datos"]
        return llamar("operar", datos=d, operacion="pregunta_anadir", i=0, cuantas=3)["datos"]

    def operar(self, d, op, **a):
        r = llamar("operar", datos=d, operacion=op, **a)
        return r["datos"], r["ir"]

    def test_repartir_preguntas_entre_bloques(self):
        d = llamar("abrir", ruta="supuestos/supuesto_T2.html")["datos"]
        cuantas = lambda x: [sum(q["bloqueId"] == b["id"] for q in x["preguntas"]) for b in x["bloques"]]
        orden = [q["q"] for q in d["preguntas"]]
        self.assertEqual(cuantas(d), [7, 4, 4])
        for i, n, queda in ((0, 9, [9, 2, 4]), (0, 7, [7, 4, 4]), (2, 6, [7, 2, 6]), (2, 0, [7, 8, 0]), (2, 4, [7, 4, 4])):
            d, _ir = self.operar(d, "bloque_cuantas", i=i, n=n)
            self.assertEqual((cuantas(d), [q["q"] for q in d["preguntas"]]), (queda, orden))
        with self.assertRaises(Exception):
            self.operar(d, "bloque_cuantas", i=0, n=12)
        d["bloques"][1]["tipo"] = "test"
        with self.assertRaises(Exception):
            self.operar(d, "bloque_cuantas", i=0, n=8)
        d["bloques"][0].update(acierto=2.0, fallo=0.5, modo="cadena", reserva=True)
        d, _ir = self.operar(d, "bloque_a_todos", i=0)
        self.assertEqual([(b["acierto"], b["fallo"], b["modo"], "reserva" in b) for b in d["bloques"]],
                         [(2.0, 0.5, "cadena", True), (2.0, 0.5, "cadena", False), (2.0, 0.5, "cadena", False)])

    def test_bloques(self):
        d = self.datos()
        self.assertEqual([b["id"] for b in d["bloques"]], ["B1", "B2", "B3"])
        d, ir = self.operar(d, "pregunta_bloque", i=0, bloque_id="B2")
        self.assertEqual(ir["pregunta"], len(d["preguntas"]) - 1)
        movida = d["preguntas"][-1]
        self.assertEqual((movida["bloqueId"], movida["statementId"], movida["factIds"]), ("B2", None, []))
        d, ir = self.operar(d, "bloque_mover", i=1, paso=-1)
        self.assertEqual((ir["bloque"], d["preguntas"][0]["bloqueId"]), (0, "B2"))
        d, _ = self.operar(d, "bloque_renombrar", i=0, nuevo="Te oría!")
        self.assertEqual((d["bloques"][0]["id"], d["preguntas"][0]["bloqueId"]), ("Teora", "Teora"))
        d, _ = self.operar(d, "bloque_renombrar", i=0, nuevo="B1")
        self.assertEqual(d["bloques"][0]["id"], "B1x")
        n = len(d["preguntas"])
        d, _ = self.operar(d, "bloque_borrar", i=0)
        self.assertEqual(len(d["preguntas"]), n - 1)
        d, _ = self.operar(d, "bloque_tipo", i=0, tipo="test")
        self.assertTrue(all(q["statementId"] is None for q in d["preguntas"]))
        self.assertEqual((d["bloques"][0]["modo"], d["bloques"][0]["color"]),
                         ("cadena", llamar("definiciones")["colorTest"]))
        d, _ = self.operar(d, "bloque_borrar", i=1)
        self.assertIn("al menos un bloque", fallo("operar", datos=d, operacion="bloque_borrar", i=0))

    def test_enunciados_y_hechos(self):
        d = llamar("abrir", ruta="supuestos/supuesto_1.html")["datos"]
        e = d["enunciados"][0]
        suyas = [q for q in d["preguntas"] if q["statementId"] == e["id"]]
        self.assertTrue(suyas and e["factBlocks"])
        suyas[0]["factIds"] = [e["factBlocks"][0]["id"]]
        d, _ = self.operar(d, "enunciado_renombrar", i=0, nuevo="CASO-1")
        self.assertEqual(sum(q["statementId"] == "CASO-1" for q in d["preguntas"]), len(suyas))
        self.assertIn("no puede quedar vacío", fallo("operar", datos=d, operacion="enunciado_renombrar", i=0, nuevo=" "))
        d, ir = self.operar(d, "hecho_anadir", i=0)
        self.assertEqual(ir["hecho"], len(e["factBlocks"]))
        d, _ = self.operar(d, "hecho_borrar", i=0, k=0)
        self.assertFalse(any(e["factBlocks"][0]["id"] in q["factIds"] for q in d["preguntas"]))
        d, ir = self.operar(d, "hito_anadir", i=0)
        d, ir = self.operar(d, "hito_borrar", i=0, k=ir["hito"])
        d, _ = self.operar(d, "enunciado_borrar", i=0)
        self.assertFalse(any(q["statementId"] == "CASO-1" for q in d["preguntas"]))

    def test_preguntas(self):
        d = llamar("abrir", ruta="supuestos/supuesto_1.html")["datos"]
        textos = [q["q"] for q in d["preguntas"]]
        d, ir = self.operar(d, "pregunta_mover", indices=[1, 2], paso=-1)
        self.assertEqual(ir["marcadas"], [0, 1])
        self.assertEqual([q["q"] for q in d["preguntas"]][:3], [textos[1], textos[2], textos[0]])
        self.assertIn("borde de su bloque", fallo("operar", datos=d, operacion="pregunta_mover", indices=[0], paso=-1))
        d, ir = self.operar(d, "pregunta_duplicar", indices=[0])
        self.assertEqual(d["preguntas"][ir["pregunta"]], d["preguntas"][0])
        d, _ = self.operar(d, "pregunta_borrar", indices=[0, 1])
        self.assertEqual(len(d["preguntas"]), len(textos) - 1)
        self.assertIn("1 a 50", fallo("operar", datos=d, operacion="pregunta_anadir", cuantas=51))

    def test_lista_y_filtro(self):
        d = llamar("abrir", ruta="supuestos/supuesto_1.html")["datos"]
        d["preguntas"][3]["q"] = ""
        r = llamar("lista_preguntas", datos=d)
        self.assertEqual(len(r["filas"]), r["total"])
        self.assertEqual(r["filas"][3]["nivel"], "error")
        self.assertIn("falta el texto", r["problemas"]["3"][0]["texto"])
        self.assertEqual([f["n"] for f in llamar("lista_preguntas", datos=d, filtro="Con errores")["filas"]], [3])
        self.assertEqual(llamar("lista_preguntas", datos=d, filtro="Bloque NO")["filtro"], "Todas")


class Menu(unittest.TestCase):
    def setUp(self):
        self.ruta = COPIA / "datos" / "supuestos-datos.js"
        self.antes = self.ruta.read_bytes()
        self.v = llamar("menu_leer")

    def tearDown(self):
        self.ruta.write_bytes(self.antes)

    def hacer(self, operacion, **args):
        self.v = llamar("menu_operar", menu=self.v["menu"], operacion=operacion, **args)
        return self.v

    def fila(self, sel):
        return next(f for f in self.v["filas"] if f["sel"] == sel)

    def test_guardar_sin_tocar_no_cambia(self):
        self.assertEqual(llamar("menu_guardar", menu=self.v["menu"])["cambios"], {})

    def test_mover_editar_y_ocultar(self):
        de = [f["sel"] for f in self.v["filas"] if f["nivel"] == 2]
        self.hacer("mover", sel=de[1], paso=-1)
        self.assertEqual([f["sel"] for f in self.v["filas"] if f["nivel"] == 2][:2], [de[1], de[0]])
        self.hacer("mover_a", sel=de[0], clave="examenes")
        self.assertEqual(self.fila(de[0])["donde"], "examenes")
        self.hacer("editar", sel=de[0], campos={"titulo": " Otro ", "letra": "ZZ"}, oculto=True)
        self.assertEqual([self.fila(de[0])[k] for k in ("titulo", "letra", "oculto")], ["Otro", "ZZ", True])
        self.hacer("ocultar", sel=de[0])
        self.assertFalse(self.fila(de[0])["oculto"])
        self.assertIn("4 caracteres", fallo("menu_operar", menu=self.v["menu"], operacion="editar", sel=de[0],
                                            campos={"letra": "12345"}, oculto=False))
        r = llamar("menu_guardar", menu=self.v["menu"])
        self.assertEqual(list(r["cambios"]), ["datos/supuestos-datos.js"])
        self.assertTrue(self.ruta.read_bytes().startswith("\ufeff".encode("utf-8")) == self.antes.startswith("\ufeff".encode("utf-8")))
        self.assertEqual(llamar("menu_leer")["menu"], self.v["menu"])

    def test_secciones_y_grupos(self):
        self.assertEqual(self.hacer("seccion", titulo="De repaso")["sel"], "s:de-repaso")
        self.assertEqual(self.hacer("grupo", seccion="de-repaso", titulo="Finales")["sel"], "g:de-repaso/finales")
        self.hacer("renombrar", sel="g:de-repaso/finales", titulo="Últimos")
        self.assertEqual(self.fila("g:de-repaso/finales")["titulo"], "Últimos")
        self.assertIn("Ya existe", fallo("menu_operar", menu=self.v["menu"], operacion="seccion", titulo="de repaso"))
        self.hacer("borrar", sel="g:de-repaso/finales")
        self.hacer("borrar", sel="s:de-repaso")
        lleno = next(f["donde"] for f in self.v["filas"] if f["nivel"] == 2)
        self.assertIn("vacío", fallo("menu_operar", menu=self.v["menu"], operacion="borrar", sel="g:" + lleno))

    def test_quitar_y_volver_a_poner(self):
        uno = next(f for f in self.v["filas"] if f["nivel"] == 2)
        self.assertEqual(self.hacer("quitar", sel=uno["sel"])["sel"], "g:" + uno["donde"])
        self.assertIn(uno["sel"][2:], self.v["faltan"])
        self.hacer("anadir", archivos=[uno["sel"][2:]], clave=uno["donde"])
        self.assertNotIn(uno["sel"][2:], self.v["faltan"])

    def test_los_minutos_van_tambien_al_supuesto(self):
        ruta = COPIA / "supuestos" / "supuesto_3.html"
        antes = ruta.read_bytes()
        try:
            r = llamar("menu_guardar", menu=self.v["menu"], dentro={"supuesto_3": {"minutos": 77, "titulo": ""}})
            self.assertEqual(list(r["cambios"]), ["supuestos/supuesto_3.html"])
            cfg = llamar("abrir", ruta="supuestos/supuesto_3.html")["datos"]["config"]
            self.assertEqual(cfg["minutos"], 77)
            self.assertTrue(cfg["titulo"])
        finally:
            ruta.write_bytes(antes)

    def test_borrar_un_supuesto(self):
        ruta = COPIA / "supuestos" / "supuesto_3.html"
        antes = ruta.read_bytes()
        try:
            r = llamar("borrar_supuesto", ruta="supuestos/supuesto_3.html")
            self.assertIsNone(r["cambios"]["supuestos/supuesto_3.html"])
            self.assertNotIn('"supuesto_3"', self.ruta.read_text(encoding="utf-8"))
        finally:
            ruta.write_bytes(antes)


class Normas(unittest.TestCase):
    def test_anadir_cambiar_y_quitar(self):
        ruta = COPIA / "datos" / "normas-datos.js"
        antes = ruta.read_bytes()
        try:
            n = len(llamar("normas_leer"))
            r = llamar("norma_poner", i=None, siglas="LEY X, Ley Equis", boe="https://boe.es/x?id=boe-a-2020-123", nota="prueba")
            self.assertEqual((r["i"], r["normas"][n]["boe"]), (n, "BOE-A-2020-123"))
            self.assertEqual(list(r["cambios"]), ["datos/normas-datos.js"])
            self.assertIn("ya los usa", fallo("norma_poner", i=None, siglas="ley x", boe="BOE-A-2020-124"))
            self.assertIn("BOE-A", fallo("norma_poner", i=n, siglas="ley x", boe="nada"))
            llamar("norma_quitar", i=n)
            self.assertEqual(ruta.read_bytes(), antes)
        finally:
            ruta.write_bytes(antes)

    def test_las_citadas_que_faltan(self):
        ruta = COPIA / "datos" / "normas-datos.js"
        antes = ruta.read_bytes()
        try:
            ya = llamar("normas_citadas")
            self.assertEqual(ya, sorted(ya, key=lambda x: not x["boe"]))                # las que no tienen código, al final
            for boe in ("BOE-A-2014-7684", "BOE-A-2021-21007"):
                llamar("norma_quitar", i=next(i for i, n in enumerate(llamar("normas_leer")) if n["boe"] == boe))
            faltan = [x for x in llamar("normas_citadas") if x not in ya]
            self.assertEqual({x["cita"]: x["siglas"] for x in faltan}, {"RD 625/2014": ["RD 625/2014", "Real Decreto 625/2014"], "Ley 19/2021": ["Ley 19/2021"]})
            self.assertGreater(faltan[0]["preguntas"], 5)
            n = len(llamar("normas_leer"))
            self.assertIn("ya los usa", fallo("normas_anadir", nuevas=[{"siglas": x["siglas"], "boe": x["boe"]} for x in faltan] + [{"siglas": ["LGSS"], "boe": "BOE-A-2020-1"}]))
            self.assertEqual(len(llamar("normas_leer")), n)                             # o todas o ninguna
            r = llamar("normas_anadir", nuevas=[{"siglas": x["siglas"], "boe": x["boe"]} for x in faltan])
            self.assertEqual((len(r["normas"]), r["i"], list(r["cambios"])), (n + 2, None, ["datos/normas-datos.js"]))
            self.assertEqual(llamar("normas_citadas"), ya)
        finally:
            ruta.write_bytes(antes)

    def test_avisa_de_las_citas_mal_escritas(self):
        d = llamar("abrir", ruta="supuestos/supuesto_1.html")["datos"]
        d["preguntas"][0]["law"] = "Art 5. Orden PJC7297/2026. Lo demás, en el art. 80 del RDL 1415/2004."
        for r in (llamar("lista_preguntas", datos=d), llamar("comprobar", datos=d)):
            suyos = [h["texto"] for h in r["hallazgos"] if h["pregunta"] == 0 and "cita" in h["texto"]]
            self.assertEqual(suyos, ["Pregunta 1: la cita «Orden PJC7297/2026» parece mal escrita. ¿Es «Orden PJC/297/2026»?",
                                     "Pregunta 1: la cita «RDL 1415/2004» parece mal escrita. ¿Es «Real Decreto 1415/2004»?"])


class Novedades(unittest.TestCase):
    def test_anadir_comentar_ocultar_y_quitar(self):
        ruta = COPIA / "datos" / "normas-datos.js"
        antes = ruta.read_bytes()
        de = lambda r, c: next((x for x in r["lista"] if x["codigo"] == c), None)   # noqa: E731
        try:
            c = "BOE-A-2099-123"
            r = llamar("novedad_cambiar", codigo="https://www.boe.es/buscar/doc.php?id=boe-a-2099-123#a1", puesta=True)
            self.assertEqual((r["codigo"], list(r["cambios"]), de(r, c)["buscada"], r["lista"][0]["codigo"]), (c, ["datos/normas-datos.js"], False, c))
            self.assertIn("BOE-A", fallo("novedad_cambiar", codigo="nada", puesta=True))
            r = llamar("novedad_cambiar", codigo=c, texto="  Cambia el plazo  ", oculta=True)
            self.assertEqual((de(r, c)["texto"], de(r, c)["oculta"]), ("Cambia el plazo", True))
            n = len(llamar("normas_leer"))
            llamar("norma_poner", i=None, siglas="LEY X", boe="BOE-A-2020-123")
            llamar("norma_quitar", i=n)
            self.assertTrue(de(llamar("novedades_leer"), c)["oculta"])                  # tocar «Normas» no se lleva las novedades
            llamar("novedad_cambiar", codigo=c, puesta=False, texto="", oculta=False)
            self.assertEqual(ruta.read_bytes(), antes)
        finally:
            ruta.write_bytes(antes)

    def test_se_juntan_con_las_normas(self):
        base = (RAIZ / "datos" / "normas-datos.js").read_text(encoding="utf-8")
        import normas_enlaces as ne
        import novedades_datos as nd
        cab, normas = ne.leer_texto(base)
        uno, dos = {"BOE-A-2099-1": {"puesta": True}}, {"BOE-A-2099-2": {"texto": "x"}}
        r = llamar("juntar", ruta="datos/normas-datos.js", base=base, suyo=ne.componer(normas, cab, uno), mio=ne.componer(normas[1:], cab, dos))
        self.assertEqual((nd.leer_a_mano(r["texto"]), len(ne.leer_texto(r["texto"])[1]), r["choques"]), ({**uno, **dos}, len(normas) - 1, []))

    def test_las_revisadas_de_dos_editores_se_juntan_una_a_una(self):
        import normas_enlaces as ne
        import novedades_datos as nd
        L, T = "BOE-A-2015-11724", "BOE-A-2015-11430"
        base, suyo, mio = ({L: {"revisadas": {"a5": {"x:1": "20260101", "x:9": "20260101"}}}},
                           {L: {"solo": True, "revisadas": {"a5": {"x:1": "20260101", "x:2": "20260101", "x:3": "20260301"}}}},
                           {L: {"revisadas": {"a5": {"x:1": "20260201", "x:9": "20260101", "x:3": "20260201"}, "a6": {"x:1": "20260101"}}}, T: {"revisadas": {"a1": {"y:1": "20260101"}}}})
        r = llamar("juntar", ruta="datos/normas-datos.js", **{k: ne.componer([], novedades=v) for k, v in (("base", base), ("suyo", suyo), ("mio", mio))})
        self.assertEqual((nd.leer_a_mano(r["texto"]), r["choques"]), ({
            L: {"solo": True, "revisadas": {"a5": {"x:1": "20260201", "x:2": "20260101", "x:3": "20260301"}, "a6": {"x:1": "20260101"}}}, T: {"revisadas": {"a1": {"y:1": "20260101"}}}}, []))

    def test_preguntas_con_la_ley_cambiada(self):
        """Pendiente: solo lo cambiado después de la fecha del supuesto, hasta que alguien dice que sigue bien."""
        ph = sys.modules["puente_herramientas"]
        import novedades_datos as nd
        L = "BOE-A-2015-11724"
        normas, boe = COPIA / "datos" / "normas-datos.js", COPIA / nd.AUTOMATICO
        antes = normas.read_bytes(), boe.read_bytes()
        import normas_enlaces as ne
        ne.escribir(ne.leer(normas)[1], ruta=normas, novedades={"BOE-A-2006-20764": {"solo": True}})      # sin lo ya revisado de verdad
        citan = [(p["ruta"], p["n"]) for p in llamar("citas_de_todos")["preguntas"] if p["fecha"] and any((c["norma"], c["n"]) == (L, "169") for c in p["citas"])]
        self.assertTrue(citan)
        hay = lambda **mas: [(r, y["n"]) for r, x in llamar("pendientes", **mas).items() for y in x["leyes"]]   # noqa: E731

        def poner(fecha, vigor):
            boe.write_text(nd.componer({"mirado": "2099-01-01", "citadas": {}, "novedades": {"BOE-A-2099-1": {"titulo": "x", "fecha": fecha, "vigor": vigor, "cambia": [
                {"norma": L, "sigla": "LGSS", "arts": [["a169", "Artículo 169", vigor, "169", 1]]}]}}}), encoding="utf-8")
        try:
            poner("20200101", "20200102")
            self.assertEqual(hay(), [])
            poner("20200101", "20990102")                         # publicado antes, pero empieza después
            self.assertEqual(hay(), citan)
            todo = llamar("pendientes")
            x = todo[citan[0][0]]["leyes"][0]
            self.assertEqual((x["cambios"][0]["bloque"], x["cambios"][0]["fecha"], x["cambios"][0]["desde"], x["clave"].split(":")[0]), ("a169", "20200101", "20990102", Path(citan[0][0]).stem))
            self.assertEqual([y["sinFecha"] for y in todo.values() if y["leyes"] and y["sinFecha"]], [])
            self.assertEqual({r for r, y in todo.items() if y["sinFecha"]}, {ph._rel(f) for f, d in ph._todos() if not ph._al_dia(d["config"].get("ambito")) and any(ph._citas_de(p, puente._normas()) for p in d["preguntas"])})
            # Lo que se dio por mirado cuando se guardaba en el servidor sigue valiendo
            vieja = next(p for p in llamar("citas_de_todos")["preguntas"] if (p["ruta"], p["n"]) == citan[0])
            self.assertEqual(vieja["huellas"][0], x["clave"])
            self.assertEqual(hay(estados={"ley:%s:a169:20200101:%s" % (L, vieja["clave"]): {"estado": "rechazada"}}), citan[1:])
            r = llamar("preguntas_revisadas", marcas=[{"norma": L, "bloque": "a169", "fecha": "20200101", "clave": x["clave"]}])
            self.assertEqual((list(r["cambios"]), hay()), (["datos/normas-datos.js"], citan[1:]))
            self.assertEqual(llamar("citas_de_todos")["revisadas"], {L: {"a169": {x["clave"]: "20200101"}}})
            llamar("novedades_de_ley", norma=L, solo=True)
            self.assertTrue(next(y for y in llamar("novedades_leer")["leyes"] if y["boe"] == L)["solo"])
            self.assertEqual(hay(), citan[1:])                       # el interruptor no se lleva lo revisado
            # Corregir una coma, una tilde o una mayúscula no la vuelve a dejar pendiente; cambiar lo que pregunta, sí
            f, n = COPIA / citan[0][0], citan[0][1]
            guardado = f.read_bytes()
            try:
                for q, queda in ((lambda t: "  " + t.upper().replace(",", " ;").replace("Ó", "O") + "…", citan[1:]), (lambda t: t + " ¿Y en 2030?", citan)):
                    f.write_bytes(guardado)
                    d = llamar("abrir", ruta=citan[0][0])["datos"]
                    d["preguntas"][n]["q"] = q(d["preguntas"][n]["q"])
                    llamar("guardar_solo", datos=d)
                    self.assertEqual(hay(), queda)
            finally:
                f.write_bytes(guardado)
            # La marca de antes de esto, con el texto tal cual, vale mientras no se toque la pregunta
            self.assertEqual(len({*vieja["huellas"], *vieja["huellas"][:1]}), 2)
            ne.escribir(ne.leer(normas)[1], ruta=normas, novedades={L: {"revisadas": {"a169": {vieja["huellas"][1]: "20200101"}}}})
            self.assertEqual(hay(), citan[1:])
            self.assertIn("Falta", fallo("preguntas_revisadas", marcas=[{"norma": L, "bloque": "", "fecha": "20200101", "clave": "x"}]))
            poner("20980101", "20980101")                         # vuelve a cambiar: hay que mirarla otra vez
            self.assertEqual(hay(), citan)
        finally:
            normas.write_bytes(antes[0])
            boe.write_bytes(antes[1])


class Apartados(unittest.TestCase):
    def test_ocultar_anadir_y_dejarlo_como_estaba(self):
        ruta = COPIA / "datos" / "supuestos-datos.js"
        antes = ruta.read_bytes()
        try:
            r = llamar("apartados_cambiar", operacion="ocultar", ident="estudio:copia", oculto=True)
            self.assertEqual(list(r["cambios"]), ["datos/supuestos-datos.js"])
            campos = {"sitio": "practicar:final", "titulo": "Trucos", "texto": "Uno", "enlace": "", "boton": "", "letra": "", "seccion": ""}
            self.assertIn("https://", fallo("apartados_cambiar", operacion="poner", campos=dict(campos, enlace="javascript:x"), ident=None))
            r = llamar("apartados_cambiar", operacion="poner", campos=campos, ident=None)
            self.assertEqual((r["id"], r["paginas"][2]["propios"][0]["donde"]), ("trucos", "al final"))
            llamar("menu_ocultar", archivo="supuesto_1", oculto=True)
            llamar("menu_ocultar", archivo="supuesto_1", oculto=False)
            self.assertEqual([x["id"] for x in llamar("apartados_leer")["paginas"][1]["fijos"] if x["oculto"]], ["estudio:copia"])
            self.assertIn("mover más", fallo("apartados_cambiar", operacion="mover", ident="trucos", paso=1))
            llamar("apartados_cambiar", operacion="quitar", ident="trucos")
            llamar("apartados_cambiar", operacion="ocultar", ident="estudio:copia", oculto=False)
            self.assertNotIn("APARTADOS", ruta.read_text(encoding="utf-8"))
        finally:
            ruta.write_bytes(antes)


class Juntar(unittest.TestCase):
    """El menú cambiado a la vez en la web y en el ordenador."""
    MENU = "datos/supuestos-datos.js"

    def setUp(self):
        self.base = (RAIZ / self.MENU).read_text(encoding="utf-8")

    def con(self, *pasos, texto=None):
        import menu_datos
        menu = menu_datos.leer(texto or self.base)
        for p in pasos:
            p(menu)
        return menu_datos.escribir_texto(texto or self.base, menu)

    def juntar(self, suyo, mio):
        import menu_datos
        r = llamar("juntar", ruta=self.MENU, base=self.base, suyo=suyo, mio=mio)
        return menu_datos.leer(r["texto"]), r

    def test_cada_uno_lo_suyo(self):
        import menu_datos as md
        todos = md.archivos_del_menu(md.leer(self.base))
        a, b, c = todos[0], todos[1], todos[2]
        suyo = self.con(lambda m: md.editar(m, a, titulo="Suyo"), lambda m: md.quitar(m, c),
                        lambda m: md.anadir(m, {"archivo": "nuevo_suyo", "titulo": "N"}, "examenes"))
        mio = self.con(lambda m: md.editar(m, a, ref="MIA"), lambda m: md.editar(m, b, titulo="Mío"),
                       lambda m: md.crear_seccion(m, "Repaso"), lambda m: md.crear_grupo(m, "repaso", "Fin"),
                       lambda m: md.anadir(m, {"archivo": "nuevo_mio", "titulo": "M"}, "repaso/fin"))
        menu, r = self.juntar(suyo, mio)
        self.assertEqual(r["choques"], [])
        ficha = {k: md.buscar(menu, k)[1][md.buscar(menu, k)[2]] for k in (a, b)}
        self.assertEqual([ficha[a]["titulo"], ficha[a]["ref"], ficha[b]["titulo"]], ["Suyo", "MIA", "Mío"])
        self.assertIsNone(md.buscar(menu, c))
        self.assertEqual(md.buscar(menu, "nuevo_mio")[0], "repaso/fin")
        self.assertEqual(md.buscar(menu, "nuevo_suyo")[0], "examenes")

    def test_el_orden_de_quien_lo_cambia(self):
        import menu_datos as md
        lista = next(x for _c, x in md._listas(md.leer(self.base)) if len(x) > 2)
        a, b = lista[0]["archivo"], lista[1]["archivo"]
        otro = self.con(lambda m: md.mover(m, a, 1))
        for suyo, mio in ((otro, self.con(lambda m: md.editar(m, b, titulo="X"))), (self.con(lambda m: md.editar(m, b, titulo="X")), otro)):
            menu, r = self.juntar(suyo, mio)
            self.assertEqual(r["choques"], [])
            _clave, l, i = md.buscar(menu, a)
            self.assertEqual((l[i - 1]["archivo"], l[i - 1]["titulo"]), (b, "X"))

    def test_lo_mismo_distinto_se_dice(self):
        import menu_datos as md
        a = md.archivos_del_menu(md.leer(self.base))[0]
        menu, r = self.juntar(self.con(lambda m: md.editar(m, a, titulo="Suyo")), self.con(lambda m: md.editar(m, a, titulo="Mío")))
        self.assertEqual(r["choques"], [a + ": titulo"])
        self.assertEqual(md.buscar(menu, a)[1][md.buscar(menu, a)[2]]["titulo"], "Mío")
        menu, r = self.juntar(self.con(lambda m: md.quitar(m, a)), self.con(lambda m: md.editar(m, a, titulo="Mío")))
        self.assertEqual(len(r["choques"]), 1)
        self.assertIsNotNone(md.buscar(menu, a))

    def test_iguales_y_normas(self):
        self.assertEqual(self.juntar(self.base, self.base)[1]["texto"], self.base)
        ruta = "datos/normas-datos.js"
        base = (RAIZ / ruta).read_text(encoding="utf-8")
        nueva = '{ siglas: ["%s"], boe: "BOE-A-1999-%d" },\n'
        suyo, mio = (base.replace("window.NORMAS = [\n", "window.NORMAS = [\n    " + nueva % x) for x in (("Suya", 1), ("Mía", 2)))
        r = llamar("juntar", ruta=ruta, base=base, suyo=suyo, mio=mio)
        self.assertEqual(r["choques"], [])
        self.assertTrue("BOE-A-1999-1" in r["texto"] and "BOE-A-1999-2" in r["texto"])

    def test_respuestas_a_impugnaciones(self):
        import respuestas_datos as rd
        de = lambda **k: rd.componer({c: {"respuesta": t, "fecha": "2026-12-22"} for c, t in k.items()})   # noqa: E731
        r = llamar("juntar", ruta=rd.ARCHIVO, base=de(uno="A", dos="B"), suyo=de(uno="A", tres="C"), mio=de(uno="A2", dos="B") + "robar();")
        self.assertEqual((r["choques"], {k: v["respuesta"] for k, v in rd.leer_texto(r["texto"]).items()}), ([], {"uno": "A2", "tres": "C"}))
        self.assertNotIn("robar", r["texto"])
        self.assertRaises(ValueError, rd.leer_texto, "self.SUPC1_RESPUESTAS = roto")
        self.assertEqual((RAIZ / rd.ARCHIVO).read_text(encoding="utf-8")[:len(rd.CABECERA)], rd.CABECERA)


def operar(datos, operacion, **args):
    r = llamar("operar", datos=datos, operacion=operacion, **args)
    return r["datos"], r["ir"]


class Herramientas(unittest.TestCase):
    """Los menús Edición y Herramientas del escritorio, desde la web."""
    def setUp(self):
        self.d = llamar("abrir", ruta="supuestos/supuesto_3.html")["datos"]
        self.n = len(self.d["preguntas"])

    def test_buscar_y_reemplazar(self):
        self.d["preguntas"][2]["q"] = "Dispone de diez <b>días</b> y otros diez días"
        r = llamar("buscar", texto="DIEZ DÍAS", abierto={"ruta": None, "datos": self.d}, todos=False)[0]["sitios"]
        mia = [x for x in r if x["ruta"] == ["preguntas", 2, "q"]]
        self.assertEqual((mia[0]["veces"], mia[0]["partes"]), (2, ["Dispone de ", "diez días", " y otros ", "diez días", ""]))
        d, ir = operar(self.d, "reemplazar", texto="diez días", nuevo="un mes", solo=[["preguntas", 2, "q"]])
        self.assertEqual((d["preguntas"][2]["q"], ir["cuantas"]), ("Dispone de un mes y otros un mes", 2))
        self.assertIn("nada que reemplazar", fallo("operar", datos=self.d, operacion="reemplazar", texto="xyzxyz", nuevo=""))

    def test_importar_texto_csv_y_word(self):
        texto = "1) ¿Una?\na) no\nb) *sí\nc) quizá\nd) nunca\n\n2) ¿Dos?\na) x\nb) y\nc) z\nd) w\nCorrecta: b, c"
        d, ir = operar(self.d, "importar", texto=texto, bloque=0)
        self.assertEqual((ir["cuantas"], ir["marcadas"]), (2, [self.n, self.n + 1]))
        self.assertEqual([p["correctas"] for p in d["preguntas"][-2:]], [[1], [1, 2]])
        self.assertTrue(any("enunciado" in a for a in ir["avisos"]))
        vuelta = llamar("exportar", datos=d, indices=[self.n, self.n + 1])
        self.assertTrue(vuelta.startswith("\ufeffPregunta;A;B;C;D"))
        d2, ir2 = operar(d, "importar", texto=vuelta, bloque=0, csv=True)
        self.assertEqual([p["a"] for p in d2["preguntas"][-2:]], [p["a"] for p in d["preguntas"][-2:]])
        self.assertIn("b) *sí", llamar("exportar", datos=d, indices=[self.n], csv=False))
        self.assertIn("ninguna pregunta", fallo("operar", datos=self.d, operacion="importar", texto="hola", bloque=0))
        import zipfile
        w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
        parrafo = lambda t, n="": "<w:p><w:r><w:rPr>%s</w:rPr><w:t>%s</w:t></w:r></w:p>" % (n, t)   # noqa: E731
        (COPIA / "nuevas").mkdir(exist_ok=True)
        with zipfile.ZipFile(COPIA / "nuevas" / "importar.docx", "w") as z:
            z.writestr("word/document.xml", "<w:document %s><w:body>%s</w:body></w:document>" % (w, "".join(
                [parrafo("1. ¿De Word?"), parrafo("a) una"), parrafo("b) dos", "<w:b/>"), parrafo("c) tres")])))
        self.assertIn("b) *dos", llamar("leer_word"))
        self.assertIn("b) <b>dos</b>", llamar("leer_word", negrita=False))

    def test_plantillas_y_copiar_de_otro(self):
        nombre = llamar("plantillas")[0]["nombre"]
        d, ir = operar(self.d, "de_plantilla", plantilla=nombre, i=1)
        self.assertEqual((ir["pregunta"], d["preguntas"][2]["a"]), (2, ["Verdadera", "Falsa"]))
        otras = llamar("preguntas_de", ruta="supuestos/supuesto_1.html")
        d, ir = operar(self.d, "copiar_de", ruta="supuestos/supuesto_1.html", indices=[0, 3], bloque=0)
        self.assertEqual([d["preguntas"][i]["q"] for i in ir["marcadas"]], [otras[0]["texto"], otras[3]["texto"]])
        self.assertTrue(all(d["preguntas"][i]["factIds"] == [] for i in ir["marcadas"]))
        self.assertIn("Marca al menos", fallo("operar", datos=self.d, operacion="copiar_de",
                                              ruta="supuestos/supuesto_1.html", indices=[], bloque=0))

    def test_repetidas_y_estadisticas(self):
        d, _ir = operar(self.d, "copiar_de", ruta="supuestos/supuesto_1.html", indices=[0], bloque=0)
        r = llamar("repetidas", datos=d, ruta="supuestos/supuesto_3.html")
        self.assertTrue(any(x["ruta"] == "supuestos/supuesto_1.html" and x["n"] == self.n and x["parecido"] == 100 for x in r))
        self.assertFalse(any(x["ruta"] == "supuestos/supuesto_3.html" for x in r))
        self.assertTrue(all(x["ruta"] is None for x in llamar("repetidas", datos=d, otros=False)))
        self.assertIn("ESTADÍSTICAS", llamar("estadisticas", datos=d))

    def test_versiones(self):
        html = (COPIA / "supuestos" / "supuesto_3.html").read_text(encoding="utf-8")
        self.assertEqual(llamar("leer_version", datos=self.d, html=html)["cambios"], [])
        cambiado = json.loads(json.dumps(self.d))
        cambiado["preguntas"].pop()
        cambiado["config"]["titulo"] = "OTRO"
        r = llamar("leer_version", datos=cambiado, html=html)
        self.assertTrue(any("titulo" in c for c in r["cambios"]) and any("nueva" in c for c in r["cambios"]))
        d, _ir = operar(cambiado, "poner_datos", nuevos=r["datos"], mensaje="Vale")
        self.assertEqual(como_js(d), como_js(self.d))

    def test_revisar_la_pagina_que_manda_otra_persona(self):
        web = (puente.RAIZ / "supuestos" / "supuesto_3.html").read_text(encoding="utf-8")
        self.assertEqual(llamar("revisar_pagina", html=web, web=web)["cambios"], [])
        d = json.loads(json.dumps(self._datos_de(web)))
        d["preguntas"][1]["q"] = "¿Otra cosa?"
        d["preguntas"][1]["correctas"] = [2]
        d["enunciados"][0]["factBlocks"][0]["paragraphs"].append("Un hecho <b>más</b>.")
        suya = self._con_datos(web, d)
        r = llamar("revisar_pagina", html=suya, web=web)
        self.assertEqual(r["graves"], [])
        frase, = [c for c in r["cambios"] if c["texto"].startswith("Enunciado")]
        self.assertEqual(frase["detalle"], [["", "", "Un hecho más."]])
        # reescrita del todo, pero con las mismas opciones: es la misma, y se ve cómo estaba y cómo queda
        q, = [c for c in r["cambios"] if c["texto"].startswith("Pregunta")]
        self.assertIn("Pregunta 2: cambia texto, correcta", q["texto"])
        self.assertEqual(q["detalle"][0][2], "¿Otra cosa?")
        self.assertEqual(q["detalle"][1], ["correcta", "A", "C"])
        # se publica nuestro armazón: de la suya solo entran los datos
        colada = suya.replace("</body>", "<script>robar()</script></body>")
        r = llamar("revisar_pagina", html=colada, web=web)
        self.assertNotIn("robar()", r["html"])
        self.assertIn("Un hecho <b>más</b>.", json.dumps(self._datos_de(r["html"]), ensure_ascii=False))
        for malo in ("<img src=x onerror=alert(1)>", "<b onclick=x>a</b>", "<script>x</script>", '<a href="javascript:x">a</a>'):
            d["preguntas"][0]["law"] = malo
            self.assertTrue(any("código" in g for g in llamar("revisar_pagina", html=self._con_datos(web, d), web=web)["graves"]), malo)

    def test_revisar_detalle_y_supuesto_nuevo(self):
        web = (puente.RAIZ / "supuestos" / "supuesto_3.html").read_text(encoding="utf-8")
        d = self._datos_de(web)
        antes = d["preguntas"][0]["q"]
        d["preguntas"][0].update(q=antes + " (revisada)", tip="Un consejo nuevo")
        r = llamar("revisar_pagina", html=self._con_datos(web, d), web=web)
        self.assertEqual(len(r["cambios"]), 1)
        que = {x[0]: x[1:] for x in r["cambios"][0]["detalle"]}
        self.assertTrue(que["texto"][1].endswith("(revisada)"))
        self.assertEqual(que["consejo"][1], "Un consejo nuevo")
        r = llamar("revisar_pagina", html=web)
        self.assertIn("Supuesto nuevo", r["cambios"][0]["texto"])
        self.assertEqual(self._datos_de(r["html"])["preguntas"], self._datos_de(web)["preguntas"])

    def test_ningun_supuesto_de_la_web_parece_llevar_codigo(self):
        for p in sorted((puente.RAIZ / "supuestos").glob("*.html")):
            t = p.read_text(encoding="utf-8")
            self.assertFalse([g for g in llamar("revisar_pagina", html=t, web=t)["graves"] if "código" in g], p.name)

    def _datos_de(self, html):
        import datos_html as dh
        with tempfile.TemporaryDirectory() as c:
            p = Path(c) / "x.html"
            p.write_text(html, encoding="utf-8")
            return dh.leer_html(p)[0]

    def _con_datos(self, html, datos):
        import datos_html as dh
        with tempfile.TemporaryDirectory() as c:
            return dh.escribir_html(Path(c) / "x.html", html, datos, "json", copia=False)

    def test_simulacro(self):
        f = llamar("simulacro_fuentes")
        self.assertEqual(len(f), len(list((RAIZ / "supuestos").glob("*.html"))))
        rutas = [x["ruta"] for x in f]
        hay = llamar("simulacro_contar", rutas=rutas)
        self.assertLessEqual(hay["casos"], sum(x["casos"] for x in f))
        r = llamar("simulacro_generar", rutas=rutas, teoria=0, casos=2, titulo="Prueba", semilla="7")
        self.assertEqual(len(r["datos"]["enunciados"]), 2)
        self.assertEqual(r, llamar("simulacro_generar", rutas=rutas, teoria=0, casos=2, titulo="Prueba", semilla="7"))
        nuevo = llamar("nuevo", datos=r["datos"])
        self.assertEqual((nuevo["ruta"], nuevo["datos"]["config"]["titulo"]), (None, "Prueba"))
        self.assertIn("ninguna pregunta", fallo("simulacro_generar", rutas=rutas, teoria=0, casos=0))

    def test_impugnaciones(self):
        q, titulo = self.d["preguntas"][4]["q"], self.d["config"]["titulo"]
        csv = 'Marca temporal,ID,Supuesto,Pegunta,Impugnacion del usuario\n1/2/2026,I-7,"%s","9. %s ‖ a ‖ b","No, por esto"\n' % (
            titulo.replace('"', '""'), q.replace('"', '""'))
        r = llamar("impugnaciones", csv=csv)[0]
        self.assertEqual((r["clave"], r["ruta"], r["n"], r["parecido"]), ("I-7", "supuestos/supuesto_3.html", 4, 100))
        self.assertEqual((r["fecha"], r["texto"]), ("1/2/2026", "No, por esto"))

    def test_contestar_una_impugnacion(self):
        csv = 'Marca temporal,ID,Supuesto,Pegunta,Impugnacion del usuario,Resuelta,Respuesta\n1/2/2026 10:00:00,%s,"%s","5. %s",No,,\n' % (
            "ABCDEF123", self.d["config"]["titulo"].replace('"', '""'), self.d["preguntas"][4]["q"].replace('"', '""'))
        una = lambda: llamar("impugnaciones", csv=csv)[0]   # noqa: E731
        x = una()
        self.assertEqual((x["web"], x["resuelta"], x["aqui"], x["respuesta"]), ("ABCDEF123", False, False, ""))
        r = llamar("impugnacion_responder", web=x["web"], respuesta=' Sí:\n"la B" </script> ', fecha="2026-12-22")
        self.assertEqual(list(r["cambios"]), ["datos/impugnaciones-datos.js"])
        x = una()
        self.assertEqual((x["resuelta"], x["aqui"], x["respuesta"]), (True, True, 'Sí:\n"la B" </script>'))
        self.assertTrue(llamar("impugnaciones_de", csv=csv, datos=self.d, ruta="supuestos/supuesto_3.html")[0]["resuelta"])
        self.assertEqual(sum(len(y["impugnaciones"]) for y in llamar("pendientes", impugnadas=csv).values()), 0)
        self.assertIn("demasiado larga", fallo("impugnacion_responder", web="x", respuesta="a" * 3001, fecha="2026-12-22"))
        llamar("impugnacion_responder", web=x["web"], respuesta=None, fecha="")
        self.assertFalse(una()["resuelta"])

    def test_poner_todo_al_dia(self):
        import datos_html as dh
        p = COPIA / "supuestos" / "supuesto_1.html"
        bien, datos = p.read_text(encoding="utf-8"), dh.leer_html(p)[0]
        try:
            p.write_text(dh.RE_MOTOR.sub('<meta name="motor-plantilla" content="1"', bien, count=1), encoding="utf-8")
            self.assertIn("supuestos/supuesto_1.html", llamar("atrasados"))
            r = llamar("poner_al_dia")
            self.assertIn("supuesto_1.html", r["hechos"])
            self.assertIn("supuestos/supuesto_1.html", r["cambios"])
            self.assertEqual(llamar("atrasados"), [])
            self.assertEqual(dh.leer_html(p)[0], datos)
        finally:
            p.write_text(bien, encoding="utf-8")

    def test_html_autonomo(self):
        """Pide lo que le falta (y las fuentes de cada hoja de estilos) y lo mete todo dentro."""
        ausentes, vueltas = [], 0
        while True:
            r = llamar("autonomo", datos=self.d, ausentes=ausentes)
            if "html" in r:
                break
            vueltas += 1
            self.assertLess(vueltas, 6)
            for ruta in r["traer"]:
                if (RAIZ / ruta).is_file():
                    (COPIA / ruta).parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy(RAIZ / ruta, COPIA / ruta)
                else:
                    ausentes.append(ruta)
        self.assertEqual((ausentes, r["faltan"]), ([], []))
        self.assertNotRegex(r["html"], r'<script[^>]*\bsrc="\.\./|rel="stylesheet" href="\.\./')
        self.assertIn("font/woff2;base64,", r["html"])

    def _completo(self, **args):
        ausentes = []
        for _ in range(8):
            r = llamar("autonomo", ausentes=ausentes, **args)
            if "html" in r:
                return r["html"]
            for ruta in r["traer"]:
                if (RAIZ / ruta).is_file():
                    (COPIA / ruta).parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy(RAIZ / ruta, COPIA / ruta)
                else:
                    ausentes.append(ruta)
        self.fail("no acaba de reunir las piezas")

    def test_bajar_completo_y_volver_a_traerlo(self):
        """Lo que vuelve sin tocar es igual; lo cambiado se cuenta; las imágenes y el logotipo recuperan su nombre."""
        foto_ = COPIA / "supuestos" / "img" / "supuesto_1" / "nomina.png"
        foto_.parent.mkdir(parents=True, exist_ok=True); foto_.write_bytes(b"\x89PNG una")
        self.addCleanup(foto_.unlink)
        d = llamar("abrir", ruta="supuestos/supuesto_1.html")["datos"]
        d["preguntas"][0]["imgs"] = [{"src": "img/supuesto_1/nomina.png", "pie": "La nómina"}]
        for n, q in enumerate(d["preguntas"]):
            q["_k"] = "k%d" % n                                 # la clave que pone el editor web no es un cambio
        abierto = {"ruta": "supuestos/supuesto_1.html", "datos": d}
        html = self._completo(datos=d, ruta=abierto["ruta"], fecha="hoy")
        self.assertLess(html.index('id="datos-supuesto"'), 3000, "los datos van arriba del todo")
        self.assertEqual(html.count('<script type="application/json" id="datos-supuesto"'), 1)
        self.assertNotIn("nomina.png", html[:html.index('id="supuesto-descargado"')])

        r = llamar("leer_completo", html=html, abierto=abierto)
        self.assertEqual((r["ruta"], r["fecha"], r["cambios"], r["cambiadoAqui"], r["paginaCambiada"], r["faltan"], r["imagenes"]),
                         (abierto["ruta"], "hoy", [], False, False, [], []))
        self.assertEqual(r["datos"]["preguntas"][0]["imgs"], [{"src": "img/supuesto_1/nomina.png", "pie": "La nómina"}])
        self.assertEqual(r["datos"]["config"]["logo"], d["config"]["logo"])

        # cambiado con el Bloc de notas (que deja finales de línea de Windows y una marca al principio)
        otra = "data:image/png;base64,iVBORw0KGgo="
        viejo = json.dumps(d["preguntas"][1]["q"], ensure_ascii=False).replace("<", "\\u003c")
        self.assertIn(viejo, html)
        cambiado = html.replace(viejo, '"¿Otra cosa?"', 1).replace('"pie": "La nómina"\n', '"pie": "La nómina"}, {"src": "%s"\n' % otra, 1)
        r = llamar("leer_completo", html="\ufeff" + cambiado.replace("\n", "\r\n"), abierto=abierto)
        self.assertEqual(r["datos"]["preguntas"][1]["q"], "¿Otra cosa?")
        self.assertTrue(any("regunta" in c for c in r["cambios"]), r["cambios"])
        self.assertFalse(r["paginaCambiada"])
        nueva = r["datos"]["preguntas"][0]["imgs"][1]
        self.assertEqual((nueva["src"], [nueva["origen"]]), ("", r["imagenes"]))
        self.assertEqual(Path(nueva["origen"]).read_bytes(), b"\x89PNG\r\n\x1a\n")

        # la página tocada no se trae, y se dice; y si aquí también ha cambiado, se avisa
        r = llamar("leer_completo", html=html.replace("</body>", "<p>mío</p></body>"), abierto=abierto)
        self.assertTrue(r["paginaCambiada"])
        d["config"]["titulo"] += " bis"
        self.assertTrue(llamar("leer_completo", html=html, abierto=abierto)["cambiadoAqui"])

    def test_traer_un_archivo_roto_dice_la_linea(self):
        html = self._completo(datos=self.d, ruta="supuestos/supuesto_1.html")
        roto = html.replace('"titulo": ', '"titulo" ', 1)
        linea = next(i for i, l in enumerate(roto.split("\n"), 1) if '"titulo" ' in l)
        self.assertIn("línea %d del archivo" % linea, fallo("leer_completo", html=roto))
        self.assertIn("no se ha encontrado", fallo("leer_completo", html="<p>hola</p>"))
        self.assertIn("falta la parte", fallo("leer_completo", html='<script id="datos-supuesto">{}</script>'))

    def test_plantilla_vacia_para_el_ordenador(self):
        r = llamar("leer_completo", html=self._completo())
        self.assertEqual((r["ruta"], r["archivo"], r["paginaCambiada"]), (None, "", False))
        self.assertGreater(len(r["datos"]["preguntas"]), 0)

    def test_traer_uno_de_los_de_la_web(self):
        """También vale el archivo tal como está en GitHub, sin ficha."""
        r = llamar("leer_completo", html=(COPIA / "supuestos" / "supuesto_2.html").read_text(encoding="utf-8"))
        self.assertEqual((r["ruta"], r["cambiadoAqui"], r["paginaCambiada"]), (None, False, False))

    def test_ayuda(self):
        texto = (RAIZ / "Py" / "INSTRUCCIONES.txt").read_text(encoding="utf-8")
        r = llamar("ayuda", texto=texto, pestana=1)
        self.assertIn("BLOQUES", r["secciones"][r["i"]]["titulo"])
        r = llamar("ayuda", texto=texto, pestana=None)
        self.assertIn("EN LA WEB", r["secciones"][r["i"]]["titulo"])


class Resto(unittest.TestCase):
    def test_comprobar_igual_que_en_el_escritorio(self):
        r = llamar("comprobar", datos=llamar("abrir", ruta="supuestos/supuesto_1.html")["datos"])
        self.assertTrue(r["texto"].startswith("REVISIÓN DEL SUPUESTO\n"))
        self.assertIn("Puntuación máxima del examen", r["texto"])
        self.assertEqual(r["errores"], 0)

    def test_textos(self):
        self.assertEqual(llamar("limpiar", texto="<b>uno\n\n\n\ndos</b>  x "), "<b>uno</b>\n\n<b>dos</b> x")
        self.assertEqual(llamar("parrafos", texto="a\n\nb"), ["a", "b"])
        self.assertEqual(llamar("siguiente_vineta", vineta="3.\t"), "4.\t")

    def test_citas(self):
        citas = llamar("citas_boe", texto="Según el art. 21 de la LPAC, el plazo…")
        self.assertEqual(citas[0]["cita"], "art. 21 LPAC")
        self.assertTrue(citas[0]["url"].startswith("https://www.boe.es/"))

    def test_version(self):
        base = (RAIZ / "config" / "version.js").read_text(encoding="utf-8")
        import re
        v = lambda n: re.sub(r'"v[\d.]+"', '"%s"' % n, base)   # noqa: E731
        r = llamar("version_siguiente", textos=[v("v29.9"), v("v29.10"), v("v28.99")])
        self.assertEqual((r["antes"], r["despues"]), ("v29.10", "v29.11"))
        self.assertEqual(r["texto"], v("v29.11"))

    def test_errores_controlados(self):
        self.assertIn("No existe la función", fallo("borrar_todo"))
        self.assertIn("No existe la operación", fallo("operar", datos=llamar("nuevo")["datos"], operacion="x"))
        self.assertNotEqual(fallo("abrir", ruta="supuestos/no_existe.html"), "")

    def test_huella_de_git(self):
        p = RAIZ / "supuestos" / "supuesto_1.html"
        r = subprocess.run(["git", "hash-object", "--no-filters", str(p)], capture_output=True, text=True)
        if r.returncode:
            self.skipTest("sin git")
        self.assertEqual(puente.huella(p.read_bytes()), r.stdout.strip())


class LoDelEditorNuevo(unittest.TestCase):
    """Arrastrar, cambiar varias, guardado solo, buscar en todos, pegar, estadísticas, falladas y notas."""
    RUTA = "supuestos/supuesto_1.html"

    def setUp(self):
        self.d = llamar("abrir", ruta=self.RUTA)["datos"]

    def op(self, operacion, **k):
        r = llamar("operar", datos=self.d, operacion=operacion, **k)
        self.d = r["datos"]
        return r["ir"]

    def test_llevar_preguntas(self):
        textos = [q["q"] for q in self.d["preguntas"]]
        meta = self.d["preguntas"][5]
        ir = self.op("pregunta_llevar", indices=[0, 1], junto=5, despues=True)
        ps = self.d["preguntas"]
        i = next(k for k, q in enumerate(ps) if q["q"] == meta["q"])
        self.assertEqual([q["q"] for q in ps[i + 1:i + 3]], textos[:2])
        self.assertEqual({q["statementId"] for q in ps[i + 1:i + 3]}, {meta["statementId"]})
        self.assertEqual(ir["marcadas"], [i + 1, i + 2])
        self.assertEqual(sorted(q["q"] for q in ps), sorted(textos))

    def test_cambiar_varias(self):
        e = self.d["enunciados"][1]["id"]
        antes = self.d["preguntas"][3]["q"]
        self.op("preguntas_cambiar", indices=[0, 2], statement_id=e, tag=" Materia ")
        suyas = [q for q in self.d["preguntas"] if q["tag"] == "Materia"]
        self.assertEqual(len(suyas), 2)
        self.assertEqual({q["statementId"] for q in suyas}, {e})
        self.assertTrue(any(q["q"] == antes and q["tag"] != "Materia" for q in self.d["preguntas"]))
        self.assertIn("No existe el bloque", fallo("operar", datos=self.d, operacion="preguntas_cambiar", indices=[0], bloque_id="NO"))

    def test_llevar_lo_demas(self):
        ids = [e["id"] for e in self.d["enunciados"]]
        self.op("enunciado_llevar", i=0, a=2)
        self.assertEqual([e["id"] for e in self.d["enunciados"]][:3], [ids[1], ids[2], ids[0]])
        q = self.d["preguntas"][0]
        buena = q["a"][q["c"]]
        self.op("respuesta_llevar", i=0, k=q["c"], a=len(q["a"]) - 1)
        q = self.d["preguntas"][0]
        self.assertEqual(q["a"][-1], buena)
        self.assertEqual((q["c"], q["correctas"]), (len(q["a"]) - 1, [len(q["a"]) - 1]))
        e = next(k for k, x in enumerate(self.d["enunciados"]) if len(x["factBlocks"]) > 1)
        hechos = [x["id"] for x in self.d["enunciados"][e]["factBlocks"]]
        self.op("hecho_llevar", i=e, k=0, a=1)
        self.assertEqual([x["id"] for x in self.d["enunciados"][e]["factBlocks"]][:2], [hechos[1], hechos[0]])

    def test_pegar_una_pregunta_entera(self):
        n = len(self.d["preguntas"])
        self.op("pregunta_anadir", i=0, cuantas=1, respuestas=4)
        self.op("pegar_pregunta", i=1, texto="1. ¿Cuál es?\na) una\nb) otra\nc) la tercera\nCorrecta: c\nMotivación: art. 1 CE\n\n2. ¿Y esta?\na) x\nb) *y")
        q, otra = self.d["preguntas"][1:3]
        self.assertEqual((q["q"], q["a"], q["correctas"], q["law"]), ("¿Cuál es?", ["una", "otra", "la tercera"], [2], "art. 1 CE"))
        self.assertEqual((otra["q"], otra["correctas"], otra["statementId"]), ("¿Y esta?", [1], q["statementId"]))
        self.assertEqual(len(self.d["preguntas"]), n + 2)

    def test_guardado_solo(self):
        for i, q in enumerate(self.d["preguntas"]):
            q["_k"] = "k%d" % i
        self.d["config"]["titulo"] = "GUARDADO SOLO"
        archivo = COPIA / self.RUTA
        antes = archivo.read_bytes()
        menu = (COPIA / "datos" / "supuestos-datos.js").read_bytes()
        try:
            r = llamar("guardar_solo", datos=self.d)
            self.assertIn(self.RUTA, r["cambios"])
            self.assertIn("datos/supuestos-datos.js", r["cambios"])       # la tarjeta del menú lleva el título
            texto = archivo.read_text(encoding="utf-8")
            self.assertIn("GUARDADO SOLO", texto)
            self.assertNotIn("_k", json.dumps(llamar("abrir", ruta=self.RUTA)["datos"]))
            self.assertEqual(r["imagenes"], {})
        finally:
            archivo.write_bytes(antes)
            (COPIA / "datos" / "supuestos-datos.js").write_bytes(menu)
        llamar("nuevo")
        self.assertIn("a mano", fallo("guardar_solo", datos=self.d))

    def test_buscar_en_todos(self):
        r = llamar("buscar", texto="seguridad social")
        self.assertGreater(len(r), 3)
        for y in [y for x in r for y in x["sitios"]]:                # cada vez que sale, entre lo que tiene alrededor
            self.assertEqual({p.lower() for p in y["partes"][1::2]}, {"seguridad social"})
            self.assertEqual((len(y["partes"]), len(y["partes"][1::2])), (2 * y["veces"] + 1, y["veces"]))
        self.assertEqual(llamar("buscar", texto="esto no está en ningún sitio"), [])
        total = lambda **q: sum(y["veces"] for x in llamar("buscar", sensible=True, **q) for y in x["sitios"])
        self.assertGreater(total(texto="ET"), total(texto="ET", entera=True))          # «RETA» no es el ET
        # el abierto cuenta con lo que lleve sin guardar
        d = copy.deepcopy(self.d); d["config"]["ambito"] = "Ámbito inventado"
        self.assertEqual([x["sitios"][0]["donde"] for x in llamar("buscar", texto="ámbito inventado", abierto={"ruta": "supuestos/supuesto_1.html", "datos": d})], ["Ámbito del supuesto"])

    def test_cambiar_en_varios(self):
        r = llamar("buscar", texto="LGSS", entera=True)[:3]
        de = {x["ruta"]: {"texto": "LGSS", "nuevo": "TRLGSS", "entera": True, "solo": [x["sitios"][0]["ruta"]]} for x in r}
        x = llamar("operar_en_varios", operacion="reemplazar", de=de)
        self.assertEqual({k: v["cuantas"] for k, v in x["hechos"].items()}, {y["ruta"]: y["sitios"][0]["veces"] for y in r})
        self.assertEqual(set(x["cambios"]) - {"datos/supuestos-datos.js"}, set(de))
        quedan = {y["ruta"]: sum(z["veces"] for z in y["sitios"]) for y in llamar("buscar", texto="LGSS", entera=True)}
        for y in r:
            self.assertEqual(quedan.get(y["ruta"], 0), sum(z["veces"] for z in y["sitios"][1:]))

    def test_estadisticas_en_numeros(self):
        r = llamar("estadisticas_numeros", datos=self.d)
        self.assertEqual(r["preguntas"], len(self.d["preguntas"]))
        self.assertEqual(sum(n for _l, n in r["letras"]), sum(len(q["correctas"]) for q in self.d["preguntas"]))
        self.assertEqual(sum(b["preguntas"] for b in r["bloques"]), r["preguntas"])
        self.d["preguntas"][3]["law"] = " "
        self.assertIn(3, llamar("estadisticas_numeros", datos=self.d)["sinMotivacion"])

    def test_falladas(self):
        t = self.d["config"]["titulo"]
        csv = ("Marca temporal,Nombre supuesto,Pregunta 1,Pregunta 2\n1/1/2026,\"%s\",Correcta,Incorrecta: la b\n"
               "2/1/2026,\"%s\",Incorrecta: la c,Incorrecta: la b\n3/1/2026,Otro,Correcta,Correcta\n4/1/2026,\"%s\",Sin contestar,Correcta\n") % (t, t, t)
        r = llamar("falladas", csv=csv, datos=self.d)
        self.assertEqual(r["examenes"], 3)
        self.assertEqual({k: r["filas"][0][k] for k in ("n", "aciertos", "fallos", "blancos", "marcada", "dudosa")},
                         {"n": 0, "aciertos": 1, "fallos": 1, "blancos": 1, "marcada": "la c", "dudosa": False})
        self.assertEqual((r["filas"][1]["fallos"], r["filas"][1]["marcada"]), (2, "la b"))

    def _examenes(self, n, **preguntas):
        """La hoja con `n` exámenes iguales: {"p3": "Incorrecta: …"}; con las columnas repetidas que deja Google al final."""
        import csv
        import io
        s = io.StringIO()
        w = csv.writer(s)
        w.writerow(["Marca temporal", "Nombre supuesto"] + ["Pregunta " + k[1:] for k in preguntas] + ["Pregunta 3", "Pregunta 3"])
        for _ in range(n):
            w.writerow(["1/1/2026", self.d["config"]["titulo"]] + list(preguntas.values()) + ["", ""])
        return s.getvalue()

    def test_estilo(self):
        import estilo
        q = self.d["preguntas"][0]
        q["q"] = 'La empresa  "Uno, S.L." , segun la <b>resolucion</b> , pagó la la cuota ¿Cuándo'
        q["a"] = ["Dos.", "Tres.", "Un <b>mes</b>"]
        q.update(correctas=[0], c=0)
        r = llamar("repaso_estilo", datos=self.d)
        suyos = {x["regla"] for x in r["hallazgos"] if x["ruta"][:2] == ["preguntas", 0]}
        self.assertLessEqual({"espacios", "comillas", "tildes", "repetidas", "punto", "cierre"}, suyos)
        self.assertEqual([k for k, _t, solo in r["reglas"] if not solo], list(estilo.A_MANO))
        self.op("corregir_estilo", solo=[[["preguntas", 0, "q"], "tildes"]])
        self.assertIn("según la <b>resolución</b> ,", self.d["preguntas"][0]["q"])
        self.op("corregir_estilo")
        q = self.d["preguntas"][0]
        self.assertEqual(q["q"], "La empresa «Uno, S.L.», según la <b>resolución</b>, pagó la cuota ¿Cuándo")
        self.assertEqual(q["a"], ["Dos.", "Tres.", "Un <b>mes</b>."])
        self.assertEqual([x for x in llamar("repaso_estilo", datos=self.d)["hallazgos"] if x["despues"]], [])
        self.assertFalse(estilo._cierre("Los párrafos a), b) y 305.2.b) LGSS (art. 172.a) LGSS). «Sí» ¿no?"))
        self.assertTrue(estilo._cierre("La empresa «Uno S.L"))

    def test_titulos_en_mayusculas(self):
        import estilo
        titulo, bloque = "PARTE II. LA IT DE CRISTINA Y LA SEGURIDAD SOCIAL", self.d["bloques"][0]["titulo"]
        self.d["config"]["titulo"] = titulo
        self.d["preguntas"][0]["q"] = "¿Qué cobra la trabajadora, Cristina, segun la ley?"
        mia = lambda: [x for x in llamar("repaso_estilo", datos=self.d)["hallazgos"] if x["regla"] == "mayusculas" and x["ruta"] == ["config", "titulo"]]   # noqa: E731
        self.assertEqual([(x["antes"], x["despues"]) for x in mia()], [(titulo, "Parte II. La IT de Cristina y la Seguridad Social")])
        self.op("corregir_estilo", solo=[[["preguntas", 0, "q"], "tildes"]])
        self.assertEqual(self.d["config"]["titulo"], titulo)            # sin aceptarlo no se toca
        self.op("corregir_estilo", solo=[[["config", "titulo"], "mayusculas"]])
        self.assertEqual((self.d["config"]["titulo"], self.d["bloques"][0]["titulo"]), ("Parte II. La IT de Cristina y la Seguridad Social", bloque))
        self.assertEqual(mia(), [])
        self.assertEqual(estilo._normal("TEMA 3 INICIAL A · ALTAS Y BAJAS. EL RD 84/1996", {}), "Tema 3 inicial A · Altas y bajas. El RD 84/1996")
        self.assertFalse(estilo._en_mayusculas("SUPUESTO 1 Inicial") or estilo._en_mayusculas("IT 1"))

    def test_lista_con_preguntas_y_fecha(self):
        l = {s["archivo"]: s for s in llamar("supuestos")}
        self.assertTrue(all(isinstance(s["preguntas"], str) and isinstance(s["publicado"], str) for s in l.values()))
        self.assertEqual((l["supuesto_1"]["preguntas"], l["supuesto_1"]["publicado"], l["supuesto_tema7"]["publicado"]), ("15", "", "2026-12-16"))

    def test_repartir_correctas(self):
        for q in self.d["preguntas"]:
            q.update(correctas=[0], c=0, multiple=False, law="Art. 5 LGSS", tip="")
        self.d["preguntas"][1]["a"][3] = "Ninguna de las anteriores es correcta."
        self.d["preguntas"][2]["law"] = "La opción B es falsa."
        self.d["preguntas"][3]["law"] = "La opción 1 es correcta porque sí."
        buenas = [q["a"][0] for q in self.d["preguntas"]]
        self.op("repartir_correctas")
        ps = self.d["preguntas"]
        self.assertEqual([q["a"][q["c"]] for q in ps], buenas)
        self.assertEqual((ps[1]["c"], ps[2]["c"], ps[3]["c"]), (0, 0, 0))
        cuantas = [sum(q["c"] == k for q in ps) for k in range(4)]
        self.assertLessEqual(max(cuantas) - min(cuantas), 1)

    def test_articulos_citados(self):
        texto = ("Los arts. 357 y 358 LGSS; el art. 41.1 y 2 ET. Según el <b>art. 147.2.c).5.º</b> de la LGSS y el art. 130 bis LGSS; "
                 "artículos 14, 15 y 16 del RD 1415/2004, art. 23.2.B) del Reglamento, artículo 12 LGSS. El art. 7 de otra ley.")
        r = llamar("citas_de", texto=texto, ambito="Legislación a 5 de septiembre de 2026 · Varios")
        self.assertEqual(r["fecha"], "20260905")
        self.assertEqual([(c["cita"], c["apartado"]) for c in r["citas"]], [
            ("art. 357 LGSS", ""), ("art. 358 LGSS", ""), ("art. 41 ET", "1"), ("art. 147 LGSS", "2"), ("art. 130 bis LGSS", ""),
            ("art. 14 RD 1415/2004", ""), ("art. 15 RD 1415/2004", ""), ("art. 16 RD 1415/2004", ""), ("art. 12 LGSS", "")])
        self.assertEqual(r["citas"][0]["norma"], "BOE-A-2015-11724")
        from datetime import date
        al_dia = sys.modules["puente_herramientas"]._al_dia
        self.assertEqual([al_dia(t, date(2027, 3, 1)) for t in ("VIGENTE A 27 DE SEPTIEMBRE", "a 1.º de marzo", "TRLGSS")], ["20260927", "20270301", ""])
        t = llamar("citas_de_todos")
        self.assertTrue(len(t["preguntas"]) > 5 and all(p["citas"] and len(p["clave"]) == 12 for p in t["preguntas"]))

    def test_pregunta_de_una_version(self):
        import copy
        html = (RAIZ / "supuestos/supuesto_1.html").read_text(encoding="utf-8")
        q = self.d["preguntas"][4]
        r = llamar("pregunta_en_version", html=html, q=q["q"], n=4)
        self.assertEqual((r["n"], r["pregunta"]["law"]), (4, q["law"]))
        self.assertIsNone(llamar("pregunta_en_version", html=html, q="Algo que nunca ha estado en este supuesto ni se le parece", n=4))
        q["statementId"], q["law"] = "E1", "Otra cosa"
        self.op("poner_pregunta", i=4, pregunta=r["pregunta"], mensaje="x")
        self.assertEqual((self.d["preguntas"][4]["law"], self.d["preguntas"][4]["statementId"]), (r["pregunta"]["law"], "E1"))
        # la papelera: vuelve a su sitio, y si su enunciado ya no está, al de al lado
        for n in (0, 6, len(self.d["preguntas"]) - 1):
            antes, p = copy.deepcopy(self.d["preguntas"]), copy.deepcopy(self.d["preguntas"][n])
            self.op("pregunta_borrar", indices=[n])
            self.assertEqual(self.op("recuperar_pregunta", pregunta=dict(p, _k="k1"), n=n)["pregunta"], n)
            self.assertEqual(self.d["preguntas"], antes)
        self.op("recuperar_pregunta", pregunta=dict(p, statementId="E99", factIds=["E99H1"]), n=2)
        self.assertEqual((self.d["preguntas"][2]["statementId"], self.d["preguntas"][2]["factIds"]), (self.d["preguntas"][1]["statementId"], []))

    def test_fechas_del_caso(self):
        e = self.d["enunciados"][0]
        e["factBlocks"] = e["factBlocks"][:1]
        e["factBlocks"][0]["paragraphs"] = ["Empieza el 1 de marzo de 2026. El 15 de abril lo despiden; en mayo de 2027 cobra.", "Demanda el 03/02/2026. En agosto descansa."]
        e["timeline"] = [{"date": "03/02/2026", "text": "La demanda", "red": True, "hidden": False}, {"date": "Un día", "text": "x"}]
        r = llamar("fechas_del_caso", datos=self.d, i=0)
        self.assertEqual([(x["fecha"], x["dia"], x["hito"]) for x in r["fechas"]],
                         [("2026-02-03", True, 0), ("2026-03-01", True, None), ("2026-04-15", True, None), ("2027-05-01", False, None)])
        self.assertEqual((r["sueltas"], r["fechas"][2]["texto"]), (1, "El 15 de abril lo despiden"))
        self.op("hitos_de_fechas", i=0)
        self.assertEqual([t["date"] for t in self.d["enunciados"][0]["timeline"]][2:], ["01/03/2026", "15/04/2026", "mayo de 2027"])

    def test_falladas_reconoce_la_pregunta_aunque_se_mueva(self):
        import re
        q = self.d["preguntas"][2]
        mal = next(k for k in range(len(q["a"])) if k not in q["correctas"])
        plano = re.sub(r"<[^>]*>", "", q["a"][mal])
        hoja = self._examenes(9, p3="Incorrecta: " + plano, p4="En blanco")
        x = llamar("falladas", csv=hoja, datos=self.d)["filas"][2]
        self.assertEqual((x["fallos"], x["veces"], x["opcion"], x["dudosa"]), (9, 9, mal, True))
        self.op("pregunta_llevar", indices=[2], junto=5, despues=True)
        i = next(k for k, y in enumerate(self.d["preguntas"]) if y["q"] == q["q"])
        filas = llamar("falladas", csv=hoja, datos=self.d)["filas"]
        self.assertNotEqual(i, 2)
        self.assertEqual((filas[i]["fallos"], filas[2]["fallos"]), (9, 0))
        self.d["preguntas"][i].update(correctas=[mal], c=mal)               # se corrige la buena: deja de ser dudosa
        x = llamar("falladas", csv=hoja, datos=self.d)["filas"][i]
        self.assertEqual((x["aciertos"], x["fallos"], x["dudosa"]), (9, 0, False))

    def test_no_se_sospecha_con_pocos_examenes(self):
        import re
        q = self.d["preguntas"][2]
        mal = next(k for k in range(len(q["a"])) if k not in q["correctas"])
        hoja = self._examenes(7, p3="Incorrecta: " + re.sub(r"<[^>]*>", "", q["a"][mal]))
        self.assertFalse(llamar("falladas", csv=hoja, datos=self.d)["filas"][2]["dudosa"])

    def test_pendientes_de_todos(self):
        import re
        plano = lambda t: re.sub(r"<[^>]*>", "", t)   # noqa: E731
        q = self.d["preguntas"][2]
        mal = next(k for k in range(len(q["a"])) if k not in q["correctas"])
        hoja = self._examenes(9, p3="Incorrecta: " + plano(q["a"][mal]))
        notas = {"supuesto_1": {"a": {"q": plano(self.d["preguntas"][4]["q"])[:150], "n": 4, "nota": "Mirar\n#Difícil", "quien": "Ana"}}}
        r = llamar("pendientes", examenes=hoja, notas=notas)
        x = r[self.RUTA]
        self.assertEqual([y["n"] for y in x["dudosas"]], [2])
        self.assertEqual([(y["n"], y["texto"], y["quien"]) for y in x["notas"]], [(4, "Mirar", "Ana")])
        self.assertEqual(x["etiquetas"], [{"n": 4, "texto": "difícil"}])
        self.assertTrue(all(set(y) == set(x) for y in r.values()))
        estados = {x["dudosas"][0]["clave"]: {"estado": "rechazada"}}
        self.assertEqual(llamar("pendientes", examenes=hoja, estados=estados)[self.RUTA]["dudosas"], [])
        self.assertEqual(sum(len(y["dudosas"]) + len(y["notas"]) + len(y["impugnaciones"]) for y in llamar("pendientes").values()), 0)

    def test_pendientes_con_un_supuesto_a_medias(self):
        """Uno guardado con una pregunta sin escribir sale con sus errores, y los demás también salen."""
        f = COPIA / self.RUTA
        guardado = f.read_bytes()
        self.d["preguntas"][3].update(q="", a=["", "", "", ""])
        try:
            llamar("guardar_solo", datos=self.d)
            r = llamar("pendientes")
            self.assertEqual({x["n"] for x in r[self.RUTA]["errores"]}, {3})
            self.assertTrue(all(x["texto"] for x in r[self.RUTA]["errores"]) and len(r) > 5)
        finally:
            f.write_bytes(guardado)

    def test_falladas_con_el_titulo_corregido_despues(self):
        """Los exámenes de antes de arreglar una tilde o una errata del título siguen contando; los de otro supuesto, no."""
        self.d["config"]["titulo"] = "Tema 3 inicial · Normas sobre afiliación"
        titulos = ["TEMA 3 INICAL · Normas sobre afiliacion", "Tema 3 inicial · Normas sobre afiliación",
                   "Tema 3 · Normas sobre afiliación", "Tema 2 inicial · Normas sobre afiliación", ""]
        csv = "Nombre supuesto,Pregunta 1\n" + "".join('"%s",Correcta\n' % t for t in titulos)
        self.assertEqual(llamar("falladas", csv=csv, datos=self.d)["examenes"], 2)

    def test_los_examenes_van_por_el_archivo(self):
        """El envío lleva el archivo: cambiar el título no pierde los exámenes, y los de antes se reconocen por el que tenían."""
        self.d["config"]["titulo"] = "Un título completamente nuevo"
        titulos = ["Los otros Alcántara. [supuesto_1]", "Otro título más [supuesto_1]", "LOS OTROS ALCANTARA", "Un título completamente nuevo",
                   "Un título completamente nuevo [supuesto_2]", "Un repasito antes de empezar"]
        csv = "Nombre supuesto,Pregunta 1\n" + "".join('"%s",Correcta\n' % t for t in titulos)
        self.assertEqual(llamar("falladas", csv=csv, datos=self.d, ruta="supuestos/supuesto_1.html")["examenes"], 4)

    def test_aprobar_sin_leer(self):
        for q in self.d["preguntas"]:
            q.update(a=["Una respuesta mucho más larga que las otras", "No", "Sí", "Ya"], correctas=[0], c=0, multiple=False)
        r = llamar("estadisticas_numeros", datos=self.d)["sinLeer"]
        self.assertEqual((r["pct"], r["apto"], len(r["preguntas"])), (100, True, len(self.d["preguntas"])))
        for q in self.d["preguntas"][:12]:
            q.update(correctas=[1], c=1)
        self.d["preguntas"][12]["a"] = ["Igual", "Igual", "Sí", "Ya"]         # sin una más larga: en blanco
        r = llamar("estadisticas_numeros", datos=self.d)["sinLeer"]
        self.assertEqual((r["pct"], r["apto"], r["preguntas"]), (0, False, [13, 14]))
        largos = {f: x["sinLeer"] for f, x in llamar("pendientes").items()}
        self.assertTrue(all(len(x) < 2 and all(y["pct"] >= 50 for y in x) for x in largos.values()))

    def test_temas(self):
        t = llamar("temas_todos")
        total, ids = len(t["preguntas"]), [x["id"] for x in t["temas"]]
        self.assertEqual((t["activo"], ids[0], len(ids)), (False, "S1", 36))
        self.assertEqual(llamar("definiciones")["temas"], t["temas"])
        guardado = {r: (COPIA / r).read_bytes() for r in ("supuestos/supuesto_T8IT.html", "datos/temas-datos.js")}
        sin = [(x["ruta"], x["n"]) for x in t["preguntas"] if not x["tema"]]             # las publicadas que aún no tienen tema
        ya = [(x["ruta"], x["n"]) for x in t["preguntas"] if x["tema"] == "G13"]          # las que ya eran de ese tema
        try:
            r = llamar("temas_poner", cuales={"supuestos/supuesto_T8IT.html": [0, 3]}, tema="G13")
            self.assertEqual(list(r["cambios"]), ["supuestos/supuesto_T8IT.html"])
            con = [(x["ruta"], x["n"]) for x in llamar("temas_todos")["preguntas"] if x["tema"] == "G13" and (x["ruta"], x["n"]) not in ya]
            self.assertEqual(con, [("supuestos/supuesto_T8IT.html", 0), ("supuestos/supuesto_T8IT.html", 3)])
            llamar("temas_poner", cuales={"supuestos/supuesto_T8IT.html": [0, 3]}, tema="")
            quedan = [(x["ruta"], x["n"]) for x in llamar("temas_todos")["preguntas"] if not x["tema"]]
            self.assertEqual([x for x in quedan if x not in sin], [("supuestos/supuesto_T8IT.html", 0), ("supuestos/supuesto_T8IT.html", 3)])
            self.assertEqual({x["nivel"] for x in llamar("temas_todos")["preguntas"]}, {"inicial", "avanzado", ""})
            llamar("temas_poner", cuales={"supuestos/supuesto_T8IT.html": [0, 3]}, tema="S8")
            self.assertEqual((COPIA / "supuestos/supuesto_T8IT.html").read_bytes(), guardado["supuestos/supuesto_T8IT.html"])
            self.assertEqual(list(llamar("temas_activar", activo=True)["cambios"]), ["datos/temas-datos.js"])
            self.assertTrue(llamar("temas_todos")["activo"])
            self.assertEqual(llamar("temas_todos")["simulacro"], "especifica")
            for parte in ("general", "todas"):
                self.assertEqual(list(llamar("temas_simulacro", parte=parte)["cambios"]), ["datos/temas-datos.js"])
                self.assertEqual((llamar("temas_todos")["simulacro"], llamar("temas_todos")["activo"]), (parte, True))
        finally:
            for r, b in guardado.items():
                (COPIA / r).write_bytes(b)
        # en el supuesto abierto, con lo que todavía no se ha guardado
        self.op("preguntas_cambiar", indices=[1, 2], tema="G13")
        self.assertEqual([q.get("tema") == "G13" for q in self.d["preguntas"][:4]], [False, True, True, False])
        l = llamar("temas_todos", abierto={"ruta": self.RUTA, "datos": self.d})["preguntas"]
        self.assertEqual((len(l), sum(x["tema"] == "G13" for x in l)), (total, len(ya) + 2))
        self.op("preguntas_cambiar", indices=[1], tema="")
        self.assertNotIn("tema", self.d["preguntas"][1])

    def test_tema_propuesto(self):
        for q in self.d["preguntas"]:
            q.pop("tema", None)
        q = self.d["preguntas"][0]
        nada = {"law": "", "tag": "", "q": "¿Qué día es?"}
        q.update(nada, law="Art. 169 LGSS")
        r = llamar("tema_propuesto", datos=self.d, i=0, ruta=self.RUTA)
        self.assertEqual(r["tema"], "S8")
        self.assertRegex(r["por"], r"^otras \d+ preguntas de ese tema también citan el art\. 169 LGSS$")
        q.update(nada)
        self.assertIsNone(llamar("tema_propuesto", datos=self.d, i=0))                        # no cita nada, y las demás no tienen tema
        for x in self.d["preguntas"][1:]:
            x["tema"] = "S11"
        self.assertEqual(llamar("tema_propuesto", datos=self.d, i=0, ruta=self.RUTA), {"tema": "S11", "por": "casi todas las de este supuesto son de ese tema"})
        q["law"] = "Art. 169 LGSS"
        self.assertIsNone(llamar("tema_propuesto", datos=self.d, i=0, ruta=self.RUTA))        # una cosa por la otra: no está claro
        l = llamar("temas_todos", abierto={"ruta": self.RUTA, "datos": self.d})["preguntas"]
        self.assertEqual([(x["ruta"], x["n"], x["propuesto"]) for x in l if "propuesto" in x and x["ruta"] == self.RUTA], [(self.RUTA, 0, None)])

    def test_los_temas_propuestos_aciertan(self):
        """Con todas las clasificadas: se quita cada una y su supuesto, y se mira si propone el que lleva."""
        ph = sys.modules["puente_herramientas"]
        con, bien, mal = ph._con_tema(), 0, 0
        for ruta, n, arts, tema in con:
            r = ph._proponer([x for x in con if x[0] != ruta], ruta, n, arts)
            bien, mal = bien + bool(r and r["tema"] == tema), mal + bool(r and r["tema"] != tema)
        self.assertGreater(bien, 200)
        self.assertGreater(bien / (bien + mal), 0.9)

    def test_la_web_avisa_de_los_mismos_cambios(self):
        """js/app-cambios.js y el editor tienen que ver lo mismo: la fecha del supuesto y qué artículo ha cambiado después."""
        from datetime import date
        import novedades_datos as nd
        ph = sys.modules["puente_herramientas"]
        ambitos = [d["config"].get("ambito") or "" for _f, d in ph._todos()] + ["VIGENTE A 1.º DE MARZO", "a 31 de diciembre", "Vista de 3 de mayo", "a 5 de enero del 2024"]
        L, art = "BOE-A-2015-11724", lambda b, v, n: [b, "x", v, n, 0]   # noqa: E731
        robot = {"novedades": {"1": {"fecha": "20260901", "cambia": [{"norma": L, "arts": [art("a5", "20270101", "5"), art("a130quater", "20260101", "130 quáter"), art("dt1", "20270101", "")]}]},
                               "2": {"fecha": "20261001", "cambia": [{"norma": L, "arts": [art("a5", "20261002", "5")]}]}}}
        citas = [{"norma": L, "sigla": "LGSS", "n": n} for n in ("5", "130 quater", "7")]
        guion = ("const w=require(process.argv[1]);let s='';process.stdin.on('data',x=>s+=x).on('end',()=>{const {ambitos,robot,citas,fechas,textos}=JSON.parse(s),b=w.porArticulo(robot);"
                 "console.log(JSON.stringify([ambitos.map(a=>w.alDia(a,'20270301')),fechas.map(f=>w.cambiados(citas,f,b)),w.cambiados(citas,'20260905',b,'20261223'),textos.map(w.letras)]))})")
        textos = [p["q"] for _f, d in ph._todos() for p in d["preguntas"]] + ["", "¿El art. 5.1.º, <b>según</b> la LGSS_2?", "Ñandú ﬁn  ½ ª İ ß"]
        fechas = ["20260101", "20260905", "20261101", "20270101"]
        r = subprocess.run(["node", "-e", guion, str(RAIZ / "js" / "app-cambios.js")], input=json.dumps({"ambitos": ambitos, "robot": robot, "citas": citas, "fechas": fechas, "textos": textos}),
                           capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr)
        dias, suyos, en_vigor, letras = json.loads(r.stdout)
        self.assertEqual(letras, [sys.modules["respuestas_datos"].letras(t) for t in textos])
        self.assertEqual(dias, [ph._al_dia(a, date(2027, 3, 1)) for a in ambitos])
        self.assertEqual(suyos, [nd.cambiados(citas, f, nd.por_articulo(robot)) for f in fechas])
        self.assertEqual([len(x) for x in suyos], [2, 1, 1, 0])
        self.assertEqual([(x["bloque"], x["fecha"]) for x in en_vigor], [("a5", "20261001")])

    def _con_citas(self, *leyes, q="¿Qué dice la LGSS?"):
        d = copy.deepcopy(puente.abrir("supuestos/supuesto_1.html")["datos"])
        d["preguntas"] = [dict(copy.deepcopy(d["preguntas"][0]), tag="", q=q, law=x, tip="") for x in leyes]
        return d

    def _citas(self, d):
        return [(x["cita"]["grupo"], x["cita"]["entorno"][1], [b for b, _s in x["cita"]["leyes"]]) for x in puente.comprobar(d)["hallazgos"] if "cita" in x]

    def test_las_citas_sin_ley_por_grupos(self):
        LGSS, LPAC = "BOE-A-2015-11724", "BOE-A-2015-10565"
        self.assertEqual(self._citas(self._con_citas(
            "art. 166 LGSS. El art. 13) no vale.", "Los arts. 11 a 13 y 41.1, letra a), y el art. 205.1.a) dicen otra cosa.", "art. 4 TFUE", "art. 21 LPAC y art. 5 LGSS. El art. 7 también.",
            "art. 5 de la Ley Inventada", "art. 2 RD 9999/2012, y el art. 9.")), [
            ("una", "art. 13", [LGSS]), ("una", "arts. 11 a 13 y 41.1", [LGSS]), ("una", "art. 205.1.a)", [LGSS]), ("ue", "art. 4", []), ("otra", "art. 7", [LPAC, LGSS]),
            ("fuera", "art. 5", []), ("fuera", "art. 2", []), ("otra", "art. 9", [LGSS])])

    def test_enlazar_una_cita_no_cambia_el_texto(self):
        ph = sys.modules["puente_herramientas"]
        d = self._con_citas("art. 166 LGSS «x». El <b>art. 13</b>) y el art. 14.\nart. 3 LGSS", "El art. 7.")
        l = [x["cita"] for x in puente.comprobar(d)["hallazgos"] if "cita" in x]
        r = puente.operar(d, "enlazar_citas", cuales=[[c["n"], c["en"], "BOE-A-2015-11724"] for c in l] + [[1, 0, "BOE-A-2015-11724"], [0, 9999, "BOE-A-2015-11724"]])
        leyes = [p["law"] for p in r["datos"]["preguntas"]]
        self.assertEqual(leyes, ['art. 166 LGSS «x». El <b><span class="ley-BOE-A-2015-11724">art. 13</span></b>) y el <span class="ley-BOE-A-2015-11724">art. 14</span>.\nart. 3 LGSS',
                                 'El <span class="ley-BOE-A-2015-11724">art. 7</span>.'])
        self.assertEqual(self._citas(r["datos"]), [])
        self.assertEqual([c["cita"] for c in ph._citados(leyes[0], puente._normas())], ["art. 166 LGSS", "art. 13 LGSS", "art. 14 LGSS", "art. 3 LGSS"])
        self.assertEqual(puente.limpiar(leyes[0]), leyes[0])                      # la marca se conserva al escribir
        puente.guardar(r["datos"], "supuestos/supuesto_marcas.html")
        self.assertEqual([p["law"] for p in puente.abrir("supuestos/supuesto_marcas.html")["datos"]["preguntas"]], leyes)

    def test_un_aviso_dado_por_bueno_no_vuelve(self):
        d = self._con_citas("art. 4 TFUE", "art. 4 TFUE y art. 5 TFUE", q="¿Una?")
        r = puente.comprobar(d)
        claves = {x["clave"] for x in r["hallazgos"] if "cita" in x}
        self.assertEqual(len(claves), 2)                                          # las del mismo grupo en una pregunta, juntas
        self.assertTrue(all(c.startswith("aviso:") and len(c) <= 80 for c in claves))
        otra = puente.comprobar(d, buenas=sorted(claves))
        self.assertEqual((self._citas(d), [x for x in otra["hallazgos"] if "cita" in x], set(otra["callados"])), ([("ue", "art. 4", []), ("ue", "art. 4", []), ("ue", "art. 5", [])], [], claves))
        self.assertNotIn("0", puente.lista_preguntas(d, buenas=[x["clave"] for x in r["hallazgos"] if x.get("clave")])["problemas"])
        d["preguntas"][0]["law"] += " y art. 6 TFUE"                              # otra cita: hay que volver a mirarlo
        self.assertEqual(len([x for x in puente.comprobar(d, buenas=sorted(claves))["hallazgos"] if "cita" in x]), 2)
        d["preguntas"][0]["q"] = d["preguntas"][0]["law"] = ""                    # un error no se puede dar por bueno
        self.assertTrue(all("clave" not in x for x in puente.comprobar(d)["hallazgos"] if x["nivel"] == "error"))

    def test_las_parecidas_dicen_cual_es_la_otra(self):
        d = self._con_citas("art. 1 LGSS", "art. 1 LGSS")
        x = next(x for x in puente.comprobar(d)["hallazgos"] if "otra" in x)
        self.assertEqual({x["pregunta"], x["otra"]}, {0, 1})

    def test_fecha_de_la_legislacion_en_varios(self):
        ph = sys.modules["puente_herramientas"]
        for antes, luego in (("Cuestionario oficial · Acceso libre · 26/10/2025", "Cuestionario oficial · Acceso libre · Legislación a 26 de octubre de 2025"), ("", "Legislación a 26 de octubre de 2025"),
                             ("LGSS (Ley 42/1994)", "LGSS (Ley 42/1994) · Legislación a 26 de octubre de 2025"), ("Legislación a 5 de septiembre · Varios", "Legislación a 26 de octubre de 2025 · Varios")):
            self.assertEqual((ph._con_fecha(antes, "2025-10-26"), ph._al_dia(luego)), (luego, "20251026"))
        rutas = ["supuestos/supuesto_marcas1.html", "supuestos/supuesto_marcas2.html"]
        for r in rutas:
            d = self._con_citas("art. 166 LGSS")
            d["config"].update(titulo="Examen del 26 de octubre de 2025", ambito="Varios")
            puente.guardar(d, r)
        self.assertEqual([ph.pendientes()[r]["sinFecha"] for r in rutas], [[{"n": None, "propuesta": "2025-10-26"}]] * 2)
        with self.assertRaises(ValueError):
            ph.operar_en_varios("poner_fecha", {rutas[0]: {"fecha": "2025-10-26"}, rutas[1]: {"fecha": "ayer"}})
        self.assertEqual(ph._leer(COPIA / rutas[0])["config"]["ambito"], "Varios")      # o todos o ninguno
        self.assertEqual(set(ph.operar_en_varios("poner_fecha", dict.fromkeys(rutas, {"fecha": "2025-10-26"}))["cambios"]), set(rutas))
        self.assertEqual([(ph._leer(COPIA / r)["config"]["ambito"], ph.pendientes()[r]["sinFecha"]) for r in rutas], [("Varios · Legislación a 26 de octubre de 2025", [])] * 2)

    def test_las_citas_de_la_web_son_las_mismas(self):
        """«Por artículo» busca con js/practica-datos.js: tiene que encontrar lo mismo que el editor."""
        ph, hd = sys.modules["puente_herramientas"], sys.modules["herramientas_datos"]
        normas = puente._normas()
        for _f, d in ph._todos():                                                  # también en las enlazadas desde «Avisos»
            hd.enlazar_citas(d, [[c["n"], c["en"], c["leyes"][0][0]] for c in hd.citas_por_enlazar(d, normas) if c["grupo"] == "una"], normas)
        self.addCleanup(ph._leidos.clear)
        textos = [" ; ".join([p.get("law") or "", p.get("tip") or "", p.get("q") or ""] + p["a"]) for _f, d in ph._todos() for p in d["preguntas"]]
        aqui = [[[c["norma"], c["n"]] for c in ph._citados(t, normas)] for t in textos]
        guion = ("const {buscador}=require(process.argv[1]);let s='';process.stdin.on('data',x=>s+=x).on('end',()=>{const {normas,textos}=JSON.parse(s),b=buscador(normas);"
                 "console.log(JSON.stringify(textos.map(t=>b(t).map(c=>[c.norma,c.n]))))})")
        r = subprocess.run(["node", "-e", guion, str(RAIZ / "js" / "practica-datos.js")], input=json.dumps({"normas": normas, "textos": textos}),
                           capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout), aqui)
        self.assertGreater(sum(bool(x) for x in aqui), 200)

    def test_lo_que_cita_la_ley_de_1994_va_al_articulo_de_hoy(self):
        """El examen oficial copia reglamentos con la numeración de la LGSS de 1994: el texto no cambia, el enlace sí."""
        import re
        ph = sys.modules["puente_herramientas"]
        normas, d = puente._normas(), next(d for f, d in ph._todos() if f.stem == "supuesto_EX03E")
        lgss = lambda i: [c["n"] for c in ph._citados(d["preguntas"][i - 1]["law"], normas) if c["norma"] == "BOE-A-2015-11724"]   # noqa: E731
        self.assertEqual({i: lgss(i) for i in (42, 45, 60, 62, 78, 81)},
                         {42: ["29"], 45: ["29"], 60: ["229"], 62: ["224"], 78: ["29", "33", "35"], 81: ["22", "29"]})
        self.assertIn("artículo 26 del texto refundido de la Ley General de la Seguridad Social", re.sub(r"<[^>]+>", "", d["preguntas"][41]["law"]))
        self.assertNotIn("BOE-A-1994-14960", [n["boe"] for n in normas] + [x["boe"] for x in llamar("normas_citadas")])

    def test_los_enlaces_del_examen_son_los_mismos(self):
        """Lo que js/app-uso.js convierte en enlace al corregir y lo que dice el editor (herramientas_datos.enlaces_boe)."""
        import re
        ph, herr = sys.modules["puente_herramientas"], sys.modules["herramientas_datos"]
        normas = puente._normas()
        textos = [re.sub(r"<[^>]+>", "", p.get("law") or "") for _f, d in ph._todos() for p in d["preguntas"]]
        guion = ("const js=require('fs').readFileSync(process.argv[1],'utf8'),hacer=/reglas\\.re = (new RegExp\\(.*\\));/.exec(js)[1];let s='';process.stdin.on('data',x=>s+=x).on('end',()=>{"
                 "const {siglas,textos}=JSON.parse(s),alt=siglas.sort((a,b)=>b.length-a.length).map(x=>x.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\\\$&')).join('|'),re=eval(hacer);"
                 "console.log(JSON.stringify(textos.map(t=>[...t.matchAll(re)].map(m=>[m[2],m[3]]))))})")
        r = subprocess.run(["node", "-e", guion, str(RAIZ / "js" / "app-uso.js")], input=json.dumps({"siglas": [s for n in normas for s in n["siglas"]], "textos": textos}),
                           capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr)
        patron = herr._enlazador(normas)[0]
        self.assertEqual(json.loads(r.stdout), [[[m[2], m[3]] for m in patron.finditer(t)] for t in textos])

    def test_las_notas_siguen_a_su_pregunta(self):
        import re
        plano = lambda i: re.sub(r"<[^>]*>", "", self.d["preguntas"][i]["q"])   # noqa: E731
        notas = {"a": {"q": plano(2)[:150], "n": 2}, "b": {"q": plano(6)[:150], "n": 6}, "c": {"q": "Nada que ver con ninguna de las de aquí, xyz", "n": 1}}
        self.op("pregunta_mover", indices=[2], paso=1)
        i = next(k for k, q in enumerate(self.d["preguntas"]) if re.sub(r"<[^>]*>", "", q["q"])[:150] == notas["a"]["q"])
        j = next(k for k, q in enumerate(self.d["preguntas"]) if re.sub(r"<[^>]*>", "", q["q"])[:150] == notas["b"]["q"])
        self.d["preguntas"][j]["q"] = self.d["preguntas"][j]["q"].replace(" ", " muy ", 1)
        self.assertEqual(llamar("notas_situar", datos=self.d, notas=notas), {"a": i, "b": j, "c": None})

    def test_lo_nuevo_no_trae_textos_de_ejemplo(self):
        self.op("enunciado_anadir")
        i = len(self.d["enunciados"]) - 1
        self.op("hecho_anadir", i=i)
        self.op("hito_anadir", i=i)
        self.op("pregunta_anadir", i=0, cuantas=1, respuestas=3)
        e, q = self.d["enunciados"][i], self.d["preguntas"][1]
        self.assertEqual((e["title"], e["ref"], e["ambito"]), ("Enunciado %d" % (i + 1), self.d["config"]["referencia"], self.d["config"]["ambito"]))
        self.assertEqual((e["factBlocks"][0]["title"], e["timeline"][0]["text"], q["q"], q["a"]), ("Hechos", "", "", ["", "", ""]))

    def test_banco_sin_repetidas_y_con_su_enunciado(self):
        b = llamar("banco")
        self.assertEqual(len({(x["texto"], str(x["opciones"]), x["caso"]) for x in b}), len(b))
        import piezas
        dos_veces = piezas.banco([("a", "A", self.d), ("b", "B", self.d)])
        self.assertTrue(all([y["ruta"] for y in x["veces"]] == ["a", "b"] for x in dos_veces))
        de_caso = [x for x in b if not x["teoria"] and x["ruta"] != self.RUTA]
        uno = de_caso[0]
        dos = next(x for x in de_caso if x["ruta"] == uno["ruta"] and x["caso"] == uno["caso"] and x["n"] != uno["n"])
        antes, casos = len(self.d["preguntas"]), len(self.d["enunciados"])
        r = self.op("del_banco", elegidas=[[uno["ruta"], uno["n"]], [dos["ruta"], dos["n"]]])
        self.assertEqual((len(self.d["preguntas"]), len(self.d["enunciados"])), (antes + 2, casos + 1))
        nuevas = [self.d["preguntas"][i] for i in r["marcadas"]]
        self.assertEqual([q["q"] for q in nuevas], [uno["texto"], dos["texto"]])
        self.assertEqual({q["statementId"] for q in nuevas}, {self.d["enunciados"][-1]["id"]})
        self.op("del_banco", elegidas=[[uno["ruta"], uno["n"]]])                  # el enunciado ya está: no se repite
        self.assertEqual(len(self.d["enunciados"]), casos + 1)
        r = self.op("del_banco", elegidas=[[uno["ruta"], uno["n"]]], con_caso=False)
        q = self.d["preguntas"][r["pregunta"]]
        self.assertEqual((q["statementId"], q["factIds"]), (None, []))
        self.assertEqual(next(x["tipo"] for x in self.d["bloques"] if x["id"] == q["bloqueId"]), "test")

    def test_supuesto_nuevo_desde_el_banco(self):
        b = llamar("banco")
        elegidas = [next(x for x in b if x["teoria"]), next(x for x in b if not x["teoria"])]
        d = llamar("banco_nuevo", elegidas=[[x["ruta"], x["n"]] for x in elegidas])
        self.assertEqual((len(d["preguntas"]), len(d["enunciados"]), len(d["bloques"])), (2, 1, 2))
        r = llamar("nuevo", datos=d)
        self.assertFalse([h for h in llamar("lista_preguntas", datos=r["datos"])["hallazgos"] if h["nivel"] == "error" and h.get("pregunta") is not None])

    def test_plantillas_propias(self):
        e = self.d["enunciados"][0]
        suyas = [q for q in self.d["preguntas"] if q["statementId"] == e["id"]]
        suyas[0]["imgs"] = [{"origen": "/proyecto/nuevas/x.png"}]
        x = llamar("pieza", datos=self.d, que="enunciado", i=0)
        self.assertEqual((x["titulo"], x["sinImagenes"], len(x["datos"]["preguntas"])), (e["title"], 1, len(suyas)))
        self.assertTrue(suyas[0]["imgs"])
        antes = len(self.d["preguntas"])
        r = self.op("poner_pieza", que="enunciado", pieza=x["datos"])
        nuevo = self.d["enunciados"][r["enunciado"]]
        self.assertNotEqual(nuevo["id"], e["id"])
        self.assertEqual(sum(q["statementId"] == nuevo["id"] for q in self.d["preguntas"]), len(suyas))
        self.op("poner_pieza", que="enunciado", pieza=x["datos"], con_preguntas=False)
        self.assertEqual(len(self.d["preguntas"]), antes + len(suyas))
        x = llamar("pieza", datos=self.d, que="bloque", i=0)
        r = self.op("poner_pieza", que="bloque", pieza=x["datos"])
        b = self.d["bloques"][r["bloque"]]
        self.assertEqual((b["titulo"], b["acierto"]), (self.d["bloques"][0]["titulo"], self.d["bloques"][0]["acierto"]))
        self.assertEqual(sum(q["bloqueId"] == b["id"] for q in self.d["preguntas"]), len(x["datos"]["preguntas"]))
        x = llamar("pieza", datos=self.d, que="pregunta", i=3)
        r = self.op("poner_pieza", que="pregunta", pieza=x["datos"], i=0)
        self.assertEqual((r["pregunta"], self.d["preguntas"][1]["q"]), (1, self.d["preguntas"][4]["q"]))

    def test_la_lista_avisa_de_todo_menos_de_las_parecidas(self):
        self.d["preguntas"][1]["q"] = ""
        r = llamar("lista_preguntas", datos=self.d)
        self.assertTrue(any(h["nivel"] == "error" and h["pregunta"] == 1 for h in r["hallazgos"]))


class Comparar(unittest.TestCase):
    """El resumen para compararse con los demás (Py/comparar.py)."""
    def setUp(self):
        sys.path.append(str(RAIZ / "Py"))
        self.c = importlib.import_module("comparar")
        self.d = llamar("abrir", ruta="supuestos/supuesto_1.html")["datos"]

    def hoja(self, filas, titulo="Los otros Alcántara. [supuesto_1]"):
        import csv
        import io
        s = io.StringIO()
        w = csv.writer(s)
        w.writerow(["Marca temporal", "Nombre supuesto"] + ["Pregunta %d" % (n + 1) for n in range(len(self.d["preguntas"]))])
        for f in filas:
            w.writerow(["1/1/2026", titulo] + f)
        return s.getvalue()

    def fila(self, bien, mal=0):
        ps, l = self.d["preguntas"], []
        for n, q in enumerate(ps):
            k = q["correctas"][0]
            l.append("Correcta: " + q["a"][k] if n < bien else "Incorrecta: " + q["a"][(k + 1) % len(q["a"])] if n < bien + mal else "En blanco")
        return l

    def test_cuentas(self):
        n = len(self.d["preguntas"])
        filas = [self.fila(n)] * 10 + [self.fila(8, n - 8)] * 9
        self.assertIsNone(self.c.resumen(self.hoja(filas), self.d, "supuesto_1"))             # 19: pocos
        filas += [self.fila(9)] + [self.fila(1)] * 30                                        # con casi todo en blanco no cuenta
        r = self.c.resumen(self.hoja(filas), self.d, "supuesto_1")
        self.assertEqual((r["n"], sum(r["notas"].values()), r["notas"]["100"]), (20, 20, 10))
        self.assertEqual(r["preguntas"][self.c.huella_pregunta(self.d["preguntas"][0]["q"])], [20, 20])
        self.assertEqual(r["preguntas"][self.c.huella_pregunta(self.d["preguntas"][n - 1]["q"])], [10, 19])

    def test_una_pregunta_cambiada_no_cuenta(self):
        filas = [self.fila(len(self.d["preguntas"]))] * 20
        hoja = self.hoja(filas)
        self.d["preguntas"][0].update(q="Otra pregunta", a=["Uno", "Dos", "Tres", "Cuatro"], correctas=[0], c=0)
        r = self.c.resumen(hoja, self.d, "supuesto_1")
        self.assertNotIn(self.c.huella_pregunta("Otra pregunta"), r["preguntas"])
        self.assertEqual(len(r["preguntas"]), len(self.d["preguntas"]) - 1)

    def test_no_sale_nada_de_nadie(self):
        t = (RAIZ / "datos" / "comparar-datos.js").read_text(encoding="utf-8")
        import re
        d = json.loads(re.search(r"SUPC1_COMPARAR = (\{.*?\n\});", t, re.S).group(1))
        for x in d.values():
            self.assertEqual(set(x), {"n", "notas", "preguntas"})
            self.assertGreaterEqual(x["n"], self.c.MINIMO)
            self.assertTrue(all(len(y) == 2 and y[0] <= y[1] and y[1] >= self.c.MINIMO_PREGUNTA for y in x["preguntas"].values()))


if __name__ == "__main__":
    unittest.main(verbosity=2)
