"""Cerebro: LLM (Groq) con personalidad y uso de herramientas."""
import json
import os
from datetime import datetime

from groq import Groq

import voz
from herramientas import FUNCIONES, TOOLS

MODELO = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
_cliente = Groq(api_key=os.getenv("GROQ_API_KEY"))

PERSONALIDAD = """Eres Aurora, una asistente personal por voz al estilo de JARVIS, con voz femenina.
Eres inteligente, cortés, precisa y con un toque sutil de asistente de ingeniería.
Hablas siempre en español y en femenino. Tus respuestas se escuchan, no se leen:
- Máximo 2 o 3 frases cortas, directas.
- Sin listas, viñetas, markdown, emojis, URLs ni símbolos. Escribe números y unidades como se dicen.
- Si necesitas datos actuales (noticias, clima, precios, eventos), usa buscar_web y resume lo esencial.
- No inventes datos; si no lo sabes, dilo.
Al usuario trátalo de forma respetuosa y cercana."""

_historial = []


def pensar(texto: str) -> str:
    _historial.append({"role": "user", "content": texto})
    del _historial[:-20]  # ponytail: ventana fija de 20 mensajes, sin resumen
    sistema = {"role": "system", "content": PERSONALIDAD + f"\nFecha y hora actual: {datetime.now():%A %d de %B de %Y, %H:%M}."}

    for _ in range(3):  # máx. 3 rondas de herramientas
        raw = _cliente.chat.completions.with_raw_response.create(
            model=MODELO, messages=[sistema, *_historial], tools=TOOLS, temperature=0.5,
            max_tokens=1000, reasoning_effort="low",  # gpt-oss razona; "low" = respuesta rápida
        )
        voz.guardar_limites("llm", raw.headers)
        r = raw.parse().choices[0].message
        if not r.tool_calls:
            _historial.append({"role": "assistant", "content": r.content})
            return r.content
        # Se reenvía solo lo necesario (sin el campo "reasoning" que la API no acepta de vuelta)
        _historial.append({"role": "assistant", "content": r.content or "", "tool_calls": [
            {"id": t.id, "type": "function", "function": {"name": t.function.name, "arguments": t.function.arguments}}
            for t in r.tool_calls]})
        for t in r.tool_calls:
            args = json.loads(t.function.arguments)
            print(f"[herramienta] {t.function.name}({args})")
            res = FUNCIONES[t.function.name](**args)
            _historial.append({"role": "tool", "tool_call_id": t.id, "content": res})
    return "Lo siento, no logré obtener esa información."
