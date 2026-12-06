"""Adaptador de la interfaz: ventana de Aurora (estilo HUD futurista) con orbe animado, medidor circular, selector de micro y registro.
Solo lee el Estado y le pide al oído cambiar de micrófono; no conoce Groq ni la conversación."""
import math
import os
import queue
import sys
import threading
import tkinter as tk
import traceback
from tkinter import ttk

import sounddevice as sd

# Paleta
BG, PANEL, DIM = "#050b14", "#0a1626", "#17304a"
CYAN, TEXTO = "#00e5ff", "#9fe8f5"
ALERTA = "#ff3355"
_RECURSOS = os.path.join(getattr(sys, "_MEIPASS", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")),
                         "recursos", "aurora.png")

# fase -> (texto, color, velocidad de giro)
FASES = {
    "esperando": ("ESPERANDO  ·  DI «AURORA»", "#00b8d4", 0.5),
    "escuchando": ("TE ESCUCHO", "#00ff9c", 1.6),
    "transcribiendo": ("PROCESANDO", "#ffb300", 4.0),
    "pensando": ("PENSANDO", "#ffb300", 4.0),
    "hablando": ("HABLANDO", "#7c8cff", 2.4),
}
W, H, CX, CY = 500, 350, 250, 175
TICKS = 72


def _mezcla(a, b, t):
    """Color intermedio entre a y b (t=0 -> a, t=1 -> b). Simula transparencia."""
    ca = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    cb = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(x + (y - x) * t):02x}" for x, y in zip(ca, cb))


def _escala(x):  # raíz cuadrada: así las voces bajas también se ven
    return min(1.0, (x / 0.05) ** 0.5)


def _texto_cupo(estado):
    """Cupo restante de Groq: tokens por minuto y peticiones por día (cerebro y oído)."""
    lim = estado.limites
    par = lambda d, k: f"{d[f'remaining-{k}']}/{d[f'limit-{k}']}" if d.get(f"remaining-{k}") else "--"
    llm, stt = lim.get("llm", {}), lim.get("stt", {})
    if not llm and not stt:
        return "Cupo Groq: aparecerá tras la primera consulta"
    return (f"CEREBRO  tokens/min {par(llm, 'tokens')}  ·  peticiones/día {par(llm, 'requests')}\n"
            f"OÍDO     peticiones/día {par(stt, 'requests')}")


def _microfonos():
    """Entradas MME y DirectSound (las más compatibles en Windows). Devuelve {etiqueta: índice}."""
    apis = sd.query_hostapis()
    return {f"{i}: {d['name']}": i for i, d in enumerate(sd.query_devices())
            if d["max_input_channels"] > 0 and apis[d["hostapi"]]["name"] in ("MME", "Windows DirectSound")}


