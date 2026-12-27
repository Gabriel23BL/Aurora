# Empaqueta dev\main.py (y el paquete dev\aurora\) en Aurora\Aurora.exe, con su icono y recursos.
param($Ctx)
$dev = $Ctx.Dev
& $Ctx.Python -m PyInstaller --noconfirm --onedir --windowed --name Aurora `
    --icon "$dev\recursos\aurora.ico" --add-data "$dev\recursos\aurora.png;recursos" `
    --collect-all ddgs --collect-all docx --collect-all fpdf --paths $dev --distpath $Ctx.Aqui --workpath "$($Ctx.Build)\work" --specpath $Ctx.Build "$dev\main.py"
if ($LASTEXITCODE) { throw "PyInstaller falló" }
