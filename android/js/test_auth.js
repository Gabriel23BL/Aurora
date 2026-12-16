// Prueba del servicio de cuentas con un Supabase simulado (sin red):  node js/test_auth.js
import assert from 'assert';

const almacen = new Map();
globalThis.localStorage = { getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, String(v)), removeItem: k => almacen.delete(k) };
globalThis.location = { origin: 'https://aurora.app', pathname: '/', search: '', hash: '' };
globalThis.history = { replaceState() {} };

const { SUPABASE } = await import('./config.js');
const { sesion } = await import('./modelo/estado.js');
const auth = await import('./servicios/auth.js');
SUPABASE.url = 'https://abc.supabase.co'; SUPABASE.anonKey = 'ANON';

const llamadas = [];
let respuestas = [];
globalThis.fetch = async (url, init = {}) => {
  llamadas.push({ url, metodo: init.method || 'GET', cab: init.headers, cuerpo: init.body ? JSON.parse(init.body) : null });
  const [status, datos] = respuestas.shift() || [200, null];
  return { ok: status < 400, status, text: async () => (datos === null ? '' : JSON.stringify(datos)) };
};
const sesionOk = (id = 'u1', extra = {}) => [200, { access_token: 'TOK', refresh_token: 'REF', expires_in: 3600,
  user: { id, email: 'ana@correo.com', user_metadata: { nombre: 'Ana', ...extra } } }];

// Registro que exige confirmar el correo (Supabase no devuelve token)
respuestas = [[200, { id: 'u1', email: 'ana@correo.com' }]];
assert.deepStrictEqual(await auth.registrar('Ana', 'ana@correo.com', 'secreta1'), { confirmar: true });
assert.strictEqual(llamadas[0].url, 'https://abc.supabase.co/auth/v1/signup');
assert.strictEqual(llamadas[0].cab.apikey, 'ANON');
assert.deepStrictEqual(llamadas[0].cuerpo, { email: 'ana@correo.com', password: 'secreta1', data: { nombre: 'Ana' } });

// Registro con sesión inmediata
respuestas = [sesionOk()];
assert.deepStrictEqual(await auth.registrar('Ana', 'ana@correo.com', 'secreta1'), { confirmar: false });
assert.deepStrictEqual(sesion.usuario, { id: 'u1', email: 'ana@correo.com', nombre: 'Ana' });

// Entrar con correo y contraseña; el token viaja en las llamadas siguientes
sesion.usuario = null; llamadas.length = 0;
respuestas = [sesionOk()];
await auth.entrar('ana@correo.com', 'secreta1');
assert.strictEqual(llamadas[0].url, 'https://abc.supabase.co/auth/v1/token?grant_type=password');
assert.strictEqual(sesion.usuario.nombre, 'Ana');
assert(JSON.parse(almacen.get('aurora_sesion')).refresh === 'REF');

// Perfil: leer y guardar (con el token del usuario, no el anon)
llamadas.length = 0;
respuestas = [[200, [{ nombre: 'Ana', groq_key: 'gsk_x', modelo: 'm', voz: '' }]]];
assert.strictEqual((await auth.cargarPerfil()).groq_key, 'gsk_x');
assert.strictEqual(llamadas[0].url, 'https://abc.supabase.co/rest/v1/perfiles?id=eq.u1&select=nombre,groq_key,modelo,voz');
assert.strictEqual(llamadas[0].cab.Authorization, 'Bearer TOK');
respuestas = [[200, [] ]];
assert.strictEqual(await auth.cargarPerfil(), null); // sin perfil todavía
respuestas = [[201, null]];
await auth.guardarPerfil({ nombre: 'Ana', groq_key: 'gsk_y', modelo: 'm', voz: 'v' });
const g = llamadas.at(-1);
assert.strictEqual(g.metodo, 'POST'); assert(g.url.endsWith('/rest/v1/perfiles?on_conflict=id'));
assert(g.cab.Prefer.includes('merge-duplicates')); assert.strictEqual(g.cuerpo.id, 'u1'); assert.strictEqual(g.cuerpo.groq_key, 'gsk_y');

