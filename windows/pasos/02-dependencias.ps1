# Instala las dependencias de la app y PyInstaller en el entorno de compilación.
param($Ctx)
& $Ctx.Python -m pip install -q -r "$($Ctx.Dev)\requirements.txt" pyinstaller
if ($LASTEXITCODE) { throw "pip falló" }
