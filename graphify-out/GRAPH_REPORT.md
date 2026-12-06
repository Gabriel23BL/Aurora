# Graph Report - Aurora  (2026-12-06)

## Corpus Check
- 47 files · ~59,240 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 268 nodes · 448 edges · 23 communities (20 shown, 3 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.66)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ea322fbb`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.py
- logica.js
- voz.py
- gui.py
- cerebro.py
- Aurora para Android (app web instalable)
- Aurora para Windows (portable)
- functions
- README.md
- test.js
- gui_tk.py
- cerebro_groq.py
- package.json
- __init__.py
- README.md

## God Nodes (most connected - your core abstractions)
1. `Conversacion` - 16 edges
2. `iniciarApp()` - 15 edges
3. `norm()` - 9 edges
4. `respuestaPendiente()` - 9 edges
5. `dibujar()` - 9 edges
6. `norm()` - 8 edges
7. `palabras()` - 7 edges
8. `quitarCierre()` - 7 edges
9. `iniciarAjustes()` - 7 edges
10. `Estado` - 7 edges

## Surprising Connections (you probably didn't know these)
- `iniciarApp()` --indirect_call--> `log()`  [INFERRED]
  android/js/controlador.js → android/js/vista/log.js
- `main()` --calls--> `Conversacion`  [INFERRED]
  dev/main.py → dev/aurora/dominio/conversacion.py
- `main()` --calls--> `Estado`  [INFERRED]
  dev/main.py → dev/aurora/dominio/estado.py
- `main()` --calls--> `norm()`  [INFERRED]
  dev/main.py → dev/aurora/dominio/reglas.py
- `iniciarApp()` --indirect_call--> `setFase()`  [INFERRED]
  android/js/controlador.js → android/js/modelo/estado.js

## Import Cycles
- None detected.

## Communities (23 total, 3 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.10
Nodes (40): iniciarApp(), a16k(), aWav(), rms(), crearFlujo(), alCambiarFase(), cfg, estado (+32 more)

### Community 1 - "main.py"
Cohesion: 0.09
Nodes (15): CerebroGroq, Añade al historial un intercambio que no pasó por el modelo (p. ej. un saludo)., es_alucinacion(), OidoWhisper, Adaptador del puerto Oido: micrófono (sounddevice) + detector de voz + transcrip, Con ruido o silencio Whisper inventa frases ("Subtítulos de Amara.org", "gracias, Mide 1 s de silencio ambiente; la voz debe superarlo 4 veces (tu micro es bajito, Bloquea hasta captar una frase y devuelve su texto ('' si no hubo voz). (+7 more)

### Community 2 - "logica.js"
Cohesion: 0.08
Nodes (16): Conversacion, Conversación: escucha -> detecta la palabra clave -> reúne la orden -> piensa ->, Acumula lo que dices hasta oír «hazlo» / «eso es todo». Si haces una pausa de ~2, Respuestas que no necesitan al modelo (seguimiento, saludos, elogios). True si l, Respuestas rápidas al instante; cualquier otra cosa se junta hasta oír «hazlo» y, Estado, Estado compartido que lee la interfaz: lo escriben el oído, la voz y la conversa, Guarda lo que queda de cupo en Groq (cabeceras x-ratelimit-*) para mostrarlo en (+8 more)

### Community 3 - "voz.py"
Cohesion: 0.11
Nodes (33): ACUSE_INI, ACUSE_REL, aUnaLetra(), buscarWake(), CIERRES, clasificar(), CONTINUAR, DE_NADA (+25 more)

### Community 4 - "gui.py"
Cohesion: 0.15
Nodes (20): flotar(), pg, pintarFlotante(), pipCanvas, prepararFlotante(), log(), anim, arco() (+12 more)

### Community 5 - "cerebro.py"
Cohesion: 0.16
Nodes (20): _a_una_letra(), buscar_wake(), clasificar(), es_acuse(), es_elogio(), es_saludo(), norm(), palabras() (+12 more)

### Community 6 - "Aurora para Android (app web instalable)"
Cohesion: 0.33
Nodes (5): Arquitectura (MVC con módulos ES, sin compilar), Aurora para Android (app web instalable), Diferencias con la versión de escritorio, Probarla en el PC (30 segundos), Usarla en el móvil

### Community 7 - "Aurora para Windows (portable)"
Cohesion: 0.33
Nodes (5): Actualizar desde `../dev`, Aurora para Windows (portable), Clave de Groq, Cómo está organizado el compilador, Usarla

### Community 8 - "functions"
Cohesion: 0.50
Nodes (3): maxDuration, functions, api/**/*.js

### Community 9 - "README.md"
Cohesion: 0.50
Nodes (3): Aurora, Cómo seguir creciendo, Mapa de equivalencias (dev ↔ android)

### Community 13 - "test.js"
Cohesion: 0.16
Nodes (9): Cerebro, Oido, Puertos: lo que el dominio necesita del exterior. Cada uno tiene su adaptador en, Dice el texto en voz alta y bloquea hasta terminar., Responde a lo que dijo el usuario., Añade al historial un intercambio que no pasó por el modelo (p. ej. un saludo)., Bloquea hasta captar una frase y devuelve su texto ('' si no hubo voz en `espera, Voz (+1 more)

### Community 14 - "gui_tk.py"
Cohesion: 0.20
Nodes (9): lanzar(), _mezcla(), _microfonos(), Adaptador de la interfaz: ventana de Aurora (estilo HUD futurista) con orbe anim, Color intermedio entre a y b (t=0 -> a, t=1 -> b). Simula transparencia., Cupo restante de Groq: tokens por minuto y peticiones por día (cerebro y oído)., Entradas MME y DirectSound (las más compatibles en Windows). Devuelve {etiqueta:, Ejecuta `bucle` (el bucle de Aurora) en segundo plano y muestra la ventana. (+1 more)

### Community 15 - "cerebro_groq.py"
Cohesion: 0.20
Nodes (5): Adaptador del puerto Cerebro: LLM de Groq con historial y uso de herramientas (v, Herramientas que el LLM puede invocar. Para añadir una: función + entrada en TOO, es_tutor(), Personalidad de Aurora: instrucciones del modelo y detección del modo tutor (reg, True si el usuario pide aprender o entender algo (se compara sin acentos ni mayú

## Knowledge Gaps
- **27 isolated node(s):** `oyentes`, `CIERRES`, `SALUDOS`, `type`, `DIRECTO` (+22 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `main()` connect `main.py` to `logica.js`, `cerebro.py`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Why does `Conversacion` connect `logica.js` to `main.py`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Why does `CerebroGroq` connect `main.py` to `cerebro_groq.py`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Are the 8 inferred relationships involving `Conversacion` (e.g. with `Estado` and `main()`) actually correct?**
  _`Conversacion` has 8 INFERRED edges - model-reasoned connections that need verification._
- **Are the 3 inferred relationships involving `iniciarApp()` (e.g. with `setFase()` and `solicitarPermisos()`) actually correct?**
  _`iniciarApp()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `oyentes`, `CIERRES`, `SALUDOS` to the rest of the system?**
  _27 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09502262443438914 - nodes in this community are weakly interconnected._