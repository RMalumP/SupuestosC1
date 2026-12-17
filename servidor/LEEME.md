# Servidor de sesión para Google Drive (gratis)

Un solo servidor para **Supuestos C1** y **GPapers**. Para añadir otra web, se añade a la
tabla `APPS` de `worker.mjs`.

Sin este servidor, Google da a la web un acceso a Drive que dura **1 hora**, y a veces
hay que reconectar. Con él, la sesión **dura meses sin reconectar**: el servidor guarda
un permiso duradero de Google y da a la web un acceso nuevo cada hora, sin ventanas.

- **Coste:** 0 €. El plan gratuito de Cloudflare Workers permite 100.000 peticiones al
  día **por cuenta** (no por Worker), y cada persona usa como mucho unas 24 al día. Por
  eso es mejor un solo servidor que dos.
- **Qué guarda:** nada. El permiso duradero va **cifrado** dentro de una «llave de
  sesión» que se queda en el navegador de cada persona. Solo este servidor puede
  descifrarla. Los datos (supuestos, papers) nunca pasan por él: van directamente del
  navegador a Google Drive.
- **El código** es `servidor/worker.mjs`, que va en este mismo repositorio.
- **Su dirección:** `https://rmalump-sesion.raul110082.workers.dev`

---

## 1. Crear el servidor en Cloudflare

1. Entra en https://dash.cloudflare.com, ve a **Compute (Workers)** → **Workers & Pages**
   y pulsa **Create** → **Start with Hello World!**
2. En **Worker name** escribe `rmalump-sesion` y pulsa **Deploy**.
3. Pulsa **Edit code**, sustituye todo el código por el de `servidor/worker.mjs` y pulsa
   **Deploy**.
4. Ve a **Settings** → **Variables and Secrets** → **Add**, deja marcado **Production** y
   añade estas variables:

   | Nombre (Key)            | Secret | Valor |
   |-------------------------|--------|-------|
   | `ORIGENES`              | ☐ | `https://supuestosc1.com,https://www.supuestosc1.com,https://rmalump.github.io,https://gpaper.es,https://www.gpaper.es` |
   | `CLAVE`                 | ☑ | una frase inventada de 40 o más caracteres al azar (por ejemplo, de un generador de contraseñas) |
   | `GOOGLE_CLIENT_ID`      | ☐ | `592644810471-sahcfa82q4vlaql6a01m1psh4vm3td7q.apps.googleusercontent.com` (Supuestos C1) |
   | `GOOGLE_CLIENT_SECRET`  | ☑ | el secreto del cliente de Supuestos C1 (`GOCSPX-…`) |
   | `GPAPERS_CLIENT_ID`     | ☐ | `143923429984-45e8m3bmn1315r9ceet2sb19iuq4f9qj.apps.googleusercontent.com` (GPapers) |
   | `GPAPERS_CLIENT_SECRET` | ☑ | el secreto del cliente de GPapers (`GOCSPX-…`, de **su** proyecto de Google Cloud) |

   **No cambies nunca `CLAVE`**: si la cambias, todo el mundo tendrá que reconectar una vez.
5. Comprueba que funciona: abre la dirección del servidor en el navegador. Debe decir
   «Servidor de sesión (supuestosc1, gpapers): funciona». Si falta una de las dos apps en
   el paréntesis, revisa sus dos variables.

## 2. Google Cloud: en cada uno de los dos proyectos

Haz estos pasos dos veces: en el proyecto **Supuestos C1** y en el de **GPapers**
(«Gestor de papers»). Puedes cambiar de proyecto en el selector de arriba a la izquierda
de https://console.cloud.google.com.

1. Ve a **APIs y servicios → Credenciales** (o **Google Auth Platform → Clientes**) y
   abre el ID de cliente de tipo «Aplicación web».
2. En **URI de redireccionamiento autorizados** añade:
   `https://rmalump-sesion.raul110082.workers.dev/callback`
3. Copia el **Secreto del cliente**. Si no se ve, pulsa **Agregar secreto** y cópialo en
   ese momento, porque solo se muestra una vez.
4. Pulsa **Guardar**.
5. En **Pantalla de consentimiento → Público**, la app tiene que estar **«En producción»**.
   En modo «Prueba», Google retira el permiso duradero a los 7 días.

**Cuando uses `gpaper.es`:** añade en el proyecto de GPapers los orígenes
`https://gpaper.es` y `https://www.gpaper.es` en «Orígenes de JavaScript autorizados». En
`ORIGENES` del servidor ya están puestos.

## 3. En las webs

- **Supuestos C1:** el campo `servidor` de `config/sync-config.js`.
- **GPapers:** el campo `SY_CFG.server` de `js/drive.js`, y la CSP (`connect-src`) de
  `index.html`.

Ya apuntan a `https://rmalump-sesion.raul110082.workers.dev`. Si cambias la dirección,
hay que cambiarla en los tres sitios y subir la versión de cada web.

**Qué notarán los usuarios:** quien ya estaba conectado verá una vez el aviso de
reconectar. Al pulsar «Conectar» o «Reconectar» irá a la página de Google, aceptará y
volverá. A partir de ahí no tendrá que volver a reconectar.

Para que una web vuelva a funcionar sin servidor, deja su dirección vacía.
