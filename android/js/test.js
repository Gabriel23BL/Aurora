// Prueba rápida del modelo (lógica pura):  node js/test.js
import assert from 'assert';
import * as reglas from './modelo/reglas.js';
import * as audio from './modelo/audio.js';
import * as conversacion from './modelo/conversacion.js';
import * as documentos from './modelo/documentos.js';

const A = { ...reglas, ...audio, ...conversacion, ...documentos };

// Documentos
for (const s of ['Hazme un informe', 'pásalo a PDF', 'un trabajo sobre el agua', 'en Word']) assert(A.pideDocumento(s), s);
for (const s of ['qué hora es', 'voy al trabajo', 'dime el clima']) assert(!A.pideDocumento(s), s);
assert.deepStrictEqual(A.bloques('T', '# T\n## A\n- **b**\n\nc'), [{ nivel: 2, texto: 'A' }, { nivel: 'lista', texto: 'b' }, { nivel: 0, texto: 'c' }]);
assert.strictEqual(A.nombreArchivo('a/b: ¿c?.'), 'a b ¿c');
assert.strictEqual(Buffer.from(A.crearDocx('T', 'x').slice(0, 2)).toString(), 'PK');

// Cierres, saludos, tutor, confirmación
assert.deepStrictEqual(A.quitarCierre('Qué hora es en Tokio, hazlo.'), ['Qué hora es en Tokio', true]);
assert.deepStrictEqual(A.quitarCierre('ESO ES TODO'), ['', true]);
assert.deepStrictEqual(A.quitarCierre('Háblame del clima'), ['Háblame del clima', false]);
for (const s of ['hola', 'Hola, buenos días', 'buenas tardes', 'Hola Aurora, ¿qué tal?', 'hola, hazlo']) assert(A.esSaludo(s), s);
for (const s of ['hola, qué hora es', 'dime el clima', 'qué tal el clima en Madrid', '']) assert(!A.esSaludo(s), s);
for (const s of ['Necesito que me expliques', 'Enséñame a cocinar', 'cómo se hace arroz']) assert(A.esTutor(s), s);
for (const s of ['qué hora es', 'dime el clima']) assert(!A.esTutor(s), s);
assert.strictEqual(A.clasificar('Sí.').tipo, 'si');
assert.strictEqual(A.clasificar('Eso es').tipo, 'si');
assert.deepStrictEqual(A.clasificar('No, agrega el clima'), { tipo: 'no', resto: 'agrega el clima' });
assert.deepStrictEqual(A.clasificar('No.'), { tipo: 'no', resto: '' });
assert.strictEqual(A.clasificar('y también el clima').tipo, 'otro');
assert.strictEqual(A.limpiarParaVoz('Hoy hay sol【1†L10-L14】 mira https://x.com **ya**'), 'Hoy hay sol mira ya');
assert.strictEqual(A.limpiarParaVoz('Hace 25 °C 😀 y 40% de humedad\n- sol'), 'Hace 25 grados centígrados y 40 por ciento de humedad. sol');

// Escucha: alucinaciones de Whisper y palabra clave tolerante
for (const s of ['Gracias por ver el video.', 'Subtítulos realizados por la comunidad de Amara.org', '.', 'sí sí sí sí sí', 'Suscríbete al canal']) assert(A.esAlucinacion(s), s);
for (const s of ['qué hora es', 'gracias', 'hasta luego Aurora, dime el clima', 'Aurora']) assert(!A.esAlucinacion(s), s);
for (const s of ['Aurora, hola', 'Aurara, qué hora es', 'oye Aurola dime algo', 'Arora hola', 'AURORA']) assert(A.buscarWake(s, 'aurora'), s);
for (const s of ['ahora mismo', 'la hora', 'oro puro', 'dime el clima']) assert(!A.buscarWake(s, 'aurora'), s);
assert.deepStrictEqual(A.buscarWake('Hola Aurola, ¿qué hora es?', 'aurora'), { i: 5, len: 6 });
assert.strictEqual(A.quitarWake('Aurora, y el clima', 'aurora'), 'y el clima');
assert.strictEqual(A.quitarWake('dime de Aurora', 'aurora'), 'dime de Aurora');
assert(A.trocear('Uno. Dos. Tres.', 8).length >= 2);
const wav = new DataView(A.aWav([new Float32Array([0, 1, -1])], 16000));
assert.strictEqual(wav.byteLength, 44 + 6);
assert.strictEqual(wav.getUint32(24, true), 16000);

const dec = A.a16k([new Float32Array(48000).fill(0.5)], 48000);
assert.strictEqual(dec.length, 16000); assert(Math.abs(dec[100] - 0.5) < 1e-6);
assert.strictEqual(A.a16k([new Float32Array(100), new Float32Array(100)], 44100).length, Math.floor(200 / (44100 / 16000)));

