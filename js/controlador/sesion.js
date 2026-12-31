// Carga de los datos, cambio de mes y envío al Google Sheet.
import { store } from "../modelo/almacen.js";
import { apiGet, apiPost, configurada } from "../modelo/api.js";
import { mesEnCache, recibir } from "../modelo/datos.js";
import { state } from "../modelo/estado.js";
import { aviso, ocuparBoton } from "../vista/comun.js";
import * as marco from "../vista/marco.js";
import { pantallaActual, pintarEstado, pintarMeses, render } from "./navegacion.js";

export function recibirDatos(d) {
  recibir(d);
  pintarMeses();
}

/** Primera carga: lo guardado en el dispositivo y luego lo del Google Sheet. */
export async function cargar() {
  const k = store.get("clave");
  if (k) marco.ponerClave(k);
  marco.pintarConfigurada(configurada());
  pintarEstado();
  if (!configurada()) return;
  const cache = store.get("activo");
  if (cache) { recibirDatos(cache); render(); }
  if (navigator.onLine) {
    try { recibirDatos(await apiGet()); render(); }
    catch (err) { aviso("No se pudieron cargar los datos: " + err.message, true); }
  }
  pintarEstado();
}

export async function cargarMes(clave, forzar) {
  if (state.meses[clave] && !forzar) return true;
  const cache = mesEnCache(clave);
  if (cache && !forzar) { state.meses[clave] = cache; return true; }
  if (!navigator.onLine) { aviso("Ese mes no está guardado en este dispositivo y no hay conexión.", true); return false; }
  try { recibirDatos(await apiGet(clave)); return true; }
  catch (err) { aviso("No se pudo abrir el mes: " + err.message, true); return false; }
}

export async function cambiarMes(clave) {
  const traer = pantallaActual().cargarMes || cargarMes;
  marco.bloquearMeses(true);
  const ok = await traer(clave);
  marco.bloquearMeses(false);
  if (ok) { state.mesSel = clave; state.mesPrevio = ""; }
  pintarMeses();
  render();
}

export async function sincronizar() {
  if (!configurada()) { aviso("Falta configurar la URL de Apps Script en config.js.", true); return; }
  if (!navigator.onLine) { aviso("No hay conexión: se muestran los datos guardados en este dispositivo.", true); return; }
  marco.bloquearSincronizar(true);
  try {
    recibirDatos(await apiGet());
    if (state.mesSel !== state.activo.clave) recibirDatos(await apiGet(state.mesSel));
    render();
    aviso("Datos actualizados.");
  } catch (err) {
    aviso("No se pudo sincronizar: " + err.message, true);
  } finally {
    marco.bloquearSincronizar(false);
    pintarEstado();
  }
}

/** La clave escrita, o "" si falta. La recuerda si así se pidió. */
export function claveRegistro() {
  const { clave, recordar } = marco.leerClave();
  if (!clave) { aviso("Escriba la clave de registro.", true); marco.enfocarClave(); return ""; }
  if (recordar) store.set("clave", clave); else store.del("clave");
  return clave;
}

/** Envía un cambio al Google Sheet. Si falla, state.fallo dice por qué. */
export async function enviar(cuerpo, boton, ok) {
  if (state.ocupado) return false;
  if (state.enviandoCola) { aviso("Se están enviando los registros pendientes. Espere un momento.", true); return false; }
  if (!navigator.onLine) { aviso("Esto necesita internet: vuelva a intentarlo cuando tenga conexión.", true); return false; }
  state.ocupado = true;
  state.fallo = "";
  const liberar = ocuparBoton(boton, "Guardando…");
  try {
    recibirDatos(await apiPost(cuerpo));
    aviso(ok);
    return true;
  } catch (err) {
    state.fallo = err.servidor ? "servidor" : "red";
    aviso(err.message, true);
    return false;
  } finally {
    state.ocupado = false;
    liberar();
  }
}
