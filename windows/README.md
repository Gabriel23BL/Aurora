# Aurora para Windows (portable)

Programa listo para llevar en un USB o disco externo y usar en cualquier PC con Windows 10/11.
No necesita instalar Python ni nada: todo va dentro de `Aurora\`.

## Usarla
1. Copia la carpeta `Aurora\` completa al USB (unos 105 MB).
2. En el PC donde la uses: haz doble clic en `Aurora\Aurora.exe`.
3. Hace falta micrófono, altavoces e internet.

Windows no permite ejecución automática desde USB: siempre se inicia con doble clic.

## Clave de Groq
`Aurora\.env` guarda tu `GROQ_API_KEY`. Si pierdes el USB, quien lo encuentre podría usarla:
cifra el USB con BitLocker To Go o revoca la clave en console.groq.com.

## Actualizar desde `../dev`
Tras cambiar el código en `dev`, ejecuta (necesita Python instalado en este equipo):

    powershell -ExecutionPolicy Bypass -File construir.ps1

Regenera `Aurora\` y conserva el `.env` que ya tenga.

Si el antivirus avisa del `.exe`, es un falso positivo habitual de programas empaquetados con PyInstaller.

## Cómo está organizado el compilador
`construir.ps1` solo orquesta: ejecuta en orden de nombre cada archivo de `pasos\` (entorno, dependencias, empaquetado,
configuración). `construir.ps1 -Listar` muestra los pasos sin compilar. Para añadir una etapa (firmar, comprimir…) suelta
un `pasos\NN-nombre.ps1` que empiece con `param($Ctx)`.
