/* ════════════════════════════════════════════════════════════════
   LISTA DE SUPUESTOS DEL MENÚ
   El menú principal (index.html) y el modo sin conexión se montan
   a partir de este archivo. Hay UNA LÍNEA por supuesto.

   Para añadir un supuesto a mano, copia una línea de la lista, cámbiale
   los datos y GUÁRDALA CON LA COMA FINAL (menos la última, que no la lleva):

     { "seccion": "generales", "grupo": "iniciales", "archivo": "supuesto_4", "letra": "4",
       "ref": "S004", "titulo": "Supuesto 4 · Título", "desc": "15 preguntas · 30 minutos" },

   · seccion/grupo: dónde sale (mira «SECCIONES» más abajo). «examenes» va sin grupo.
   · archivo: nombre del .html de la carpeta supuestos/ SIN «.html».
   · letra: texto del círculo (máx. 4 caracteres).
   · "oculto": true  lo quita del menú sin borrarlo (se puede abrir con su enlace).
   · "publicado": "2026-12-16"  día en que salió: lo pone el editor, y el menú enseña «Nuevo» 15 días.
   Para comprobar que todo está bien:  python Py/validar_supuestos.py
   El editor de Python (editor_supuestos.py) hace este alta solo al guardar.
════════════════════════════════════════════════════════════════ */
(function (G) {
  "use strict";
  // >>> SECCIONES: orden y títulos de las secciones y grupos del menú
  var SECCIONES = [
  {"id": "temas", "titulo": "Supuestos por temas", "grupos": [{"id": "iniciales", "titulo": "Iniciales"}, {"id": "avanzados", "titulo": "Avanzados"}]},
  {"id": "generales", "titulo": "Supuestos generales", "grupos": [{"id": "iniciales", "titulo": "Iniciales"}, {"id": "avanzados", "titulo": "Avanzados"}]}
  ];
  // <<< SECCIONES

  // >>> SUPUESTOS: una línea por supuesto
  var SUPUESTOS = [
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_T2I", "letra": "T2I", "ref": "T2I", "titulo": "SUPUESTO TEMA 2 Inicial. Encuadramientos y más encuadramientos", "desc": "25 preguntas · 45 minutos · Legislación a 10 de octubre de 2026 · Tema 2."},
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_tema3lA", "letra": "T3IA", "ref": "Tema 3 inicial A", "titulo": "TEMA 3 INICIAL A · AFILIACIÓN. ALTAS Y BAJAS. CONVENIO ESPECIAL Y ASIMILADAS AL ALTA", "desc": "15 preguntas · 30 minutos · Legislación a 27 de octubre de 2026 · Tema 3."},
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_tema3lB", "letra": "T3IB", "ref": "Tema 3 inicial B", "titulo": "TEMA 3 INICIAL B · AFILIACIÓN. ALTAS Y BAJAS. CONVENIO ESPECIAL Y ASIMILADAS AL ALTA", "desc": "15 preguntas · 30 minutos · Legislación a 27 de octubre de 2026 · Tema 3."},
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_tema4I", "letra": "T4I", "ref": "Tema 4 Inicial", "titulo": "Tema 4 Inicial. Cotización a la Seguridad Social 2026", "desc": "15 preguntas · 30 minutos · TRLGSS · Orden de cotización 2026 · Legislación a 10 de noviembre de 2026."},
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_tema5I", "letra": "T5I", "ref": "Tema 5 inicial", "titulo": "Tema 5 Inicial. La gestión recaudatoria", "desc": "15 preguntas · 30 minutos · TRLGSS · RD 1415/2004 (RGR) · Legislación a 28 de noviembre de 2026."},
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_tema6I", "letra": "T6I", "ref": "Tema 6 inicial", "titulo": "Tema 6 Inicial. La recaudación en vía ejecutiva", "desc": "15 preguntas · 30 minutos · TRLGSS · RD 1415/2004 (RGRSS) · LEC · Legislación a 28 de noviembre de 2026.", "publicado": "2026-12-07"},
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_tema7I", "letra": "T7I", "ref": "Tema 7 inicial", "titulo": "Tema 7 Inicial. La acción protectora", "desc": "15 preguntas · 30 minutos · TRLGSS · LRJS · RD 1576/1990 · Legislación a 16 de diciembre de 2026.", "publicado": "2026-12-16"},
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_T8ITI", "letra": "IT1", "ref": "T8 IT I", "titulo": "Tema 8. IT 1", "desc": "15 preguntas · 30 minutos · TRLGSS reformado por el RDL 31/2026.", "publicado": "2026-12-29"},
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_T8ITII", "letra": "IT2", "ref": "T8 IT II", "titulo": "Tema 8. IT 2", "desc": "15 preguntas · 30 minutos · TRLGSS reformado por el RDL 31/2026.", "publicado": "2026-12-29"},
  {"seccion": "temas", "grupo": "iniciales", "archivo": "supuesto_T8ITIII", "letra": "IT3", "ref": "T8 IT  AVanzado", "titulo": "Tema 8. IT 3", "desc": "15 preguntas · 30 minutos · TRLGSS reformado por el RDL 31/2026.", "publicado": "2026-12-29"},
  {"seccion": "temas", "grupo": "avanzados", "archivo": "supuesto_T2", "letra": "T2", "ref": "T2", "titulo": "SUPUESTO TEMA 2. Encuadramientos y dolores de cabeza", "desc": "15 preguntas · 30 minutos · Legislación a 10 de octubre de 2026 · Tema 2."},
  {"seccion": "temas", "grupo": "avanzados", "archivo": "supuesto_tema3", "letra": "T3", "ref": "Tema 3", "titulo": "Tema 3 · Casos avanzados", "desc": "15 preguntas · 30 minutos · Legislación a 27 de octubre de 2026 · Tema 3."},
  {"seccion": "temas", "grupo": "avanzados", "archivo": "supuesto_tema4", "letra": "T4", "ref": "Tema 4. Cotización 2026", "titulo": "Tema 4. Cotización a la Seguridad Social 2026", "desc": "15 preguntas · 30 minutos · TRLGSS · RD 2064/1995 · Orden PJC/297/2026 · Legislación a 10 de noviembre de 2026."},
  {"seccion": "temas", "grupo": "avanzados", "archivo": "supuesto_tema5", "letra": "T5", "ref": "Tema 5 avanzado", "titulo": "Tema 5. La gestión recaudatoria", "desc": "15 preguntas · 30 minutos · TRLGSS · RD 1415/2004 (RGR) · Orden TAS/1562/2005 · Legislación a 28 de noviembre de 2026.", "imagenes": ["supuestos/img/supuesto_tema5/08986-001.png"]},
  {"seccion": "temas", "grupo": "avanzados", "archivo": "supuesto_tema6", "letra": "T6", "ref": "Tema 6 avanzado", "titulo": "Tema 6. La recaudación en vía ejecutiva", "desc": "15 preguntas · 30 minutos · TRLGSS · RD 1415/2004 (RGRSS) · LEC · Legislación a 28 de noviembre de 2026.", "publicado": "2026-12-07"},
  {"seccion": "temas", "grupo": "avanzados", "archivo": "supuesto_tema7", "letra": "T7", "ref": "Tema 7 avanzado", "titulo": "Tema 7. La acción protectora", "desc": "15 preguntas · 30 minutos · TRLGSS · LRJS · RGRSS  Legislación a 16 de Diciembre de 2026.", "publicado": "2026-12-16"},
  {"seccion": "temas", "grupo": "avanzados", "archivo": "supuesto_T8IT", "letra": "T8IT", "ref": "Tema 8 avanzado", "titulo": "Tema 8 avanzado. Incapacidad temporal: el caso de Cristina", "desc": "15 preguntas encadenadas · 30 minutos · TRLGSS reformado por el RDL 31/2026.", "publicado": "2026-12-29"},
  {"seccion": "generales", "grupo": "iniciales", "archivo": "supuesto_1I", "letra": "I1", "ref": "S01I", "titulo": "SUPUESTO 1 Inicial. Conceptos básicos de temas 2 y 3", "desc": "15 preguntas · 30 minutos · Legislación a 27 de septiembre de 2026 · Temas 2 y 3."},
  {"seccion": "generales", "grupo": "iniciales", "archivo": "supuesto_2I", "letra": "I2", "ref": "S02I", "titulo": "SUPUESTO 2 Inicial. Conceptos básicos de temas 4 y 7", "desc": "15 preguntas · 30 minutos · Legislación a 4 de octubre de 2026 · Temas 4 y 7."},
  {"seccion": "generales", "grupo": "avanzados", "archivo": "supuesto_0", "letra": "0", "ref": "S000", "titulo": "Supuesto 0 · Hay que espabilar que el verano se os va a comer", "desc": "15 preguntas · 30 minutos · Legislación a 28 de agosto de 2026 · Temas 1 al 13"},
  {"seccion": "generales", "grupo": "avanzados", "archivo": "supuesto_1", "letra": "1", "ref": "S001", "titulo": "Supuesto 1 · Los otros Alcántara", "desc": "15 preguntas · 30 minutos · Legislación a 4 de septiembre de 2026 · Temas variados"},
  {"seccion": "generales", "grupo": "avanzados", "archivo": "supuesto_2", "letra": "2", "ref": "S002", "titulo": "Supuesto 2 · Un repasito antes de empezar", "desc": "15 preguntas · 30 minutos · Legislación a 11 de septiembre de 2026 · Temas variados"},
  {"seccion": "generales", "grupo": "avanzados", "archivo": "supuesto_3", "letra": "3", "ref": "S003", "titulo": "Supuesto 3 · Un mix de versiones del Tribunal", "desc": "15 preguntas · 30 minutos · Legislación a 21 de septiembre de 2026 · Temas variados"},
  {"seccion": "examenes", "archivo": "supuesto_EX03E", "letra": "3E", "ref": "E03E", "titulo": "Examen extraordinario · 12 de septiembre de 2026", "desc": "91 preguntas · 120 minutos · Cuestionario teórico (70) + supuesto práctico, con sus preguntas de reserva"},
  {"seccion": "examenes", "archivo": "supuesto_EX01O", "letra": "1O", "ref": "ORD24", "titulo": "Examen ordinario · 30 de noviembre de 2024", "desc": "91 preguntas · 120 minutos · Cuestionario teórico (70) + supuesto práctico, con sus preguntas de reserva", "oculto": true},
  {"seccion": "examenes", "archivo": "supuesto_EX01E", "letra": "1E", "ref": "EXT25", "titulo": "Examen extraordinario · 26 de octubre de 2025", "desc": "91 preguntas · 120 minutos · Cuestionario teórico (70) + supuesto práctico, con sus preguntas de reserva", "oculto": true},
  {"seccion": "examenes", "archivo": "supuesto_EX02O", "letra": "2O", "ref": "ORD25", "titulo": "Examen ordinario · 13 de septiembre de 2025", "desc": "91 preguntas · 120 minutos · Cuestionario teórico (70) + supuesto práctico, con sus preguntas de reserva", "oculto": true},
  {"seccion": "examenes", "archivo": "supuesto_EX02E", "letra": "2E", "ref": "EXT24", "titulo": "Examen extraordinario · 25 de enero de 2025", "desc": "91 preguntas · 120 minutos · Cuestionario teórico (70) + supuesto práctico, con sus preguntas de reserva", "oculto": true},
  {"seccion": "examenes", "archivo": "supuesto_EX03O", "letra": "3O", "ref": "ORD26", "titulo": "Examen ordinario · 28 de junio de 2026", "desc": "91 preguntas · 120 minutos · Cuestionario teórico (70) + supuesto práctico, con sus preguntas de reserva", "oculto": true}
  ];
  // <<< SUPUESTOS

  /* A partir de aquí no hace falta tocar nada: monta el menú. */
  function titulo(id) { return id.charAt(0).toUpperCase() + id.slice(1); }
  var datos = { secciones: [], examenes: [], lista: SUPUESTOS };
  var porId = {};
  SECCIONES.forEach(function (s) {
    var sec = { id: s.id, titulo: s.titulo, grupos: [] };
    (s.grupos || []).forEach(function (g) { sec.grupos.push({ id: g.id, titulo: g.titulo, items: [] }); });
    datos.secciones.push(sec); porId[s.id] = sec;
  });
  SUPUESTOS.forEach(function (it) {
    if (it.oculto) return;
    if (it.seccion === "examenes") { datos.examenes.push(it); return; }
    var sec = porId[it.seccion];
    if (!sec) { sec = { id: it.seccion, titulo: titulo(it.seccion), grupos: [] }; datos.secciones.push(sec); porId[it.seccion] = sec; }
    var g = null;
    sec.grupos.forEach(function (x) { if (x.id === it.grupo) g = x; });
    if (!g) { g = { id: it.grupo, titulo: titulo(it.grupo), items: [] }; sec.grupos.push(g); }
    g.items.push(it);
  });
  G.SUPUESTOS_DATOS = datos;
})(typeof window !== "undefined" ? window : self);
