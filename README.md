# Aurora

Asistente personal por voz en español: escucha la palabra «Aurora», reúne tu orden hasta oír «hazlo», la piensa con un
modelo de Groq y te contesta hablando. Tiene tres proyectos, y cada uno usa el patrón de diseño que mejor encaja con lo que es.

| Proyecto | Qué es | Patrón | Por qué ese |
|---|---|---|---|
| [`dev/`](dev) | App de escritorio en Python (Tk, micrófono, voz) | **Hexagonal** (puertos y adaptadores) | Es el núcleo del producto y depende de servicios cambiables (Whisper, Groq, edge-tts, Tk). El dominio no importa nada de ellos, así que cambiar un proveedor es escribir un adaptador, y se prueba con dobles sin micrófono ni red. |
| [`android/`](android) | PWA instalable (HTML + JS, sin compilar) | **MVC** | Es sobre todo interfaz: el modelo guarda estado y lógica pura, la vista pinta el DOM y el canvas, el controlador los conecta con los servicios del navegador. Encaja con módulos ES nativos, sin framework ni bundler. |
| [`windows/`](windows) | Empaquetado portable (`Aurora.exe`) | **Pipeline / Builder** | No tiene lógica de negocio, solo etapas ordenadas (entorno, dependencias, empaquetado, configuración). Cada etapa es un archivo; añadir una es soltar uno nuevo. |

## Requisitos
- **Clave de Groq** (gratis): créala en https://console.groq.com. La usan las tres versiones.
- **Escritorio (`dev/`)**: Windows 10/11, Python 3.10 o superior, micrófono, altavoces e internet.
- **Android (`android/`)**: Chrome o Edge. Para probarla en el PC solo hace falta Python (servidor local); no hay nada que compilar.
- **Pruebas (opcional)**: Python para `dev/tests`, Node.js 18 o superior para `android/js/test.js`.

## Instalación

```powershell
git clone <url-del-repositorio> Aurora
cd Aurora
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Luego crea `dev\.env` a partir de `dev\.env.example` y pega tu clave:

```powershell
Copy-Item dev\.env.example dev\.env
notepad dev\.env
```

`requirements.txt` de la raíz reenvía a `dev/requirements.txt` (sounddevice, numpy, edge-tts, pygame, groq, ddgs, python-dotenv, python-docx, fpdf2).

**Informes en Word y PDF** (en la app web salen como botones de descarga): di por ejemplo «Aurora, hazme un informe en Word y PDF sobre el reciclaje, hazlo».
Se guardan en `Documentos\Aurora`. Revísalos antes de entregarlos: el modelo puede equivocarse.

## Ejecutar

**Escritorio** (di «Aurora»; al arrancar quédate en silencio 1 segundo para calibrar el micrófono):

```powershell
python dev\main.py
```

**Android / PWA** en el PC (abre http://localhost:8000, pulsa ⚙, pega tu clave de Groq y toca «Activar Aurora»):

```powershell
cd android
python -m http.server 8000
```

Para usarla en el móvil hay que publicar la carpeta `android/` con HTTPS (Vercel, Netlify…); ver [`android/README.md`](android/README.md).

**Windows portable** (genera `windows\Aurora\Aurora.exe`; necesita Python en este equipo):

```powershell
powershell -ExecutionPolicy Bypass -File windows\construir.ps1
```

**Pruebas:**

```powershell
python dev\tests\test_dominio.py
node android\js\test.js
node android\js\test_auth.js
```

## Mapa de equivalencias (dev ↔ android)

| Concepto | dev (Python) | android (JS) |
|---|---|---|
| Reglas de lenguaje puras | `aurora/dominio/reglas.py` | `js/modelo/reglas.js` |
| Flujo de conversación | `aurora/dominio/conversacion.py` | `js/modelo/conversacion.js` |
| Personalidad del modelo | `aurora/dominio/personalidad.py` | `js/modelo/personalidad.js` |
| Oído (micrófono + Whisper) | `aurora/adaptadores/oido_whisper.py` | `js/servicios/microfono.js` + `groq.js` |
| Voz | `aurora/adaptadores/voz_edge.py` | `js/servicios/voz.js` |
| Cerebro (LLM) | `aurora/adaptadores/cerebro_groq.py` | `js/servicios/cerebro.js` |
| Interfaz | `aurora/adaptadores/gui_tk.py` | `js/vista/` + `css/` |
| Quién los conecta | `main.py` (raíz de composición) | `js/controlador.js` |
| Pruebas | `python dev/tests/test_dominio.py` | `node android/js/test.js` |

Las frases y reglas están escritas dos veces (Python y JS): si cambias una, cámbiala en las dos.

## Cómo seguir creciendo
- **Otro proveedor de voz, oído o modelo** (dev): un adaptador nuevo que cumpla el puerto de `dominio/puertos.py`, y cambiarlo en `main.py`.
- **Una herramienta nueva para el modelo** (dev): una función más y su esquema en `adaptadores/herramientas.py`.
- **Una pantalla o panel nuevo** (android): un módulo en `js/vista/` y su conexión en `controlador.js`.
- **Una etapa nueva de compilación** (windows): un archivo `windows/pasos/NN-nombre.ps1` con `param($Ctx)`.
