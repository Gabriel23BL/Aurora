"""Conversación: escucha -> detecta la palabra clave -> reúne la orden -> piensa -> habla.
Solo conoce los puertos (Oido, Voz, Cerebro); no sabe si detrás hay Groq, un micrófono o dobles de prueba."""
import random
import time

from . import reglas as r
from .estado import Estado

PAUSA = 0.3  # s extra de silencio tras cerrar una frase (SILENCIO_FIN 1.6 s + esto + transcripción ≈ 2-3 s)


class Conversacion:
    def __init__(self, oido, voz, cerebro, estado=None, wake="aurora", cierres=r.CIERRES):
        self.oido, self.voz, self.cerebro = oido, voz, cerebro
        self.estado = estado or Estado()
        self.wake, self.cierres = wake, cierres
        self.pendiente = False  # Aurora acaba de hacer una pregunta ("¿Tienes alguna duda?") y espera un sí o un no

    # ---- Reunir la orden ----
    def recoger(self, texto):
        """Acumula lo que dices hasta oír «hazlo» / «eso es todo». Si haces una pausa de ~2 s sin cerrar,
        pregunta «¿Esa es tu pregunta?»: «sí» -> responde; «no» -> pregunta qué más añadir. Devuelve la orden completa."""
        partes = []
        self.estado.recopilando = True
        try:
            while True:
                parte, listo = r.quitar_cierre(texto, self.cierres)
                if parte:
                    partes.append(parte)
                if listo:
                    break
                texto = self.oido.escuchar(espera_max=PAUSA)
                if texto:  # sigues hablando: se suma
                    print(f"Tú: {texto}")
                    continue
                self.voz.hablar("¿Esa es tu pregunta?")
                resp = self.oido.escuchar(espera_max=8)
                if not resp:  # sin respuesta: se ejecuta lo dicho
                    break
                print(f"Tú: {resp}")
                tipo, resto = r.clasificar(resp)
                if tipo == "si":
                    break
                if tipo == "no":
                    texto = resto
                    if not texto:
                        self.voz.hablar("Cuéntame, ¿qué más le agregamos a tu pregunta?")
                        texto = self.oido.escuchar(espera_max=20)
                        if not texto:
                            break
                        print(f"Tú: {texto}")
                else:  # ni sí ni no: es una continuación de la pregunta
                    texto = resp
        finally:
            self.estado.recopilando = False
        return " ".join(partes)

    # ---- Responder ----
    def responder(self, orden):
        self.pendiente = False
        self.estado.fase = "pensando"
        for intento in (1, 2):  # un fallo de red o del servidor se reintenta una vez; un 429 o error 4xx, no
            try:
                texto = self.cerebro.pensar(orden)
                self.voz.hablar(texto)
                self.pendiente = texto.strip().endswith("?")
                return
            except Exception as e:
                print(f"[error] {e}")
                http = getattr(e, "status_code", None)  # los clientes HTTP lo exponen; un fallo de red no lo trae
                if intento == 1 and (http is None or http >= 500):
                    time.sleep(0.8)
                    continue
                self.voz.hablar("He alcanzado el límite de uso. Espera un momento e inténtalo de nuevo." if http == 429
                                else "Tengo un problema de conexión. Inténtalo de nuevo en un momento.")
                return

    def _decir_y_recordar(self, usuario, frase):
        self.cerebro.recordar(usuario, frase)  # para que el modelo sepa lo que ya se dijo
        self.voz.hablar(frase)

    def respuesta_rapida(self, texto):
        """Respuestas que no necesitan al modelo (seguimiento, saludos, elogios). True si la frase quedó atendida."""
        seguimiento = r.respuesta_pendiente(texto, self.cierres) if self.pendiente else None
        self.pendiente = False
        if seguimiento:
            self._decir_y_recordar(texto, random.choice(r.DESPEDIDAS if seguimiento == "no" else r.CONTINUAR))
        elif r.es_saludo(texto, self.cierres):
            self._decir_y_recordar("Hola", r.saludo())
        elif r.es_elogio(texto, self.cierres):
            self._decir_y_recordar("Excelente", r.AGRADECIMIENTO)
        elif r.es_acuse(texto, self.cierres):
            self._decir_y_recordar(texto, random.choice(r.DE_NADA))
        else:
            return False
        return True

    def atender(self, orden):
        """Respuestas rápidas al instante; cualquier otra cosa se junta hasta oír «hazlo» y se contesta."""
        if not self.respuesta_rapida(orden) and (orden := self.recoger(orden)):
            self.responder(orden)

    # ---- Bucle principal ----
    def bucle(self):
        print(f"Aurora lista. Di '{self.wake}' para activarla.")
        while True:
            oido = self.oido.escuchar()
            w = oido and r.buscar_wake(oido, self.wake)
            if not w:
                if oido:
                    print(f"(oído, sin '{self.wake}'): {oido}")  # ayuda a depurar el reconocimiento
                continue
            print(f"Tú: {oido}")
            # Lo dicho antes y después del nombre ("Hola Aurora" / "Aurora, qué hora es").
            antes, despues = oido[:w[0]], oido[w[1]:]  # texto original, con acentos (norm conserva las posiciones)
            orden = despues.strip(r.LIMPIAR)
            if not self.respuesta_rapida(antes + " " + despues):
                if len(orden) < 3:
                    self.voz.hablar("Te escucho.")
                    orden = self.oido.escuchar(espera_max=8)
                    if not orden:
                        continue
                    print(f"Tú: {orden}")
                self.atender(orden)
            # Conversación de seguimiento sin repetir el nombre, hasta 10 s de silencio.
            while (orden := self.oido.escuchar(espera_max=10)):
                print(f"Tú: {orden}")
                if orden := r.quitar_wake(orden, self.wake):  # "Aurora, y el clima" también vale aquí
                    self.atender(orden)
            self.pendiente = False  # sin respuesta a la última pregunta: ya no espera un sí o un no
