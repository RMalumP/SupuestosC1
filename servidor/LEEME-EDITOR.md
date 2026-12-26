# El editor de supuestos en la web

En `https://supuestosc1.com/editor/` está el mismo editor de `Py/editor_supuestos.py`, con
contraseña y sin instalar nada. Usa los mismos `.py`: Python se baja al navegador **solo
después de entrar**, así que a quien estudia no le afecta en nada.

Para guardar en GitHub hace falta un permiso, y no puede ir en la página porque lo vería todo el
mundo. Lo tiene este servidor (`servidor/editor-worker.mjs`), que solo lo usa para quien ha entrado
con la contraseña.

- **Coste:** 0 € (plan gratuito de Cloudflare Workers).
- **Es otro servidor**, distinto del de Google Drive (`worker.mjs`). No se toca nada del otro.
- **Hasta que hagas estos pasos**, la página del editor existe pero no deja entrar.

Se tarda unos 15 minutos y solo se hace una vez.

---

## 1. El permiso de GitHub

1. Entra en <https://github.com/settings/personal-access-tokens/new> («Fine-grained token»).
2. **Token name:** `editor web`. **Expiration:** la más larga que quieras (cuando caduque, el editor
   lo dirá y habrá que poner otro).
3. **Repository access → Only select repositories** y elige **solo** este repositorio.
4. **Permissions → Repository permissions → Contents: Read and write.** Nada más («Metadata:
   Read-only» se marca solo).
5. **Generate token** y copia el texto que empieza por `github_pat_`. Solo se ve una vez.

## 2. El servidor en Cloudflare

1. En <https://dash.cloudflare.com>: **Compute (Workers) → Workers & Pages → Create → Start with
   Hello World!** Ponle de nombre `supuestosc1-editor` y pulsa **Deploy**.
2. **Edit code**: borra lo que haya, pega todo `servidor/editor-worker.mjs` y pulsa **Deploy**.
3. **Settings → Variables and Secrets → Add**, una a una (deja marcado **Production**):

   | Nombre         | Tipo   | Valor |
   |----------------|--------|-------|
   | `EDITOR_CORREO`| Secret | el correo de **tu cuenta de Google**: con él entras como **cuenta maestra**, y solo si estás en Google con esa misma cuenta |
   | `EDITOR_CLAVE` | Secret | tu contraseña: 14 caracteres o más. Mejor varias palabras sueltas |
   | `FIRMA`        | Secret | 40 o más caracteres al azar (de un generador de contraseñas). No hay que recordarla, pero **no la cambies**: las contraseñas de los demás editores dejarían de valer |
   | `GITHUB_TOKEN` | Secret | el `github_pat_…` del paso 1 |
   | `REPO`         | Text   | `rmalump/supuestosc1` |
   | `ORIGENES`     | Text   | `https://supuestosc1.com,https://www.supuestosc1.com` |

4. **Settings → Domains & Routes → + Add → Custom domain**: `editor-api.supuestosc1.com`.
5. El almacén de cuentas: **Storage & Databases → KV → Create** con el nombre `editor-cuentas`;
   después, en el servidor, **Settings → Bindings → Add → KV namespace**, variable `ALMACEN`, y elige
   `editor-cuentas`. Sin esto solo puedes entrar tú.
6. El reloj, para publicar a una hora (opcional): **Settings → Triggers → Cron Triggers**, añade uno con
   `*/10 * * * *`. Está explicado en «Publicar a una hora».
7. Comprueba: abre `https://editor-api.supuestosc1.com`. Tiene que decir «Servidor del editor:
   funciona». Si falta algo, dice qué (nunca enseña los valores).

## 3. Entrar

Abre `https://supuestosc1.com/editor/`. No sale en el menú de la web ni en los buscadores.

Escribe tu correo y tu contraseña. Como es la cuenta maestra, el servidor comprueba además que estás
conectado a Google Drive con ese mismo correo:

- **Si en ese navegador la web ya sincroniza con esa cuenta** («Mi estudio → Sincronizar»), entras sin
  notar nada.
- **Si no**, sale el botón **Entrar con Google**. Eliges tu cuenta, das el permiso (el mismo de la
  sincronización: solo la carpeta oculta de la web) y, al volver, escribes otra vez la contraseña.

No hay que configurar nada en Google: usa el identificador y el servidor de sesión que ya tiene la web.

