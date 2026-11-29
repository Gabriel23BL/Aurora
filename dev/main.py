"""Aurora: escucha -> detecta wake word -> piensa -> habla."""
import os
import random
import re
import sys
import unicodedata
from datetime import datetime

from dotenv import load_dotenv

# El .env vive junto al programa (carpeta del .exe si está empaquetado, o de main.py en desarrollo).
BASE = os.path.dirname(sys.executable if getattr(sys, "frozen", False) else os.path.abspath(__file__))
load_dotenv(os.path.join(BASE, ".env"))  # debe ir ANTES de importar voz/cerebro (leen el entorno)

import cerebro
import gui
import voz

WAKE = os.getenv("WAKE_WORD", "aurora").lower()


def norm(s):
    """Minúsculas y sin acentos, para comparar tolerante."""
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")


CIERRES = [norm(c.strip()) for c in os.getenv("CIERRE", "hazlo,eso es todo").split(",")]
LIMPIAR = " ,.:;!?¿¡"


def quitar_cierre(texto):
    """Devuelve (texto sin la palabra de cierre, si_la_había). Sin acentos/mayúsculas para comparar."""
    n = norm(texto)  # misma longitud que texto, así los índices coinciden
    for c in CIERRES:
        i = n.find(c)
        if i >= 0:
            return (texto[:i] + texto[i + len(c):]).strip(LIMPIAR), True
    return texto.strip(LIMPIAR), False


PAUSA = 0.3  # s extra de silencio tras cerrar una frase (SILENCIO_FIN 1.6 s + esto + transcripción ≈ 2-3 s)
SI = {"si", "claro", "correcto", "exacto", "afirmativo", "dale", "adelante", "ok", "vale", "perfecto", "asi"}


def recoger(texto):
    """Acumula lo que dices hasta oír «hazlo» / «eso es todo». Si haces una pausa de ~2 s sin cerrar,
    pregunta «¿Esa es tu pregunta?»: «sí» -> responde; «no» -> pregunta qué más añadir.
    Devuelve la orden completa."""
    partes = []
    voz.estado["recopilando"] = True
    try:
        while True:
            parte, listo = quitar_cierre(texto)
            if parte:
                partes.append(parte)
            if listo:
                break
            texto = voz.escuchar(espera_max=PAUSA)
            if texto:  # sigues hablando: se suma
                print(f"Tú: {texto}")
                continue
            voz.hablar("¿Esa es tu pregunta?")
            resp = voz.escuchar(espera_max=8)
            if not resp:  # sin respuesta: se ejecuta lo dicho
                break
            print(f"Tú: {resp}")
            palabras = re.sub(r"[^\w\s]", "", norm(resp)).split()  # "no, agrega" -> ["no", "agrega"]
            if palabras[:1] and palabras[0] in SI or norm(resp).startswith("eso es"):
                break
            if palabras[:1] == ["no"]:
                texto = resp.strip(LIMPIAR)[2:].strip(LIMPIAR)  # "no, agrega el clima" -> "agrega el clima"
                if not texto:
                    voz.hablar("Cuéntame, ¿qué más le agregamos a tu pregunta?")
                    texto = voz.escuchar(espera_max=20)
                    if not texto:
                        break
                    print(f"Tú: {texto}")
            else:  # ni sí ni no: es una continuación de la pregunta
                texto = resp
    finally:
        voz.estado["recopilando"] = False
    return " ".join(partes)


def responder(orden):
    try:
        voz.estado["fase"] = "pensando"
        voz.hablar(cerebro.pensar(orden))
    except Exception as e:  # red caída, límite de API, etc.
        print(f"[error] {e}")
        voz.hablar("Tengo un problema de conexión. Inténtalo de nuevo en un momento.")


SALUDO_CLAVE = {"hola", "hey", "ey", "saludos", "buenas", "buenos", "buen", "oye"}
SALUDO_RELLENO = {"dias", "dia", "tardes", "noches", "que", "tal", "como", "estas", "todo", "va", "hoy",
                  "aurora", "amiga"}
