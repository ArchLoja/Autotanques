// Fechas elegidas y cálculos de las consultas.
import { datos, noCumple } from "./datos.js";
import { state } from "./estado.js";
import { fechaLarga, pad } from "./fechas.js";
import { desviacion, norm, suma } from "./numeros.js";

/* ---- bloque de fechas ---- */

export function limitesMes() {
  const d = datos();
  return { desde: d.clave + "-01", hasta: d.clave + "-" + pad(d.diasMes) };
}

/** Fechas elegidas en la consulta abierta; por defecto, todo el mes. */
export function rango() {
  const r = state.rangos[state.vista];
  if (r && r.desde.slice(0, 7) === datos().clave) return r;
  return (state.rangos[state.vista] = limitesMes());
}

export const moverRango = (extremo, valor) => { state.rangos[state.vista] = Object.assign({}, rango(), { [extremo]: valor }); };
export const quitarRango = () => { delete state.rangos[state.vista]; };
export const rangoInvalido = () => rango().desde > rango().hasta;

export function textoRango() {
  const r = rango();
  return r.desde === r.hasta ? fechaLarga(r.desde) : "del " + Number(r.desde.slice(8)) + " al " + Number(r.hasta.slice(8)) + " de " + datos().titulo;
}

function enRango(lista) {
  const r = rango();
  return lista.filter((x) => x.fecha >= r.desde && x.fecha <= r.hasta).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.indice - b.indice));
}

/* ---- consultas ---- */

/** Sondeos de esas fechas y las medidas de sus diferencias (null si no hay ninguna). */
export function resultados() {
  const lista = enRango(datos().sondeos), dif = lista.map((r) => r.diferencia).filter((v) => typeof v === "number");
  return { lista, medidas: !dif.length ? null : {
    promedio: suma(dif) / dif.length, desviacion: dif.length > 1 ? desviacion(dif) : null, suma: suma(dif), maxima: Math.max(...dif), minima: Math.min(...dif)
  } };
}

/** clave: "sondeos" o "glp". Cada vehículo lleva en «mal» los requisitos que no cumple. */
export function inspecciones(clave) {
  const tipo = clave === "glp" ? "glp" : "cldh";
  const todos = enRango(datos()[clave]).map((r) => ({ r, mal: noCumple(r, tipo) }));
  return { todos, malos: todos.filter((x) => x.r.cumple === "NO" || x.mal.length) };
}

/** Vehículos que tienen todas las palabras: primero autotanques y luego GLP. */
export function buscarVehiculos(texto) {
  const palabras = norm(texto).split(/\s+/), d = datos();
  const pasa = (r) => palabras.every((p) => norm([r.placa, r.propietario, r.conductor, r.guia].join(" ")).includes(p));
  const de = (lista, tipo) => enRango(lista).filter(pasa).map((r) => ({ r, tipo, mal: noCumple(r, tipo) }));
  return de(d.sondeos, "cldh").concat(de(d.glp, "glp"));
}
