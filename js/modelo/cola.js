// Registros sin conexión: cada registro nuevo que no se pudo enviar espera aquí, en el dispositivo, hasta que la hoja lo confirme.
import { PREFIJO, store } from "./almacen.js";
import { listaDe } from "./datos.js";

export const CLAVE_COLA = PREFIJO + "pendientes";
let avisarCambio = () => {};

/** Quién se entera cuando cambian los pendientes. */
export function alCambiarCola(fn) { avisarCambio = fn; }

export const cola = {
  lista: () => store.get("pendientes") || [],
  // A diferencia de store.set, da error si el dispositivo no pudo guardar.
  escribir(l) { localStorage.setItem(CLAVE_COLA, JSON.stringify(l)); avisarCambio(); },
  poner(p) { const l = cola.lista(), i = l.findIndex((x) => x.id === p.id); if (i < 0) l.push(p); else l[i] = p; cola.escribir(l); },
  cambiar(id, c) { cola.escribir(cola.lista().map((x) => (x.id === id ? Object.assign(x, c) : x))); },
  quitar(id) { cola.escribir(cola.lista().filter((x) => x.id !== id)); }
};

export const nuevoPendiente = (id, datos) => Object.assign({ id: id || Date.now().toString(36) + Math.random().toString(36).slice(2, 8) }, datos, { duda: false, intento: 0, error: "" });

/** ¿Este pendiente ya está en la hoja? Se usa cuando un envío se cortó sin respuesta. */
export function yaEsta(p, d) {
  const x = p.datos, vols = (r) => (r.compartimientos || []).map((c) => Number(c.volumen)).join();
  return listaDe(d, p.tipo).some((r) => r.fecha === p.fecha && r.placa === x.placa &&
    Object.keys(x.revision).every((k) => r.revision[k] === x.revision[k]) &&
    (p.tipo === "glp" || (Number(r.temperatura) === x.temperatura && Number(r.api) === x.api && vols(r) === vols(x))));
}
