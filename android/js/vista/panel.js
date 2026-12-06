/* Vista: botón principal (Activar / Detener). */
export function marcarActivo(activo) {
  const b = document.getElementById('btn');
  b.textContent = activo ? 'Detener' : 'Activar Aurora';
  b.classList.toggle('on', activo);
}
export const alPulsarBoton = fn => { document.getElementById('btn').onclick = fn; };
