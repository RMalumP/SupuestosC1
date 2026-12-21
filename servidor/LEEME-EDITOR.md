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
   | `EDITOR_CLAVE` | Secret | la contraseña para entrar: 14 caracteres o más. Mejor varias palabras sueltas |
   | `FIRMA`        | Secret | 40 o más caracteres al azar (de un generador de contraseñas). No hay que recordarla |
   | `GITHUB_TOKEN` | Secret | el `github_pat_…` del paso 1 |
   | `REPO`         | Text   | `rmalump/supuestosc1` |
   | `ORIGENES`     | Text   | `https://supuestosc1.com,https://www.supuestosc1.com` |

4. **Settings → Domains & Routes → + Add → Custom domain**: `editor-api.supuestosc1.com`.
5. Recomendado, para que el límite de intentos fallidos valga en todos los servidores de Cloudflare a
   la vez: **Storage & Databases → KV → Create** con el nombre `editor-intentos`; después, en el
   servidor, **Settings → Bindings → Add → KV namespace**, variable `INTENTOS`.
6. Comprueba: abre `https://editor-api.supuestosc1.com`. Tiene que decir «Servidor del editor:
   funciona». Si falta algo, dice qué (nunca enseña los valores).

## 3. Entrar

Abre `https://supuestosc1.com/editor/`. No sale en el menú de la web ni en los buscadores.

**Para probarlo antes de fusionar la rama:** añade `,http://localhost:8000` al final de `ORIGENES`,
baja la rama, ejecuta `python -m http.server 8000` en su carpeta y abre
`http://localhost:8000/editor/`. Quita después esa dirección de `ORIGENES`.

---

## Cómo se trabaja

- **Guardar** lo deja en ese navegador. La web no cambia. Si cierras sin guardar, queda un borrador.
- **Publicar** lo lleva a GitHub, a elegir:
  - una **rama aparte** (`editor-AÑO-MES-DÍA`), que fusionas tú cuando quieras;
  - **directo a la web**, que se actualiza en uno o dos minutos.
- Si algo ha cambiado en GitHub mientras tanto, avisa antes de sustituirlo.
- Con el editor del ordenador se puede seguir trabajando igual. Antes de cambiar de uno a otro,
  publica en uno y trae lo último en el otro.
- Lo guardado y sin publicar vive en ese navegador: si borras sus datos, se pierde.

## Seguridad

- Cinco contraseñas mal puestas desde la misma conexión: hay que esperar 15 minutos.
- La sesión dura 12 horas, o 30 días si marcas «Recordar en este dispositivo».
- **Cambiar la contraseña** (`EDITOR_CLAVE`) cierra todas las sesiones abiertas. Hazlo si pierdes un
  dispositivo.
- Aunque alguien entrara, el servidor solo deja escribir en `supuestos/`, en los datos del menú y de
  las normas y en el número de versión; nunca en el código de la web, en otro repositorio ni borrando
  el historial. Todo se puede deshacer desde GitHub.
- La lista de lo que puede tocar es `PERMITIDAS`, en `editor-worker.mjs`.

## Si algo falla

| Qué dice | Qué hacer |
|---|---|
| No se puede conectar con el servidor del editor | Revisa el paso 2.4 y que la dirección de `editor/index.html` (dos sitios: `editor-api` y `connect-src`) sea la misma |
| Esta web no puede usar el servidor del editor | Falta esa dirección en `ORIGENES` |
| GitHub rechaza el permiso guardado | Ha caducado: repite el paso 1 y cambia `GITHUB_TOKEN` |
| El permiso de GitHub no deja hacer esto | El permiso no es de este repositorio o no tiene «Contents: Read and write» |
| No se ha podido bajar Python | Sin conexión, o esa red no deja entrar en `cdn.jsdelivr.net` |

Python sale de `cdn.jsdelivr.net` (Pyodide, versión fija en `editor/js/py-worker.js`). Pesa unos 13 MB
y el navegador lo guarda para las siguientes veces.
