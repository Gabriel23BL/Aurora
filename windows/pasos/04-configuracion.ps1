# La clave de Groq (.env) va junto al .exe; solo se copia si aún no existe (así no se pisa la del USB).
param($Ctx)
if (-not (Test-Path "$($Ctx.Salida)\.env")) { Copy-Item "$($Ctx.Dev)\.env" "$($Ctx.Salida)\.env" }
