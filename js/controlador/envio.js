// Registros sin conexión: guardarlos en el dispositivo y enviarlos cuando haya internet.
import { apiGet, apiPost, configurada } from "../modelo/api.js";
import { alCambiarCola, cola, yaEsta } from "../modelo/cola.js";
import { state } from "../modelo/estado.js";
import { accionGuardar } from "../modelo/registro.js";
import { aviso } from "../vista/comun.js";
import { leerClave } from "../vista/marco.js";
import { pintarPendientes } from "../vista/pendientes.js";
import { render } from "./navegacion.js";
import { recibirDatos } from "./sesion.js";

export const mostrarPendientes = () => pintarPendientes(cola.lista(), state.enviandoCola);
alCambiarCola(mostrarPendientes);

/** Guarda el registro en el dispositivo. Devuelve false si no hubo espacio. */
export function encolar(p) {
  try { cola.poner(p); }
  catch (err) { aviso("Este dispositivo no pudo guardar el registro. No cierre la página: guárdelo cuando tenga internet.", true); return false; }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return true;
}

/** Envía los pendientes de uno en uno. «todos» incluye los que la hoja ya rechazó; «manual» es el botón. */
export async function enviarPendientes(todos, manual) {
  if (!configurada() || !cola.lista().length || state.enviandoCola) return;
  if (!navigator.onLine) { if (manual) aviso("Todavía no hay conexión.", true); return; }
  // Al corregir, un envío movería los registros de lugar en la hoja: se espera a que termine.
  if (state.ocupado || state.editar) { if (manual) aviso("Termine o cancele primero lo que está corrigiendo.", true); return; }
  state.enviandoCola = true;
  mostrarPendientes();
  try {
    // El candado evita que dos pestañas envíen lo mismo a la vez.
    if (navigator.locks) await navigator.locks.request("autotanques-pendientes", { ifAvailable: true }, (c) => (c ? vaciarCola(todos, manual) : null));
    else await vaciarCola(todos, manual);
  } catch (err) {
    aviso("No se pudieron enviar los pendientes: " + err.message, true);
  } finally {
    state.enviandoCola = false;
    mostrarPendientes();
    render();
  }
}

/** Pregunta a la hoja si un envío que se cortó sí llegó. */
async function llegoALaHoja(p) {
  const mes = p.fecha.slice(0, 7);
  let d = await apiGet();
  recibirDatos(d);
  if (d.clave !== mes && (d.meses || []).some((m) => m.clave === mes)) { d = await apiGet(mes); recibirDatos(d); }
  return yaEsta(p, d);
}

async function vaciarCola(todos, manual) {
  const vistos = new Set(), escrita = leerClave().clave;
  let bien = 0, error = "", p;
  while ((p = cola.lista().find((x) => !vistos.has(x.id) && (todos || !x.error)))) {
    vistos.add(p.id);
    if (p.duda) {
      // El envío anterior quizá aún se está procesando: se le da un minuto antes de comprobar.
      if (Date.now() - p.intento < 60000) { error = error || "En un minuto se comprueba si el último envío llegó."; continue; }
      try {
        if (await llegoALaHoja(p)) { cola.quitar(p.id); bien++; continue; }
      } catch (err) { error = err.message; break; }
    }
    // Se anota antes de enviar: si la app se cierra a la mitad, la próxima vez se comprueba primero.
    cola.cambiar(p.id, { duda: true, intento: Date.now(), error: "" });
    try {
      const d = await apiPost({ accion: accionGuardar(p.tipo), clave: (manual && escrita) || p.clave, fecha: p.fecha, datos: p.datos });
      cola.quitar(p.id);
      bien++;
      recibirDatos(d);
    } catch (err) {
      error = err.message;
      if (!err.servidor) break;
      cola.cambiar(p.id, { duda: false, error: err.message });
    }
  }
  if (error && (manual || (todos && !bien))) aviso(error, true);
  else if (bien) aviso(bien + (bien === 1 ? " registro pendiente enviado" : " registros pendientes enviados") + " al Google Sheet.");
}
