# Servidor de sesión para Google Drive (gratis)

Sin este servidor, Google da a la web un acceso a Drive que dura **1 hora**, y a veces
hay que reconectar. Con él, la sesión **dura meses sin reconectar**: el servidor guarda
un permiso duradero de Google y da a la web un acceso nuevo cada hora, sin ventanas.

- **Coste:** 0 €. El plan gratuito de Cloudflare Workers permite 100.000 peticiones al
  día, y cada persona usa como mucho unas 24 al día.
- **Qué guarda:** nada. El permiso duradero va **cifrado** dentro de una «llave de
  sesión» que se queda en el navegador de cada persona. Solo este servidor puede
  descifrarla, y solo da acceso a la carpeta oculta de la web en Drive.
- **El código** es `servidor/worker.mjs`, que va en este mismo repositorio.

---

## 1. Crear el servidor en Cloudflare (unos 10 minutos)

1. Crea una cuenta gratuita en https://dash.cloudflare.com/sign-up. No hace falta
   tarjeta ni pasar el dominio a Cloudflare.
2. En el menú de la izquierda, ve a **Compute (Workers)** → **Workers & Pages** →
   **Create** → **Create Worker** (o «Start with Hello World»).
3. Ponle de nombre `supuestosc1-sesion` y pulsa **Deploy**.
4. Pulsa **Edit code**. Borra todo el código que aparece, pega **entero** el
   contenido de `servidor/worker.mjs` y pulsa **Deploy**.
5. Apunta la dirección del servidor. Será algo como
   `https://supuestosc1-sesion.TU-USUARIO.workers.dev`
6. Ve a **Settings** → **Variables and Secrets** → **Add** y añade estas cuatro:

   | Tipo   | Nombre                 | Valor |
   |--------|------------------------|-------|
   | Text   | `GOOGLE_CLIENT_ID`     | `592644810471-sahcfa82q4vlaql6a01m1psh4vm3td7q.apps.googleusercontent.com` |
   | Text   | `ORIGENES`             | `https://supuestosc1.com,https://www.supuestosc1.com` |
   | Secret | `GOOGLE_CLIENT_SECRET` | el «secreto del cliente» de Google (paso 2) |
   | Secret | `CLAVE`                | una frase larga inventada, de 40 o más caracteres al azar (no hace falta recordarla) |

   Pulsa **Deploy** o **Save** para guardar.
   **No cambies nunca `CLAVE`**: si la cambias, todo el mundo tendrá que reconectar una vez.
7. Comprueba que funciona: abre la dirección del paso 5 en el navegador. Debe decir
   «Servidor de sesión de Supuestos C1: funciona».

## 2. Google Cloud (https://console.cloud.google.com, proyecto «Supuestos C1»)

1. Ve a **APIs y servicios → Credenciales** y abre tu ID de cliente de OAuth.
   - En **URI de redireccionamiento autorizados** añade la dirección del servidor
     terminada en `/callback`:
     `https://supuestosc1-sesion.TU-USUARIO.workers.dev/callback`
   - Copia el **Secreto del cliente** para la variable `GOOGLE_CLIENT_SECRET`. Si no
     se ve, pulsa **Añadir secreto** y copia el nuevo.
   - Pulsa **Guardar**.
2. En **Pantalla de consentimiento de OAuth → Público**, la app tiene que estar
   **«En producción»**. En modo «Prueba», Google retira el permiso duradero a los 7 días.

## 3. Activarlo en la web

Pon la dirección del servidor en `config/sync-config.js`, en la línea `servidor:`, sin
`/callback`. Después sube la versión en `config/version.js`.

Si se lo pides a Claude, lo hace con la dirección que le des.

**Qué notarán los usuarios:** quien ya estaba conectado verá una vez el aviso ☁⚠.
Al pulsar «Reconectar» irá a la página de Google, aceptará y volverá a la web. A partir
de ahí no tendrá que volver a reconectar.

Para volver a funcionar sin servidor, deja `servidor: ""`.
