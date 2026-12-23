# 📘 Supuestos C1 — Comunidad Administrativos Seguridad Social

> **Repositorio comunitario de supuestos prácticos para la preparación de la prueba del Cuerpo de Administrativos de la Seguridad Social**  
> *Sin vinculación con la plataforma oficial.*

---

## 📌 ¿Qué es esto?

**Supuestos C1** es un proyecto de código abierto creado por y para la comunidad de opositores al **Cuerpo de Administrativos de la Seguridad Social**. Su objetivo es ofrecer una herramienta gratuita, accesible y colaborativa para practicar supuestos prácticos, consultar resultados y calcular notas, todo ello sin depender de la plataforma oficial.

El sitio está disponible en:  
👉 [https://supuestosc1.com](https://supuestosc1.com)

---

## 🚀 Características principales

- **Supuestos prácticos** – Simulacros de examen con preguntas tipo test basadas en la normativa aplicable.
- **Seguimiento de resultados** – Consulta tus estadísticas y el historial de supuestos realizados.
- **Calculadora de examen** – Herramienta para calcular notas transformadas y estimar la puntuación final.

- **App instalable (PWA)** – Se puede instalar en navegadores de escritorio, Android e iOS ("Añadir a pantalla de inicio") y funciona sin conexión tras la primera visita.

- **Tu progreso, en tu navegador** – El menú muestra tu mejor nota e intentos de cada supuesto, y si lo dejaste a medias puedes continuarlo (se guarda solo en tu dispositivo).
- **Repetir solo las falladas**, **marcar para más tarde**, **favoritas ♥** y **subrayar con colores** durante el supuesto.
- **Buscador y filtros** en el menú (sin hacer / en curso / hechos).
- **Tema oscuro y tamaño de letra** ajustables.
- **Aviso de nueva versión** cuando se actualiza la app instalada.
- **Mi estudio:** estadísticas personales, banco de preguntas falladas (con «Practicar falladas»), favoritas, marcadas, subrayados y notas.
- **Repaso de hoy y Practicar:** las preguntas falladas vuelven cuando toca, de todos los supuestos juntas, y se pueden practicar todas las que citan un artículo.
- **Compararse con los demás** al corregir: la nota media y cuántos aciertan cada pregunta, sin nombres.
- **Novedades legislativas:** qué artículos han cambiado en el BOE de las leyes que citan los supuestos, puesto al día solo, y las preguntas que los citan para practicarlas.
- **Copia de tus datos en un archivo** e **imprimir un supuesto sin hacer**, con su hoja de respuestas.
- **Atajos de teclado** (A–G, flechas, M, H, N, ?) y deslizar el dedo para cambiar de pregunta; enlaces automáticos al BOE en la motivación de las respuestas.

---

## 🛠️ Para quien mantiene el repositorio

- **Añadir un supuesto al menú:** copia su `.html` a `supuestos/` y ejecuta `python Py/editor_supuestos.py --alta` (te pregunta dónde ponerlo y rellena título, preguntas y minutos solo), o deja que lo haga el editor al guardar. También puedes copiar a mano una línea de `supuestos-datos.js` (hay una por supuesto). El modo sin conexión (`sw.js`) lee esa misma lista: no hay que tocar nada más. Comprueba con `python Py/validar_supuestos.py`.
- **Trabajar en local y subir a GitHub web:** el editor (`Py/editor_supuestos.py`, único lanzador; el resto de `.py` de `Py/` son sus módulos) deja en `PARA_SUBIR/` solo los archivos que han cambiado; arrastra su contenido a GitHub. También edita el menú de inicio (`🗂 Menú de inicio…`). Ver `Py/INSTRUCCIONES.txt`.
- **Editar desde la web, con contraseña:** `editor/` es el mismo editor en el navegador (usa los `.py` de `Py/`). Necesita su servidor una sola vez: pasos en `servidor/LEEME-EDITOR.md`.
- **Publicar cambios:** sube el número de `VERSION` en `sw.js`; así los usuarios ven el aviso «Hay una versión nueva».
- **Sincronizar entre dispositivos (Google Drive, apagado hasta poner el «clientId» en `sync-config.js`):** cada persona guarda su copia en una carpeta oculta de su propio Drive; ventana explicativa antes de empezar. Ver `Py/INSTRUCCIONES.txt`.
- **Compararse con los demás:** `.github/workflows/comparar.yml` rehace cada lunes `datos/comparar-datos.js` con los exámenes ya hechos (también a mano: `python3 Py/comparar.py`).
- **Novedades legislativas** (`novedades.html`): `.github/workflows/novedades.yml` mira cada día en el BOE si ha cambiado alguna de las leyes de `datos/normas-datos.js` o de las que citan los supuestos, y lo escribe en `datos/boe-datos.js`, lo publicado desde junio de 2026, y `datos/boe-anteriores.js`, desde enero de 2024 hasta entonces (también a mano: `python3 Py/novedades_boe.py`). En el editor («Novedades legislativas») se añaden otras con su dirección del BOE, se comentan, se ocultan, se elige si salen las leyes de la parte específica (por defecto), las de la general o las dos y de cuáles avisar solo si cambia algo que citan las preguntas. Mira también el sumario de los últimos días: lo que el BOE aún no ha llevado al texto de la ley sale como «pendiente de consolidar».
- **Ley cambiada** (`js/app-cambios.js`): al corregir, avisa en las preguntas que citan un artículo cambiado después de la fecha de su supuesto («Legislación a…», en «Ámbito»). Se quita marcando «Revisada, sigue bien» en el editor («Pendiente»), que lo guarda al final de `datos/normas-datos.js`.
- **Apartados de la web:** en el editor, «Apartados de la web» oculta o muestra partes de la portada, Mi estudio, Practicar e Impugnaciones y foro, y añade apartados propios (título, texto y enlace). Se guarda en el bloque `APARTADOS` de `datos/supuestos-datos.js` y lo aplica `js/apartados.js`. Una pieza nueva que se quiera poder ocultar lleva `data-apartado="página:nombre"` en su HTML y su línea en `Py/apartados_datos.py`.
- **Temas y nivel:** cada pregunta lleva su tema (`"tema": "S4"`, de `datos/temas-datos.js`). El nivel, inicial o avanzado, sale del grupo del menú donde está su supuesto. «Cómo vas por temas» y «Simulacro a medida» se enseñan desde el editor, en «Temas de las preguntas», donde también se elige si el simulacro lleva los temas de la parte específica (`S`), los de la general (`G`) o las dos.
- **Temas de las preguntas:** se ponen en el editor web (menú → «Temas de las preguntas…»). «Cómo vas por temas» y «Simulacro a medida» no salen en la web hasta activarlos ahí mismo.
- **Pruebas y validación:** `python3 Py/validar_supuestos.py` revisa los supuestos y el menú; `npm test` abre las páginas en un navegador y comprueba envíos, aspecto y funciones (ver `tests/LEEME.txt`). En GitHub corren solas en cada subida.
- **Datos anónimos de intentos a medias:** preparado pero apagado; se activa en `telemetria-config.js` (pasos en `Py/INSTRUCCIONES.txt`).
- **Estilos:** `base-supuesto.css` (reglas comunes de todos los supuestos), `tema-supuesto.css` (diseño de los supuestos), `tema-menu.css` (menú) y `tema-resultados.css` (resultados). El motor de los supuestos está en `motor-supuesto.js` (cada HTML solo lleva su bloque de datos) y las funciones comunes en `app-supuesto.js` y `app-menu.js`.

---

## 🤝 Cómo contribuir

Este proyecto vive gracias a la comunidad. Si quieres ayudar, puedes hacer un fork del repositorio o abrir un issue para reportar errores, proponer nuevos supuestos o sugerir mejoras. Todas las aportaciones son bienvenidas.

---

## 📄 Licencia

Todo el proyecto (los supuestos y el programa) se distribuye bajo licencia **[Creative Commons Atribución-CompartirIgual 4.0 Internacional (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/deed.es)**: puedes usarlo, modificarlo y compartirlo, también con fines comerciales, si citas a «Supuestos C1» y publicas lo que hagas con esta misma licencia. El texto completo está en [LICENSE](LICENSE).

Las leyes que se citan son del BOE y las fuentes de letra (`fuentes/`) son de sus autores, cada una con su propia licencia.

---

## ⚠️ Aviso importante

**Este repositorio no tiene ninguna relación con la plataforma oficial del proceso selectivo ni con ninguna entidad gubernamental. Ni con la plataforma ECAP Oficial** Es un recurso creado de forma independiente por opositores para opositores, con el único fin de facilitar el estudio y la práctica.

---

## 📬 Contacto

Si tienes dudas, sugerencias o quieres reportar un problema, abre un **issue** en el repositorio.

---

**¡Mucho ánimo y suerte en tu preparación!** 💪📚
