// Pantallas de consulta. Reciben los cálculos hechos en modelo/consultas.js.
import { fechaLarga } from "../modelo/fechas.js";
import { $, esc, fmt, kv, nf, nf5 } from "./comun.js";

/** Cuando no hay nada que mostrar en esas fechas. id: "resultados" o "inspecciones". */
export function pintarVacio(id, invalido, texto) {
  $(id + "Content").innerHTML = invalido ? '<div class="notice">La fecha «Desde» debe ser anterior o igual a «Hasta».</div>'
    : `<div class="empty-state">No hay registros: ${esc(texto)}.</div>`;
}

export function pintarResultados({ lista: l, medidas: m }, texto) {
  const gal = (v) => nf.format(v) + " gal";
  $("resultadosContent").innerHTML = `<p class="muted"><strong>${esc(texto)}</strong> · ${l.length} autotanque${l.length === 1 ? "" : "s"}</p>
      ${m ? `<div class="kv-grid" style="margin:12px 0">${kv("Diferencia promedio", gal(m.promedio))}${kv("Desviación estándar", m.desviacion === null ? "—" : gal(m.desviacion))}${kv("Suma de diferencias", gal(m.suma))}${kv("Máxima", gal(m.maxima))}${kv("Mínima", gal(m.minima))}</div>` : ""}
      <div class="table-wrap"><table><thead><tr><th>Día</th><th class="texto">Placa</th><th class="texto">Propietario</th><th class="texto">Conductor</th><th class="texto">Prod.</th><th>Varilla (gal)</th><th>Factor</th><th>Varilla a 60 °F</th><th>Papeleta a 60 °F</th><th>Diferencia</th></tr></thead>
      <tbody>${l.map((r) => `<tr><td>${r.fecha.slice(8)}</td><td class="texto">${esc(r.placa)}</td><td class="texto">${esc(r.propietario)}</td><td class="texto">${esc(r.conductor)}</td><td class="texto">${esc(r.producto)}</td>
        <td>${fmt(r.total)}</td><td>${fmt(r.factor, nf5)}</td><td>${fmt(r.vol60)}</td><td>${fmt(r.papeleta)}</td><td class="${r.diferencia < 0 ? "bad" : ""}">${fmt(r.diferencia)}</td></tr>`).join("")}</tbody></table></div>`;
}

export const filtroInspecciones = () => ({ clave: $("inspTipo").value, soloMalos: $("inspNo").checked });

export function pintarInspecciones({ todos, malos }, soloMalos, texto) {
  const l = soloMalos ? malos : todos;
  $("inspeccionesContent").innerHTML = `<p class="muted"><strong>${esc(texto)}</strong> · ${todos.length} revisado${todos.length === 1 ? "" : "s"} · ${malos.length
      ? `<span class="bad-text">${malos.length} no cumple${malos.length === 1 ? "" : "n"}</span>` : '<span class="ok-text">Todos cumplen</span>'}</p>
      ${l.length ? `<div class="table-wrap"><table><thead><tr><th>Día</th><th class="texto">Placa</th><th class="texto">Propietario</th><th class="texto">Cumple</th><th class="texto">Qué no cumple</th><th class="texto">Inspector</th></tr></thead>
      <tbody>${l.map(({ r, mal }) => `<tr><td>${r.fecha.slice(8)}</td><td class="texto">${esc(r.placa)}</td><td class="texto">${esc(r.propietario)}</td><td class="texto ${r.cumple === "NO" ? "bad" : ""}">${esc(r.cumple || "—")}</td><td class="largo">${esc(mal.join("; ") || "—")}</td><td class="texto">${esc(r.inspector || "—")}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
}

/* ---- buscar vehículo ---- */

export const textoBuscado = () => $("searchInput").value;
export const borrarBusqueda = () => { $("searchInput").value = ""; };
export const pedirTexto = () => { $("buscarContent").innerHTML = '<div class="empty-state">Escriba un dato y pulse Buscar.</div>'; };

export function pintarBusqueda(l, texto) {
  $("buscarContent").innerHTML = `<p class="muted">${l.length} resultado${l.length === 1 ? "" : "s"} · ${esc(texto)}</p>` + l.map(tarjetaVehiculo).join("");
}

function tarjetaVehiculo({ r, tipo, mal }) {
  const sondeo = () => kv("Producto", r.producto || "—") + kv("Guía", r.guia || "—") + kv("API", fmt(r.api)) + kv("Sello válvula", fmt(r.selloValvula, { format: String })) +
    kv("Compartimientos", r.compartimientos.map((c) => nf.format(c.volumen)).join(" + ")) + kv("Sellos", r.compartimientos.map((c) => c.sello).filter((s) => s !== "").join(", ") || "—") +
    kv("Temperatura", fmt(r.temperatura) + " °F") + kv("Total por varilla", fmt(r.total) + " gal") + kv("A 60 °F La Toma", fmt(r.vol60) + " gal") + kv("Diferencia", fmt(r.diferencia) + " gal", r.diferencia < 0 ? "bad" : "");
  return `<div class="result-card"><div class="result-head"><div class="result-title">${esc(r.placa)} · ${tipo === "glp" ? "GLP" : "Autotanque"}</div>
        <div class="result-subtitle">${esc(fechaLarga(r.fecha))} · ${esc([r.propietario, r.conductor].filter(Boolean).join(" · "))}</div></div>
        <div class="result-body kv-grid">${tipo === "glp" ? "" : sondeo()}
          ${kv("Inspección", r.cumple === "SI" ? "Cumple" : r.cumple === "NO" ? "No cumple" + (mal.length ? ": " + mal.join("; ") : "") : "—", r.cumple === "NO" ? "bad" : r.cumple === "SI" ? "good" : "")}${kv("Inspector", r.inspector || "—")}</div></div>`;
}
