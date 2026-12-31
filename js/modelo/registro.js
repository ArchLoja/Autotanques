// Reglas del registro: productos, fechas permitidas y validación de lo escrito.
import { state } from "./estado.js";
import { hoyYmd, pad } from "./fechas.js";
import { numero, placaLimpia } from "./numeros.js";

export const REGISTROS = ["cldh", "glp"];
export const PRODUCTOS = { DP: "Diésel Premium", PM: "Premezcla" };
export const MAX_COMPARTIMIENTOS = 8;

/** Orden para guardar un registro en el Google Sheet. */
export const accionGuardar = (tipo) => (tipo === "glp" ? "guardarGlp" : "guardarSondeo");

/* ---- fechas ---- */

const ultimoDia = (a) => a.clave + "-" + pad(a.diasMes);

/** Sin conexión la app no se entera de que empezó otro mes: igual debe dejar registrar con la fecha de hoy. */
const sinMesNuevo = (ultimo) => !navigator.onLine && hoyYmd() > ultimo;

export function limitesFecha() {
  const a = state.activo, ultimo = ultimoDia(a);
  return {
    min: (a.mesAnterior ? a.mesAnterior.clave : a.clave) + "-01",
    max: [ultimo, sinMesNuevo(ultimo) ? hoyYmd() : "", state.editar ? state.editar.fecha : ""].sort().pop()
  };
}

/** Hoy, o la fecha permitida más cercana. */
export const fechaInicial = ({ min, max }) => (hoyYmd() > max ? max : hoyYmd() < min ? min : hoyYmd());

export function fechaPermitida(f) {
  const a = state.activo, clave = f.slice(0, 7);
  if (state.editar) return clave === state.editar.fecha.slice(0, 7);
  return clave === a.clave || !!(a.mesAnterior && clave === a.mesAnterior.clave) || (sinMesNuevo(ultimoDia(a)) && clave > a.clave && f <= hoyYmd());
}

/* ---- guía de remisión ---- */

/** 000-000-0000000: los guiones se ponen solos. Devuelve el texto y dónde queda el cursor. */
export function formatoGuia(texto, cursor, borrando) {
  const antes = texto.slice(0, cursor).replace(/\D/g, "").length;
  const n = texto.replace(/\D/g, "");
  let t = n.slice(0, 3);
  if (n.length > 3 || (n.length === 3 && !borrando)) t += "-" + n.slice(3, 6);
  if (n.length > 6 || (n.length === 6 && !borrando)) t += "-" + n.slice(6);
  // El cursor queda después del mismo número en el que estaba.
  let pos = 0;
  for (let k = 0; k < antes && pos < t.length; pos++) if (t[pos] !== "-") k++;
  if (!borrando && t[pos] === "-") pos++;
  return { texto: t, pos };
}

/* ---- validación ---- */

/**
 * f: lo escrito, tal como lo entrega leerFormulario() de vista/formulario.js.
 * Devuelve { datos } o { error, campo }, con el campo que hay que corregir.
 */
export function validarRegistro(f, tipo, requisitos) {
  const glp = tipo === "glp", falta = (error, campo) => ({ error, campo });
  const d = { placa: placaLimpia(f.placa), propietario: f.propietario, inspector: f.inspector.replace(/\s+/g, " ").toLocaleUpperCase("es"), revision: {} };
  if (!/^[A-Z0-9]{3,8}$/.test(d.placa)) return falta("Revise la placa.", { nombre: "placa" });
  if (f.numeroMalo) return falta("Hay un número no válido.", { numeroMalo: true });
  if (!glp) {
    Object.assign(d, { conductor: f.conductor, producto: f.producto, guia: f.guia, api: numero(f.api),
      selloValvula: numero(f.selloValvula), temperatura: numero(f.temperatura), factor: numero(f.factor) });
    if (!d.producto) return falta("Elija el producto.", { nombre: "producto" });
    if (!(d.api > 0 && d.api < 100)) return falta("Escriba la API de la guía (entre 0 y 100): con ella se calcula el factor.", { nombre: "api" });
  }
  if (!d.inspector) return falta("Escriba el nombre del inspector.", { nombre: "inspector" });
  if (!glp) {
    const vacio = f.compartimientos.findIndex((c) => !(Number(c.volumen) > 0));
    if (vacio >= 0) return falta("Falta el volumen del compartimiento " + (vacio + 1) + ". Si no lo tiene, quítelo.", { compartimiento: vacio });
    d.compartimientos = f.compartimientos.map((c) => ({ volumen: Number(c.volumen), sello: numero(c.sello) }));
    if (d.temperatura === "") return falta("Escriba la temperatura.", { nombre: "temperatura" });
    if (!(d.factor >= 0.9 && d.factor <= 1.1)) return falta("El factor volumétrico no es válido: revise la API y la temperatura.", { nombre: "temperatura" });
  }
  for (const q of requisitos) {
    d.revision[q.id] = f.revision[q.id];
    if (!d.revision[q.id]) return falta("Falta marcar SI o NO: " + q.etiqueta + ".", { nombre: "q_" + q.id });
  }
  return { datos: d };
}
