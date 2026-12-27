"""Herramientas que el LLM puede invocar. Para añadir una: función + entrada en TOOLS + entrada en FUNCIONES."""
from ddgs import DDGS

from .documentos import crear_documento


def buscar_web(consulta: str) -> str:
    try:
        r = DDGS().text(consulta, region="es-es", max_results=5)
        return "\n".join(f"{x['title']}: {x['body']}" for x in r) or "Sin resultados."
    except Exception as e:
        return f"Error de búsqueda: {e}"


# Esquema que ve el modelo
TOOLS = [{
    "type": "function",
    "function": {
        "name": "buscar_web",
        "description": "Busca en internet información actual: noticias, clima, precios, datos recientes.",
        "parameters": {
            "type": "object",
            "properties": {"consulta": {"type": "string", "description": "Texto de búsqueda"}},
            "required": ["consulta"],
        },
    },
}, {
    "type": "function",
    "function": {
        "name": "crear_documento",
        "description": "Guarda un informe o trabajo como archivo Word o PDF en la carpeta Documentos/Aurora.",
        "parameters": {
            "type": "object",
            "properties": {
                "titulo": {"type": "string", "description": "Título del documento (también nombra el archivo)"},
                "contenido": {"type": "string", "description": "Texto completo y desarrollado. Usa '## ' para "
                              "secciones, '- ' para viñetas y líneas en blanco entre párrafos. Sin tablas."},
                "formato": {"type": "string", "enum": ["word", "pdf", "ambos"]},
            },
            "required": ["titulo", "contenido", "formato"],
        },
    },
}]

FUNCIONES = {"buscar_web": buscar_web, "crear_documento": crear_documento}
