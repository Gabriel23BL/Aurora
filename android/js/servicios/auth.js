/* Cuentas: registro, inicio de sesión (correo o Google) y perfil en la nube, con Supabase por su API REST (sin librerías).
   Supabase guarda las cuentas (GoTrue) y la tabla `perfiles` (PostgREST + RLS, ver supabase/schema.sql). */
import { SUPABASE } from '../config.js';
import { LS, sesion } from '../modelo/estado.js';

const CLAVE_SESION = 'aurora_sesion';
let tokens = { token: '', refresh: '', expira: 0 }; // expira en ms desde 1970

const ERRORES = [ // mensajes de Supabase -> español
  [/invalid login credentials/i, 'Correo o contraseña incorrectos.'],
  [/already registered|already been registered/i, 'Ese correo ya tiene una cuenta. Prueba a entrar.'],
  [/at least (\d+) characters/i, 'La contraseña debe tener al menos 6 caracteres.'],
  [/email not confirmed/i, 'Confirma tu correo (te enviamos un enlace) y vuelve a entrar.'],
  [/unable to validate email|invalid.*email/i, 'Ese correo no es válido.'],
  [/rate limit|too many/i, 'Demasiados intentos. Espera un momento.'],
  [/provider is not enabled|unsupported provider/i, 'El acceso con Google no está activado en este proyecto.'],
];
const traducir = m => (ERRORES.find(([re]) => re.test(m)) || [0, m || 'No se pudo completar la acción.'])[1];

async function pedir(ruta, { metodo = 'GET', cuerpo, token, extra } = {}) {
  let r;
  try {
    r = await fetch(SUPABASE.url + ruta, {
      method: metodo,
      headers: { apikey: SUPABASE.anonKey, Authorization: 'Bearer ' + (token || SUPABASE.anonKey), 'Content-Type': 'application/json', ...extra },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
  } catch { throw new Error('Sin conexión. Revisa tu internet e inténtalo de nuevo.'); }
  const texto = await r.text();
  let datos = null; try { datos = texto ? JSON.parse(texto) : null; } catch { /* respuesta vacía o no JSON */ }
  if (!r.ok) {
    const e = new Error(traducir(datos?.msg || datos?.error_description || datos?.message || datos?.error || ''));
    e.status = r.status; throw e;
  }
  return datos;
}

// ---- Sesión ----
export const nombreDe = u => u?.user_metadata?.nombre || u?.user_metadata?.full_name || u?.user_metadata?.name || (u?.email || '').split('@')[0];

function guardarSesion(d) { // d: respuesta de GoTrue con access_token, refresh_token, expires_in y user
  tokens = { token: d.access_token, refresh: d.refresh_token, expira: Date.now() + (d.expires_in || 3600) * 1000 };
  if (d.user) sesion.usuario = { id: d.user.id, email: d.user.email, nombre: nombreDe(d.user) };
  LS.set(CLAVE_SESION, JSON.stringify({ ...tokens, usuario: sesion.usuario }));
}
function olvidarSesion() {
  tokens = { token: '', refresh: '', expira: 0 }; sesion.usuario = null;
  try { localStorage.removeItem(CLAVE_SESION); } catch { /* nada */ }
}

/** Devuelve un token vigente (lo renueva si está por caducar). */
async function tokenVigente() {
  if (Date.now() > tokens.expira - 60_000) await refrescar();
  return tokens.token;
}
async function refrescar() {
  if (!tokens.refresh) throw new Error('Sesión caducada. Entra de nuevo.');
  try { guardarSesion(await pedir('/auth/v1/token?grant_type=refresh_token', { metodo: 'POST', cuerpo: { refresh_token: tokens.refresh } })); }
  catch (e) { if (e.status === 400 || e.status === 401) olvidarSesion(); throw e; }
}

/** Al abrir la app: recupera la sesión guardada. Devuelve true si hay un usuario con sesión. */
export async function restaurar() {
  try {
    const g = JSON.parse(LS.get(CLAVE_SESION) || 'null');
    if (!g?.refresh) return false;
    tokens = { token: g.token, refresh: g.refresh, expira: g.expira }; sesion.usuario = g.usuario;
    await tokenVigente();
  } catch (e) {
    if (!sesion.usuario) return false;
    if (e.status) return false; // el servidor rechazó la sesión
    // sin conexión: se conserva la sesión guardada y se intenta de nuevo más tarde
  }
  return !!sesion.usuario;
}

/** Registro con correo. Devuelve { confirmar: true } si Supabase pide confirmar el correo antes de entrar. */
export async function registrar(nombre, correo, clave) {
  const d = await pedir('/auth/v1/signup', { metodo: 'POST', cuerpo: { email: correo, password: clave, data: { nombre } } });
  if (d?.access_token) { guardarSesion(d); return { confirmar: false }; }
  return { confirmar: true };
}

export async function entrar(correo, clave) {
  guardarSesion(await pedir('/auth/v1/token?grant_type=password', { metodo: 'POST', cuerpo: { email: correo, password: clave } }));
}

/** Google: se sale a Supabase, que vuelve a esta página con la sesión en el hash de la URL (ver recibirRedireccion). */
export const urlGoogle = (destino = location.origin + location.pathname) =>
  `${SUPABASE.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(destino)}`;

/** Si la página se abrió de vuelta desde Google, toma la sesión del hash. Devuelve true si la recibió. */
export async function recibirRedireccion(hash = location.hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (p.get('error_description')) { history.replaceState(null, '', location.pathname + location.search); throw new Error(traducir(p.get('error_description'))); }
  if (!p.get('access_token')) return false;
  tokens = { token: p.get('access_token'), refresh: p.get('refresh_token') || '', expira: Date.now() + Number(p.get('expires_in') || 3600) * 1000 };
  const user = await pedir('/auth/v1/user', { token: tokens.token });
  guardarSesion({ access_token: tokens.token, refresh_token: tokens.refresh, expires_in: Number(p.get('expires_in') || 3600), user });
  history.replaceState(null, '', location.pathname + location.search); // limpia los tokens de la barra de direcciones
  return true;
}

export async function salir() {
  try { if (tokens.token) await pedir('/auth/v1/logout', { metodo: 'POST', token: tokens.token }); } catch { /* se cierra igualmente en el dispositivo */ }
  olvidarSesion();
}

// ---- Perfil (nombre, clave de Groq, modelo, voz) ----
export async function cargarPerfil() {
  const f = await pedir(`/rest/v1/perfiles?id=eq.${sesion.usuario.id}&select=nombre,groq_key,modelo,voz`, { token: await tokenVigente() });
  return f?.[0] || null;
}

export async function guardarPerfil({ nombre, groq_key, modelo, voz }) {
  await pedir('/rest/v1/perfiles?on_conflict=id', {
    metodo: 'POST', token: await tokenVigente(), extra: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    cuerpo: { id: sesion.usuario.id, nombre, groq_key, modelo, voz, updated_at: new Date().toISOString() },
  });
}
