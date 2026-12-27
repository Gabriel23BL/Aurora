"""Crea informes y trabajos en Word (.docx) y PDF a partir de texto con marcas sencillas:
«# Título», «## Subtítulo», «- viñeta» y párrafos normales."""
import os
import re
from pathlib import Path

from docx import Document
from fpdf import FPDF

FUENTES = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"


def carpeta_por_defecto() -> Path:
    """Documentos\\Aurora del usuario (Documentos puede estar redirigida a OneDrive)."""
    base = Path.home() / "Documents"
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as k:
            base = Path(os.path.expandvars(winreg.QueryValueEx(k, "Personal")[0]))
    except (ImportError, OSError):
        pass
    return base / "Aurora"


def _bloques(contenido):
    """[(nivel, texto)]: nivel 1-3 = encabezado, 'lista' = viñeta, 0 = párrafo."""
    for linea in contenido.splitlines():
        linea = linea.replace("**", "").replace("`", "").strip()
        if not linea:
            continue
        if m := re.match(r"(#{1,6})\s+(.*)", linea):
            yield min(len(m[1]), 3), m[2]
        elif m := re.match(r"[-*•]\s+(.*)", linea):
            yield "lista", m[1]
        else:
            yield 0, linea


def _libre(carpeta, nombre, extensiones):
    """Ruta sin extensión que no pise ningún archivo existente."""
    ruta, n = carpeta / nombre, 2
    while any(Path(f"{ruta}{e}").exists() for e in extensiones):
        ruta, n = carpeta / f"{nombre} ({n})", n + 1
    return ruta


def _word(ruta, titulo, bloques):
    doc = Document()
    doc.add_heading(titulo, level=0)
    for nivel, texto in bloques:
        if nivel == "lista":
            doc.add_paragraph(texto, style="List Bullet")
        elif nivel:
            doc.add_heading(texto, level=nivel)
        else:
            doc.add_paragraph(texto)
    doc.save(ruta)


def _pdf(ruta, titulo, bloques):
    pdf = FPDF(format="A4")
    pdf.set_margins(20, 20)
    normal, negrita = FUENTES / "arial.ttf", FUENTES / "arialbd.ttf"
    if normal.exists() and negrita.exists():  # fuente Unicode de Windows
        pdf.add_font("doc", "", str(normal))
        pdf.add_font("doc", "B", str(negrita))
        fuente, limpiar = "doc", str
    else:  # la fuente integrada solo admite latin-1
        fuente, limpiar = "Helvetica", lambda s: s.encode("latin-1", "replace").decode("latin-1")
    pdf.add_page()

    def escribir(texto, tamano, estilo="", antes=0, sangria=0):
        pdf.ln(antes)
        pdf.set_font(fuente, estilo, tamano)
        pdf.set_x(pdf.l_margin + sangria)
        pdf.multi_cell(0, tamano * 0.5, limpiar(texto), new_x="LMARGIN", new_y="NEXT")

    escribir(titulo, 18, "B")
    for nivel, texto in bloques:
        if nivel == "lista":
            escribir("- " + texto, 11, antes=1, sangria=5)
        elif nivel:
            escribir(texto, {1: 15, 2: 13, 3: 12}[nivel], "B", antes=4)
        else:
            escribir(texto, 11, antes=3)
    pdf.output(str(ruta))


def crear_documento(titulo: str, contenido: str, formato: str = "word", carpeta=None) -> str:
    """Guarda el documento y devuelve las rutas creadas (o el error, para que el modelo lo cuente)."""
    extensiones = {"word": [".docx"], "pdf": [".pdf"], "ambos": [".docx", ".pdf"]}.get(formato)
    if not extensiones:
        return f"Error: formato desconocido '{formato}'. Usa word, pdf o ambos."
    bloques = list(_bloques(contenido))
    if bloques and bloques[0][0] == 1 and bloques[0][1].casefold() == titulo.strip().casefold():
        del bloques[0]  # el modelo repitió el título dentro del contenido
    # Solo un nombre de archivo: sin rutas ni caracteres prohibidos en Windows
    nombre = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", titulo)
    nombre = re.sub(r"\s+", " ", nombre).strip(" .")[:80] or "documento"
    try:
        carpeta = Path(carpeta) if carpeta else carpeta_por_defecto()
        carpeta.mkdir(parents=True, exist_ok=True)
        base = _libre(carpeta, nombre, extensiones)
        rutas = []
        for e in extensiones:
            ruta = Path(f"{base}{e}")
            (_word if e == ".docx" else _pdf)(ruta, titulo, bloques)
            rutas.append(str(ruta))
    except Exception as err:
        return f"Error al crear el documento: {err}"
    return "Documento creado: " + " y ".join(rutas)
