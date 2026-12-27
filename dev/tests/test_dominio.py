"""Pruebas del dominio con dobles de los puertos (sin micrófono, sin red):  python tests/test_dominio.py"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

from aurora.dominio import reglas as r  # noqa: E402
from aurora.dominio.conversacion import Conversacion  # noqa: E402
from aurora.dominio.personalidad import es_tutor, pide_documento  # noqa: E402


class OidoFalso:
    def __init__(self, frases):
        self.frases = iter(frases)

    def escuchar(self, espera_max=None):
        return next(self.frases, "")


class VozFalsa:
    def __init__(self):
        self.dicho = []

    def hablar(self, texto):
        self.dicho.append(texto)


class CerebroFalso:
    def __init__(self, respuesta="respuesta"):
        self.respuesta, self.preguntas = respuesta, []

    def pensar(self, texto):
        self.preguntas.append(texto)
        return self.respuesta

    def recordar(self, usuario, asistente):
        pass


def montar(frases, respuesta="respuesta"):
    voz, cerebro = VozFalsa(), CerebroFalso(respuesta)
    return Conversacion(OidoFalso(frases), voz, cerebro), voz, cerebro


# ---- Reglas ----
assert r.quitar_cierre("Qué hora es en Tokio, hazlo.") == ("Qué hora es en Tokio", True)
assert r.quitar_cierre("ESO ES TODO") == ("", True)
assert r.quitar_cierre("Háblame del clima") == ("Háblame del clima", False)
assert all(r.es_saludo(s) for s in ["hola", "Hola, buenos días", "buenas tardes", "Hola Aurora, ¿qué tal?", "hola, hazlo"])
assert not any(r.es_saludo(s) for s in ["hola, qué hora es", "dime el clima", ""])
assert all(r.es_elogio(s) for s in ["excelente", "Muy excelente, gracias", "excelente, hazlo"])
assert not any(r.es_elogio(s) for s in ["excelente, dime el clima", "hola", ""])
assert all(es_tutor(s) for s in ["Necesito que me expliques", "Enséñame a cocinar", "cómo se hace arroz"])
assert not any(es_tutor(s) for s in ["qué hora es", "dime el clima"])
assert all(pide_documento(s) for s in ["Hazme un informe", "pásalo a PDF", "un trabajo sobre el agua", "en Word"])
assert not any(pide_documento(s) for s in ["qué hora es", "voy al trabajo", "dime el clima"])
assert r.clasificar("Sí.")[0] == "si" and r.clasificar("Eso es")[0] == "si"
assert r.clasificar("No, agrega el clima") == ("no", "agrega el clima") and r.clasificar("No.") == ("no", "")
assert r.clasificar("y también el clima")[0] == "otro"
assert r.buscar_wake("Hola Aurola, ¿qué?", "aurora") == (5, 11)
assert all(r.buscar_wake(s, "aurora") for s in ["Aurora, hola", "Arora hola", "AURORA"])
assert not any(r.buscar_wake(s, "aurora") for s in ["ahora mismo", "la hora", "oro puro"])
assert r.quitar_wake("Aurora, y el clima", "aurora") == "y el clima" and r.quitar_wake("dime de Aurora", "aurora") == "dime de Aurora"
for s in ["No", "No, Aurora.", "No tengo ninguna duda", "Nada, gracias", "Eso es todo", "Entendido, gracias"]:
    assert r.respuesta_pendiente(s) == "no", s
for s in ["Sí", "Sí, tengo una duda", "Claro, tengo otra pregunta"]:
    assert r.respuesta_pendiente(s) == "si", s
for s in ["No, agrega el clima", "dime la hora", "sí, explícame más", ""]:
    assert r.respuesta_pendiente(s) is None, s

# ---- Conversación ----
c, voz, _ = montar(["", "Sí"])  # pausa -> «¿Esa es tu pregunta?» -> sí
assert c.recoger("qué hora es en Tokio") == "qué hora es en Tokio" and voz.dicho == ["¿Esa es tu pregunta?"]
c, voz, _ = montar(["", "No", "y también el clima", "", "Sí"])
assert c.recoger("hora en Tokio") == "hora en Tokio y también el clima"
assert voz.dicho == ["¿Esa es tu pregunta?", "Cuéntame, ¿qué más le agregamos a tu pregunta?", "¿Esa es tu pregunta?"]
c, voz, _ = montar(["y el clima, hazlo"])  # «hazlo» cierra sin preguntar
assert c.recoger("hora en Tokio") == "hora en Tokio y el clima" and voz.dicho == []
c, voz, cerebro = montar([])  # saludo y elogio: al instante, sin pasar por el modelo
c.atender("hola")
c.atender("Excelente")
assert len(voz.dicho) == 2 and voz.dicho[1] == r.AGRADECIMIENTO and cerebro.preguntas == []

# Tras «¿Tienes alguna duda?»: «No, Aurora» despide con calidez (sin «¿Esa es tu pregunta?»); «sí» invita a seguir
c, voz, cerebro = montar([], "Así funciona. ¿Tienes alguna duda al respecto?")
c.responder("explícame el for")
voz.dicho.clear()
c.atender("No, Aurora.")
assert len(voz.dicho) == 1 and voz.dicho[0] in r.DESPEDIDAS
c.atender("No, Aurora.")  # sin pregunta pendiente: sigue el flujo normal
assert "¿Esa es tu pregunta?" in voz.dicho
c.responder("x")
voz.dicho.clear()
c.atender("Sí, tengo una duda")
assert voz.dicho[0] in r.CONTINUAR

# Bucle completo: sin palabra clave se ignora; «Aurora, … hazlo» responde; luego el silencio corta el seguimiento
c, voz, cerebro = montar(["hola qué tal el clima", "Aurora, qué hora es en Tokio, hazlo"])
frases = iter(["hola qué tal el clima", "Aurora, qué hora es en Tokio, hazlo", "", None])


class OidoFin:
    def escuchar(self, espera_max=None):
        f = next(frases)
        if f is None:
            raise StopIteration
        return f


c.oido = OidoFin()
try:
    c.bucle()
except StopIteration:
    pass
assert cerebro.preguntas == ["qué hora es en Tokio"], cerebro.preguntas

# Reintento ante fallo de red; un 429 no se reintenta
c, voz, cerebro = montar([])
intentos = []


def pensar_con_fallo(texto):
    intentos.append(1)
    if len(intentos) == 1:
        raise ConnectionError("red")
    return "ok"


cerebro.pensar = pensar_con_fallo
c.responder("x")
assert len(intentos) == 2 and voz.dicho == ["ok"]


class Limite(Exception):
    status_code = 429


c, voz, cerebro = montar([])
cerebro.pensar = lambda t: (_ for _ in ()).throw(Limite("lim"))
c.responder("x")
assert "límite" in voz.dicho[0]
# «Gracias, Aurora» (con o sin pregunta pendiente) se contesta con cortesía, sin «¿Esa es tu pregunta?»
assert all(r.es_acuse(s) for s in ["Gracias, Aurora.", "Muchas gracias", "Gracias", "Ok", "Perfecto, gracias"])
assert not any(r.es_acuse(s) for s in ["gracias, dime la hora", "ok, qué hora es", "hola", ""])
c, voz, _ = montar([], "Así funciona. ¿Tienes alguna duda?")
c.responder("x")
c.atender("No Aurora.")
voz.dicho.clear()
c.atender("Gracias, Aurora.")
assert len(voz.dicho) == 1 and voz.dicho[0] in r.DE_NADA
print("OK")
