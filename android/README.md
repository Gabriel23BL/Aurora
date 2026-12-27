# Aurora para Android (app web instalable)

Android no ejecuta programas de un USB y la versión de escritorio no corre allí, así que esta versión es una
**app web (PWA)**: se abre en Chrome y se instala en la pantalla de inicio como una app. Funciona igual en
cualquier móvil, tablet o PC con Chrome/Edge. No hay nada que compilar.

Reutiliza lo de `../dev`: palabra «Aurora», modo «hazlo / eso es todo», pausa con «¿Esa es tu pregunta?»,
saludos, modo tutor y el mismo diseño futurista.

## Arquitectura (MVC con módulos ES, sin compilar)
- `index.html`, `css/estilos.css`: la página y sus estilos.
- `js/modelo/`: estado y lógica pura (`reglas.js`, `conversacion.js`, `personalidad.js`, `audio.js`, `estado.js`). `node js/test.js` la prueba (y `node js/test_auth.js` el servicio de cuentas).
- `js/vista/`: lo que se ve (`orbe.js`, `flotante.js`, `log.js`, `ajustes.js`, `acceso.js`, `panel.js`). Solo leen el estado.
- `js/servicios/`: lo que toca el navegador y la red (`microfono.js`, `voz.js`, `groq.js`, `cerebro.js`, `segundoplano.js`, `auth.js`).
- `js/controlador.js`: conecta modelo, servicios y vista. `js/main.js` es el punto de entrada.
- `sw.js`, `manifest.webmanifest`, `icon-*.png`, `logo.png`: para instalarla como app. `api/groq/`: reenvío a Groq en Vercel.

## Cuentas (registro e inicio de sesión)
Cada usuario crea su cuenta de Aurora (correo y contraseña, o con Google) y trae **su propia clave de Groq**: Aurora le guía a
`console.groq.com/keys` y la guarda en su perfil, así los tokens que gasta son solo suyos y su nombre, voz y modelo le siguen a
cualquier dispositivo. (Groq no permite crear cuentas ni claves por programa: la clave la genera siempre el propio usuario.)

Las cuentas las gestiona [Supabase](https://supabase.com) (gratis para empezar). Para activarlas:
1. Crea un proyecto en Supabase y, en **SQL Editor**, ejecuta [`supabase/schema.sql`](supabase/schema.sql) (tabla `perfiles` con RLS: cada usuario solo ve su fila).
2. En **Project Settings → API** copia la *Project URL* y la clave *anon public* en [`js/config.js`](js/config.js). La clave anon es pública por diseño.
3. **Authentication → URL Configuration**: pon la dirección donde publicas la app (p. ej. `https://tu-app.vercel.app`) como *Site URL* y añádela a *Redirect URLs* (y `http://localhost:8000` para probar).
4. Para «Continuar con Google»: **Authentication → Providers → Google**. Crea un *OAuth Client ID* (tipo Web) en Google Cloud Console, pon en él como *redirect URI* la que muestra Supabase (`https://<tu-proyecto>.supabase.co/auth/v1/callback`) y pega el Client ID y el Secret en Supabase.
5. Opcional: en **Authentication → Providers → Email** puedes desactivar «Confirm email» si no quieres que confirmen el correo.

Si `js/config.js` queda vacío, las cuentas se desactivan y Aurora funciona como antes (clave pegada en ⚙, guardada solo en el dispositivo).

**Ojo:** la clave de Groq se guarda en la columna `groq_key` de tu base de Supabase. Solo su dueño puede leerla desde la app (RLS), pero
tú, como administrador del proyecto, puedes verla. Díselo a tus usuarios o cífrala (Supabase Vault) si lo necesitas.

## Probarla en el PC (30 segundos)
    cd android
    python -m http.server 8000
Abre `http://localhost:8000` en Chrome. Pulsa ⚙, pega tu clave de Groq y toca «Activar Aurora».

## Usarla en el móvil
El micrófono solo funciona con **HTTPS**, así que la carpeta hay que publicarla en algún sitio gratuito.
Lo más fácil: arrastra la carpeta `android` a https://app.netlify.com/drop (no pide cuenta para probar) y
abre el enlace `https://….netlify.app` en Chrome del móvil. También sirve GitHub Pages o Cloudflare Pages.

1. Abre el enlace en Chrome → ⚙ → pega tu clave de Groq → Guardar.
2. Menú de Chrome (⋮) → **Instalar app / Añadir a pantalla de inicio**. Desde ahí se abre como una app.
3. Toca **Activar Aurora**, acepta el permiso del micrófono y di «Aurora».

La clave de Groq se guarda solo en el navegador del dispositivo, no en los archivos publicados.
Los archivos no contienen ningún secreto: se pueden publicar sin problema.

## Informes en Word y PDF
Di por ejemplo «Aurora, hazme un informe en Word y PDF sobre el reciclaje, hazlo». En la conversación aparecen los botones
para descargarlos. El Word se genera en el propio dispositivo; el PDF descarga la librería jsPDF (cdnjs) la primera vez.
Revisa el contenido antes de entregarlo: el modelo puede equivocarse, y en estos pedidos no usa la búsqueda web.

## Diferencias con la versión de escritorio
- **No arranca sola.** Al instalarla como app, la primera vez que la activas te pregunta si permites que siga
  escuchando (micrófono, notificación fija «Aurora está escuchando» y actividad en segundo plano). Se puede
  cambiar en ⚙ → «Permisos de escucha en segundo plano».
- **Segundo plano = mejor esfuerzo:** una web no puede escuchar «por debajo» del sistema. Aurora avisa a Android de
  que está activa (notificación + sesión de medios) para que no la congele al salir de ella, pero con la pantalla
  apagada o con ahorro de batería puede detenerse. Lo más fiable es dejar la pantalla encendida (usa «wake lock»).
  Mientras está activa puede pausar la música de otras apps.
- **Indicadores de que escucha:** (1) la notificación fija muestra el estado en vivo («Te estoy escuchando…»,
  «Pensando…», «Hablando…»); (2) el botón ⧉ abre una **ventana flotante** (Picture-in-Picture) con el orbe de
  Aurora que se queda sobre otras apps. El botón solo aparece si tu navegador admite esa función. Una web no puede
  dibujar un icono flotante propio sobre otras apps (eso exige una app nativa de Android).
- **Voz:** usa la voz en español del propio móvil (no edge-tts). Si suena masculina, elige otra en ⚙ → Voz.
- **Búsqueda web:** usa la búsqueda integrada de Groq (gpt-oss) y gasta unos 3.500 tokens por búsqueda, con un
  tope de 8.000 por minuto en el plan gratuito: unas 2 búsquedas por minuto.
- **Sin panel de cupo:** el navegador no puede leer los límites de Groq; míralos en console.groq.com.
- **Cada frase se transcribe en Groq** (Whisper), igual que en escritorio, y cuenta para el límite diario.