**Para probarlo antes de fusionar la rama:** añade `,http://localhost:8000` al final de `ORIGENES`, en
este servidor y también en el de la sincronización con Drive (`servidor/LEEME.md`). Baja la rama, ejecuta `python -m http.server 8000` en su carpeta y abre
`http://localhost:8000/editor/`. Quita después esa dirección de los dos `ORIGENES`.

---

## Otros editores

Tu cuenta es la **maestra** y solo ella ve **Editores**, en la portada del editor. Desde ahí:

- **Añadir editor**: nombre, correo y contraseña (el editor inventa una). Mándale tú los datos: el
  servidor no envía correos. Después puede cambiar la contraseña en la portada del editor, en «Cambiar mi contraseña».
- **Qué pasa con lo que cambia**, a elegir para cada uno (se puede cambiar cuando quieras):
  - **Te manda los cambios**: no puede subir nada a GitHub. Al pulsar «Enviar», lo suyo va a tu almacén de
    Cloudflare, que es privado, y al entrar tú te sale «NOMBRE te ha mandado cambios».
  - **Publica en su rama de GitHub** (`editor-NOMBRE-AÑO-MES-DÍA`): no cambia la web, pero como el
    repositorio es público la rama la puede ver cualquiera.
  - **Publica directo en la web**: sin pasar por ti.
- **Exigir también su cuenta de Google**: además de la contraseña, tendrá que entrar en Google con ese
  mismo correo, igual que tú. Solo sirve si el correo es de una cuenta de Google.
- **Pasar a la web…**: ves qué cambia, con el antes y el después de cada pregunta, eliges qué entra y listo.
  Si el menú ha cambiado en los dos sitios, se juntan los cambios; si ha cambiado el mismo supuesto, se te
  pregunta. De la página de otra persona solo se cogen los datos, y si un texto lleva código no se publica.
- **Abrir en el editor**: para verlo entero o retocarlo antes de publicarlo tú. Cuando lo publicas, se quita
  solo de la lista; si mientras tanto te ha mandado algo más, se queda.
- **Qué ha tocado cada uno…** (o «Qué ha tocado», al lado de cada cuenta): día a día, lo que ha publicado cada
  persona, lo que tiene mandado sin pasar a la web, sus notas y las impugnaciones que ha contestado. «Qué
  cambió» enseña el antes y el después de cada pregunta. Lo que se sube a GitHub sin firmar sale como tuyo.
- **Desactivar, cambiar la contraseña, exigir Google o borrar** una cuenta cierra su sesión (tarda un minuto como mucho).

El nombre de cada editor queda en el historial de GitHub, que es público. Los correos y las
contraseñas, no: están en el almacén de Cloudflare, y las contraseñas mezcladas de forma que no se
pueden leer.

## Cómo se trabaja

- **Se guarda solo** en ese navegador al parar de escribir. La web no cambia. «Guardar» solo sale en un
  supuesto nuevo o cuando hay algo que decidir; si cierras sin guardar, queda un borrador.
- **Publicar** lo pone en la web de un toque: se ve en uno o dos minutos. Con un supuesto abierto sale ese;
  desde la portada, todo lo que esté sin publicar. El aviso de después tiene **Volver atrás**, que deja la web
  como estaba; tus cambios siguen en el editor, sin publicar.
- La flecha **▾** de al lado (en el móvil, «Menú → Publicar de otra forma…») deja elegir los archivos y además:
  - **Dejarlo para revisar**: va a una rama aparte (`editor-AÑO-MES-DÍA`), que pasas a la web cuando quieras
    desde «Editores».
  - **Que salga solo a una hora**: lo saca el servidor, aunque no haya nadie con el editor abierto.
- **＋ Nuevo supuesto** lo pide todo en una ventana: el título, las preguntas (pegadas, o de un Word, un CSV o un
  texto) y el sitio del menú. Del título salen solos el nombre de su página, la sección, el círculo y la
  referencia: «Tema 9 inicial…» propone `supuesto_tema9I`, «T9I» y «Supuestos por temas · Iniciales». Después,
  **Publicar**. Si aún no quieres que se vea en el menú, desmarca la casilla y ponlo luego con «Mostrar».