def lanzar(bucle, estado, oido):
    """Ejecuta `bucle` (el bucle de Aurora) en segundo plano y muestra la ventana."""
    cola = queue.Queue()

    class Salida:  # redirige print() al registro de la ventana
        def write(self, s):
            cola.put(s)

        def flush(self):
            pass

    sys.stdout = sys.stderr = Salida()
    threading.Thread(target=bucle, daemon=True).start()

    raiz = tk.Tk()
    # Errores de la ventana a la consola real (stderr está redirigido al registro)
    raiz.report_callback_exception = lambda *e: print("".join(traceback.format_exception(*e)), file=sys.__stderr__)
    raiz.title("Aurora")
    logo = None
    try:  # logo (junto al .exe empaquetado o a gui.py): icono de la ventana y núcleo del orbe
        logo = tk.PhotoImage(file=_RECURSOS)
        raiz.iconphoto(True, logo)
    except Exception:
        pass
    raiz.geometry("500x700")
    raiz.configure(bg=BG)
    raiz.minsize(500, 700)

    tk.Label(raiz, text="A U R O R A", font=("Segoe UI Light", 22), fg=CYAN, bg=BG).pack(pady=(14, 0))
    lienzo = tk.Canvas(raiz, width=W, height=H, bg=BG, highlightthickness=0)
    lienzo.pack()
    estado = tk.Label(raiz, text="", font=("Segoe UI Semibold", 12), bg=BG)
    estado.pack()
    cupo = tk.Label(raiz, text="", font=("Consolas", 9), fg="#4f7a90", bg=BG, justify="center")
    cupo.pack(pady=(6, 0))

    # Selector de micrófono con tema oscuro
    estilo = ttk.Style()
    estilo.theme_use("clam")
    estilo.configure("TCombobox", fieldbackground=PANEL, background=DIM, foreground=TEXTO,
                     arrowcolor=CYAN, bordercolor=DIM, lightcolor=DIM, darkcolor=DIM, selectbackground=PANEL,
                     selectforeground=TEXTO)
    estilo.map("TCombobox", fieldbackground=[("readonly", PANEL)], foreground=[("readonly", TEXTO)])
    raiz.option_add("*TCombobox*Listbox.background", PANEL)
    raiz.option_add("*TCombobox*Listbox.foreground", TEXTO)
    raiz.option_add("*TCombobox*Listbox.selectBackground", DIM)

    tk.Label(raiz, text="MICRÓFONO", font=("Segoe UI", 8), fg="#4f7a90", bg=BG).pack(pady=(10, 0))
    micros = _microfonos()
    por_indice = {v: k for k, v in micros.items()}
    sel = ttk.Combobox(raiz, values=list(micros), state="readonly", width=58)
    sel.set(por_indice.get(sd.default.device[0], ""))
    sel.pack(pady=(2, 8))

    def cambiar(_):
        oido.dispositivo = micros[sel.get()]
        print(f"[micro] cambiando a: {sel.get()}  (silencio 1 s)")

    sel.bind("<<ComboboxSelected>>", cambiar)

    log = tk.Text(raiz, height=9, state="disabled", wrap="word", font=("Consolas", 9), bg=PANEL, fg=TEXTO,
                  relief="flat", padx=10, pady=8, highlightthickness=1, highlightbackground=DIM,
                  highlightcolor=DIM)
    log.pack(fill="both", expand=True, padx=16, pady=(0, 16))
    log.tag_config("tu", foreground="#ffffff")
    log.tag_config("aurora", foreground=CYAN)
    log.tag_config("sis", foreground="#4f7a90")

    buf = [""]
    anim = {"ang": 0.0, "t": 0.0, "nivel": 0.0}

    def volcar_log():
        try:
            while True:
                buf[0] += cola.get_nowait()
        except queue.Empty:
            pass
        *lineas, buf[0] = buf[0].split("\n")
        if not lineas:
            return
        log.config(state="normal")
        for ln in lineas:
            tag = "tu" if ln.startswith("Tú:") else "aurora" if ln.startswith("Aurora") else "sis"
            log.insert("end", ln + "\n", tag)
        log.see("end")
        log.config(state="disabled")

    def dibujar():
        fase = estado.fase
        texto, col, vel = FASES.get(fase, FASES["esperando"])
        if fase == "esperando" and estado.recopilando:  # esperando la palabra de cierre
            texto, col, vel = "ESCUCHANDO  ·  DI «HAZLO» O HAZ UNA PAUSA", "#00ff9c", 1.0
        anim["ang"] = (anim["ang"] + vel) % 360
        anim["t"] += 0.12
        t, ang = anim["t"], anim["ang"]

        # Nivel visual: real al escuchar; animado cuando procesa o habla
        if fase in ("pensando", "transcribiendo", "hablando"):
            objetivo = 0.35 + 0.3 * math.sin(t * 2.2) ** 2
        else:
            objetivo = _escala(estado.nivel)
        anim["nivel"] += (objetivo - anim["nivel"]) * 0.35
        lvl = anim["nivel"]

        lienzo.delete("all")
        # Medidor circular de volumen (marcas) + línea roja del umbral
        umbral = int(_escala(oido.umbral) * TICKS)
        encendidas = int(lvl * TICKS)
        for i in range(TICKS):
            a = math.radians(-90 + i * 360 / TICKS)
            largo = 18 if i == umbral else 10
            on = i < encendidas
            c = ALERTA if i == umbral else (col if on else DIM)
            lienzo.create_line(CX + math.cos(a) * (150 - largo), CY + math.sin(a) * (150 - largo),
                               CX + math.cos(a) * 150, CY + math.sin(a) * 150, fill=c, width=3 if on else 2)
        # Anillos giratorios
        for k in range(3):
            lienzo.create_arc(CX - 118, CY - 118, CX + 118, CY + 118, start=ang + k * 120, extent=70,
                              style="arc", outline=col, width=3)
        for k in range(2):
            lienzo.create_arc(CX - 102, CY - 102, CX + 102, CY + 102, start=-ang * 1.4 + k * 180, extent=40,
                              style="arc", outline=_mezcla(BG, col, 0.55), width=1)
        lienzo.create_oval(CX - 88, CY - 88, CX + 88, CY + 88, outline=DIM)
        # Núcleo con brillo (círculos concéntricos que se funden con el fondo)
        radio = (64 if logo else 38) + lvl * (18 if logo else 26) + 2.5 * math.sin(t)
        for i in range(9, 0, -1):
            r = radio + i * 4
            lienzo.create_oval(CX - r, CY - r, CX + r, CY + r, fill=_mezcla(BG, col, 0.035 * (10 - i)), outline="")
        if logo:  # el logo es el núcleo; el aro de color late a su alrededor
            lienzo.create_oval(CX - radio, CY - radio, CX + radio, CY + radio, fill=BG, outline=col, width=2)
            lienzo.create_image(CX, CY, image=logo)
        else:
            lienzo.create_oval(CX - radio, CY - radio, CX + radio, CY + radio, fill=_mezcla(BG, col, 0.85),
                               outline=col, width=2)
            lienzo.create_oval(CX - radio * .45, CY - radio * .45, CX + radio * .45, CY + radio * .45,
                               fill=_mezcla(col, "#ffffff", 0.55), outline="")

        estado.config(text=texto, fg=col)
        cupo.config(text=_texto_cupo(estado))
        volcar_log()
        raiz.after(33, dibujar)

    dibujar()
    raiz.mainloop()
