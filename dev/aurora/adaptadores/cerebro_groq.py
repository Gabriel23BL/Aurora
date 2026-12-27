"""Adaptador del puerto Cerebro: LLM de Groq con historial y uso de herramientas (ver herramientas.py)."""
import json
from datetime import datetime

from ..dominio import personalidad
from . import herramientas


class CerebroGroq:
    def __init__(self, estado, cliente, modelo="openai/gpt-oss-120b"):
        self.estado, self._groq, self.modelo = estado, cliente, modelo
        self._historial = []

    def recordar(self, usuario, asistente):
        """Añade al historial un intercambio que no pasó por el modelo (p. ej. un saludo)."""
        self._historial.extend([{"role": "user", "content": usuario}, {"role": "assistant", "content": asistente}])

    def pensar(self, texto: str) -> str:
        h = self._historial
        h.append({"role": "user", "content": texto})
        del h[:-20]  # ponytail: ventana fija de 20 mensajes, sin resumen
        # Se miran los últimos turnos: el tema o el formato pueden llegar después del pedido
        recientes = [m["content"] for m in h if m["role"] == "user"][-3:]
        documento = any(personalidad.pide_documento(t) for t in recientes)
        tutor = not documento and personalidad.es_tutor(texto)
        if tutor:
            print("[modo tutor]")
        sistema = {"role": "system", "content": personalidad.PERSONALIDAD + (personalidad.MODO_TUTOR if tutor else "")
                   + (personalidad.MODO_DOCUMENTO if documento else "")
                   + f"\nFecha y hora actual: {datetime.now():%A %d de %B de %Y, %H:%M}."}

        for _ in range(3):  # máx. 3 rondas de herramientas
            raw = self._groq.chat.completions.with_raw_response.create(
                model=self.modelo, messages=[sistema, *h], tools=herramientas.TOOLS, temperature=0.5,
                # un documento viaja entero en la llamada a la herramienta: necesita más margen
                max_tokens=4000 if documento else 2500 if tutor else 1000, reasoning_effort="low",  # gpt-oss razona; "low" = respuesta rápida
            )
            self.estado.guardar_limites("llm", raw.headers)
            r = raw.parse().choices[0].message
            if not r.tool_calls:
                h.append({"role": "assistant", "content": r.content})
                return r.content
            # Se reenvía solo lo necesario (sin el campo "reasoning" que la API no acepta de vuelta)
            h.append({"role": "assistant", "content": r.content or "", "tool_calls": [
                {"id": t.id, "type": "function", "function": {"name": t.function.name, "arguments": t.function.arguments}}
                for t in r.tool_calls]})
            for t in r.tool_calls:
                args = json.loads(t.function.arguments)
                print(f"[herramienta] {t.function.name}({args})")
                resultado = herramientas.FUNCIONES[t.function.name](**args)
                h.append({"role": "tool", "tool_call_id": t.id, "content": resultado})
                if t.function.name == "crear_documento":  # no arrastrar el texto entero en cada petición siguiente
                    for llamada in h[-len(r.tool_calls) - 1:][0].get("tool_calls", []):
                        if llamada["id"] == t.id:
                            llamada["function"]["arguments"] = json.dumps(
                                {**args, "contenido": args["contenido"][:200] + "…"}, ensure_ascii=False)
        return "Lo siento, no logré obtener esa información."