- **Mostrar** y **Ocultar**, al lado de cada supuesto en la portada, lo ponen o lo quitan del menú de la web.
- Si algo ha cambiado en GitHub mientras tanto, avisa antes de sustituirlo. El menú de inicio, las
  normas y las respuestas a impugnaciones se juntan solos.
- **Pendiente** y **Ha cambiado una ley** se miran en cadena: al pulsar uno sale una barra con «2 de 7» y
  **Siguiente**, que lleva al otro sin volver a la lista.
- Con el editor del ordenador se puede seguir trabajando igual. Antes de cambiar de uno a otro,
  publica en uno y trae lo último en el otro.
- Lo guardado y sin publicar vive en ese navegador: si borras sus datos, se pierde.

## Publicar a una hora

Lo programado se queda en el almacén del paso 2.5, que es privado, hasta que llega su hora. Para que el
servidor lo mire, hay que ponerle un reloj, **una sola vez**:

1. En Cloudflare, abre el servidor `supuestosc1-editor` → **Settings** → **Triggers** → **Cron Triggers** y
   añade uno.
2. Escribe `*/10 * * * *` (cada diez minutos) y guarda. Es gratis.
3. Puede tardar hasta un cuarto de hora en empezar. Entonces, en el editor, al pulsar la flecha **▾** de «Publicar» se puede
   elegir **Que salga solo a una hora**. Hasta que suene por primera vez sale apagado, y lo dice.

A saber:

- Sale en los diez minutos siguientes a la hora que pongas. La hora es la de tu aparato.
- Puede programar quien publica directo en la web; si le quitas ese permiso, lo suyo ya no sale.
- Si después de programarlo cambia en la web el mismo supuesto, **no se pisa**: no sale, y la portada del
  editor lo avisa. El menú de inicio no cuenta: sus cambios se juntan.
- Si GitHub no contesta, se intenta otra vez durante seis horas.
- En **Calendario** se cambia la hora o se quita. Lo escrito no se pierde.

## Direcciones de prueba

Hay cinco: `https://supuestosc1.com/prueba1` a `/prueba5`. Se llevan en el editor, en **Direcciones de prueba**
(solo la cuenta maestra). No hay que configurar nada más en Cloudflare que tener el servidor al día. Cada una se
enciende y se apaga por separado, tiene **su PIN** (de 4 a 8 cifras) **o ninguno**, y enseña la web con lo que elijas:

- **Otra versión de la web**: una rama de GitHub, para probar una función nueva antes de publicarla.
- **Supuestos ocultos**: los que marques, o todos, salen en su menú.
- **Los temas**: «Cómo vas por temas» y «Simulacro a medida», encendidos o apagados solo en esa prueba, y si el
  simulacro lleva la parte específica, la general o las dos.
- **Lo que tienes sin publicar**: se guarda una copia en el almacén del servidor y se ve solo ahí.

A saber:

- **El PIN cierra esa dirección, no GitHub.** El repositorio es público: un supuesto oculto que ya está subido, o
  una rama, los encuentra quien los busque allí. Lo que no debe ver nadie todavía, ponlo «sin publicar».
- Al entrar se pasa a `editor-api.supuestosc1.com/prueba1/`. Así lo que se guarda al hacer un examen no se mezcla con
  el progreso de verdad. Tampoco se manda nada: ni resultados, ni impugnaciones, ni la copia de Google Drive.
  La página de los supuestos dice «enviado» como siempre, pero no llega.
- **Caducidad**: un día, tres, una semana, un mes, la fecha que pongas o ninguna. Al llegar la hora se apaga sola y dice
  que la prueba ha terminado. Lo que habías elegido se guarda, por si la vuelves a encender.
- El PIN se recuerda siete días en cada aparato. Si lo cambias, hay que volver a escribirlo. Cinco fallos seguidos
  (o veinte entre todos) hacen esperar 15 minutos.
- Encender, apagar o cambiar algo puede tardar un minuto en notarse.
- El editor no se abre dentro de una prueba, y ahí la web no se instala ni funciona sin conexión.

## Poner al día el servidor

### Que se ponga al día solo

Se conecta Cloudflare con GitHub **una vez** y, desde entonces, cada vez que cambia el servidor en la rama
publicada lo sube él. Antes, el servidor tiene que estar funcionando (paso 2). Es gratis.

1. En Cloudflare: **Compute (Workers) → Workers & Pages →** `supuestosc1-editor` **→ Settings → Builds →
   Connect**.
