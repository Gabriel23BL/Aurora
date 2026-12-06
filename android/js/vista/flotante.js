/* Vista: ventana flotante (Picture-in-Picture) con el orbe, para ver el estado al salir de la app. */
import { BG, mezcla, infoFase } from './orbe.js';
import { log } from './log.js';

// ---------------- Ventana flotante (Picture-in-Picture) ----------------
// Un <video> alimentado por un canvas con el orbe de Aurora: al salir de la app, el sistema lo muestra
// como una ventana flotante con el estado (escuchando, pensando, hablando…). Solo si el navegador lo permite.
const $ = id => document.getElementById(id);
const pipCanvas = document.createElement('canvas'); pipCanvas.width = 500; pipCanvas.height = 350;
const pg = pipCanvas.getContext('2d');
let videoListo = false;

function pintarFlotante() { // con setInterval (no requestAnimationFrame, que se detiene en segundo plano)
  if (!videoListo) return;
  const [texto, col] = infoFase(), t = Date.now() / 1000, a = t * 90, cx = 250, cy = 150, R = 70 + 8 * Math.sin(t * 3);
  pg.fillStyle = BG; pg.fillRect(0, 0, 500, 350);
  for (let i = 9; i > 0; i--) { pg.beginPath(); pg.arc(cx, cy, R + i * 8, 0, 2 * Math.PI); pg.fillStyle = mezcla(BG, col, 0.035 * (10 - i)); pg.fill(); }
  pg.beginPath(); pg.arc(cx, cy, R, 0, 2 * Math.PI); pg.fillStyle = mezcla(BG, col, 0.85); pg.fill();
  pg.strokeStyle = col; pg.lineWidth = 3; pg.stroke();
  for (let k = 0; k < 3; k++) {
    pg.beginPath(); pg.arc(cx, cy, 120, (a + k * 120) * Math.PI / 180, (a + k * 120 + 70) * Math.PI / 180);
    pg.lineWidth = 5; pg.stroke();
  }
  pg.fillStyle = col; pg.font = '600 26px system-ui, sans-serif'; pg.textAlign = 'center';
  pg.fillText(texto.split('·')[0].trim(), cx, 322);
}
setInterval(pintarFlotante, 200);

export async function prepararFlotante() {
  if (!document.pictureInPictureEnabled || videoListo) return;
  const v = $('flotante');
  try {
    v.srcObject = pipCanvas.captureStream(10); v.muted = true; await v.play(); videoListo = true;
    // El sistema puede abrir la ventana solo al salir de la app (si el navegador lo admite)
    navigator.mediaSession?.setActionHandler('enterpictureinpicture', () => v.requestPictureInPicture().catch(() => {}));
  } catch { /* sin ventana flotante */ }
}
async function flotar() { // botón ⧉: abre o cierra la ventana flotante
  try {
    if (document.pictureInPictureElement) return await document.exitPictureInPicture();
    await prepararFlotante();
    await $('flotante').requestPictureInPicture();
    log('[flotante] Ventana flotante abierta: ya puedes salir de la app.');
  } catch (e) { log('No pude abrir la ventana flotante: ' + e.message); }
}
if (document.pictureInPictureEnabled) { $('flotar').hidden = false; $('flotar').onclick = flotar; }