SALUDOS = [  # {m} = "Buenos días / tardes / noches" según la hora
    "{m}. Qué gusto escucharte. ¿Qué vamos a hacer hoy?",
    "{m}. Todos mis sistemas están en línea. Cuéntame, ¿en qué te puedo ayudar?",
    "¡Hola! {m}. Estoy lista para lo que necesites. ¿Qué vamos a hacer hoy?",
    "{m}. Un placer saludarte. Cuéntame, ¿en qué te puedo ayudar hoy?",
]


def es_saludo(texto):
    """True si la frase es solo un saludo ("hola", "buenas tardes", "hola Aurora, qué tal")."""
    texto, _ = quitar_cierre(texto)
    p = set(re.sub(r"[^\w\s]", "", norm(texto)).split())
    return bool(p & SALUDO_CLAVE) and p <= SALUDO_CLAVE | SALUDO_RELLENO


def saludar():
    h = datetime.now().hour
    m = "Buenos días" if h < 12 else "Buenas tardes" if h < 19 else "Buenas noches"
    frase = random.choice(SALUDOS).format(m=m)
    cerebro.recordar("Hola", frase)  # para que el modelo sepa que ya saludó
    voz.hablar(frase)


ELOGIO_CLAVE = "excelente"
ELOGIO_RELLENO = {"muy", "aurora", "gracias", "trabajo", "respuesta", "explicacion", "bien", "hecho", "todo"}
AGRADECIMIENTO = "Muchas gracias. Si tienes alguna otra pregunta en la que te pueda ayudar, no dudes en preguntarme."


def es_elogio(texto):
    """True si la frase es solo un elogio ("excelente", "muy excelente, gracias", "excelente trabajo")."""
    texto, _ = quitar_cierre(texto)
    p = set(re.sub(r"[^\w\s]", "", norm(texto)).split())
    return ELOGIO_CLAVE in p and p <= ELOGIO_RELLENO | {ELOGIO_CLAVE}


def agradecer():
    cerebro.recordar("Excelente", AGRADECIMIENTO)
    voz.hablar(AGRADECIMIENTO)


def respuesta_rapida(texto):
    """Saludos y elogios se contestan al instante, sin pasar por el modelo. True si la frase quedó atendida."""
    if es_saludo(texto):
        saludar()
    elif es_elogio(texto):
        agradecer()
    else:
        return False
    return True


def atender(orden):
    """Saludos y elogios, al instante; cualquier otra cosa se junta hasta oír «hazlo» y se contesta."""
    if not respuesta_rapida(orden) and (orden := recoger(orden)):
        responder(orden)


def bucle():
    print(f"Aurora lista. Di '{WAKE}' para activarla.")
    while True:
        oido = voz.escuchar()
        if not oido or norm(WAKE) not in norm(oido):
            if oido:
                print(f"(oído, sin '{WAKE}'): {oido}")  # ayuda a depurar el reconocimiento
            continue
        print(f"Tú: {oido}")
        # Lo dicho antes y después del nombre ("Hola Aurora" / "Aurora, qué hora es").
        antes, despues = norm(oido).split(norm(WAKE), 1)
        orden = despues.strip(LIMPIAR)
        if not respuesta_rapida(antes + " " + despues):
            if len(orden) < 3:
                voz.hablar("Te escucho.")
                orden = voz.escuchar(espera_max=8)
                if not orden:
                    continue
                print(f"Tú: {orden}")
            atender(orden)
        # Conversación de seguimiento sin repetir el nombre, hasta 10 s de silencio.
        while (orden := voz.escuchar(espera_max=10)):
            print(f"Tú: {orden}")
            atender(orden)


if __name__ == "__main__":
    gui.lanzar(bucle)  # cerrar la ventana termina el programa
