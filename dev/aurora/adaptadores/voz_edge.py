"""Adaptador del puerto Voz: síntesis con edge-tts (voz neuronal de Microsoft) y reproducción con pygame."""
import asyncio
import os
import re
import tempfile

import edge_tts

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import pygame  # noqa: E402


def limpiar(texto):
    """Quita markdown, URLs, emojis y símbolos que sonarían raro al leerlos; unidades como se dicen."""
    texto = re.sub(r"https?://\S+", "", texto)
    texto = re.sub("[\U0001F000-\U0001FAFF☀-➿️]", "", texto)  # emojis
    texto = re.sub(r"^\s*[-•]\s+", "", texto, flags=re.M)
    texto = re.sub(r"°\s?C\b", " grados centígrados", texto).replace("%", " por ciento")
    texto = re.sub(r"[*_#`>|~\[\]]", "", texto)
    return re.sub(r" {2,}", " ", re.sub(r"\s*\n+\s*", ". ", texto))


class VozEdge:
    def __init__(self, estado, voz="es-MX-DaliaNeural"):
        self.estado, self.voz = estado, voz
        pygame.mixer.init()

    def hablar(self, texto):
        """Sintetiza y reproduce. Bloquea hasta terminar (así no se escucha a sí misma)."""
        texto = limpiar(texto).strip()
        if not texto:
            return
        print(f"Aurora: {texto}")
        self.estado.fase, self.estado.nivel = "hablando", 0.0
        with tempfile.TemporaryDirectory() as d:
            ruta = os.path.join(d, "t.mp3")
            asyncio.run(edge_tts.Communicate(texto, self.voz).save(ruta))
            pygame.mixer.music.load(ruta)
            pygame.mixer.music.play()
            while pygame.mixer.music.get_busy():
                pygame.time.wait(50)
            pygame.mixer.music.unload()
