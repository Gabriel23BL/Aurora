/* Lógica pura de Aurora (sin DOM ni audio): se prueba con `node test.js`.
   Es el equivalente en JavaScript de dev/main.py y dev/cerebro.py. */
(function (g) {
  'use strict';

  const LIMPIAR = /^[\s,.:;!?¿¡]+|[\s,.:;!?¿¡]+$/g;
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); // sin acentos
  const palabras = s => norm(s).replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);

  // ---- Palabras de cierre ----
  const CIERRES = ['hazlo', 'eso es todo'];
  function quitarCierre(texto) {
    const n = norm(texto); // misma longitud que texto: los índices coinciden
    for (const c of CIERRES) {
      const i = n.indexOf(c);
      if (i >= 0) return [(texto.slice(0, i) + texto.slice(i + c.length)).replace(LIMPIAR, ''), true];
    }
    return [texto.replace(LIMPIAR, ''), false];
  }

  // ---- Escucha: filtros sobre lo que devuelve Whisper ----
  // Con ruido o silencio Whisper inventa frases de sus datos de entrenamiento (subtítulos, "gracias por ver…").
  const ALUCINACION = /subtitul|amara\.org|suscrib|gracias por (ver|vernos|mirar|escuchar|su atencion)|nos vemos en (el|la) (proximo|siguiente)|^(hasta (la )?(proxima|luego|pronto))$/;
  function esAlucinacion(texto) {
    const n = norm(texto).replace(/[^\p{L}\p{N}\s.]/gu, '').trim();
    if (n.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return true;
    if (ALUCINACION.test(n.replace(/\./g, ''))) return true;
    return /(\b\p{L}+\b)(\s+\1){3,}/u.test(n); // la misma palabra repetida 4+ veces: bucle típico
  }

  // Whisper a veces oye "Aurola", "Arora"…: se acepta una palabra a una letra de distancia del nombre.
  function aUnaLetra(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    const x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y; // sustitución, inserción o borrado
  }
  /** Posición de la palabra clave en el texto: {i, len} (índices del texto original) o null. */
  function buscarWake(texto, wake) {
    for (const m of norm(texto).matchAll(/\p{L}+/gu)) {
      if (m[0].length >= 5 && aUnaLetra(m[0], wake)) return { i: m.index, len: m[0].length };
    }
    return null;
  }
  /** Quita el nombre si abre la frase ("Aurora, y el clima" -> "y el clima"). */
  function quitarWake(texto, wake) {
    const w = buscarWake(texto, wake);
    return w && w.i < 3 ? texto.slice(w.i + w.len).replace(LIMPIAR, '') : texto;
  }

  // ---- Saludos ----
  const SALUDO_CLAVE = new Set(['hola', 'hey', 'ey', 'saludos', 'buenas', 'buenos', 'buen', 'oye']);
  const SALUDO_RELLENO = new Set(['dias', 'dia', 'tardes', 'noches', 'que', 'tal', 'como', 'estas', 'todo',
    'va', 'hoy', 'aurora', 'amiga']);
  const SALUDOS = [
    '{m}. Qué gusto escucharte. ¿Qué vamos a hacer hoy?',
    '{m}. Todos mis sistemas están en línea. Cuéntame, ¿en qué te puedo ayudar?',
    '¡Hola! {m}. Estoy lista para lo que necesites. ¿Qué vamos a hacer hoy?',
    '{m}. Un placer saludarte. Cuéntame, ¿en qué te puedo ayudar hoy?',
  ];
  function esSaludo(texto) {
    const p = palabras(quitarCierre(texto)[0]);
    return p.some(w => SALUDO_CLAVE.has(w)) && p.every(w => SALUDO_CLAVE.has(w) || SALUDO_RELLENO.has(w));
  }
  function saludo(hora) {
    const m = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
    return SALUDOS[Math.floor(Math.random() * SALUDOS.length)].replace('{m}', m);
  }

  // ---- Respuesta a una pregunta de seguimiento ("¿Tienes alguna duda?" -> "No, Aurora" / "Sí, tengo una") ----
  const palabrasSet = s => new Set(s.split(' '));
  const NO_INI = palabrasSet('no nada ninguna ninguno entendido entendi listo ya gracias ok vale');
  const NO_REL = palabrasSet('duda dudas tengo aurora por ahora de momento mas eso es todo quedo clara bien muy perfecto excelente esta y que se la lo tampoco hay pregunta preguntas el mucho muchas');
  const SI_INI = palabrasSet('si sii claro tengo quiero quisiera una otra espera oye');
  const SI_REL = palabrasSet('duda dudas pregunta preguntar quiero quisiera algo mas tambien aurora por favor pues dale que hay espera un momento oye tu me podrias ayudar con cosa y');
  const DESPEDIDAS = [
    'Excelente. Si tienes otra duda o quieres que te ayude con algo más, estoy atenta.',
    'Perfecto, me alegra haberte ayudado. Cuando quieras seguir conversando, aquí estoy.',
    'Muy bien. Si se te ocurre otra cosa o quieres profundizar en algo, dime, estoy atenta.',
    'Genial. Cuando necesites algo más, solo llámame, aquí estaré.',
  ];
  const CONTINUAR = ['Claro, dime. Te escucho.', 'Por supuesto, cuéntame cuál es tu duda.', 'Adelante, te escucho con atención.'];
  const elegir = a => a[Math.floor(Math.random() * a.length)];
  /** Si Aurora acababa de preguntar algo, clasifica la respuesta corta: 'no' (nada más), 'si' (quiere seguir) o null. */
  function respuestaPendiente(texto) {
    const [t, cierre] = quitarCierre(texto), p = palabras(t);
    if (!p.length) return cierre && /eso es todo/.test(norm(texto)) ? 'no' : null;
    if (NO_INI.has(p[0]) && p.every(w => NO_INI.has(w) || NO_REL.has(w))) return 'no';
    if (SI_INI.has(p[0]) && p.every(w => SI_INI.has(w) || SI_REL.has(w))) return 'si';
    return null;
  }

  // ---- Elogios ("excelente") ----
  const ELOGIO_RELLENO = new Set(['excelente', 'muy', 'aurora', 'gracias', 'trabajo', 'respuesta', 'explicacion',
    'bien', 'hecho', 'todo']);
  const AGRADECIMIENTO = 'Muchas gracias. Si tienes alguna otra pregunta en la que te pueda ayudar, no dudes en preguntarme.';
  function esElogio(texto) {
    const p = palabras(quitarCierre(texto)[0]);
    return p.includes('excelente') && p.every(w => ELOGIO_RELLENO.has(w));
  }

  // ---- Confirmación "¿Esa es tu pregunta?" ----
  const SI = new Set(['si', 'claro', 'correcto', 'exacto', 'afirmativo', 'dale', 'adelante', 'ok', 'vale',
    'perfecto', 'asi']);
  function clasificar(resp) {
    const p = palabras(resp);
    if (SI.has(p[0]) || norm(resp).replace(LIMPIAR, '').startsWith('eso es')) return { tipo: 'si' };
    if (p[0] === 'no') { // "no, agrega el clima" -> resto = "agrega el clima"
      return { tipo: 'no', resto: resp.replace(/^[\s,.:;!?¿¡]*no\b[\s,.:;!?¿¡]*/i, '').replace(LIMPIAR, '') };
    }
    return { tipo: 'otro' };
  }

  // ---- Modo tutor ----
  const TUTOR = /necesit|explic|ensen|aprend|tutorial|guiame|paso a paso|ayudame a entender|como (se |puedo |hago |funciona)/;
  const esTutor = texto => TUTOR.test(norm(texto));

  const PERSONALIDAD = `Eres Aurora, una asistente personal por voz al estilo de JARVIS, con voz femenina.
Eres inteligente, cortés, precisa y con un toque sutil de asistente de ingeniería.
Hablas siempre en español y en femenino. Tus respuestas se escuchan, no se leen:
- Máximo 2 o 3 frases cortas, directas.
- Sin listas, viñetas, markdown, emojis, URLs ni símbolos. Escribe números y unidades como se dicen.
- Si necesitas datos actuales (noticias, clima, precios, eventos), usa la búsqueda web y resume lo esencial.
- No inventes datos; si no lo sabes, dilo.
Al usuario trátalo de forma respetuosa y cercana.
Conversa como una persona real: cálida, natural y atenta, con expresiones cotidianas ("claro", "mira", "qué bueno"), sin sonar a robot ni a manual.
Reacciona a lo que dice el usuario antes de responder. De vez en cuando, cuando encaje, termina con una invitación breve y distinta cada vez
para seguir conversando (por ejemplo, ofrecer profundizar en algo relacionado), sin repetir siempre la misma frase.`;

  const MODO_TUTOR = `
MODO TUTOR (activo en esta respuesta): el usuario quiere aprender o entender algo, así que ignora el límite de brevedad.
- Sé paciente y explica paso por paso, anunciando cada paso en voz alta: "Primero...", "Segundo...", "Por último...".
- Añade un ejemplo sencillo contado con palabras. Si hay código, descríbelo hablando, sin leer símbolos ni llaves.
- Usa un máximo de 10 frases, claras y sin relleno.
- Termina SIEMPRE preguntando: "¿Tienes alguna duda al respecto?".`;

  // ---- Texto hacia la voz ----
  const limpiarCitas = t => t.replace(/【[^】]*】/g, ''); // marcas de cita de la búsqueda web
  const limpiarParaVoz = t => limpiarCitas(t).replace(/https?:\/\/\S+/g, '').replace(/\p{Extended_Pictographic}️?/gu, '')
    .replace(/^\s*[-•]\s+/gm, '').replace(/°\s?C\b/g, ' grados centígrados').replace(/°\s?F\b/g, ' grados Fahrenheit')
    .replace(/%/g, ' por ciento').replace(/[*_#`>|~[\]]/g, '').replace(/\s*\n+\s*/g, '. ').replace(/ {2,}/g, ' ');
  function trocear(texto, max = 180) { // el TTS del navegador se corta con textos largos
    const out = []; let cur = '';
    for (const f of texto.split(/(?<=[.!?…])\s+/)) {
      if (cur && (cur + ' ' + f).length > max) { out.push(cur); cur = f; } else cur = (cur + ' ' + f).trim();
    }
    if (cur) out.push(cur);
    return out;
  }

  // ---- Audio ----
  const rms = d => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / d.length); };
  function a16k(chunks, sr) { // baja a 16 kHz promediando (Whisper trabaja a 16 kHz y sube mucho menos audio)
    const n = chunks.reduce((a, c) => a + c.length, 0), todo = new Float32Array(n);
    let o = 0; for (const c of chunks) { todo.set(c, o); o += c.length; }
    if (sr <= 16000) return todo;
    const r = sr / 16000, out = new Float32Array(Math.floor(n / r));
    for (let j = 0; j < out.length; j++) {
      const ini = Math.floor(j * r), fin = Math.max(ini + 1, Math.floor((j + 1) * r));
      let s = 0; for (let i = ini; i < fin; i++) s += todo[i];
      out[j] = s / (fin - ini);
    }
    return out;
  }
  function aWav(chunks, sr) { // Float32 -> WAV de 16 bits mono, para enviarlo a Whisper
    const n = chunks.reduce((a, c) => a + c.length, 0);
    const v = new DataView(new ArrayBuffer(44 + n * 2));
    const t = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    t(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); t(8, 'WAVE'); t(12, 'fmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, n * 2, true);
    let o = 44;
    for (const c of chunks) for (let i = 0; i < c.length; i++, o += 2) {
      const x = Math.max(-1, Math.min(1, c[i]));
      v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return v.buffer;
  }

  // ---- Flujo de conversación (equivale al bucle de dev/main.py) ----
  // io: { escuchar(esperaMax)->Promise<string>, hablar(t), pensar(t)->Promise<string>, recordar(u,a),
  //       log(texto, clase), fase(nombre), recopilando(bool), activo()->bool, wake }
  const PAUSA = 0.3;      // s extra de silencio tras cerrar una frase (+1.6 s de VAD + transcripción ≈ 2-3 s)
  function crearFlujo(io) {
    async function recoger(texto) {
      const partes = [];
      io.recopilando(true);
      try {
        while (true) {
          const [parte, listo] = quitarCierre(texto);
          if (parte) partes.push(parte);
          if (listo) break;
          texto = await io.escuchar(PAUSA);
          if (texto) { io.log('Tú: ' + texto, 'tu'); continue; }
          if (!io.activo()) break;
          await io.hablar('¿Esa es tu pregunta?');
          const resp = await io.escuchar(8);
          if (!resp) break; // sin respuesta: se ejecuta lo dicho
          io.log('Tú: ' + resp, 'tu');
          const c = clasificar(resp);
          if (c.tipo === 'si') break;
          if (c.tipo === 'no') {
            texto = c.resto;
            if (!texto) {
              await io.hablar('Cuéntame, ¿qué más le agregamos a tu pregunta?');
              texto = await io.escuchar(20);
              if (!texto) break;
              io.log('Tú: ' + texto, 'tu');
            }
          } else texto = resp; // ni sí ni no: continúa la pregunta
        }
      } finally { io.recopilando(false); }
      return partes.join(' ');
    }

    // Un fallo de red o del servidor se reintenta una vez antes de rendirse (los 429 y errores 4xx no).
    const transitorio = e => e.status === undefined || e.status >= 500;
    async function pensarConReintento(orden) {
      try { return await io.pensar(orden); }
      catch (e) { if (!transitorio(e)) throw e; await new Promise(r => setTimeout(r, 800)); return io.pensar(orden); }
    }

    let pendiente = false; // Aurora acaba de hacer una pregunta ("¿Tienes alguna duda?") y espera un sí o un no

    async function responder(orden) {
      pendiente = false;
      try {
        io.fase('pensando');
        // Si tarda (p. ej. una búsqueda web), avisa para que no parezca que se colgó. ponytail: una sola muletilla.
        let listo = false;
        const aviso = setTimeout(() => { if (!listo && io.activo()) io.hablar('Un momento, lo estoy consultando.'); }, 3500);
        let texto;
        try { texto = await pensarConReintento(orden); } finally { listo = true; clearTimeout(aviso); }
        await io.hablar(texto);
        pendiente = /\?\s*$/.test(texto.trim());
      } catch (e) {
        io.log('[error] ' + e.message, 'sis');
        await io.hablar(e.status === 429
          ? 'He alcanzado el límite de uso. Espera un momento e inténtalo de nuevo.'
          : 'Tengo un problema de conexión. Inténtalo de nuevo en un momento.');
      }
    }

    async function saludar() {
      const frase = saludo(new Date().getHours());
      io.recordar('Hola', frase);
      await io.hablar(frase);
    }

    async function agradecer() {
      io.recordar('Excelente', AGRADECIMIENTO);
      await io.hablar(AGRADECIMIENTO);
    }

    /** Saludos y elogios se contestan al instante, sin pasar por el modelo. Devuelve true si atendió la frase. */
    async function respuestaRapida(texto) {
      const r = pendiente ? respuestaPendiente(texto) : null;
      pendiente = false;
      if (r) {
        const frase = r === 'no' ? elegir(DESPEDIDAS) : elegir(CONTINUAR);
        io.recordar(texto, frase);
        await io.hablar(frase);
      } else if (esSaludo(texto)) await saludar();
      else if (esElogio(texto)) await agradecer();
      else return false;
      return true;
    }

    async function atender(orden) {
      if (await respuestaRapida(orden)) return;
      orden = await recoger(orden);
      if (orden) await responder(orden);
    }

    async function bucle() {
      io.log(`Aurora lista. Di '${io.wake}' para activarla.`, 'sis');
      while (io.activo()) {
        const oido = await io.escuchar();
        const w = oido && buscarWake(oido, io.wake);
        if (!w) {
          if (oido) io.log(`(oído, sin '${io.wake}'): ${oido}`, 'sis');
          continue;
        }
        io.log('Tú: ' + oido, 'tu');
        const antes = oido.slice(0, w.i), despues = oido.slice(w.i + w.len); // texto original, con acentos
        let orden = despues.replace(LIMPIAR, '');
        if (!(await respuestaRapida(antes + ' ' + despues))) {
          if (orden.length < 3) {
            await io.hablar('Te escucho.');
            orden = await io.escuchar(8);
            if (!orden) continue;
            io.log('Tú: ' + orden, 'tu');
          }
          await atender(orden);
        }
        // Seguimiento sin repetir el nombre, hasta 10 s de silencio.
        let sig;
        while (io.activo() && (sig = await io.escuchar(10))) {
          io.log('Tú: ' + sig, 'tu');
          sig = quitarWake(sig, io.wake); // "Aurora, y el clima" también vale en la conversación
          if (sig) await atender(sig);
        }
        pendiente = false;
      }
    }

    return { recoger, responder, saludar, atender, bucle };
  }

  g.Aurora = { respuestaPendiente, DESPEDIDAS, CONTINUAR, esAlucinacion, buscarWake, quitarWake, norm, quitarCierre, esSaludo, saludo, esElogio, AGRADECIMIENTO, clasificar, esTutor, PERSONALIDAD, MODO_TUTOR,
    limpiarCitas, limpiarParaVoz, trocear, rms, a16k, aWav, crearFlujo };
  if (typeof module !== 'undefined') module.exports = g.Aurora;
})(typeof window !== 'undefined' ? window : globalThis);
