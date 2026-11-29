"""Voz: oído (STT con Whisper de Groq) y habla (TTS con edge-tts)."""
import asyncio
import io
import os
import re
import tempfile
import wave

import edge_tts
import numpy as np
import sounddevice as sd
from groq import Groq

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import pygame

VOZ = os.getenv("VOZ_TTS", "es-MX-DaliaNeural")
RATE = 16000          # Whisper trabaja a 16 kHz
SILENCIO_FIN = 1.6    # segundos de silencio que cierran una frase (súbelo si aún te corta)
MAX_SEG = 25          # tope de duración de una frase

# Estado compartido que lee la interfaz (gui.py)
estado = {"fase": "esperando", "nivel": 0.0, "limites": {}}


def guardar_limites(clave, headers):
    """Guarda lo que queda de cupo en Groq (cabeceras x-ratelimit-*) para mostrarlo en la ventana."""
    estado["limites"][clave] = {k: headers.get(f"x-ratelimit-{k}") for k in (
        "remaining-tokens", "limit-tokens", "remaining-requests", "limit-requests")}
DISPOSITIVO = None    # índice del micrófono; None = el predeterminado de Windows


def _calibrar():
    """Mide 1 s de silencio ambiente; la voz debe superarlo 4 veces (tu micro es bajito)."""
    a = sd.rec(RATE, samplerate=RATE, channels=1, dtype="float32", device=DISPOSITIVO)
    sd.wait()
    return max(0.004, float(np.sqrt(np.mean(a**2))) * 4)


UMBRAL = _calibrar()  # al arrancar, quédate en silencio 1 segundo
_calibrado_con = DISPOSITIVO
print(f"[micro] umbral de voz = {UMBRAL:.4f}")

# ponytail: STT por API de Groq (sin descargar modelos). Plan gratis ~20 peticiones/min;
# si molesta, volver a faster-whisper local.
_groq = Groq(api_key=os.getenv("GROQ_API_KEY"))
pygame.mixer.init()


def escuchar(espera_max=None):
    """Bloquea hasta captar una frase y devuelve su texto ('' si no hubo voz)."""
    global UMBRAL, _calibrado_con
    if _calibrado_con != DISPOSITIVO:  # el usuario cambió de micrófono desde la interfaz
        _calibrado_con = DISPOSITIVO
        UMBRAL = _calibrar()
        print(f"[micro] nuevo umbral de voz = {UMBRAL:.4f}")
    actual = DISPOSITIVO
    estado["fase"] = "esperando"
    bloque = int(RATE * 0.1)  # bloques de 100 ms
    audio, silencio, hablando, esperado = [], 0.0, False, 0.0
    with sd.InputStream(samplerate=RATE, channels=1, dtype="float32", blocksize=bloque, device=actual) as mic:
        while True:
            if DISPOSITIVO != actual:  # cambio de micro: el bucle de main vuelve a llamar
                return ""
            datos, _ = mic.read(bloque)
            datos = datos[:, 0]
            nivel = float(np.sqrt(np.mean(datos**2)))
            estado["nivel"] = nivel
            fuerte = nivel > UMBRAL
            if fuerte:
                if not hablando:
                    print("[oyendo...]")
                    estado["fase"] = "escuchando"
                hablando, silencio = True, 0.0
            if hablando:
                audio.append(datos)
                # Histéresis: para contar silencio se exige un nivel más bajo que para empezar a hablar,
                # así las sílabas suaves o el final de las palabras no cierran la frase.
                silencio = 0.0 if nivel > UMBRAL * 0.6 else silencio + 0.1
                if silencio >= SILENCIO_FIN or len(audio) * 0.1 >= MAX_SEG:
                    break
            else:
                esperado += 0.1
                if espera_max and esperado >= espera_max:
                    return ""
    estado["fase"] = "transcribiendo"
    audio = np.concatenate(audio)
    if len(audio) < RATE * 0.4:  # ruidos cortos (clics, golpes): ni se envían
        print("[ruido corto, ignorado]")
        return ""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(RATE)
        w.writeframes((audio * 32767).astype(np.int16).tobytes())
    try:
        # Sin "prompt": con ruido Whisper lo repetía como si lo hubieras dicho tú
        raw = _groq.audio.transcriptions.with_raw_response.create(
            file=("a.wav", buf.getvalue()), model="whisper-large-v3-turbo", language="es",
        )
        guardar_limites("stt", raw.headers)
        return raw.parse().text.strip()
    except Exception as e:  # límite de API o red caída: se ignora esa frase
        print(f"[stt] {e}")
        return ""


def _limpiar(texto):
    """Quita símbolos de markdown/URLs que sonarían raro al leerlos."""
    texto = re.sub(r"https?://\S+", "", texto)
    return re.sub(r"[*_#`>|~\[\]]", "", texto)


def hablar(texto):
    """Sintetiza y reproduce. Bloquea hasta terminar (así no se escucha a sí misma)."""
    texto = _limpiar(texto).strip()
    if not texto:
        return
    print(f"Aurora: {texto}")
    estado["fase"], estado["nivel"] = "hablando", 0.0
    with tempfile.TemporaryDirectory() as d:
        ruta = os.path.join(d, "t.mp3")
        asyncio.run(edge_tts.Communicate(texto, VOZ).save(ruta))
        pygame.mixer.music.load(ruta)
        pygame.mixer.music.play()
        while pygame.mixer.music.get_busy():
            pygame.time.wait(50)
        pygame.mixer.music.unload()
