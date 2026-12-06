"""Aurora: escucha -> detecta wake word -> piensa -> habla."""
import os
import random
import re
import sys
import time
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


def buscar_wake(texto):
    """(inicio, fin) de la palabra clave en el texto, o None. Tolera una letra de error ("Aurola", "Arora"),
    porque Whisper no siempre acierta el nombre."""
    w = norm(WAKE)
    for m in re.finditer(r"[^\W\d_]+", norm(texto)):
        p = m.group()
        if len(p) >= 5 and abs(len(p) - len(w)) <= 1 and _a_una_letra(p, w):
            return m.start(), m.end()
    return None


def _a_una_letra(a, b):
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    x, y = a[i:], b[i:]
    return x[1:] == y[1:] or x == y[1:] or x[1:] == y  # sustitución, inserción o borrado


def quitar_wake(texto):
    """Quita el nombre si abre la frase ("Aurora, y el clima" -> "y el clima")."""
    w = buscar_wake(texto)
    return texto[w[1]:].strip(LIMPIAR) if w and w[0] < 3 else texto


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


pendiente = False  # Aurora acaba de hacer una pregunta ("¿Tienes alguna duda?") y espera un sí o un no
NO_INI = set("no nada ninguna ninguno entendido entendi listo ya gracias ok vale".split())
NO_REL = set("duda dudas tengo aurora por ahora de momento mas eso es todo quedo clara bien muy perfecto excelente esta y que se la lo "
             "tampoco hay pregunta preguntas el mucho muchas".split())
SI_INI = set("si sii claro tengo quiero quisiera una otra espera oye".split())
SI_REL = set("duda dudas pregunta preguntar quiero quisiera algo mas tambien aurora por favor pues dale que hay espera un momento oye "
             "tu me podrias ayudar con cosa y".split())
DESPEDIDAS = [
    "Excelente. Si tienes otra duda o quieres que te ayude con algo más, estoy atenta.",
    "Perfecto, me alegra haberte ayudado. Cuando quieras seguir conversando, aquí estoy.",
    "Muy bien. Si se te ocurre otra cosa o quieres profundizar en algo, dime, estoy atenta.",
    "Genial. Cuando necesites algo más, solo llámame, aquí estaré.",
]
CONTINUAR = ["Claro, dime. Te escucho.", "Por supuesto, cuéntame cuál es tu duda.", "Adelante, te escucho con atención."]


def respuesta_pendiente(texto):
    """Si Aurora acababa de preguntar algo, clasifica la respuesta corta: 'no' (nada más), 'si' (quiere seguir) o None."""
    t, cierre = quitar_cierre(texto)
    p = re.sub(r"[^\w\s]", "", norm(t)).split()
    if not p:
        return "no" if cierre and "eso es todo" in norm(texto) else None
    if p[0] in NO_INI and all(w in NO_INI or w in NO_REL for w in p):
        return "no"
    if p[0] in SI_INI and all(w in SI_INI or w in SI_REL for w in p):
        return "si"
    return None


def responder(orden):
    global pendiente
    pendiente = False
    voz.estado["fase"] = "pensando"
    for intento in (1, 2):  # un fallo de red o del servidor se reintenta una vez; un 429 o error 4xx, no
        try:
            texto = cerebro.pensar(orden)
            voz.hablar(texto)
            pendiente = texto.strip().endswith("?")
            return
        except Exception as e:
            print(f"[error] {e}")
            estado = getattr(e, "status_code", None)
            if intento == 1 and (estado is None or estado >= 500):
                time.sleep(0.8)
                continue
            voz.hablar("He alcanzado el límite de uso. Espera un momento e inténtalo de nuevo." if estado == 429
                       else "Tengo un problema de conexión. Inténtalo de nuevo en un momento.")
            return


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
    global pendiente
    r = respuesta_pendiente(texto) if pendiente else None
    pendiente = False
    if r:
        frase = random.choice(DESPEDIDAS if r == "no" else CONTINUAR)
        cerebro.recordar(texto, frase)
        voz.hablar(frase)
    elif es_saludo(texto):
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
        w = oido and buscar_wake(oido)
        if not w:
            if oido:
                print(f"(oído, sin '{WAKE}'): {oido}")  # ayuda a depurar el reconocimiento
            continue
        print(f"Tú: {oido}")
        # Lo dicho antes y después del nombre ("Hola Aurora" / "Aurora, qué hora es").
        antes, despues = norm(oido)[:w[0]], norm(oido)[w[1]:]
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
            if orden := quitar_wake(orden):  # "Aurora, y el clima" también vale en la conversación
                atender(orden)
        pendiente = False  # sin respuesta a la última pregunta: ya no espera un sí o un no


if __name__ == "__main__":
    gui.lanzar(bucle)  # cerrar la ventana termina el programa
