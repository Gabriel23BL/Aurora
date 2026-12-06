"""Cerebro: LLM (Groq) con personalidad y uso de herramientas."""
import json
import os
import re
import unicodedata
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
Al usuario trátalo de forma respetuosa y cercana.
Conversa como una persona real: cálida, natural y atenta, con expresiones cotidianas ("claro", "mira", "qué bueno"), sin sonar a robot ni a manual.
Reacciona a lo que dice el usuario antes de responder. De vez en cuando, cuando encaje, termina con una invitación breve y distinta cada vez
para seguir conversando (por ejemplo, ofrecer profundizar en algo relacionado), sin repetir siempre la misma frase."""

MODO_TUTOR = """
MODO TUTOR (activo en esta respuesta): el usuario quiere aprender o entender algo, así que ignora el límite de brevedad.
- Sé paciente y explica paso por paso, anunciando cada paso en voz alta: "Primero...", "Segundo...", "Por último...".
- Añade un ejemplo sencillo contado con palabras. Si hay código, descríbelo hablando, sin leer símbolos ni llaves.
- Usa un máximo de 10 frases, claras y sin relleno.
- Termina SIEMPRE preguntando: "¿Tienes alguna duda al respecto?"."""

# Palabras que activan el modo tutor (se comparan sin acentos; "ensen" cubre enseñar/enséñame/enseñanza)
_TUTOR = re.compile(r"necesit|explic|ensen|aprend|tutorial|guiame|paso a paso|ayudame a entender"
                    r"|como (se |puedo |hago |funciona)")

_historial = []


def recordar(usuario, asistente):
    """Añade al historial un intercambio que no pasó por el modelo (p. ej. un saludo)."""
    _historial.extend([{"role": "user", "content": usuario}, {"role": "assistant", "content": asistente}])


def _normalizar(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")


def pensar(texto: str) -> str:
    _historial.append({"role": "user", "content": texto})
    del _historial[:-20]  # ponytail: ventana fija de 20 mensajes, sin resumen
    tutor = bool(_TUTOR.search(_normalizar(texto)))
    if tutor:
        print("[modo tutor]")
    sistema = {"role": "system", "content": PERSONALIDAD + (MODO_TUTOR if tutor else "")
               + f"\nFecha y hora actual: {datetime.now():%A %d de %B de %Y, %H:%M}."}

    for _ in range(3):  # máx. 3 rondas de herramientas
        raw = _cliente.chat.completions.with_raw_response.create(
            model=MODELO, messages=[sistema, *_historial], tools=TOOLS, temperature=0.5,
            max_tokens=2500 if tutor else 1000, reasoning_effort="low",  # gpt-oss razona; "low" = respuesta rápida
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
