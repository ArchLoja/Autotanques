// Cambio de pantalla. Cada controlador registra aquí cómo se dibuja la suya.
import { configurada } from "../modelo/api.js";
import { datos } from "../modelo/datos.js";
import { state } from "../modelo/estado.js";
import { aviso } from "../vista/comun.js";
import { vaciarFormulario } from "../vista/formulario.js";
import * as marco from "../vista/marco.js";

// vista: { dibujar, id, alEntrar, abrir, cargarMes }
//   id: sección de index.html, si no es la vista + "View"
//   alEntrar: qué limpiar antes de mostrarla
//   abrir: qué hacer al entrar, en lugar de solo dibujarla
//   cargarMes: cómo trae otro mes, si no es de la forma normal
const pantallas = {};

export function registrarPantalla(vista, pantalla) { pantallas[vista] = pantalla; }
export const pantallaActual = () => pantallas[state.vista] || {};

export const pintarEstado = () => marco.pintarEstado(datos(), configurada());
export const pintarMeses = () => marco.pintarMeses((state.activo && state.activo.meses) || [], state.mesSel);

export function render() {
  pintarEstado();
  const { dibujar } = pantallaActual();
  if (state.activo && dibujar) dibujar();
}

export function irA(vista) {
  if (vista !== "home" && !state.activo) {
    aviso(configurada() ? "Todavía se están cargando los datos." : "Falta conectar la app con el Google Sheet (config.js).", true);
    return;
  }
  // Al salir del informe se vuelve al mes que se estaba consultando.
  if (state.mesPrevio) { state.mesSel = state.mesPrevio; state.mesPrevio = ""; pintarMeses(); }
  state.vista = vista;
  state.editar = null;
  state.verGuardados = false;
  const p = pantallaActual();
  marco.mostrarVista(p.id || vista + "View");
  vaciarFormulario();
  if (p.alEntrar) p.alEntrar();
  if (p.abrir) p.abrir(); else render();
  marco.subir();
}
