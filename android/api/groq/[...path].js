// Reenvía las peticiones de la app a Groq. Así el móvil solo necesita llegar a este dominio de Vercel
// (algunas redes bloquean api.groq.com). La clave NO se guarda aquí: viaja en la cabecera Authorization
// que manda cada dispositivo.
const PERMITIDAS = ['chat/completions', 'audio/transcriptions'];

module.exports = async (req, res) => {
  const ruta = [].concat(req.query.path || []).join('/');
  if (req.method !== 'POST' || !PERMITIDAS.includes(ruta)) return res.status(404).json({ error: 'ruta no permitida' });
  try {
    const b = req.body; // JSON ya interpretado, o el cuerpo crudo (audio multipart) como Buffer
    const r = await fetch('https://api.groq.com/openai/v1/' + ruta, {
      method: 'POST',
      headers: {
        authorization: req.headers.authorization || '',
        'content-type': req.headers['content-type'] || 'application/json',
      },
      body: Buffer.isBuffer(b) || typeof b === 'string' ? b : JSON.stringify(b),
    });
    res.status(r.status).setHeader('content-type', r.headers.get('content-type') || 'application/json');
    res.send(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    res.status(502).json({ error: { message: 'No se pudo contactar con Groq: ' + e.message } });
  }
};
