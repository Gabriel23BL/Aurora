"""Reglas de lenguaje puras (sin I/O): normalización, palabra de cierre, palabra clave, saludos, elogios y respuestas de seguimiento."""
import random
import re
import unicodedata
from datetime import datetime

LIMPIAR = " ,.:;!?¿¡"
CIERRES = ("hazlo", "eso es todo")


def norm(s):
    """Minúsculas y sin acentos, para comparar tolerante (misma longitud que `s`: los índices coinciden)."""
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")


def palabras(s):
    return re.sub(r"[^\w\s]", "", norm(s)).split()


def quitar_cierre(texto, cierres=CIERRES):
    """Devuelve (texto sin la palabra de cierre, si_la_había)."""
    n = norm(texto)
    for c in map(norm, cierres):
        i = n.find(c)
        if i >= 0:
            return (texto[:i] + texto[i + len(c):]).strip(LIMPIAR), True
    return texto.strip(LIMPIAR), False


# ---- Palabra clave ----
def _a_una_letra(a, b):
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    x, y = a[i:], b[i:]
    return x[1:] == y[1:] or x == y[1:] or x[1:] == y  # sustitución, inserción o borrado


def buscar_wake(texto, wake):
    """(inicio, fin) de la palabra clave en el texto, o None. Tolera una letra de error ("Aurola", "Arora"),
    porque Whisper no siempre acierta el nombre."""
    w = norm(wake)
    for m in re.finditer(r"[^\W\d_]+", norm(texto)):
        p = m.group()
        if len(p) >= 5 and abs(len(p) - len(w)) <= 1 and _a_una_letra(p, w):
            return m.start(), m.end()
    return None


def quitar_wake(texto, wake):
    """Quita el nombre si abre la frase ("Aurora, y el clima" -> "y el clima")."""
    w = buscar_wake(texto, wake)
    return texto[w[1]:].strip(LIMPIAR) if w and w[0] < 3 else texto


# ---- Confirmación ("¿Esa es tu pregunta?") ----
SI = {"si", "claro", "correcto", "exacto", "afirmativo", "dale", "adelante", "ok", "vale", "perfecto", "asi"}


def clasificar(resp):
    """('si', '') | ('no', resto) | ('otro', ''). Con «no, agrega el clima» el resto es «agrega el clima»."""
    p = palabras(resp)
    if (p and p[0] in SI) or norm(resp).startswith("eso es"):
        return "si", ""
    if p[:1] == ["no"]:
        return "no", resp.strip(LIMPIAR)[2:].strip(LIMPIAR)
    return "otro", ""


# ---- Saludos y elogios ----
SALUDO_CLAVE = {"hola", "hey", "ey", "saludos", "buenas", "buenos", "buen", "oye"}
SALUDO_RELLENO = {"dias", "dia", "tardes", "noches", "que", "tal", "como", "estas", "todo", "va", "hoy", "aurora", "amiga"}
SALUDOS = [  # {m} = "Buenos días / tardes / noches" según la hora
    "{m}. Qué gusto escucharte. ¿Qué vamos a hacer hoy?",
    "{m}. Todos mis sistemas están en línea. Cuéntame, ¿en qué te puedo ayudar?",
    "¡Hola! {m}. Estoy lista para lo que necesites. ¿Qué vamos a hacer hoy?",
    "{m}. Un placer saludarte. Cuéntame, ¿en qué te puedo ayudar hoy?",
]
ELOGIO_CLAVE = "excelente"
ELOGIO_RELLENO = {"muy", "aurora", "gracias", "trabajo", "respuesta", "explicacion", "bien", "hecho", "todo"}
AGRADECIMIENTO = "Muchas gracias. Si tienes alguna otra pregunta en la que te pueda ayudar, no dudes en preguntarme."


def es_saludo(texto, cierres=CIERRES):
    """True si la frase es solo un saludo ("hola", "buenas tardes", "hola Aurora, qué tal")."""
    p = set(palabras(quitar_cierre(texto, cierres)[0]))
    return bool(p & SALUDO_CLAVE) and p <= SALUDO_CLAVE | SALUDO_RELLENO


def saludo(hora=None):
    h = datetime.now().hour if hora is None else hora
    m = "Buenos días" if h < 12 else "Buenas tardes" if h < 19 else "Buenas noches"
    return random.choice(SALUDOS).format(m=m)


def es_elogio(texto, cierres=CIERRES):
    """True si la frase es solo un elogio ("excelente", "muy excelente, gracias")."""
    p = set(palabras(quitar_cierre(texto, cierres)[0]))
    return ELOGIO_CLAVE in p and p <= ELOGIO_RELLENO | {ELOGIO_CLAVE}


# ---- Gracias y acuses ("gracias, Aurora", "ok", "perfecto"): se contestan con cortesía, no como una pregunta nueva ----
ACUSE_INI = set("gracias muchas muchisimas mil ok vale perfecto genial entendido listo fantastico".split())
ACUSE_REL = set("aurora te lo agradezco por tu ayuda todo de verdad muy bien gracias muchas mil".split())
DE_NADA = [
    "De nada. Aquí estaré para lo que necesites.",
    "Con mucho gusto. Si quieres seguir conversando, dime.",
    "Un placer ayudarte. Cuando quieras, aquí estoy.",
    "Para eso estoy. Si se te ocurre algo más, cuéntame.",
]


def es_acuse(texto, cierres=CIERRES):
    p = palabras(quitar_cierre(texto, cierres)[0])
    return bool(p) and p[0] in ACUSE_INI and all(w in ACUSE_INI or w in ACUSE_REL for w in p)


# ---- Respuesta a una pregunta de seguimiento ("¿Tienes alguna duda?" -> "No, Aurora" / "Sí, tengo una") ----
NO_INI = set("no nada ninguna ninguno entendido entendi listo ya ok vale".split())
NO_REL = set("duda dudas tengo aurora por ahora de momento mas eso es todo quedo clara bien muy perfecto excelente esta y que se la lo "
             "tampoco hay pregunta preguntas el mucho muchas gracias".split())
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


def respuesta_pendiente(texto, cierres=CIERRES):
    """Si Aurora acababa de preguntar algo, clasifica la respuesta corta: 'no' (nada más), 'si' (quiere seguir) o None."""
    t, cierre = quitar_cierre(texto, cierres)
    p = palabras(t)
    if not p:
        return "no" if cierre and "eso es todo" in norm(texto) else None
    if p[0] in NO_INI and all(w in NO_INI or w in NO_REL for w in p):
        return "no"
    if p[0] in SI_INI and all(w in SI_INI or w in SI_REL for w in p):
        return "si"
    return None
