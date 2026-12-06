/* Oído: micrófono + detector de voz + transcripción (equivale a dev/aurora/adaptadores/oido_whisper.py). */
import { estado, setFase } from '../modelo/estado.js';
import { rms, a16k, aWav } from '../modelo/audio.js';
import { esAlucinacion } from '../modelo/reglas.js';
import { transcribir } from './groq.js';

// Parámetros de escucha (equivalen a los de dev/aurora/adaptadores/oido_whisper.py)
const MIN_UMBRAL = 0.006, SILENCIO_FIN = 1.6, MAX_SEG = 25, PRE_MAX = 1.0;

export function crearMicrofono({ log }) {
  let ctx = null, stream = null;
  let umbral = 0.01, ruido = 0.002;     // umbral de voz: se adapta al ruido ambiente
  let escucha = null;                   // petición de escucha en curso
  let pre = [], preDur = 0;             // últimos ~1 s de audio, para no cortar el inicio de la frase
  let sintetizando = false;             // mientras Aurora habla no se oye a sí misma

  async function iniciar() {
    if (!window.isSecureContext) throw new Error('El micrófono necesita HTTPS (o localhost).');
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const proc = ctx.createScriptProcessor(2048, 1, 1);
    ctx.createMediaStreamSource(stream).connect(proc);
    proc.connect(ctx.destination); // sin esto no se dispara onaudioprocess; la salida va en silencio
    proc.onaudioprocess = e => alimentar(new Float32Array(e.inputBuffer.getChannelData(0)));
    await ctx.resume();
  }

  function detener() {
    if (escucha) { const e = escucha; escucha = null; e.res(''); }
    stream?.getTracks().forEach(t => t.stop()); ctx?.close();
    stream = ctx = null;
  }

  function alimentar(datos) {
    if (!estado.activo || sintetizando) return;
    const sr = ctx.sampleRate, dt = datos.length / sr;
    const nivel = rms(datos);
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
      setFase('escuchando');
      return;
    }
    e.audio.push(datos); e.dur += dt;
    // Histéresis: para contar silencio basta un nivel más bajo que para empezar a hablar
    e.silencio = nivel > umbral * 0.6 ? 0 : e.silencio + dt;
    if (e.silencio >= SILENCIO_FIN || e.dur >= MAX_SEG) cerrar(e);
  }

  async function cerrar(e) {
    escucha = null;
    setFase('transcribiendo');
    if (e.dur < 0.4) return e.res(''); // ruido corto
    try {
      const txt = await transcribir(aWav([a16k(e.audio, ctx.sampleRate)], 16000)); // 16 kHz: 3 veces menos datos
      if (esAlucinacion(txt)) { log('(ruido ignorado: «' + txt + '»)'); return e.res(''); }
      e.res(txt);
    } catch (err) { log('[stt] ' + err.message, 'sis'); e.res(''); }
  }

  /** Espera una frase y devuelve su texto ('' si no hubo voz en `max` segundos; sin `max`, espera sin límite). */
  function escuchar(max) {
    if (!estado.activo) return Promise.resolve('');
    return new Promise(res => {
      escucha = { res, max, esperado: 0, hablando: false, audio: [], dur: 0, silencio: 0 };
      setFase('esperando');
    });
  }

  return {
    iniciar, detener, escuchar,
    get umbral() { return umbral; },
    pausar() { sintetizando = true; },                                  // Aurora va a hablar
    reanudar() { sintetizando = false; pre = []; preDur = 0; },         // Aurora terminó: descarta lo que oyó de sí misma
  };
}
