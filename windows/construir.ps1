# Reconstruye windows\Aurora\ (programa portable) a partir de ..\dev.
# Requiere Python 3.10+ instalado en ESTE equipo (el equipo destino no necesita nada).
# Uso:  powershell -ExecutionPolicy Bypass -File construir.ps1
$ErrorActionPreference = "Stop"
$aqui = $PSScriptRoot
$dev = (Resolve-Path (Join-Path $aqui "..\dev")).Path
$build = Join-Path $aqui ".build"   # entorno temporal de compilación (ignorado por git)

if (-not (Test-Path "$build\Scripts\python.exe")) { python -m venv $build }
& "$build\Scripts\python.exe" -m pip install -q -r "$dev\requirements.txt" pyinstaller
& "$build\Scripts\python.exe" -m PyInstaller --noconfirm --onedir --windowed --name Aurora --icon "$devurora.ico" --add-data "$devurora.png;." `
    --collect-all ddgs --paths $dev --distpath $aqui --workpath "$build\work" --specpath $build "$dev\main.py"
if ($LASTEXITCODE) { throw "PyInstaller falló" }

# La clave de Groq (.env) va junto al .exe; solo se copia si aún no existe
if (-not (Test-Path "$aqui\Aurora\.env")) { Copy-Item "$dev\.env" "$aqui\Aurora\.env" }
Write-Host "Listo: $aqui\Aurora\Aurora.exe"
