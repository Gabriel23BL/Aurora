# Graph Report - Aurora  (2026-12-06)

## Corpus Check
- 16 files · ~56,518 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 129 nodes · 190 edges · 14 communities (13 shown, 1 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.5)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `880cd05e`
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

## God Nodes (most connected - your core abstractions)
1. `norm()` - 9 edges
2. `respuesta_rapida()` - 9 edges
3. `log()` - 8 edges
4. `iniciar()` - 8 edges
5. `A` - 7 edges
6. `quitar_cierre()` - 7 edges
7. `buscar_wake()` - 6 edges
8. `atender()` - 6 edges
9. `bucle()` - 6 edges
10. `cerrar()` - 5 edges

## Surprising Connections (you probably didn't know these)
- `alimentar()` --references--> `A`  [EXTRACTED]
  android/app.js → android/test.js
- `cerrar()` --references--> `A`  [EXTRACTED]
  android/app.js → android/test.js
- `transcribir()` --references--> `A`  [EXTRACTED]
  android/app.js → android/test.js
- `pensar()` --references--> `A`  [EXTRACTED]
  android/app.js → android/test.js
- `hablar()` --references--> `A`  [EXTRACTED]
  android/app.js → android/test.js

## Import Cycles
- None detected.

## Communities (14 total, 1 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.16
Nodes (26): abrirAjustes(), actualizarAviso(), ajustarPermisos(), alimentar(), arco(), cerrar(), dejarDeMantener(), detener() (+18 more)

### Community 1 - "main.py"
Cohesion: 0.15
Nodes (26): _a_una_letra(), agradecer(), atender(), bucle(), buscar_wake(), es_elogio(), es_saludo(), norm() (+18 more)

### Community 2 - "logica.js"
Cohesion: 0.18
Nodes (7): aUnaLetra(), buscarWake(), esElogio(), esSaludo(), quitarCierre(), quitarWake(), respuestaPendiente()

### Community 3 - "voz.py"
Cohesion: 0.19
Nodes (13): _calibrar(), es_alucinacion(), escuchar(), guardar_limites(), hablar(), _limpiar(), Voz: oído (STT con Whisper de Groq) y habla (TTS con edge-tts)., Con ruido o silencio Whisper inventa frases ("Subtítulos de Amara.org", "gracias (+5 more)

### Community 4 - "gui.py"
Cohesion: 0.20
Nodes (9): lanzar(), _mezcla(), _microfonos(), Ventana de Aurora (estilo HUD futurista): orbe animado, medidor circular, select, Color intermedio entre a y b (t=0 -> a, t=1 -> b). Simula transparencia., Cupo restante de Groq: tokens por minuto y peticiones por día (cerebro y oído)., Entradas MME y DirectSound (las más compatibles en Windows). Devuelve {etiqueta:, Ejecuta `bucle` (el bucle de Aurora) en segundo plano y muestra la ventana. (+1 more)

### Community 5 - "cerebro.py"
Cohesion: 0.25
Nodes (6): _normalizar(), pensar(), Cerebro: LLM (Groq) con personalidad y uso de herramientas., Añade al historial un intercambio que no pasó por el modelo (p. ej. un saludo)., recordar(), Herramientas que el LLM puede invocar. Para añadir una: función + entrada en TOO

### Community 6 - "Aurora para Android (app web instalable)"
Cohesion: 0.33
Nodes (5): Archivos, Aurora para Android (app web instalable), Diferencias con la versión de escritorio, Probarla en el PC (30 segundos), Usarla en el móvil

### Community 7 - "Aurora para Windows (portable)"
Cohesion: 0.40
Nodes (4): Actualizar desde `../dev`, Aurora para Windows (portable), Clave de Groq, Usarla

### Community 8 - "functions"
Cohesion: 0.50
Nodes (3): maxDuration, functions, api/**/*.js

### Community 13 - "test.js"
Cohesion: 0.40
Nodes (3): assert, dec, wav

## Knowledge Gaps
- **12 isolated node(s):** `assert`, `wav`, `dec`, `maxDuration`, `Aurora` (+7 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `A` connect `app.js` to `test.js`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **What connects `assert`, `wav`, `dec` to the rest of the system?**
  _12 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `main.py` be split into smaller, more focused modules?**
  _Cohesion score 0.1452991452991453 - nodes in this community are weakly interconnected._