// Informe mensual de sondeo.
import { cola } from "./cola.js";
import { hoyYmd, pad } from "./fechas.js";

/** Párrafos del memorando: solo cambian el mes y el número de sondeos. */
export function parrafosInforme(d) {
  const [mes, anio] = d.titulo.toLowerCase().split(" "), n = d.sondeos.length;
  return [
    "De acuerdo a lo dispuesto en MEMORANDO CIRCULAR Nro. ME-081-ARCH-DCTD-TA-2013, se mantiene los sondeos a los Autotanques de Transferencia de las Rutas; Pascuales-La Toma, Libertad-La Toma y Terminal Cuenca – La Toma, en el Depósito de Productos Limpios operado por EP Petroecuador, en la ciudad de Catamayo.",
    `Durante el mes de ${mes} de ${anio} se han realizado sondeo a ${n} autotanque${n === 1 ? "" : "s"} de transferencia que transportan, tanto pre-mezcla como Diésel Premium. Este control se efectúa en base a la revisión y verificación de la información de la guía de remisión: número de esta; propietario, conductor, placa del vehículo, sellos de seguridad, temperatura API, para finalmente confrontar el volumen despachado desde los diferentes terminales versus el transportado en el vehículo por las rutas; Pascuales-La Toma, Libertad-La Toma y Terminal Cuenca – La Toma, recibido y varillado en el Depósito de Productos Limpios “La Toma”, operado por EP-Petroecuador.`,
    "Acorde a los resultados obtenidos en reporte anexo, debo comunicar que el volumen de producto entregado por los auto-tanques se encuentra dentro de rango, observando en algunos casos diferencias positivas o negativas, las que muy posiblemente se deben a los instrumentos y condiciones de medición en el momento de la toma de las mismas."
  ];
}

/** El mes anterior a hoy, que es del que se hace el informe. */
export function mesAnteriorAHoy() {
  const [y, m] = hoyYmd().split("-").map(Number);
  return m === 1 ? (y - 1) + "-12" : y + "-" + pad(m - 1);
}

export const sondeosSinEnviar = (clave) => cola.lista().filter((p) => p.tipo === "cldh" && p.fecha.slice(0, 7) === clave).length;
