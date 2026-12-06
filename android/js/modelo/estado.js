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
};
export function guardarCfg() {
  LS.set('aurora_key', cfg.key); LS.set('aurora_modelo', cfg.modelo); LS.set('aurora_voz', cfg.voz);
}

export const estado = { fase: 'esperando', nivel: 0, recopilando: false, activo: false };
export const historial = []; // últimos mensajes de la conversación (los envía el cerebro al modelo)

// Observer: quien quiera enterarse de un cambio de fase se suscribe (p. ej. la notificación fija de Android).
const oyentes = [];
export const alCambiarFase = fn => oyentes.push(fn);
export function setFase(f) {
  if (f !== estado.fase) { estado.fase = f; oyentes.forEach(fn => fn(f)); }
}
