"""Aurora: escucha -> detecta wake word -> piensa -> habla."""
import os
import unicodedata

from dotenv import load_dotenv

load_dotenv()  # debe ir ANTES de importar voz/cerebro (leen el entorno)

import cerebro
import gui
import voz

WAKE = os.getenv("WAKE_WORD", "aurora").lower()


def norm(s):
    """Minúsculas y sin acentos, para comparar tolerante."""
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")


def responder(orden):
    try:
        voz.estado["fase"] = "pensando"
        voz.hablar(cerebro.pensar(orden))
    except Exception as e:  # red caída, límite de API, etc.
        print(f"[error] {e}")
        voz.hablar("Tengo un problema de conexión. Inténtalo de nuevo en un momento.")


def bucle():
    print(f"Aurora lista. Di '{WAKE}' para activarla.")
    while True:
        oido = voz.escuchar()
        if not oido or norm(WAKE) not in norm(oido):
            if oido:
                print(f"(oído, sin '{WAKE}'): {oido}")  # ayuda a depurar el reconocimiento
            continue
        print(f"Tú: {oido}")
        # Si dijiste la orden junto al nombre ("Aurora, qué hora es"), úsala; si no, pregunta.
        orden = norm(oido).split(norm(WAKE), 1)[1].strip(" ,.:;!?¿¡")
        if len(orden) < 3:
            voz.hablar("Dime.")
            orden = voz.escuchar(espera_max=6)
            if not orden:
                continue
            print(f"Tú: {orden}")
        responder(orden)
        # Conversación de seguimiento sin repetir el nombre, hasta 6 s de silencio.
        while (orden := voz.escuchar(espera_max=6)):
            print(f"Tú: {orden}")
            responder(orden)


if __name__ == "__main__":
    gui.lanzar(bucle)  # cerrar la ventana termina el programa
