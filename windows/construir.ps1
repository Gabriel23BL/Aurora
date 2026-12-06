# Reconstruye windows\Aurora\ (programa portable) a partir de ..\dev.
# Requiere Python 3.10+ instalado en ESTE equipo (el equipo destino no necesita nada).
#
# Patrón: pipeline / Builder. Este script solo orquesta: crea el contexto compartido y ejecuta, en orden de
# nombre, cada paso de pasos\NN-nombre.ps1. Para añadir una etapa (firmar, comprimir...) basta con soltar un
# archivo nuevo en pasos\ que reciba  param($Ctx).
#
# Uso:  powershell -ExecutionPolicy Bypass -File construir.ps1            # compila
#       powershell -ExecutionPolicy Bypass -File construir.ps1 -Listar    # solo muestra los pasos
param([switch]$Listar)
$ErrorActionPreference = "Stop"

$aqui = $PSScriptRoot
$ctx = @{
    Aqui  = $aqui
    Dev   = (Resolve-Path (Join-Path $aqui "..\dev")).Path   # código fuente
    Build = Join-Path $aqui ".build"                         # entorno temporal de compilación (ignorado por git)
    Salida = Join-Path $aqui "Aurora"                        # programa portable resultante
}
$ctx.Python = Join-Path $ctx.Build "Scripts\python.exe"

$pasos = Get-ChildItem (Join-Path $aqui "pasos\*.ps1") | Sort-Object Name
foreach ($paso in $pasos) {
    Write-Host "==> $($paso.BaseName)"
    if (-not $Listar) { & $paso.FullName $ctx }
}
if (-not $Listar) { Write-Host "Listo: $($ctx.Salida)\Aurora.exe" }
