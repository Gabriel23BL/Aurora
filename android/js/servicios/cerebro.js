/* Cerebro: arma la petición al modelo con la personalidad y el historial (equivale a dev/aurora/adaptadores/cerebro_groq.py). */
import { cfg, historial } from '../modelo/estado.js';
import { PERSONALIDAD, MODO_TUTOR } from '../modelo/personalidad.js';
import { esTutor, limpiarCitas } from '../modelo/reglas.js';
import { chat } from './groq.js';

export async function pensar(texto, log) {
  const tutor = esTutor(texto);
  if (tutor) log('[modo tutor]');
  historial.push({ role: 'user', content: texto });
  if (historial.length > 20) historial.splice(0, historial.length - 20);
  const fecha = new Date().toLocaleString('es', { dateStyle: 'full', timeStyle: 'short' });
  const r = await chat({
    model: cfg.modelo,
    messages: [{ role: 'system', content: PERSONALIDAD + (tutor ? MODO_TUTOR : '') + (cfg.nombre ? `\nEl usuario se llama ${cfg.nombre}: llámalo por su nombre de vez en cuando, sin abusar.` : '')
      + `\nFecha y hora actual: ${fecha}.` }, ...historial],
    tools: [{ type: 'browser_search' }], // búsqueda web integrada de Groq (gpt-oss)
    temperature: 0.5, max_tokens: tutor ? 2500 : 1000, reasoning_effort: 'low',
  });
  const txt = limpiarCitas(r.choices[0].message.content || '').trim() || 'No logré obtener una respuesta.';
  historial.push({ role: 'assistant', content: txt });
  return txt;
}
