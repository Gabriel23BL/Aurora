/* Vista: diálogos de Ajustes y de permisos de escucha en segundo plano. */
import { cfg, guardarCfg } from '../modelo/estado.js';
import { vocesEs, probarVoz } from '../servicios/voz.js';

const $ = id => document.getElementById(id);

function llenarVoces() {
  $('voz').innerHTML = '<option value="">Automática (es-MX)</option>' +
    vocesEs().map(v => `<option value="${v.name}">${v.name} (${v.lang})</option>`).join('');
  $('voz').value = cfg.voz;
}

export function abrirAjustes() {
  $('key').value = cfg.key; $('modelo').value = cfg.modelo; $('nombre').value = cfg.nombre; llenarVoces(); $('dlg').showModal();
}

/** Muestra el diálogo de permisos; resuelve true si el usuario pulsó «Permitir». */
export function preguntarPermisos() {
  return new Promise(res => {
    const d = $('dlgPermisos');
    d.addEventListener('close', () => res(d.returnValue === 'si'), { once: true });
    d.returnValue = ''; d.showModal();
  });
}

/** Muestra (o esconde, con null) la cuenta con la que se entró. */
export function mostrarCuenta(usuario) {
  $('cuenta').hidden = !usuario;
  if (usuario) $('cuentaInfo').textContent = usuario.email;
}

/** `alPermitir` se llama directo desde el clic (los permisos exigen un gesto); `alAjustarPermisos` desde el botón de Ajustes;
    `alGuardar` tras guardar los ajustes (para subirlos al perfil); `alSalir` al cerrar sesión. */
export function iniciarAjustes({ alPermitir, alAjustarPermisos, alGuardar, alSalir }) {
  speechSynthesis.onvoiceschanged = llenarVoces; llenarVoces();
  $('ajustes').onclick = abrirAjustes;
  $('guardar').onclick = () => {
    cfg.key = $('key').value.trim(); cfg.modelo = $('modelo').value.trim() || 'openai/gpt-oss-120b'; cfg.voz = $('voz').value;
    cfg.nombre = $('nombre').value.trim();
    guardarCfg(); alGuardar?.();
  };
  $('salir').onclick = () => { $('dlg').close(); alSalir?.(); };
  $('probar').onclick = () => probarVoz($('voz').value);
  $('permitir').onclick = alPermitir;
  $('permisos').onclick = () => { $('dlg').close(); alAjustarPermisos(); };
}
