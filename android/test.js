// Prueba rápida de la lógica:  node test.js
const assert = require('assert');
const A = require('./logica.js');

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
assert.strictEqual(A.limpiarParaVoz('Hoy hay sol【1†L10-L14】 mira https://x.com **ya**'), 'Hoy hay sol mira  ya');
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
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
