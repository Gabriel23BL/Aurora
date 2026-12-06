/* Controlador (MVC): conecta el modelo (estado + conversación), los servicios (micrófono, voz, Groq, segundo plano)
   y la vista (orbe, registro, diálogos). Es el único módulo que conoce a todos; ellos no se conocen entre sí. */
import { cfg, estado, historial, LS, setFase, alCambiarFase } from './modelo/estado.js';
import { crearFlujo } from './modelo/conversacion.js';
import { crearMicrofono } from './servicios/microfono.js';
import { crearVoz, desbloquearVoz, cancelarVoz } from './servicios/voz.js';
import { pensar } from './servicios/cerebro.js';
import { crearSegundoPlano, instalada, solicitarPermisos } from './servicios/segundoplano.js';
import { log } from './vista/log.js';
import { iniciarOrbe } from './vista/orbe.js';
import { prepararFlotante } from './vista/flotante.js';
import { marcarActivo, alPulsarBoton } from './vista/panel.js';
import { abrirAjustes, preguntarPermisos, iniciarAjustes } from './vista/ajustes.js';

export function iniciarApp() {
  const mic = crearMicrofono({ log });
  const voz = crearVoz({ log, mic });
  const fondo = crearSegundoPlano({ alPausar: () => detener() });
  const flujo = crearFlujo({
    wake: 'aurora', escuchar: mic.escuchar, hablar: voz.hablar, pensar: t => pensar(t, log), log, fase: setFase,
    recordar: (u, a) => historial.push({ role: 'user', content: u }, { role: 'assistant', content: a }),
    recopilando: v => { estado.recopilando = v; },
    activo: () => estado.activo,
  });

  const ajustarPermisos = async () => LS.set('aurora_permisos', (await preguntarPermisos()) ? 'si' : 'no');

  async function iniciar() {
    if (!cfg.key) { log('Primero pega tu clave de Groq en Ajustes (⚙).'); abrirAjustes(); return; }
    if (instalada() && LS.get('aurora_permisos') === null) await ajustarPermisos(); // solo la primera vez
    try { await mic.iniciar(); } catch (e) { log('No pude usar el micrófono: ' + e.message); return; }
    desbloquearVoz();
    estado.activo = true; marcarActivo(true);
    fondo.mantener(); prepararFlotante();
    log('[micro] ajustando al ruido ambiente… (silencio 1 s)');
    await flujo.bucle();
  }

  function detener() {
    estado.activo = false;
    mic.detener(); cancelarVoz(); fondo.soltar();
    estado.nivel = 0; setFase('esperando'); estado.recopilando = false;
    marcarActivo(false);
    log('Aurora detenida.');
  }

  alPulsarBoton(() => (estado.activo ? detener() : iniciar()));
  alCambiarFase(fondo.actualizarAviso);
  iniciarAjustes({ alPermitir: solicitarPermisos, alAjustarPermisos: ajustarPermisos });
  iniciarOrbe(() => mic.umbral);

  if (!cfg.key) log('Bienvenida. Pulsa ⚙ y pega tu clave de Groq para empezar.');
}
