"""Estado compartido que lee la interfaz: lo escriben el oído, la voz y la conversación."""


class Estado:
    def __init__(self):
        self.fase = "esperando"      # esperando | escuchando | transcribiendo | pensando | hablando
        self.nivel = 0.0             # volumen del micrófono (0..)
        self.recopilando = False     # juntando la orden hasta oír «hazlo»
        self.limites = {}            # cupo de Groq por servicio ("llm", "stt")

    def guardar_limites(self, clave, headers):
        """Guarda lo que queda de cupo en Groq (cabeceras x-ratelimit-*) para mostrarlo en la ventana."""
        self.limites[clave] = {k: headers.get(f"x-ratelimit-{k}") for k in (
            "remaining-tokens", "limit-tokens", "remaining-requests", "limit-requests")}
