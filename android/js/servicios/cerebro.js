/* Cerebro: arma la petición al modelo con la personalidad y el historial (equivale a dev/aurora/adaptadores/cerebro_groq.py). */
import { cfg, historial } from '../modelo/estado.js';
import { PERSONALIDAD, MODO_TUTOR, MODO_DOCUMENTO, HERRAMIENTA_DOCUMENTO } from '../modelo/personalidad.js';
import { esTutor, pideDocumento, limpiarCitas } from '../modelo/reglas.js';
import { chat } from './groq.js';

export async function pensar(texto, log, entregar) {
  // También cuenta si Aurora acaba de preguntar algo sobre un documento pedido (el tema, el formato…)
  const [antes, pregunta] = historial.slice(-2);
  const documento = pideDocumento(texto) || (!!pregunta?.content.endsWith('?') && pideDocumento(antes.content));
  const tutor = !documento && esTutor(texto);
  if (tutor) log('[modo tutor]');
  historial.push({ role: 'user', content: texto });
  if (historial.length > 20) historial.splice(0, historial.length - 20);
  const fecha = new Date().toLocaleString('es', { dateStyle: 'full', timeStyle: 'short' });
  const r = await chat({
    model: cfg.modelo,
    messages: [{ role: 'system', content: PERSONALIDAD + (tutor ? MODO_TUTOR : '') + (documento ? MODO_DOCUMENTO : '') + (cfg.nombre ? `\nEl usuario se llama ${cfg.nombre}: llámalo por su nombre de vez en cuando, sin abusar.` : '')
      + `\nFecha y hora actual: ${fecha}.` }, ...historial],
    // búsqueda web integrada de Groq (gpt-oss); al pedir un documento se cambia por la herramienta que lo crea
    tools: documento ? [HERRAMIENTA_DOCUMENTO] : [{ type: 'browser_search' }],
    temperature: 0.5, max_tokens: documento ? 4000 : tutor ? 2500 : 1000, reasoning_effort: 'low',
  });
  const mensaje = r.choices[0].message, llamada = mensaje.tool_calls?.[0];
  let txt = limpiarCitas(mensaje.content || '').trim() || 'No logré obtener una respuesta.';
  if (llamada?.function.name === 'crear_documento') {
    let doc;
    try { doc = JSON.parse(llamada.function.arguments); } catch { /* cortado a medias */ }
    if (doc?.titulo && doc?.contenido) {
      await entregar(doc, log);
      txt = `Listo, preparé tu documento «${doc.titulo}». Toca el botón para descargarlo.`;
    } else txt = 'No pude terminar el documento. Pídemelo un poco más corto.';
  }
  historial.push({ role: 'assistant', content: txt });
  return txt;
}
