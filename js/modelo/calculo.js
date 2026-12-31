// Cálculos del sondeo.

/** Factor de corrección a 60 °F según API y temperatura (ASTM D1250, tabla 6B). */
export function factorSugerido(api, temp) {
  if (api === "" || temp === "" || !(api > 0 && api < 100)) return "";
  const rho = 141.5 / (131.5 + api) * 999.016;
  let k;
  if (rho >= 838.3127) k = [103.872, 0.2701, 0];
  else if (rho >= 787.5195) k = [330.301, 0, 0];
  else if (rho >= 770.352) k = [1489.067, 0, -0.0018684];
  else k = [192.4571, 0.2438, 0];
  const al = k[0] / (rho * rho) + k[1] / rho + k[2], dt = temp - 60;
  return Math.round(Math.exp(-al * dt * (1 + 0.8 * al * dt)) * 1e5) / 1e5;
}

/** papeletas: volumen a 60 °F de la papeleta, según el producto. */
const papeleta = (papeletas, p) => (p === "DP" || p === "DDP" ? papeletas.DDP : papeletas.OTROS);

/** Volumen a 60 °F y diferencia con la papeleta. Lo que no se puede calcular queda en "". */
export function calcularSondeo({ total, factor, producto }, papeletas) {
  const v60 = total && factor ? total * factor : "", pap = producto ? papeleta(papeletas, producto) : "";
  return { total, v60, papeleta: pap, diferencia: v60 === "" || !producto ? "" : v60 - pap, faltan: [!total && "volumen", !factor && "factor"].filter(Boolean) };
}
