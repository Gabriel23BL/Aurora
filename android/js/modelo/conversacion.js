/* Flujo de conversación (equivale a dev/aurora/dominio/conversacion.py). Solo conoce el objeto `io` que le pasa el
   controlador: { escuchar(esperaMax)->Promise<string>, hablar(t), pensar(t)->Promise<string>, recordar(u,a),
   log(texto, clase), fase(nombre), recopilando(bool), activo()->bool, wake }. */
import { LIMPIAR, norm, quitarCierre, buscarWake, quitarWake, esSaludo, saludo, esElogio, AGRADECIMIENTO, clasificar,
  respuestaPendiente, DESPEDIDAS, CONTINUAR, elegir, esAcuse, DE_NADA } from './reglas.js';

// ---- Flujo de conversación (equivale al bucle de dev/main.py) ----
// io: { escuchar(esperaMax)->Promise<string>, hablar(t), pensar(t)->Promise<string>, recordar(u,a),
//       log(texto, clase), fase(nombre), recopilando(bool), activo()->bool, wake }
export const PAUSA = 0.3;      // s extra de silencio tras cerrar una frase (+1.6 s de VAD + transcripción ≈ 2-3 s)
export function crearFlujo(io) {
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
    else if (esAcuse(texto)) {
      const frase = elegir(DE_NADA);
      io.recordar(texto, frase);
      await io.hablar(frase);
    }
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
