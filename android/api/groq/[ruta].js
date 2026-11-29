// Reenvía las peticiones de la app a Groq. Así el móvil solo necesita llegar a este dominio de Vercel
// (algunas redes bloquean api.groq.com). La clave NO se guarda aquí: viaja en la cabecera Authorization
// que manda cada dispositivo.
// Rutas de un solo nivel (/api/groq/chat y /api/groq/audio): Vercel no enruta bien las de dos niveles.
const URL_GROQ = 'https://api.groq.com/openai/v1/';

module.exports = async (req, res) => {
  const ruta = req.query.ruta;
  if (req.method !== 'POST' || !['chat', 'audio'].includes(ruta)) return res.status(404).json({ error: 'ruta no permitida' });
  try {
    const headers = { authorization: req.headers.authorization || '' };
    let destino, body;
    if (ruta === 'chat') {
      destino = 'chat/completions';
      headers['content-type'] = 'application/json';
      body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    } else {
      // El WAV llega crudo (application/octet-stream -> Buffer) y aquí se arma el multipart que pide Groq:
      // reenviar el multipart tal cual llegaba corrupto en Vercel ("multipart: NextPart: EOF").
      destino = 'audio/transcriptions';
      body = new FormData();
      body.append('file', new Blob([req.body], { type: 'audio/wav' }), 'a.wav');
      body.append('model', 'whisper-large-v3-turbo');
      body.append('language', 'es');
    }
    const r = await fetch(URL_GROQ + destino, { method: 'POST', headers, body });
    res.status(r.status).setHeader('content-type', r.headers.get('content-type') || 'application/json');
    res.send(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    res.status(502).json({ error: { message: 'No se pudo contactar con Groq: ' + e.message } });
  }
};
