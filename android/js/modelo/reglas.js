/* Reglas de lenguaje puras (sin DOM ni red): palabras de cierre, palabra clave, saludos, elogios,
   respuestas de seguimiento, modo tutor y limpieza del texto que se dice en voz alta. Equivale a dev/aurora/dominio/reglas.py. */
export const LIMPIAR = /^[\s,.:;!?¿¡]+|[\s,.:;!?¿¡]+$/g;
export const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); // sin acentos
export const palabras = s => norm(s).replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);

// ---- Palabras de cierre ----
export const CIERRES = ['hazlo', 'eso es todo'];
export function quitarCierre(texto) {
  const n = norm(texto); // misma longitud que texto: los índices coinciden
  for (const c of CIERRES) {
    const i = n.indexOf(c);
    if (i >= 0) return [(texto.slice(0, i) + texto.slice(i + c.length)).replace(LIMPIAR, ''), true];
  }
  return [texto.replace(LIMPIAR, ''), false];
}

// ---- Escucha: filtros sobre lo que devuelve Whisper ----
// Con ruido o silencio Whisper inventa frases de sus datos de entrenamiento (subtítulos, "gracias por ver…").
export const ALUCINACION = /subtitul|amara\.org|suscrib|gracias por (ver|vernos|mirar|escuchar|su atencion)|nos vemos en (el|la) (proximo|siguiente)|^(hasta (la )?(proxima|luego|pronto))$/;
export function esAlucinacion(texto) {
  const n = norm(texto).replace(/[^\p{L}\p{N}\s.]/gu, '').trim();
  if (n.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return true;
  if (ALUCINACION.test(n.replace(/\./g, ''))) return true;
  return /(\b\p{L}+\b)(\s+\1){3,}/u.test(n); // la misma palabra repetida 4+ veces: bucle típico
}

// Whisper a veces oye "Aurola", "Arora"…: se acepta una palabra a una letra de distancia del nombre.
export function aUnaLetra(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y; // sustitución, inserción o borrado
}
/** Posición de la palabra clave en el texto: {i, len} (índices del texto original) o null. */
export function buscarWake(texto, wake) {
  for (const m of norm(texto).matchAll(/\p{L}+/gu)) {
    if (m[0].length >= 5 && aUnaLetra(m[0], wake)) return { i: m.index, len: m[0].length };
  }
  return null;
}
/** Quita el nombre si abre la frase ("Aurora, y el clima" -> "y el clima"). */
export function quitarWake(texto, wake) {
  const w = buscarWake(texto, wake);
  return w && w.i < 3 ? texto.slice(w.i + w.len).replace(LIMPIAR, '') : texto;
}

// ---- Saludos ----
export const SALUDO_CLAVE = new Set(['hola', 'hey', 'ey', 'saludos', 'buenas', 'buenos', 'buen', 'oye']);
export const SALUDO_RELLENO = new Set(['dias', 'dia', 'tardes', 'noches', 'que', 'tal', 'como', 'estas', 'todo',
  'va', 'hoy', 'aurora', 'amiga']);
export const SALUDOS = [
  '{m}. Qué gusto escucharte. ¿Qué vamos a hacer hoy?',
  '{m}. Todos mis sistemas están en línea. Cuéntame, ¿en qué te puedo ayudar?',
  '¡Hola! {m}. Estoy lista para lo que necesites. ¿Qué vamos a hacer hoy?',
  '{m}. Un placer saludarte. Cuéntame, ¿en qué te puedo ayudar hoy?',
];
export function esSaludo(texto) {
  const p = palabras(quitarCierre(texto)[0]);
  return p.some(w => SALUDO_CLAVE.has(w)) && p.every(w => SALUDO_CLAVE.has(w) || SALUDO_RELLENO.has(w));
}
export function saludo(hora) {
  const m = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  return SALUDOS[Math.floor(Math.random() * SALUDOS.length)].replace('{m}', m);
}

// ---- Respuesta a una pregunta de seguimiento ("¿Tienes alguna duda?" -> "No, Aurora" / "Sí, tengo una") ----
export const palabrasSet = s => new Set(s.split(' '));
export const NO_INI = palabrasSet('no nada ninguna ninguno entendido entendi listo ya ok vale');
export const NO_REL = palabrasSet('duda dudas tengo aurora por ahora de momento mas eso es todo quedo clara bien muy perfecto excelente esta y que se la lo tampoco hay pregunta preguntas el mucho muchas gracias');
export const SI_INI = palabrasSet('si sii claro tengo quiero quisiera una otra espera oye');
export const SI_REL = palabrasSet('duda dudas pregunta preguntar quiero quisiera algo mas tambien aurora por favor pues dale que hay espera un momento oye tu me podrias ayudar con cosa y');
export const DESPEDIDAS = [
  'Excelente. Si tienes otra duda o quieres que te ayude con algo más, estoy atenta.',
  'Perfecto, me alegra haberte ayudado. Cuando quieras seguir conversando, aquí estoy.',
  'Muy bien. Si se te ocurre otra cosa o quieres profundizar en algo, dime, estoy atenta.',
  'Genial. Cuando necesites algo más, solo llámame, aquí estaré.',
];
export const CONTINUAR = ['Claro, dime. Te escucho.', 'Por supuesto, cuéntame cuál es tu duda.', 'Adelante, te escucho con atención.'];
export const elegir = a => a[Math.floor(Math.random() * a.length)];
/** Si Aurora acababa de preguntar algo, clasifica la respuesta corta: 'no' (nada más), 'si' (quiere seguir) o null. */
export function respuestaPendiente(texto) {
  const [t, cierre] = quitarCierre(texto), p = palabras(t);
  if (!p.length) return cierre && /eso es todo/.test(norm(texto)) ? 'no' : null;
  if (NO_INI.has(p[0]) && p.every(w => NO_INI.has(w) || NO_REL.has(w))) return 'no';
  if (SI_INI.has(p[0]) && p.every(w => SI_INI.has(w) || SI_REL.has(w))) return 'si';
  return null;
}

// ---- Elogios ("excelente") ----
// ---- Gracias y acuses ("gracias, Aurora", "ok", "perfecto"): se contestan con cortesía, no como una pregunta nueva ----
export const ACUSE_INI = palabrasSet('gracias muchas muchisimas mil ok vale perfecto genial entendido listo fantastico');
export const ACUSE_REL = palabrasSet('aurora te lo agradezco por tu ayuda todo de verdad muy bien gracias muchas mil');
export const DE_NADA = [
  'De nada. Aquí estaré para lo que necesites.',
  'Con mucho gusto. Si quieres seguir conversando, dime.',
  'Un placer ayudarte. Cuando quieras, aquí estoy.',
  'Para eso estoy. Si se te ocurre algo más, cuéntame.',
];
export function esAcuse(texto) {
  const p = palabras(quitarCierre(texto)[0]);
  return p.length > 0 && ACUSE_INI.has(p[0]) && p.every(w => ACUSE_INI.has(w) || ACUSE_REL.has(w));
}

export const ELOGIO_RELLENO = new Set(['excelente', 'muy', 'aurora', 'gracias', 'trabajo', 'respuesta', 'explicacion',
  'bien', 'hecho', 'todo']);
export const AGRADECIMIENTO = 'Muchas gracias. Si tienes alguna otra pregunta en la que te pueda ayudar, no dudes en preguntarme.';
export function esElogio(texto) {
  const p = palabras(quitarCierre(texto)[0]);
  return p.includes('excelente') && p.every(w => ELOGIO_RELLENO.has(w));
}

// ---- Confirmación "¿Esa es tu pregunta?" ----
export const SI = new Set(['si', 'claro', 'correcto', 'exacto', 'afirmativo', 'dale', 'adelante', 'ok', 'vale',
  'perfecto', 'asi']);
export function clasificar(resp) {
  const p = palabras(resp);
  if (SI.has(p[0]) || norm(resp).replace(LIMPIAR, '').startsWith('eso es')) return { tipo: 'si' };
  if (p[0] === 'no') { // "no, agrega el clima" -> resto = "agrega el clima"
    return { tipo: 'no', resto: resp.replace(/^[\s,.:;!?¿¡]*no\b[\s,.:;!?¿¡]*/i, '').replace(LIMPIAR, '') };
  }
  return { tipo: 'otro' };
}

// ---- Modo tutor ----
export const TUTOR = /necesit|explic|ensen|aprend|tutorial|guiame|paso a paso|ayudame a entender|como (se |puedo |hago |funciona)/;
export const esTutor = texto => TUTOR.test(norm(texto));

const DOCUMENTO = /\b(informe|documento|reporte|ensayo|monografia|word|pdf)\b|\b(un|el|mi) trabajo (de|sobre|escrito)\b/;
export const pideDocumento = texto => DOCUMENTO.test(norm(texto));

// ---- Texto hacia la voz ----
export const limpiarCitas = t => t.replace(/【[^】]*】/g, ''); // marcas de cita de la búsqueda web
export const limpiarParaVoz = t => limpiarCitas(t).replace(/https?:\/\/\S+/g, '').replace(/\p{Extended_Pictographic}️?/gu, '')
  .replace(/^\s*[-•]\s+/gm, '').replace(/°\s?C\b/g, ' grados centígrados').replace(/°\s?F\b/g, ' grados Fahrenheit')
  .replace(/%/g, ' por ciento').replace(/[*_#`>|~[\]]/g, '').replace(/\s*\n+\s*/g, '. ').replace(/ {2,}/g, ' ');
export function trocear(texto, max = 180) { // el TTS del navegador se corta con textos largos
  const out = []; let cur = '';
  for (const f of texto.split(/(?<=[.!?…])\s+/)) {
    if (cur && (cur + ' ' + f).length > max) { out.push(cur); cur = f; } else cur = (cur + ' ' + f).trim();
  }
  if (cur) out.push(cur);
  return out;
}
