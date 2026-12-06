/* Aurora (web/Android): micrófono, Whisper y cerebro en Groq, voz del navegador e interfaz. */
(() => {
  'use strict';
  const A = window.Aurora;
  const $ = id => document.getElementById(id);
  // Publicada (Vercel): se pasa por /api/groq/…, que reenvía a Groq. En localhost se llama directo.
  const DIRECTO = ['localhost', '127.0.0.1'].includes(location.hostname);
  const URL_CHAT = DIRECTO ? 'https://api.groq.com/openai/v1/chat/completions' : '/api/groq/chat';
  const URL_AUDIO = DIRECTO ? 'https://api.groq.com/openai/v1/audio/transcriptions' : '/api/groq/audio';
  const LS = { // localStorage puede fallar (modo privado): nunca rompe la app
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
  };
  const cfg = {
    key: LS.get('aurora_key') || '',
    modelo: LS.get('aurora_modelo') || 'openai/gpt-oss-120b',
    voz: LS.get('aurora_voz') || '',
  };

  // Parámetros de escucha (equivalen a los de dev/voz.py)
  const MIN_UMBRAL = 0.006, SILENCIO_FIN = 1.6, MAX_SEG = 25, PRE_MAX = 1.0;

  const estado = { fase: 'esperando', nivel: 0, recopilando: false };
  let activo = false, sintetizando = false;
  let ctx = null, stream = null, wakeLock = null;
  let umbral = 0.01, ruido = 0.002;       // umbral de voz: se adapta al ruido ambiente
  let escucha = null;                      // petición de escucha en curso
  let pre = [], preDur = 0;                // últimos ~1 s de audio, para no cortar el inicio de la frase
  const historial = [];

  // ---------------- Registro en pantalla ----------------
  function log(texto, clase = 'sis') {
    const d = document.createElement('div');
    d.className = clase; d.textContent = clase === 'sis' ? texto : texto.replace(/^(Tú|Aurora): /, '');
    $('log').append(d); $('log').scrollTop = $('log').scrollHeight;
    while ($('log').children.length > 80) $('log').firstChild.remove();
  }
  const fase = f => { if (f !== estado.fase) { estado.fase = f; actualizarAviso(); } };

  // ---------------- Oído: micrófono + detector de voz ----------------
  async function iniciarAudio() {
    if (!window.isSecureContext) throw new Error('El micrófono necesita HTTPS (o localhost).');
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const proc = ctx.createScriptProcessor(2048, 1, 1);
    ctx.createMediaStreamSource(stream).connect(proc);
    proc.connect(ctx.destination); // sin esto no se dispara onaudioprocess; la salida va en silencio
    proc.onaudioprocess = e => alimentar(new Float32Array(e.inputBuffer.getChannelData(0)));
  }

  function alimentar(datos) {
    if (!activo || sintetizando) return; // mientras Aurora habla no se oye a sí misma
    const sr = ctx.sampleRate, dt = datos.length / sr;
    const nivel = A.rms(datos);
    estado.nivel = nivel;
    const fuerte = nivel > umbral;
    const e = escucha;

    if (!e || !e.hablando) {
      if (!fuerte) { ruido = ruido * 0.98 + nivel * 0.02; umbral = Math.max(MIN_UMBRAL, ruido * 4); }
      pre.push(datos); preDur += dt;
      while (preDur > PRE_MAX && pre.length > 1) preDur -= pre.shift().length / sr;
      if (!e) return;
      if (!fuerte) {
        e.esperado += dt;
        if (e.max && e.esperado >= e.max) { escucha = null; e.res(''); }
        return;
      }
      e.hablando = true; e.audio = pre; e.dur = preDur; e.silencio = 0;
      pre = []; preDur = 0;
      fase('escuchando');
      return;
    }
    e.audio.push(datos); e.dur += dt;
    // Histéresis: para contar silencio basta un nivel más bajo que para empezar a hablar
    e.silencio = nivel > umbral * 0.6 ? 0 : e.silencio + dt;
    if (e.silencio >= SILENCIO_FIN || e.dur >= MAX_SEG) cerrar(e);
  }

  async function cerrar(e) {
    escucha = null;
    fase('transcribiendo');
    if (e.dur < 0.4) return e.res(''); // ruido corto
    try { e.res(await transcribir(A.aWav([A.a16k(e.audio, ctx.sampleRate)], 16000))); } // 16 kHz: 3 veces menos datos
    catch (err) { log('[stt] ' + err.message, 'sis'); e.res(''); }
  }

  /** Espera una frase y devuelve su texto ('' si no hubo voz en `max` segundos; sin `max`, espera sin límite). */
  function escuchar(max) {
    if (!activo) return Promise.resolve('');
    return new Promise(res => {
      escucha = { res, max, esperado: 0, hablando: false, audio: [], dur: 0, silencio: 0 };
      fase('esperando');
    });
  }

  async function transcribir(wav) {
    let init;
    if (DIRECTO) { // directo a Groq: multipart
      const fd = new FormData();
      fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'a.wav');
      fd.append('model', 'whisper-large-v3-turbo');
      fd.append('language', 'es'); // sin "prompt": con ruido Whisper lo repetía como si lo hubieras dicho
      init = { headers: { Authorization: 'Bearer ' + cfg.key }, body: fd };
    } else { // por el reenvío de Vercel: el WAV va crudo y la función arma el multipart (Vercel lo corrompía)
      init = { headers: { Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/octet-stream' }, body: wav };
    }
    const r = await fetch(URL_AUDIO, { method: 'POST', ...init });
    if (!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0, 150));
    const txt = (await r.json()).text.trim();
    if (A.esAlucinacion(txt)) { log('(ruido ignorado: «' + txt + '»)'); return ''; }
    return txt;
  }

  // ---------------- Cerebro ----------------
  async function pensar(texto) {
    const tutor = A.esTutor(texto);
    if (tutor) log('[modo tutor]');
    historial.push({ role: 'user', content: texto });
    if (historial.length > 20) historial.splice(0, historial.length - 20);
    const fecha = new Date().toLocaleString('es', { dateStyle: 'full', timeStyle: 'short' });
    const r = await fetch(URL_CHAT, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.modelo,
        messages: [{ role: 'system', content: A.PERSONALIDAD + (tutor ? A.MODO_TUTOR : '') + `\nFecha y hora actual: ${fecha}.` },
          ...historial],
        tools: [{ type: 'browser_search' }], // búsqueda web integrada de Groq (gpt-oss)
        temperature: 0.5, max_tokens: tutor ? 2500 : 1000, reasoning_effort: 'low',
      }),
    });
    if (!r.ok) { const e = new Error(r.status + ' ' + (await r.text()).slice(0, 150)); e.status = r.status; throw e; }
    const txt = A.limpiarCitas((await r.json()).choices[0].message.content || '').trim()
      || 'No logré obtener una respuesta.';
    historial.push({ role: 'assistant', content: txt });
    return txt;
  }

  // ---------------- Voz (síntesis del navegador) ----------------
  function vozElegida() {
    const vs = speechSynthesis.getVoices();
    return vs.find(v => v.name === cfg.voz) || null; // null = voz por defecto para es-MX
  }

  function hablar(texto) {
    texto = A.limpiarParaVoz(texto).trim();
    if (!texto) return Promise.resolve();
    log('Aurora: ' + texto, 'aurora');
    fase('hablando'); sintetizando = true; estado.nivel = 0;
    const trozos = A.trocear(texto);
    return new Promise(res => {
      let i = 0;
      const fin = () => setTimeout(() => { sintetizando = false; pre = []; preDur = 0; res(); }, 350);
      const siguiente = () => {
        if (i >= trozos.length || !activo) return fin();
        const u = new SpeechSynthesisUtterance(trozos[i++]);
        const v = vozElegida();
        u.lang = v ? v.lang : 'es-MX'; if (v) u.voice = v;
        u.rate = 1.05;
        u.onend = u.onerror = siguiente;
        speechSynthesis.speak(u);
      };
      siguiente();
    });
  }

  // ---------------- Flujo de conversación ----------------
  const flujo = A.crearFlujo({
    wake: 'aurora', escuchar, hablar, pensar, log, fase,
    recordar: (u, a) => historial.push({ role: 'user', content: u }, { role: 'assistant', content: a }),
    recopilando: v => { estado.recopilando = v; },
    activo: () => activo,
  });

  // ---------------- Iniciar / detener ----------------
  async function pedirWakeLock() {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
  }
  document.addEventListener('visibilitychange', () => { if (activo && !document.hidden) pedirWakeLock(); });

  // ---------------- Permiso para seguir escuchando (app instalada) ----------------
  // Una web no puede escuchar «por debajo» del sistema: lo máximo es pedir permiso y avisar a Android de que
  // la app está activa (notificación fija + sesión de medios), lo que reduce que la congele al salir de ella.
  const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let silencio = null; // <audio> en bucle y sin sonido

  function preguntarPermisos() {
    return new Promise(res => {
      const d = $('dlgPermisos');
      d.addEventListener('close', () => res(d.returnValue === 'si'), { once: true });
      d.returnValue = ''; d.showModal();
    });
  }
  // Se llama directamente desde el clic en «Permitir» (los permisos exigen un gesto del usuario)
  $('permitir').onclick = async () => {
    try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch { /* sin notificaciones */ }
    try { await navigator.storage?.persist?.(); } catch { /* opcional */ }
  };
  async function ajustarPermisos() { LS.set('aurora_permisos', (await preguntarPermisos()) ? 'si' : 'no'); }

  // Notificación fija con el estado en vivo: el indicador que siempre se ve en la barra de Android
  const TEXTO_AVISO = { esperando: 'Esperando «Aurora»…', escuchando: 'Te estoy escuchando…',
    transcribiendo: 'Procesando lo que dijiste…', pensando: 'Pensando…', hablando: 'Hablando…' };
  async function actualizarAviso() {
    if (!activo || LS.get('aurora_permisos') !== 'si' || !('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      (await navigator.serviceWorker.ready).showNotification('Aurora está activa', {
        body: TEXTO_AVISO[estado.fase] || '', tag: 'aurora-activa', requireInteraction: true, silent: true, icon: 'icon-192.png',
      });
    } catch { /* la notificación es opcional */ }
  }

  async function mantenerActiva() {
    if (LS.get('aurora_permisos') !== 'si') return;
    actualizarAviso();
    try {
      silencio = new Audio(URL.createObjectURL(new Blob([A.aWav([new Float32Array(8000)], 8000)], { type: 'audio/wav' })));
      silencio.loop = true; await silencio.play();
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: 'Aurora', artist: 'Escuchando…',
          artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
        navigator.mediaSession.setActionHandler('pause', () => detener());
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch { /* sin reproducción en segundo plano */ }
  }
  async function dejarDeMantener() {
    silencio?.pause(); silencio = null;
    try { (await (await navigator.serviceWorker.ready).getNotifications({ tag: 'aurora-activa' })).forEach(n => n.close()); } catch { /* nada */ }
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
  }
  navigator.serviceWorker?.register('sw.js').catch(() => { /* sin service worker */ });

  async function iniciar() {
    if (!cfg.key) { log('Primero pega tu clave de Groq en Ajustes (⚙).'); abrirAjustes(); return; }
    if (instalada() && LS.get('aurora_permisos') === null) await ajustarPermisos(); // solo la primera vez
    try { await iniciarAudio(); } catch (e) { log('No pude usar el micrófono: ' + e.message); return; }
    speechSynthesis.speak(new SpeechSynthesisUtterance('')); // desbloquea la voz en móviles
    activo = true; $('btn').textContent = 'Detener'; $('btn').classList.add('on');
    await ctx.resume(); pedirWakeLock(); mantenerActiva(); prepararFlotante();
    log('[micro] ajustando al ruido ambiente… (silencio 1 s)');
    await flujo.bucle();
  }

  function detener() {
    activo = false;
    if (escucha) { const e = escucha; escucha = null; e.res(''); }
    speechSynthesis.cancel(); dejarDeMantener();
    stream?.getTracks().forEach(t => t.stop()); ctx?.close(); wakeLock?.release?.();
    stream = ctx = wakeLock = null;
    estado.nivel = 0; fase('esperando'); estado.recopilando = false;
    $('btn').textContent = 'Activar Aurora'; $('btn').classList.remove('on');
    log('Aurora detenida.');
  }

  $('btn').onclick = () => (activo ? detener() : iniciar());

  // ---------------- Ajustes ----------------
  function llenarVoces() {
    const sel = $('voz'), vs = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('es'));
    sel.innerHTML = '<option value="">Automática (es-MX)</option>' +
      vs.map(v => `<option value="${v.name}">${v.name} (${v.lang})</option>`).join('');
    sel.value = cfg.voz;
  }
  speechSynthesis.onvoiceschanged = llenarVoces; llenarVoces();
  function abrirAjustes() { $('key').value = cfg.key; $('modelo').value = cfg.modelo; llenarVoces(); $('dlg').showModal(); }
  $('ajustes').onclick = abrirAjustes;
  $('guardar').onclick = () => {
    cfg.key = $('key').value.trim(); cfg.modelo = $('modelo').value.trim() || 'openai/gpt-oss-120b'; cfg.voz = $('voz').value;
    LS.set('aurora_key', cfg.key); LS.set('aurora_modelo', cfg.modelo); LS.set('aurora_voz', cfg.voz);
  };
  $('permisos').onclick = () => { $('dlg').close(); ajustarPermisos(); };
  $('probar').onclick = () => {
    const u = new SpeechSynthesisUtterance('Hola, soy Aurora. ¿Qué vamos a hacer hoy?');
    const v = speechSynthesis.getVoices().find(x => x.name === $('voz').value);
    u.lang = v ? v.lang : 'es-MX'; if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  };

  // ---------------- Interfaz: orbe animado (equivale a dev/gui.py) ----------------
  const FASES = {
    esperando: ['ESPERANDO  ·  DI «AURORA»', '#00b8d4', 0.5],
    escuchando: ['TE ESCUCHO', '#00ff9c', 1.6],
    transcribiendo: ['PROCESANDO', '#ffb300', 4.0],
    pensando: ['PENSANDO', '#ffb300', 4.0],
    hablando: ['HABLANDO', '#7c8cff', 2.4],
  };
  const BG = '#050b14', DIM = '#17304a', ALERTA = '#ff3355', TICKS = 72, CX = 250, CY = 175;
  const g = $('orbe').getContext('2d');
  const logo = new Image(); logo.src = 'logo.png';
  const mezcla = (a, b, t) => {
    const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    return '#' + p(a).map((x, i) => Math.round(x + (p(b)[i] - x) * t).toString(16).padStart(2, '0')).join('');
  };
  const escala = x => Math.min(1, Math.sqrt(x / 0.05));
  const anim = { ang: 0, t: 0, nivel: 0 };

  function arco(r, ini, ext, color, ancho) {
    g.beginPath(); g.arc(CX, CY, r, ini * Math.PI / 180, (ini + ext) * Math.PI / 180);
    g.strokeStyle = color; g.lineWidth = ancho; g.stroke();
  }
  function disco(r, relleno, borde, ancho = 1) {
    g.beginPath(); g.arc(CX, CY, Math.max(r, 0), 0, 2 * Math.PI);
    if (relleno) { g.fillStyle = relleno; g.fill(); }
    if (borde) { g.strokeStyle = borde; g.lineWidth = ancho; g.stroke(); }
  }

  function infoFase() { // [texto, color, velocidad de giro] del estado actual
    if (!activo) return ['TOCA «ACTIVAR AURORA»', '#4f7a90', 0.3];
    if (estado.fase === 'esperando' && estado.recopilando) return ['ESCUCHANDO  ·  DI «HAZLO» O HAZ UNA PAUSA', '#00ff9c', 1.0];
    return FASES[estado.fase] || FASES.esperando;
  }

  // ---------------- Ventana flotante (Picture-in-Picture) ----------------
  // Un <video> alimentado por un canvas con el orbe de Aurora: al salir de la app, el sistema lo muestra
  // como una ventana flotante con el estado (escuchando, pensando, hablando…). Solo si el navegador lo permite.
  const pipCanvas = document.createElement('canvas'); pipCanvas.width = 500; pipCanvas.height = 350;
  const pg = pipCanvas.getContext('2d');
  let videoListo = false;

  function pintarFlotante() { // con setInterval (no requestAnimationFrame, que se detiene en segundo plano)
    if (!videoListo) return;
    const [texto, col] = infoFase(), t = Date.now() / 1000, a = t * 90, cx = 250, cy = 150, R = 70 + 8 * Math.sin(t * 3);
    pg.fillStyle = BG; pg.fillRect(0, 0, 500, 350);
    for (let i = 9; i > 0; i--) { pg.beginPath(); pg.arc(cx, cy, R + i * 8, 0, 2 * Math.PI); pg.fillStyle = mezcla(BG, col, 0.035 * (10 - i)); pg.fill(); }
    pg.beginPath(); pg.arc(cx, cy, R, 0, 2 * Math.PI); pg.fillStyle = mezcla(BG, col, 0.85); pg.fill();
    pg.strokeStyle = col; pg.lineWidth = 3; pg.stroke();
    for (let k = 0; k < 3; k++) {
      pg.beginPath(); pg.arc(cx, cy, 120, (a + k * 120) * Math.PI / 180, (a + k * 120 + 70) * Math.PI / 180);
      pg.lineWidth = 5; pg.stroke();
    }
    pg.fillStyle = col; pg.font = '600 26px system-ui, sans-serif'; pg.textAlign = 'center';
    pg.fillText(texto.split('·')[0].trim(), cx, 322);
  }
  setInterval(pintarFlotante, 200);

  async function prepararFlotante() {
    if (!document.pictureInPictureEnabled || videoListo) return;
    const v = $('flotante');
    try {
      v.srcObject = pipCanvas.captureStream(10); v.muted = true; await v.play(); videoListo = true;
      // El sistema puede abrir la ventana solo al salir de la app (si el navegador lo admite)
      navigator.mediaSession?.setActionHandler('enterpictureinpicture', () => v.requestPictureInPicture().catch(() => {}));
    } catch { /* sin ventana flotante */ }
  }
  async function flotar() { // botón ⧉: abre o cierra la ventana flotante
    try {
      if (document.pictureInPictureElement) return await document.exitPictureInPicture();
      await prepararFlotante();
      await $('flotante').requestPictureInPicture();
      log('[flotante] Ventana flotante abierta: ya puedes salir de la app.');
    } catch (e) { log('No pude abrir la ventana flotante: ' + e.message); }
  }
  if (document.pictureInPictureEnabled) { $('flotar').hidden = false; $('flotar').onclick = flotar; }

  function dibujar() {
    const [texto, col, vel] = infoFase();
    anim.ang = (anim.ang + vel) % 360; anim.t += 0.12;
    const { ang, t } = anim;
    const objetivo = ['pensando', 'transcribiendo', 'hablando'].includes(estado.fase)
      ? 0.35 + 0.3 * Math.sin(t * 2.2) ** 2 : escala(estado.nivel);
    anim.nivel += (objetivo - anim.nivel) * 0.35;
    const lvl = activo ? anim.nivel : 0;

    g.clearRect(0, 0, 500, 350);
    const umbralTick = Math.floor(escala(umbral) * TICKS), encendidas = Math.floor(lvl * TICKS);
    for (let i = 0; i < TICKS; i++) { // medidor circular de volumen
      const a = (-90 + i * 360 / TICKS) * Math.PI / 180, largo = i === umbralTick ? 18 : 10, on = i < encendidas;
      g.beginPath();
      g.moveTo(CX + Math.cos(a) * (150 - largo), CY + Math.sin(a) * (150 - largo));
      g.lineTo(CX + Math.cos(a) * 150, CY + Math.sin(a) * 150);
      g.strokeStyle = i === umbralTick ? ALERTA : on ? col : DIM; g.lineWidth = on ? 3 : 2; g.stroke();
    }
    for (let k = 0; k < 3; k++) arco(118, ang + k * 120, 70, col, 3);
    for (let k = 0; k < 2; k++) arco(102, -ang * 1.4 + k * 180, 40, mezcla(BG, col, 0.55), 1);
    disco(88, null, DIM);
    const radio = 40 + lvl * 24 + 2.5 * Math.sin(t);
    for (let i = 9; i > 0; i--) disco(radio + i * 5, mezcla(BG, col, 0.035 * (10 - i))); // brillo del color de la fase
    if (logo.complete && logo.naturalWidth) { // el logo es el núcleo: late con la voz
      g.save(); g.beginPath(); g.arc(CX, CY, radio, 0, 2 * Math.PI); g.clip();
      g.drawImage(logo, CX - radio, CY - radio, radio * 2, radio * 2); g.restore();
      disco(radio, null, col, 2);
    } else { disco(radio, mezcla(BG, col, 0.85), col, 2); }

    $('estado').textContent = texto; $('estado').style.color = col;
    requestAnimationFrame(dibujar);
  }
  dibujar();

  if (!cfg.key) log('Bienvenida. Pulsa ⚙ y pega tu clave de Groq para empezar.');
})();
