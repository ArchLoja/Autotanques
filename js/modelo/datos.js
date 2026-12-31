// Datos de los meses: los que llegan del Google Sheet y los guardados en el dispositivo.
import { store } from "./almacen.js";
import { state } from "./estado.js";

export function recibir(d) {
  state.meses[d.clave] = d;
  if (d.estado === "activo") {
    const seguia = !state.mesSel || (state.activo && state.mesSel === state.activo.clave);
    state.activo = d;
    if (seguia) state.mesSel = d.clave;
    store.set("activo", d);
  } else {
    if (state.activo) state.activo.meses = d.meses;
    store.set("mes:" + d.clave, d);
  }
}

export const mesEnCache = (clave) => store.get("mes:" + clave);

/** Datos del mes que se consulta. */
export const datos = () => state.meses[state.mesSel] || state.activo;

/** Datos del mes en el que se está registrando. */
export const regDatos = () => state.meses[state.fecha.slice(0, 7)] || state.activo;

/** tipo: "glp" o "cldh" (autotanques). */
export const listaDe = (d, tipo) => (tipo === "glp" ? d.glp : d.sondeos);

/** Requisitos de la inspección visual que ese vehículo no cumple. */
export const noCumple = (r, tipo) => state.activo.requisitos[tipo].filter((q) => r.revision[q.id] === "NO").map((q) => q.etiqueta);

export const vehiculosDe = (tipo) => state.activo.vehiculos.filter((v) => v.tipo === (tipo === "glp" ? "GLP" : "CLDH"));
