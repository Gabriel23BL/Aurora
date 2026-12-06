/* Habla: síntesis de voz del navegador (equivale a dev/aurora/adaptadores/voz_edge.py). */
import { cfg, estado, setFase } from '../modelo/estado.js';
import { limpiarParaVoz, trocear } from '../modelo/reglas.js';

export const vocesEs = () => speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('es'));
const vozPorNombre = nombre => speechSynthesis.getVoices().find(v => v.name === nombre) || null; // null = por defecto (es-MX)

function utterance(texto, nombreVoz) {
  const u = new SpeechSynthesisUtterance(texto), v = vozPorNombre(nombreVoz);
  u.lang = v ? v.lang : 'es-MX'; if (v) u.voice = v;
  return u;
}

/** Prueba una voz de los ajustes (sin pasar por la conversación). */
export function probarVoz(nombreVoz) {
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance('Hola, soy Aurora. ¿Qué vamos a hacer hoy?', nombreVoz));
}
export const desbloquearVoz = () => speechSynthesis.speak(new SpeechSynthesisUtterance('')); // necesario en móviles
export const cancelarVoz = () => speechSynthesis.cancel();

export function crearVoz({ log, mic }) {
  function hablar(texto) {
    texto = limpiarParaVoz(texto).trim();
    if (!texto) return Promise.resolve();
    log('Aurora: ' + texto, 'aurora');
    setFase('hablando'); mic.pausar(); estado.nivel = 0;
    const trozos = trocear(texto);
    return new Promise(res => {
      let i = 0;
      const fin = () => setTimeout(() => { mic.reanudar(); res(); }, 350);
      const siguiente = () => {
        if (i >= trozos.length || !estado.activo) return fin();
        const u = utterance(trozos[i++], cfg.voz);
        u.rate = 1.05;
        u.onend = u.onerror = siguiente;
        speechSynthesis.speak(u);
      };
      siguiente();
    });
  }
  return { hablar };
}
