/* Vista: orbe animado con el logo (equivale a dev/aurora/adaptadores/gui_tk.py). Lee el estado; no sabe nada del micrófono ni de Groq. */
import { estado } from '../modelo/estado.js';

const FASES = {
  esperando: ['ESPERANDO  ·  DI «AURORA»', '#00b8d4', 0.5],
  escuchando: ['TE ESCUCHO', '#00ff9c', 1.6],
  transcribiendo: ['PROCESANDO', '#ffb300', 4.0],
  pensando: ['PENSANDO', '#ffb300', 4.0],
  hablando: ['HABLANDO', '#7c8cff', 2.4],
};
export const BG = '#050b14', DIM = '#17304a', ALERTA = '#ff3355', TICKS = 72, CX = 250, CY = 175;
const $ = id => document.getElementById(id);
const g = $('orbe').getContext('2d');
const logo = new Image(); logo.src = 'logo.png';
export const mezcla = (a, b, t) => {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  return '#' + p(a).map((x, i) => Math.round(x + (p(b)[i] - x) * t).toString(16).padStart(2, '0')).join('');
};
const escala = x => Math.min(1, Math.sqrt(x / 0.05));
const anim = { ang: 0, t: 0, nivel: 0 };

function arco(r, ini, ext, color, ancho) {
  g.beginPath(); g.arc(CX, CY, r, ini * Math.PI / 180, (ini + ext) * Math.PI / 180);
  g.strokeStyle = color; g.lineWidth = ancho; g.stroke();
}
function disco(r, relleno, borde, ancho = 1) {
  g.beginPath(); g.arc(CX, CY, Math.max(r, 0), 0, 2 * Math.PI);
  if (relleno) { g.fillStyle = relleno; g.fill(); }
  if (borde) { g.strokeStyle = borde; g.lineWidth = ancho; g.stroke(); }
}

export function infoFase() { // [texto, color, velocidad de giro] del estado actual
  if (!estado.activo) return ['TOCA «ACTIVAR AURORA»', '#4f7a90', 0.3];
  if (estado.fase === 'esperando' && estado.recopilando) return ['ESCUCHANDO  ·  DI «HAZLO» O HAZ UNA PAUSA', '#00ff9c', 1.0];
  return FASES[estado.fase] || FASES.esperando;
}


let umbral = () => 0;
/** Arranca la animación. `umbralMic` devuelve el umbral de voz actual (la marca roja del medidor). */
export function iniciarOrbe(umbralMic) {
  umbral = umbralMic; dibujar();
}

function dibujar() {
  const [texto, col, vel] = infoFase();
  anim.ang = (anim.ang + vel) % 360; anim.t += 0.12;
  const { ang, t } = anim;
  const objetivo = ['pensando', 'transcribiendo', 'hablando'].includes(estado.fase)
    ? 0.35 + 0.3 * Math.sin(t * 2.2) ** 2 : escala(estado.nivel);
  anim.nivel += (objetivo - anim.nivel) * 0.35;
  const lvl = estado.activo ? anim.nivel : 0;

  g.clearRect(0, 0, 500, 350);
  const umbralTick = Math.floor(escala(umbral()) * TICKS), encendidas = Math.floor(lvl * TICKS);
  for (let i = 0; i < TICKS; i++) { // medidor circular de volumen
    const a = (-90 + i * 360 / TICKS) * Math.PI / 180, largo = i === umbralTick ? 18 : 10, on = i < encendidas;
    g.beginPath();
    g.moveTo(CX + Math.cos(a) * (150 - largo), CY + Math.sin(a) * (150 - largo));
    g.lineTo(CX + Math.cos(a) * 150, CY + Math.sin(a) * 150);
    g.strokeStyle = i === umbralTick ? ALERTA : on ? col : DIM; g.lineWidth = on ? 3 : 2; g.stroke();
  }
  for (let k = 0; k < 3; k++) arco(118, ang + k * 120, 70, col, 3);
  for (let k = 0; k < 2; k++) arco(102, -ang * 1.4 + k * 180, 40, mezcla(BG, col, 0.55), 1);
  disco(88, null, DIM);
  const radio = 40 + lvl * 24 + 2.5 * Math.sin(t);
  for (let i = 9; i > 0; i--) disco(radio + i * 5, mezcla(BG, col, 0.035 * (10 - i))); // brillo del color de la fase
  if (logo.complete && logo.naturalWidth) { // el logo es el núcleo: late con la voz
    g.save(); g.beginPath(); g.arc(CX, CY, radio, 0, 2 * Math.PI); g.clip();
    g.drawImage(logo, CX - radio, CY - radio, radio * 2, radio * 2); g.restore();
    disco(radio, null, col, 2);
  } else { disco(radio, mezcla(BG, col, 0.85), col, 2); }

  $('estado').textContent = texto; $('estado').style.color = col;
  requestAnimationFrame(dibujar);
}
