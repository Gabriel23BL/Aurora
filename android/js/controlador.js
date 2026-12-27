/* Controlador (MVC): conecta el modelo (estado + conversación), los servicios (micrófono, voz, Groq, segundo plano)
   y la vista (orbe, registro, diálogos). Es el único módulo que conoce a todos; ellos no se conocen entre sí. */
import { cfg, estado, historial, LS, setFase, alCambiarFase, sesion, guardarCfg, limpiarCfg } from './modelo/estado.js';
import { cuentasActivas } from './config.js';
import { crearFlujo } from './modelo/conversacion.js';
import { crearMicrofono } from './servicios/microfono.js';
import { crearVoz, desbloquearVoz, cancelarVoz } from './servicios/voz.js';
import { pensar } from './servicios/cerebro.js';
import * as auth from './servicios/auth.js';
import { crearSegundoPlano, instalada, solicitarPermisos } from './servicios/segundoplano.js';
import { log } from './vista/log.js';
import { mostrarDocumento } from './vista/descargas.js';
import { iniciarOrbe } from './vista/orbe.js';
import { prepararFlotante } from './vista/flotante.js';
import { marcarActivo, alPulsarBoton } from './vista/panel.js';
import { abrirAjustes, preguntarPermisos, iniciarAjustes, mostrarCuenta } from './vista/ajustes.js';
import { mostrarAcceso, cerrarAcceso, avisoAcceso, pedirClaveGroq } from './vista/acceso.js';

export function iniciarApp() {
  const mic = crearMicrofono({ log });
  const voz = crearVoz({ log, mic });
  const fondo = crearSegundoPlano({ alPausar: () => detener() });
  const flujo = crearFlujo({
    wake: 'aurora', escuchar: mic.escuchar, hablar: voz.hablar, pensar: t => pensar(t, log, mostrarDocumento), log, fase: setFase,
    recordar: (u, a) => historial.push({ role: 'user', content: u }, { role: 'assistant', content: a }),
    recopilando: v => { estado.recopilando = v; },
    activo: () => estado.activo,
  });

  const ajustarPermisos = async () => LS.set('aurora_permisos', (await preguntarPermisos()) ? 'si' : 'no');

  // ---- Cuentas: cada usuario entra con la suya y trae su propia clave de Groq (sus tokens son solo suyos) ----
  const datosPerfil = () => ({ nombre: cfg.nombre, groq_key: cfg.key, modelo: cfg.modelo, voz: cfg.voz });

  async function subirPerfil() { // ajustes del dispositivo -> nube
    if (!sesion.usuario) return;
    try { await auth.guardarPerfil(datosPerfil()); }
    catch (e) { log('[cuenta] No pude guardar tu perfil en la nube: ' + e.message); }
  }

  async function bajarPerfil() { // nube -> dispositivo (lo guardado en la cuenta manda)
    try {
      const p = await auth.cargarPerfil();
      cfg.nombre = p?.nombre || cfg.nombre || sesion.usuario.nombre || '';
      if (p?.groq_key) cfg.key = p.groq_key;
      if (p?.modelo) cfg.modelo = p.modelo;
      if (p?.voz) cfg.voz = p.voz;
      guardarCfg();
      if (!p || (!p.groq_key && cfg.key)) subirPerfil(); // primera vez: se crea el perfil (y se sube una clave ya guardada aquí)
    } catch (e) { log('[cuenta] No pude cargar tu perfil: ' + e.message); }
  }

  async function guardarClave(clave) { // desde «Conecta tu clave de Groq»
    await auth.guardarPerfil({ ...datosPerfil(), groq_key: clave });
    cfg.key = clave; guardarCfg();
    log('Clave de Groq guardada en tu cuenta. Ya puedes activar a Aurora.');
  }

  async function despuesDeEntrar() {
    cerrarAcceso(); mostrarCuenta(sesion.usuario);
    await bajarPerfil();
    log(`Sesión iniciada: ${cfg.nombre || sesion.usuario.email}.`);
    if (!cfg.key) pedirClaveGroq({ alGuardar: guardarClave });
  }

  const pedirAcceso = () => mostrarAcceso({
    entrar: async (correo, clave) => { await auth.entrar(correo, clave); await despuesDeEntrar(); },
    registrar: async (nombre, correo, clave) => { const r = await auth.registrar(nombre, correo, clave); if (!r.confirmar) await despuesDeEntrar(); return r; },
    google: () => { location.href = auth.urlGoogle(); },
  });

  async function arrancarCuentas() {
    if (!cuentasActivas()) return; // sin Supabase configurado: funciona como siempre, con la clave pegada en Ajustes
    try { if (await auth.recibirRedireccion()) return despuesDeEntrar(); } // vuelta desde Google
    catch (e) { pedirAcceso(); avisoAcceso(e.message); return; }
    if (await auth.restaurar()) await despuesDeEntrar(); else pedirAcceso();
  }

  async function cerrarSesion() {
    if (estado.activo) detener();
    await auth.salir(); limpiarCfg(); historial.length = 0; mostrarCuenta(null);
    log('Sesión cerrada.'); pedirAcceso();
  }

  async function iniciar() {
    if (cuentasActivas() && !sesion.usuario) { pedirAcceso(); return; }
    if (!cfg.key) {
      if (cuentasActivas()) { log('Conecta tu clave de Groq para empezar.'); pedirClaveGroq({ alGuardar: guardarClave }); }
      else { log('Primero pega tu clave de Groq en Ajustes (⚙).'); abrirAjustes(); }
      return;
    }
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
  iniciarAjustes({ alPermitir: solicitarPermisos, alAjustarPermisos: ajustarPermisos, alGuardar: subirPerfil, alSalir: cerrarSesion });
  iniciarOrbe(() => mic.umbral);

  if (cuentasActivas()) arrancarCuentas();
  else if (!cfg.key) log('Bienvenida. Pulsa ⚙ y pega tu clave de Groq para empezar.');
}
