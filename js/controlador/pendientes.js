// Botones del aviso de registros sin enviar.
import { CLAVE_COLA, cola } from "../modelo/cola.js";
import { state } from "../modelo/estado.js";
import { $, aviso, confirmar } from "../vista/comun.js";
import { enviarPendientes, mostrarPendientes } from "./envio.js";
import { corregirPendiente, descartar, limpiarForm } from "./registro.js";

function accionPendiente(e) {
  const b = e.target.dataset;
  if ("pendEnviar" in b) { enviarPendientes(true, true); return; }
  const p = cola.lista().find((x) => x.id === (b.pendEditar || b.pendBorrar));
  if (!p) return;
  if (state.ocupado || state.enviandoCola) { aviso("Espere a que termine el envío.", true); return; }
  if (b.pendBorrar) {
    if (!confirmar("¿Borrar el registro sin enviar de " + p.datos.placa + "?" + (p.duda ? "\n\nPuede que ya haya llegado a la hoja: revíselo después." : ""))) return;
    cola.quitar(p.id);
    if (state.editar && state.editar.pendiente === p.id) limpiarForm();
    return;
  }
  if (p.duda) { aviso("Puede que este registro ya haya llegado a la hoja. Se comprobará al volver el internet; después podrá corregirlo.", true); return; }
  if (descartar()) corregirPendiente(p);
}

export function iniciarPendientes() {
  mostrarPendientes();
  $("pendientes").addEventListener("click", accionPendiente);
  // Otra pestaña cambió los pendientes.
  window.addEventListener("storage", (e) => { if (e.key === CLAVE_COLA) mostrarPendientes(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) enviarPendientes(); });
  setInterval(() => enviarPendientes(), 60000);
}
