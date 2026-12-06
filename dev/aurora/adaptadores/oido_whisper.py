"""Adaptador del puerto Oido: micrófono (sounddevice) + detector de voz + transcripción con Whisper de Groq."""
import io
import re
import unicodedata
import wave

import numpy as np
import sounddevice as sd

RATE = 16000          # Whisper trabaja a 16 kHz
SILENCIO_FIN = 1.6    # segundos de silencio que cierran una frase (súbelo si aún te corta)
MAX_SEG = 25          # tope de duración de una frase

_ALUCINACION = re.compile(r"subtitul|amara\.org|suscrib|gracias por (ver|vernos|mirar|escuchar|su atencion)"
                          r"|nos vemos en (el|la) (proximo|siguiente)|^(hasta (la )?(proxima|luego|pronto))$")


def es_alucinacion(texto):
    """Con ruido o silencio Whisper inventa frases ("Subtítulos de Amara.org", "gracias por ver…"): se descartan."""
    n = "".join(c for c in unicodedata.normalize("NFD", texto.lower()) if unicodedata.category(c) != "Mn")
    n = re.sub(r"[^\w\s.]", "", n).strip()
    if len(re.sub(r"\W", "", n)) < 2 or _ALUCINACION.search(n.replace(".", "")):
        return True
    return bool(re.search(r"\b(\w+)(\s+\1){3,}\b", n))  # la misma palabra 4+ veces: bucle típico


class OidoWhisper:
    def __init__(self, estado, cliente, dispositivo=None):
        self.estado, self._groq = estado, cliente
        self.dispositivo = dispositivo  # índice del micrófono; None = el predeterminado de Windows (la interfaz lo cambia)
        self.umbral = self._calibrar()  # al arrancar, quédate en silencio 1 segundo
        self._calibrado_con = dispositivo
        print(f"[micro] umbral de voz = {self.umbral:.4f}")

    def _calibrar(self):
        """Mide 1 s de silencio ambiente; la voz debe superarlo 4 veces (tu micro es bajito)."""
        a = sd.rec(RATE, samplerate=RATE, channels=1, dtype="float32", device=self.dispositivo)
        sd.wait()
        return max(0.004, float(np.sqrt(np.mean(a**2))) * 4)

    def escuchar(self, espera_max=None):
        """Bloquea hasta captar una frase y devuelve su texto ('' si no hubo voz)."""
        if self._calibrado_con != self.dispositivo:  # el usuario cambió de micrófono desde la interfaz
            self._calibrado_con = self.dispositivo
            self.umbral = self._calibrar()
            print(f"[micro] nuevo umbral de voz = {self.umbral:.4f}")
        actual, estado = self.dispositivo, self.estado
        estado.fase = "esperando"
        bloque = int(RATE * 0.1)  # bloques de 100 ms
        audio, silencio, hablando, esperado = [], 0.0, False, 0.0
        with sd.InputStream(samplerate=RATE, channels=1, dtype="float32", blocksize=bloque, device=actual) as mic:
            while True:
                if self.dispositivo != actual:  # cambio de micro: el bucle de la conversación vuelve a llamar
                    return ""
                datos, _ = mic.read(bloque)
                datos = datos[:, 0]
                nivel = float(np.sqrt(np.mean(datos**2)))
                estado.nivel = nivel
                fuerte = nivel > self.umbral
                if fuerte:
                    if not hablando:
                        print("[oyendo...]")
                        estado.fase = "escuchando"
                    hablando, silencio = True, 0.0
                if hablando:
                    audio.append(datos)
                    # Histéresis: para contar silencio se exige un nivel más bajo que para empezar a hablar,
                    # así las sílabas suaves o el final de las palabras no cierran la frase.
                    silencio = 0.0 if nivel > self.umbral * 0.6 else silencio + 0.1
                    if silencio >= SILENCIO_FIN or len(audio) * 0.1 >= MAX_SEG:
                        break
                else:
                    esperado += 0.1
                    if espera_max and esperado >= espera_max:
                        return ""
        estado.fase = "transcribiendo"
        audio = np.concatenate(audio)
        if len(audio) < RATE * 0.4:  # ruidos cortos (clics, golpes): ni se envían
            print("[ruido corto, ignorado]")
            return ""
        return self._transcribir(audio)

    def _transcribir(self, audio):
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1), w.setsampwidth(2), w.setframerate(RATE)
            w.writeframes((audio * 32767).astype(np.int16).tobytes())
        try:
            # Sin "prompt": con ruido Whisper lo repetía como si lo hubieras dicho tú
            raw = self._groq.audio.transcriptions.with_raw_response.create(
                file=("a.wav", buf.getvalue()), model="whisper-large-v3-turbo", language="es",
            )
            self.estado.guardar_limites("stt", raw.headers)
            texto = raw.parse().text.strip()
            if es_alucinacion(texto):
                print(f"(ruido ignorado: «{texto}»)")
                return ""
            return texto
        except Exception as e:  # límite de API o red caída: se ignora esa frase
            print(f"[stt] {e}")
            return ""
