/* SUGERENCIAS Y AVISOS DE FALLOS
   La página «sugerencias.html» manda lo escrito a un formulario de Google cuyas respuestas
   caen en la pestaña «Sugerencias» de la hoja de resultados. El editor las lee de ahí.
     · «formUrl»: la URL del formulario con «formResponse» al final. Ese formulario NO puede
       tener preguntas de subir archivos (obligan a iniciar sesión en Google).
     · «campos»: el código «entry.…» de cada pregunta.
     · «adjuntosUrl»: enlace (viewform) a un segundo formulario para mandar archivos.
       Si está vacío, no sale el botón. */
window.SUPC1_SUGER = {
    formUrl: "https://docs.google.com/forms/d/e/1FAIpQLSdSKuhqf4CGNZEw06DWQ0kP98jiFDAOqyohStpq3ikqdRF-vQ/formResponse",
    campos: { nombre: "entry.767624243", texto: "entry.1080469408", id: "entry.1724465889", privacidad: "entry.137672775" },
    valorPrivacidad: "aceptacion privcidad",   // texto exacto de la casilla del formulario
    anonimo: "Anónimo",
    adjuntosUrl: "https://docs.google.com/forms/d/1vm6-aQuXSJmDovvmL-_cTFlVFxjDSexUg65x_nPl4Z4/viewform"
};
