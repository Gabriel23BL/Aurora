/* Vista: pantallas de cuenta. Acceso (entrar / crear cuenta / Google) y conexión de la clave de Groq.
   Solo pintan y recogen datos: el controlador decide qué hacer con ellos. */
const $ = id => document.getElementById(id);

function mensaje(id, texto, ok = false) { $(id).textContent = texto; $(id).classList.toggle('ok', ok); }
const ocupado = (btn, on, texto) => { btn.disabled = on; if (texto !== undefined) btn.textContent = texto; };

/** Muestra el acceso y no se cierra hasta que `cerrarAcceso()` (no se puede descartar con Esc).
    h: { entrar(correo, clave), registrar(nombre, correo, clave) -> {confirmar}, google() } */
export function mostrarAcceso(h) {
  const d = $('dlgAcceso'); let crear = false;
  d.oncancel = e => e.preventDefault();
  const modo = c => {
    crear = c;
    $('tabEntrar').classList.toggle('activa', !c); $('tabCrear').classList.toggle('activa', c);
    $('campoNombre').hidden = !c; $('accesoTitulo').textContent = c ? 'Crea tu cuenta' : 'Entra a Aurora';
    $('accesoEnviar').textContent = c ? 'Crear cuenta' : 'Entrar';
    $('aClave').autocomplete = c ? 'new-password' : 'current-password'; mensaje('accesoMsg', '');
  };
  $('tabEntrar').onclick = () => modo(false); $('tabCrear').onclick = () => modo(true);

  $('formAcceso').onsubmit = async e => {
    e.preventDefault();
    const correo = $('aCorreo').value.trim(), clave = $('aClave').value, nombre = $('aNombre').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(correo)) return mensaje('accesoMsg', 'Escribe un correo válido.');
    if (clave.length < 6) return mensaje('accesoMsg', 'La contraseña debe tener al menos 6 caracteres.');
    if (crear && !nombre) return mensaje('accesoMsg', 'Dinos cómo quieres que te llame.');
    ocupado($('accesoEnviar'), true, 'Un momento…'); mensaje('accesoMsg', '');
    try {
      if (crear) {
        const r = await h.registrar(nombre, correo, clave);
        if (r.confirmar) { modo(false); mensaje('accesoMsg', 'Cuenta creada. Revisa tu correo para confirmarla y luego entra.', true); }
      } else await h.entrar(correo, clave);
    } catch (err) { mensaje('accesoMsg', err.message); }
    ocupado($('accesoEnviar'), false, crear ? 'Crear cuenta' : 'Entrar');
  };
  $('accesoGoogle').onclick = () => { try { h.google(); } catch (err) { mensaje('accesoMsg', err.message); } };

  $('aClave').value = ''; modo(false);
  if (!d.open) d.showModal();
}
export const cerrarAcceso = () => { $('aClave').value = ''; if ($('dlgAcceso').open) $('dlgAcceso').close(); };
export const avisoAcceso = (texto, ok = false) => mensaje('accesoMsg', texto, ok);

/** Pide la clave de Groq. `alGuardar(clave)` puede lanzar un Error para mostrarlo; «Más tarde» cierra sin guardar. */
export function pedirClaveGroq({ alGuardar }) {
  const d = $('dlgGroq'); mensaje('groqMsg', ''); $('gKey').value = '';
  $('abrirGroq').onclick = () => window.open('https://console.groq.com/keys', '_blank', 'noopener');
  $('groqLuego').onclick = () => d.close();
  $('formGroq').onsubmit = async e => {
    e.preventDefault();
    const clave = $('gKey').value.trim();
    if (!/^gsk_\S{20,}$/.test(clave)) return mensaje('groqMsg', 'La clave de Groq empieza por gsk_ y es más larga. Cópiala completa.');
    ocupado($('groqGuardar'), true, 'Guardando…');
    try { await alGuardar(clave); d.close(); } catch (err) { mensaje('groqMsg', err.message); }
    ocupado($('groqGuardar'), false, 'Guardar');
  };
  d.showModal();
}
