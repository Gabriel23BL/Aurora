/* Segundo plano (app instalada). Una web no puede escuchar «por debajo» del sistema: lo máximo es pedir permiso y avisar
   a Android de que la app está activa (notificación fija + sesión de medios + pantalla encendida), lo que reduce que la congele. */
import { estado, LS } from '../modelo/estado.js';
import { aWav } from '../modelo/audio.js';

export const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const permisosConcedidos = () => LS.get('aurora_permisos') === 'si';

// Notificación fija con el estado en vivo: el indicador que siempre se ve en la barra de Android
const TEXTO_AVISO = { esperando: 'Esperando «Aurora»…', escuchando: 'Te estoy escuchando…',
  transcribiendo: 'Procesando lo que dijiste…', pensando: 'Pensando…', hablando: 'Hablando…' };

navigator.serviceWorker?.register('sw.js').catch(() => { /* sin service worker */ });

/** Se llama directamente desde el clic en «Permitir» (los permisos exigen un gesto del usuario). */
export async function solicitarPermisos() {
  try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch { /* sin notificaciones */ }
  try { await navigator.storage?.persist?.(); } catch { /* opcional */ }
}

export function crearSegundoPlano({ alPausar }) {
  let wakeLock = null, silencio = null; // silencio: <audio> en bucle y sin sonido

  async function pedirWakeLock() {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
  }
  document.addEventListener('visibilitychange', () => { if (estado.activo && !document.hidden) pedirWakeLock(); });

  async function actualizarAviso() {
    if (!estado.activo || !permisosConcedidos() || !('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      (await navigator.serviceWorker.ready).showNotification('Aurora está activa', {
        body: TEXTO_AVISO[estado.fase] || '', tag: 'aurora-activa', requireInteraction: true, silent: true, icon: 'icon-192.png',
      });
    } catch { /* la notificación es opcional */ }
  }

  async function mantener() {
    pedirWakeLock();
    if (!permisosConcedidos()) return;
    actualizarAviso();
    try {
      silencio = new Audio(URL.createObjectURL(new Blob([aWav([new Float32Array(8000)], 8000)], { type: 'audio/wav' })));
      silencio.loop = true; await silencio.play();
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: 'Aurora', artist: 'Escuchando…',
          artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
        navigator.mediaSession.setActionHandler('pause', alPausar);
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch { /* sin reproducción en segundo plano */ }
  }

  async function soltar() {
    wakeLock?.release?.(); wakeLock = null;
    silencio?.pause(); silencio = null;
    try { (await (await navigator.serviceWorker.ready).getNotifications({ tag: 'aurora-activa' })).forEach(n => n.close()); } catch { /* nada */ }
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
  }

  return { mantener, soltar, actualizarAviso };
}
