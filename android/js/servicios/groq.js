/* Cliente de Groq (red). Publicada en Vercel se pasa por /api/groq/…, que reenvía a Groq; en localhost se llama directo. */
import { cfg } from '../modelo/estado.js';

const DIRECTO = ['localhost', '127.0.0.1'].includes(location.hostname);
const URL_CHAT = DIRECTO ? 'https://api.groq.com/openai/v1/chat/completions' : '/api/groq/chat';
const URL_AUDIO = DIRECTO ? 'https://api.groq.com/openai/v1/audio/transcriptions' : '/api/groq/audio';

/** Transcribe un WAV con Whisper y devuelve el texto. */
export async function transcribir(wav) {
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
  return (await r.json()).text.trim();
}

/** Pide una respuesta al modelo. Si falla, lanza un Error con `status` (el flujo decide si reintenta). */
export async function chat(cuerpo) {
  const r = await fetch(URL_CHAT, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) { const e = new Error(r.status + ' ' + (await r.text()).slice(0, 150)); e.status = r.status; throw e; }
  return r.json();
}