// Errores en español
respuestas = [[400, { msg: 'Invalid login credentials' }]];
await assert.rejects(auth.entrar('a@b.co', 'mala1234'), /Correo o contraseña incorrectos/);
respuestas = [[422, { msg: 'User already registered' }]];
await assert.rejects(auth.registrar('A', 'a@b.co', 'secreta1'), /ya tiene una cuenta/);
globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
await assert.rejects(auth.entrar('a@b.co', 'secreta1'), /Sin conexión/);

// Google: URL de salida y vuelta con la sesión en el hash
const u = new URL(auth.urlGoogle());
assert.strictEqual(u.pathname, '/auth/v1/authorize'); assert.strictEqual(u.searchParams.get('provider'), 'google');
assert.strictEqual(u.searchParams.get('redirect_to'), 'https://aurora.app/');
llamadas.length = 0; sesion.usuario = null;
globalThis.fetch = async (url, init = {}) => { llamadas.push({ url, cab: init.headers }); return { ok: true, status: 200,
  text: async () => JSON.stringify({ id: 'g1', email: 'luis@gmail.com', user_metadata: { full_name: 'Luis Pérez' } }) }; };
assert.strictEqual(await auth.recibirRedireccion('#access_token=GT&refresh_token=GR&expires_in=3600&token_type=bearer'), true);
assert.strictEqual(llamadas[0].url, 'https://abc.supabase.co/auth/v1/user'); assert.strictEqual(llamadas[0].cab.Authorization, 'Bearer GT');
assert.deepStrictEqual(sesion.usuario, { id: 'g1', email: 'luis@gmail.com', nombre: 'Luis Pérez' });
assert.strictEqual(await auth.recibirRedireccion('#algo=1'), false);
await assert.rejects(auth.recibirRedireccion('#error_description=Unsupported+provider'), /Google no está activado/);

// Restaurar: sesión guardada y caducada -> se renueva con el refresh token
almacen.set('aurora_sesion', JSON.stringify({ token: 'VIEJO', refresh: 'REF', expira: 1, usuario: { id: 'u1', email: 'ana@correo.com', nombre: 'Ana' } }));
sesion.usuario = null; llamadas.length = 0;
globalThis.fetch = async (url, init = {}) => { llamadas.push({ url, cuerpo: JSON.parse(init.body) }); return { ok: true, status: 200,
  text: async () => JSON.stringify({ access_token: 'NUEVO', refresh_token: 'REF2', expires_in: 3600, user: { id: 'u1', email: 'ana@correo.com', user_metadata: { nombre: 'Ana' } } }) }; };
assert.strictEqual(await auth.restaurar(), true);
assert(llamadas[0].url.endsWith('grant_type=refresh_token')); assert.strictEqual(llamadas[0].cuerpo.refresh_token, 'REF');
assert.strictEqual(JSON.parse(almacen.get('aurora_sesion')).token, 'NUEVO');
// el servidor rechaza el refresh token: la sesión se olvida
almacen.set('aurora_sesion', JSON.stringify({ token: 'X', refresh: 'MUERTO', expira: 1, usuario: { id: 'u1', email: 'a@b.co', nombre: 'A' } }));
globalThis.fetch = async () => ({ ok: false, status: 400, text: async () => JSON.stringify({ error_description: 'Invalid Refresh Token' }) });
assert.strictEqual(await auth.restaurar(), false); assert.strictEqual(sesion.usuario, null); assert.strictEqual(almacen.has('aurora_sesion'), false);

// Cerrar sesión limpia el dispositivo aunque el servidor falle
respuestas = [sesionOk()]; globalThis.fetch = async (url, init = {}) => { const [status, datos] = respuestas.shift() || [200, null];
  return { ok: status < 400, status, text: async () => (datos === null ? '' : JSON.stringify(datos)) }; };
await auth.entrar('ana@correo.com', 'secreta1');
globalThis.fetch = async () => { throw new TypeError('sin red'); };
await auth.salir(); assert.strictEqual(sesion.usuario, null); assert.strictEqual(almacen.has('aurora_sesion'), false);
console.log('OK');
