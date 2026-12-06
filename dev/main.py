"""Aurora (escritorio): raíz de composición. Aquí, y solo aquí, se eligen los adaptadores y se conectan al dominio."""
import os
import sys

from dotenv import load_dotenv
from groq import Groq

# El .env vive junto al programa (carpeta del .exe si está empaquetado, o de main.py en desarrollo).
BASE = os.path.dirname(sys.executable if getattr(sys, "frozen", False) else os.path.abspath(__file__))
load_dotenv(os.path.join(BASE, ".env"))

from aurora.adaptadores import gui_tk  # noqa: E402
from aurora.adaptadores.cerebro_groq import CerebroGroq  # noqa: E402
from aurora.adaptadores.oido_whisper import OidoWhisper  # noqa: E402
from aurora.adaptadores.voz_edge import VozEdge  # noqa: E402
from aurora.dominio.conversacion import Conversacion  # noqa: E402
from aurora.dominio.estado import Estado  # noqa: E402
from aurora.dominio.reglas import norm  # noqa: E402


def main():
    estado = Estado()
    groq = Groq(api_key=os.getenv("GROQ_API_KEY"))
    oido = OidoWhisper(estado, groq)  # calibra el micrófono: quédate en silencio 1 segundo
    conversacion = Conversacion(
        oido=oido,
        voz=VozEdge(estado, os.getenv("VOZ_TTS", "es-MX-DaliaNeural")),
        cerebro=CerebroGroq(estado, groq, os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")),
        estado=estado,
        wake=os.getenv("WAKE_WORD", "aurora").lower(),
        cierres=tuple(norm(c.strip()) for c in os.getenv("CIERRE", "hazlo,eso es todo").split(",")),
    )
    gui_tk.lanzar(conversacion.bucle, estado, oido)  # cerrar la ventana termina el programa


if __name__ == "__main__":
    main()