2. Elige **GitHub**. Se abre GitHub para instalar la aplicación de Cloudflare: marca **Only select
   repositories** y elige solo `supuestosc1`.
3. Rellena:

   | Casilla | Valor |
   |---------|-------|
   | *Git repository* | `RMalumP/SupuestosC1` |
   | *Production branch* | `claude/plantillas_editor` |
   | *Disable builds* | apagado |
   | *Build command* | vacía |
   | *Deploy command* | `npx wrangler deploy` (la que viene) |
   | *Root directory* | `/servidor` |
   | *Preview builds* (otras ramas) | desmarcada |

4. Guarda. Conectar no sube nada: la primera subida empieza con el siguiente cambio que llegue a esa rama. Publica
   cualquier cosa desde el editor y espera al aviso «Publicado». En la pestaña de *Builds* se ve cómo va; tarda un minuto o dos.
5. Cuando salga en verde, abre `https://editor-api.supuestosc1.com`: tiene que decir «Servidor del editor:
   funciona».
6. En **Settings → Builds → Build watch paths**, quita el `*` de *Include paths* y pon `servidor/*`: así no trabaja cada vez que
   publicas un supuesto.

A saber:

- Las variables, las contraseñas, las cuentas y el dominio **no cambian**: no están en GitHub y se quedan los de
  Cloudflare. El reloj de «Publicar a una hora» lo pone solo.
- Si una subida sale en rojo, sigue funcionando el servidor de antes. En *Deployments* se puede volver a uno
  anterior con **Rollback**.
- Lo que se cambie en Cloudflare con «Edit code» se pierde en la siguiente subida.
- Para dejarlo como antes: **Settings → Builds → Disconnect**.
- Lo que lee Cloudflare está en `servidor/wrangler.jsonc`. Si cambias el nombre del servidor allí, cámbialo aquí.

### A mano

Cuando cambia `servidor/editor-worker.mjs` y no está conectado, hay que volver a pegarlo: en Cloudflare, el servidor
`supuestosc1-editor` → **Edit code** → borra lo que haya, pega el archivo entero y pulsa **Deploy**. Las
variables y las cuentas se quedan como están. Mientras no se haga, el editor funciona igual que antes y
faltan solo estas cosas:

- El **botón «Editar» de la web**: lo ve quien tiene cuenta en el editor (la maestra o una activada) y está
  conectado a Google Drive, en la web, con ese mismo correo. La web se lo pregunta al servidor, que
  responde solo sí o no. Al editor se sigue entrando con contraseña.
- **Enseñar u ocultar los temas en la web** («Temas de las preguntas…» → «Enseñarlos a todos»). Poner el tema a
  cada pregunta sí funciona.
- Las **notas de revisión** de las preguntas, para que las vean todos los editores (sin esto se quedan en el
  navegador de quien las escribe). Van al almacén del paso 2.5, que es privado; en la web no salen.
- **Leer las leyes sin salir del editor** y saber **qué artículos han cambiado** («Ha cambiado una ley»): el
  servidor se los pide al servicio de datos abiertos del BOE, que es público y no necesita contraseña. Sin
  esto, queda el enlace para abrir el artículo en boe.es.
- **Publicar a una hora**: además hay que poner el reloj (justo aquí encima).
- **Direcciones de prueba** (justo aquí encima): sin esto, `/prueba1` no se abre. Con un servidor anterior se abren, pero los temas salen
  en ellas como en la web.
- **Contestar impugnaciones desde el editor**: sin esto se contestan en la hoja de Google, como antes.
- **Seguir en otro aparato**: lo que dejas guardado sin publicar en el ordenador se ofrece en el móvil, y al revés. Sin
  esto, cada navegador tiene solo lo suyo. Va al almacén, y cada cuenta ve solo lo que ha dejado ella.
- **Qué ha tocado cada uno**: sin esto salen los cambios, pero no de quién es cada uno ni qué cambió.
- **Plantillas propias**: los enunciados, bloques y preguntas que guardas para otra vez. Van al almacén.
- **Pendiente**: las notas que han puesto los demás en todos los supuestos (sin esto salen solo las de ese
  navegador; lo demás sí sale).
