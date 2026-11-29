"""Herramientas que el LLM puede invocar. Para añadir una: función + entrada en TOOLS + entrada en FUNCIONES."""
from ddgs import DDGS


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
}]

FUNCIONES = {"buscar_web": buscar_web}
