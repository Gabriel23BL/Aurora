# Aurora: escritorio (arquitectura hexagonal)

```
main.py                      raíz de composición: elige los adaptadores y los conecta al dominio
aurora/dominio/              el "qué": no importa nada de adaptadores/, ni micrófono, ni red
    reglas.py                palabra clave, cierre, saludos, elogios, respuestas de seguimiento
    conversacion.py          flujo: escucha -> reúne la orden -> piensa -> habla
    personalidad.py          instrucciones del modelo y modo tutor
    puertos.py               Oido, Voz, Cerebro: lo que el dominio necesita del exterior
    estado.py                estado que lee la interfaz
aurora/adaptadores/          el "con qué": uno por servicio externo
    oido_whisper.py          micrófono (sounddevice) + Whisper de Groq
    voz_edge.py              edge-tts + pygame
    cerebro_groq.py          LLM de Groq con historial y herramientas
    herramientas.py          herramientas del modelo (buscar_web, crear_documento)
    documentos.py            genera los archivos Word y PDF
    gui_tk.py                ventana (Tk)
recursos/                    icono y logo
tests/test_dominio.py        pruebas del dominio con dobles (sin micrófono ni red)
```

Probar el dominio: `python tests/test_dominio.py`. Ejecutar: `python main.py` (necesita `.env` con `GROQ_API_KEY`).