// Flujo con voz simulada
function simular(entradas) {
  const it = entradas[Symbol.iterator](), dicho = [];
  const io = {
    wake: 'aurora', dicho, respondidas: [],
    escuchar: async () => { const n = it.next(); return n.done ? '' : n.value; },
    hablar: async t => { dicho.push(t); },
    pensar: async t => { io.respondidas.push(t); return 'respuesta'; },
    recordar() {}, log() {}, fase() {}, recopilando() {}, activo: () => true,
  };
  return io;
}
(async () => {
  // pausa -> "¿Esa es tu pregunta?" -> sí
  let io = simular(['', 'Sí']);
  assert.strictEqual(await A.crearFlujo(io).recoger('qué hora es en Tokio'), 'qué hora es en Tokio');
  assert.deepStrictEqual(io.dicho, ['¿Esa es tu pregunta?']);
  // no -> qué más -> añade -> pausa -> sí
  io = simular(['', 'No', 'y también el clima', '', 'Sí']);
  assert.strictEqual(await A.crearFlujo(io).recoger('hora en Tokio'), 'hora en Tokio y también el clima');
  assert.deepStrictEqual(io.dicho, ['¿Esa es tu pregunta?', 'Cuéntame, ¿qué más le agregamos a tu pregunta?', '¿Esa es tu pregunta?']);
  // «hazlo» cierra sin preguntar
  io = simular(['y el clima, hazlo']);
  assert.strictEqual(await A.crearFlujo(io).recoger('hora en Tokio'), 'hora en Tokio y el clima');
  assert.deepStrictEqual(io.dicho, []);
  // saludo inmediato, sin pasar por el modelo
  io = simular([]);
  await A.crearFlujo(io).atender('hola');
  assert.strictEqual(io.dicho.length, 1); assert.strictEqual(io.respondidas.length, 0);
  // elogio: «excelente» agradece al instante, sin pasar por el modelo (suelto, con el nombre, o con «hazlo»)
  for (const s of ['excelente', 'Muy excelente, gracias', 'excelente trabajo', 'excelente, hazlo']) assert(A.esElogio(s), s);
  for (const s of ['excelente, dime el clima', 'dime algo excelente', 'hola', '']) assert(!A.esElogio(s), s);
  io = simular([]);
  await A.crearFlujo(io).atender('Excelente');
  assert.deepStrictEqual(io.dicho, [A.AGRADECIMIENTO]); assert.strictEqual(io.respondidas.length, 0);
  io = simular(['Aurora, excelente']);
  let vueltas = 0; io.activo = () => vueltas++ < 4;
  await A.crearFlujo(io).bucle();
  assert.deepStrictEqual(io.dicho, [A.AGRADECIMIENTO]);
  // bucle completo: sin wake word se ignora; "Aurora, ... hazlo" responde; luego silencio y termina
  io = simular(['hola qué tal el clima', 'Aurora, qué hora es en Tokio, hazlo']);
  vueltas = 0; io.activo = () => vueltas++ < 6;
  await A.crearFlujo(io).bucle();
  assert.deepStrictEqual(io.respondidas, ['qué hora es en Tokio']);
  // Muletilla si el modelo tarda, y un reintento ante fallo de red/servidor (no ante 429)
  io = simular([]); let intentos = 0;
  io.pensar = async () => { if (intentos++ === 0) { const e = new Error('red'); throw e; } return 'ok'; };
  await A.crearFlujo(io).responder('x');
  assert.strictEqual(intentos, 2); assert.deepStrictEqual(io.dicho, ['ok']);
  io = simular([]); io.pensar = async () => { const e = new Error('lim'); e.status = 429; throw e; };
  await A.crearFlujo(io).responder('x');
  assert(io.dicho[0].includes('límite'));
  // Tras «¿Tienes alguna duda?»: «No, Aurora» despide con calidez (sin preguntar «¿Esa es tu pregunta?»); «sí» invita a seguir
  for (const s of ['No', 'No, Aurora.', 'No tengo ninguna duda', 'Nada, gracias', 'Eso es todo', 'Entendido, gracias']) assert.strictEqual(A.respuestaPendiente(s), 'no', s);
  for (const s of ['Sí', 'Sí, tengo una duda', 'Claro, tengo otra pregunta']) assert.strictEqual(A.respuestaPendiente(s), 'si', s);
  for (const s of ['No, agrega el clima', 'dime la hora', 'sí, explícame más', '']) assert.strictEqual(A.respuestaPendiente(s), null, s);
  io = simular([]); io.pensar = async () => 'Así funciona. ¿Tienes alguna duda al respecto?';
  let flujo = A.crearFlujo(io);
  await flujo.responder('explícame el for'); io.dicho.length = 0;
  await flujo.atender('No, Aurora.');
  assert.strictEqual(io.dicho.length, 1); assert(A.DESPEDIDAS.includes(io.dicho[0])); assert(!io.dicho.includes('¿Esa es tu pregunta?'));
  await flujo.atender('No, Aurora.'); // sin pregunta pendiente ya no aplica: sigue el flujo normal
  assert(io.dicho.includes('¿Esa es tu pregunta?'));
  io.dicho.length = 0; await flujo.responder('x'); io.dicho.length = 0;
  await flujo.atender('Sí, tengo una duda'); assert(A.CONTINUAR.includes(io.dicho[0]));
  // «Gracias, Aurora» (con o sin pregunta pendiente) se contesta con cortesía, sin «¿Esa es tu pregunta?»
  for (const s of ['Gracias, Aurora.', 'Muchas gracias', 'Gracias', 'Ok', 'Perfecto, gracias']) assert(A.esAcuse(s), s);
  for (const s of ['gracias, dime la hora', 'ok, qué hora es', 'hola', '']) assert(!A.esAcuse(s), s);
  io = simular([]); io.pensar = async () => 'Así funciona. ¿Tienes alguna duda?';
  flujo = A.crearFlujo(io);
  await flujo.responder('x'); await flujo.atender('No Aurora.'); io.dicho.length = 0;
  await flujo.atender('Gracias, Aurora.');
  assert.strictEqual(io.dicho.length, 1); assert(A.DE_NADA.includes(io.dicho[0]));
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
