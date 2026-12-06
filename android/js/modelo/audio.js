/* Utilidades de audio puras: volumen, remuestreo a 16 kHz y WAV para Whisper. */
// ---- Audio ----
export const rms = d => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / d.length); };
export function a16k(chunks, sr) { // baja a 16 kHz promediando (Whisper trabaja a 16 kHz y sube mucho menos audio)
  const n = chunks.reduce((a, c) => a + c.length, 0), todo = new Float32Array(n);
  let o = 0; for (const c of chunks) { todo.set(c, o); o += c.length; }
  if (sr <= 16000) return todo;
  const r = sr / 16000, out = new Float32Array(Math.floor(n / r));
  for (let j = 0; j < out.length; j++) {
    const ini = Math.floor(j * r), fin = Math.max(ini + 1, Math.floor((j + 1) * r));
    let s = 0; for (let i = ini; i < fin; i++) s += todo[i];
    out[j] = s / (fin - ini);
  }
  return out;
}
export function aWav(chunks, sr) { // Float32 -> WAV de 16 bits mono, para enviarlo a Whisper
  const n = chunks.reduce((a, c) => a + c.length, 0);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const t = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  t(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); t(8, 'WAVE'); t(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44;
  for (const c of chunks) for (let i = 0; i < c.length; i++, o += 2) {
    const x = Math.max(-1, Math.min(1, c[i]));
    v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return v.buffer;
}
