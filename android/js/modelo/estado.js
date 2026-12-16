/* Estado de la app: lo que comparten vista, servicios y controlador. Es el "modelo" de datos vivo
   (la lógica pura está en reglas.js y conversacion.js). Solo guarda datos y avisa de los cambios de fase. */

/** localStorage puede fallar (modo privado): nunca rompe la app. */
export const LS = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
};

/** Ajustes del usuario, guardados solo en este dispositivo. */
export const cfg = {
  key: LS.get('aurora_key') || '',
  modelo: LS.get('aurora_modelo') || 'openai/gpt-oss-120b',
  voz: LS.get('aurora_voz') || '',
  nombre: LS.get('aurora_nombre') || '', // cómo quiere el usuario que lo llame Aurora
};
export function guardarCfg() {
  LS.set('aurora_key', cfg.key); LS.set('aurora_modelo', cfg.modelo); LS.set('aurora_voz', cfg.voz); LS.set('aurora_nombre', cfg.nombre);
}
/** Al cerrar sesión: nada del usuario anterior se queda en el dispositivo. */
export function limpiarCfg() {
  Object.assign(cfg, { key: '', modelo: 'openai/gpt-oss-120b', voz: '', nombre: '' }); guardarCfg();
}

/** Sesión de Aurora (cuenta). `usuario` = { id, email, nombre } o null si nadie ha entrado. */
export const sesion = { usuario: null };

export const estado = { fase: 'esperando', nivel: 0, recopilando: false, activo: false };
export const historial = []; // últimos mensajes de la conversación (los envía el cerebro al modelo)

// Observer: quien quiera enterarse de un cambio de fase se suscribe (p. ej. la notificación fija de Android).
const oyentes = [];
export const alCambiarFase = fn => oyentes.push(fn);
export function setFase(f) {
  if (f !== estado.fase) { estado.fase = f; oyentes.forEach(fn => fn(f)); }
}
