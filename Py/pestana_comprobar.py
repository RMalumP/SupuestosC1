# -*- coding: utf-8 -*-
"""
PESTAÑA 6 · COMPROBAR (informe de revisión)
═══════════════════════════════════════════
Parte del editor de supuestos: los métodos de esta parte de la ventana viven aquí
y EditorApp (editor_supuestos.py) los hereda. No se ejecuta solo.
"""
import informe
import normas_enlaces
import revision
from tkinter import ttk
from editor_comun import (  # noqa: F401
    caja_texto, datos_a_json, poner_texto)


class PestanaComprobar:

    def _pestana_comprobar(self):
        panel = ttk.Frame(self.cuaderno)
        self.cuaderno.add(panel, text="  6 · Comprobar  ")

        barra = ttk.Frame(panel)
        barra.pack(fill="x", padx=10, pady=(10, 4))
        ttk.Button(barra, text="✔  Revisar el supuesto", command=self.comprobar,
                   style="Accion.TButton").pack(side="left")
        ttk.Button(barra, text="{ }  Ver los datos que se guardarán",
                   command=self.ver_json).pack(side="left", padx=6)

        ttk.Label(panel, style="Ayuda.TLabel", wraplength=1000, justify="left",
                  text="La revisión busca despistes típicos: preguntas sin texto, opciones "
                       "repetidas o vacías, preguntas del mismo enunciado que han quedado "
                       "separadas, identificadores duplicados…"
                  ).pack(anchor="w", padx=10)

        marco, self.txt_informe = caja_texto(panel, alto=30, formato=False)
        marco.pack(fill="both", expand=True, padx=10, pady=8)
        self.txt_informe.configure(font=("Consolas", 9))
        self.txt_informe.bind("<Double-Button-1>", self._ir_desde_informe, add="+")

    def comprobar(self):
        self.volcar_todo()
        d = self.datos
        try:
            normas = normas_enlaces.leer()[1]
        except OSError:
            normas = []
        # Las mismas reglas que la lista de preguntas, el aviso al guardar y el validador.
        hallazgos = revision.revisar(d, normas=normas, parecidas=True, citadas=normas_enlaces.leer_citadas(),
                                     carpeta=self.ruta.parent if self.ruta else None)
        errores, avisos = revision.errores(hallazgos), revision.avisos(hallazgos)

        poner_texto(self.txt_informe, informe.texto(d, errores, avisos))
        self.cuaderno.select(5)
        self.estado("Revisión: %d errores, %d avisos." % (len(errores), len(avisos)))
        return errores

    def ver_json(self):
        self.volcar_todo()
        poner_texto(self.txt_informe, datos_a_json(self.datos).replace("\\u003c", "<"))
        self.cuaderno.select(5)