- **Qué preguntas se fallan más**, los aciertos de cada pregunta y las dudosas, que se leen de la hoja de Google con el detalle de los exámenes hechos. La pestaña
  es la que dice `hojaDetalle` en `config/impugnaciones-config.js`: si le cambias el nombre, cámbialo ahí.

## Impugnaciones y versiones

Tres cosas a saber:

- **Contestar una impugnación**: en su pregunta (sale en rojo arriba) o en «Pendiente → Todas las
  impugnaciones…». Escribes la respuesta y pulsas «Tiene razón» o «No la tiene»: la respuesta y lo que hayas
  arreglado en la pregunta salen en la web a la vez, y la impugnación pasa a «Resuelta». No hay que tocar la
  hoja de Google. Las respuestas están en `datos/impugnaciones-datos.js`; las que ya estuvieran marcadas en
  la hoja siguen valiendo.
- **Impugnaciones recibidas** lee la hoja de Google de `config/impugnaciones-config.js`, la misma que
  usa la web. El estado (aceptada, rechazada…) y la nota se guardan en el almacén del paso 2.5 y los ven
  todos los editores; sin almacén, solo ese navegador. Los que tengas puestos en el editor del
  ordenador siguen allí: no se pasan solos.
- **Versiones anteriores** salen del historial de GitHub, así que solo están las publicadas.

## Seguridad

- **La cuenta maestra pide dos cosas**: la contraseña y estar en Google con el correo de `EDITOR_CORREO`.
  Con solo una no se entra. Se lo pregunta a Google el servidor, no la página, y solo acepta permisos
  dados a esta web. Se comprueba al entrar; después vale lo que dure la sesión.
- **Protege esa cuenta de Google** con la verificación en dos pasos. Si la pierdes, cambia
  `EDITOR_CORREO` en Cloudflare: se cierran las sesiones abiertas y desde entonces vale la nueva.
- A los demás editores solo se les pide Google si marcas esa casilla en su cuenta.

- Cinco contraseñas mal puestas desde la misma conexión (o veinte contra la misma cuenta desde
  cualquier sitio): hay que esperar 15 minutos.
- La sesión dura 12 horas, o 30 días si marcas «Recordar en este dispositivo».
- **Cambiar tu contraseña** (`EDITOR_CLAVE`) cierra todas tus sesiones abiertas. Hazlo si pierdes un
  dispositivo.
- Aunque alguien entrara, el servidor solo deja escribir en `supuestos/`, en los datos del menú y de
  las normas y en el número de versión; nunca en el código de la web, en otro repositorio ni borrando
  el historial. Todo se puede deshacer desde GitHub.
- La lista de lo que puede tocar es `PERMITIDAS`, en `editor-worker.mjs`.

## Si algo falla

| Qué dice | Qué hacer |
|---|---|
| No se puede conectar con el servidor del editor | Revisa el paso 2.4 y que la dirección de `editor/index.html` (dos sitios: `editor-api` y `connect-src`) sea la misma |
| Para tener otros editores falta conectar el almacén | Paso 2.5 |
| Estás en Google con otra cuenta | Pulsa «Entrar con Google» y elige la de `EDITOR_CORREO` |
| Google no contesta | Es pasajero: espera un minuto. Mientras, el editor del ordenador funciona igual |
| Al pulsar «Entrar con Google» sale «Dirección de vuelta no permitida» | Falta esa web en `ORIGENES` del servidor de la sincronización (`servidor/LEEME.md`) |
| Esta web no puede usar el servidor del editor | Falta esa dirección en `ORIGENES` |
| GitHub rechaza el permiso guardado | Ha caducado: repite el paso 1 y cambia `GITHUB_TOKEN` |
| El permiso de GitHub no deja hacer esto | El permiso no es de este repositorio o no tiene «Contents: Read and write» |
| Falta poner al día tu servidor | Repite el paso 2.2 con el `servidor/editor-worker.mjs` de ahora. No hay que tocar los datos ni el almacén |
| Google no deja leer la hoja de impugnaciones | Compártela para «Cualquier persona con el enlace», como lector |
| No se ha podido bajar Python | Sin conexión, o esa red no deja entrar en `cdn.jsdelivr.net` |

Python sale de `cdn.jsdelivr.net` (Pyodide, versión fija en `editor/js/py-worker.js`). Pesa unos 13 MB
y el navegador lo guarda para las siguientes veces.
