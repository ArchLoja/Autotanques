// Informe mensual de sondeo: texto para el memorando y hoja del mes en PDF.
import { apiPdf } from "../modelo/api.js";
import { datos } from "../modelo/datos.js";
import { state } from "../modelo/estado.js";
import { mesAnteriorAHoy, parrafosInforme, sondeosSinEnviar } from "../modelo/informe.js";
import { $, aviso, ocuparBoton } from "../vista/comun.js";
import * as vista from "../vista/informe.js";
import { bloquearMeses } from "../vista/marco.js";
import { pintarMeses, registrarPantalla, render } from "./navegacion.js";
import { cargarMes } from "./sesion.js";

function mostrarInforme() {
  const d = datos();
  if (state.cargandoInforme) vista.pintarCargando();
  else if (!d.sondeos.length) vista.pintarSinSondeos(d);
  else vista.pintarInforme(d, parrafosInforme(d), state.activo.mesAnterior, sondeosSinEnviar(d.clave));
}

/** Un mes cerrado se puede completar unos días más: el informe pide los datos frescos si hay internet. */
async function cargarMesInforme(clave) {
  state.cargandoInforme = true;
  render();
  const ok = (navigator.onLine && await cargarMes(clave, true)) || await cargarMes(clave);
  state.cargandoInforme = false;
  return ok;
}

/** El informe se hace al mes siguiente: abre en el mes anterior a hoy, salvo que ya se haya elegido otro. */
async function abrirInforme() {
  const antes = state.mesSel, anterior = mesAnteriorAHoy();
  const clave = antes === state.activo.clave && (state.activo.meses || []).some((x) => x.clave === anterior) ? anterior : antes;
  bloquearMeses(true);
  const ok = await cargarMesInforme(clave);
  bloquearMeses(false);
  if (ok && state.vista === "informe" && clave !== antes) { state.mesPrevio = antes; state.mesSel = clave; pintarMeses(); }
  render();
}

async function copiarInforme() {
  try {
    await navigator.clipboard.writeText(parrafosInforme(datos()).join("\n\n"));
    aviso("Texto copiado.");
  } catch (err) {
    // Sin permiso para el portapapeles: se deja el texto seleccionado.
    vista.seleccionarTexto();
    aviso("No se pudo copiar solo. El texto quedó seleccionado: cópielo con Ctrl+C.", true);
  }
}

async function descargarPdf(boton) {
  if (!navigator.onLine) { aviso("El PDF necesita internet: vuelva a intentarlo cuando tenga conexión.", true); return; }
  const liberar = ocuparBoton(boton, "Creando PDF…");
  try {
    const r = await apiPdf(datos().clave);
    vista.descargarPdf(r.nombre, r.pdf);
    aviso("PDF descargado.");
  } catch (err) {
    aviso(err.message === "Acción no reconocida." ? "Falta actualizar el código de Apps Script para crear el PDF." : "No se pudo crear el PDF: " + err.message, true);
  } finally {
    liberar();
  }
}

export function iniciarInforme() {
  registrarPantalla("informe", { dibujar: mostrarInforme, abrir: abrirInforme, cargarMes: cargarMesInforme });
  $("informeContent").addEventListener("click", (e) => {
    if (e.target.id === "copiarInforme") copiarInforme();
    if (e.target.id === "descargarPdf") descargarPdf(e.target);
  });
}
