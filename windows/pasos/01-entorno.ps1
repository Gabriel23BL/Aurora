# Crea el entorno virtual de compilación si aún no existe.
param($Ctx)
if (-not (Test-Path $Ctx.Python)) { python -m venv $Ctx.Build }
