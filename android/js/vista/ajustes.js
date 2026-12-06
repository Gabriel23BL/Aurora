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
  $('key').value = cfg.key; $('modelo').value = cfg.modelo; llenarVoces(); $('dlg').showModal();
}

/** Muestra el diálogo de permisos; resuelve true si el usuario pulsó «Permitir». */
export function preguntarPermisos() {
  return new Promise(res => {
    const d = $('dlgPermisos');
    d.addEventListener('close', () => res(d.returnValue === 'si'), { once: true });
    d.returnValue = ''; d.showModal();
  });
}

/** `alPermitir` se llama directo desde el clic (los permisos exigen un gesto); `alAjustarPermisos` desde el botón de Ajustes. */
export function iniciarAjustes({ alPermitir, alAjustarPermisos }) {
  speechSynthesis.onvoiceschanged = llenarVoces; llenarVoces();
  $('ajustes').onclick = abrirAjustes;
  $('guardar').onclick = () => {
    cfg.key = $('key').value.trim(); cfg.modelo = $('modelo').value.trim() || 'openai/gpt-oss-120b'; cfg.voz = $('voz').value;
    guardarCfg();
  };
  $('probar').onclick = () => probarVoz($('voz').value);
  $('permitir').onclick = alPermitir;
  $('permisos').onclick = () => { $('dlg').close(); alAjustarPermisos(); };
}
