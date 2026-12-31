// Pantalla de registro: encabezado, fecha y lo ya guardado ese día.
import { fechaLarga } from "../modelo/fechas.js";
import { $, esc, nf } from "./comun.js";

export const ponerFecha = (f) => { $("regDate").value = f; };

/** ant: el mes anterior, mientras se pueda completar. */
export function pintarRegistro({ glp, editar, ant, fecha, limites }) {
  const inp = $("regDate");
  inp.min = limites.min;
  inp.max = limites.max;
  if (inp.value !== fecha) inp.value = fecha;
  $("registroTitle").textContent = (glp ? "Inspección de vehículo GLP" : "Sondeo de autotanque") + (editar ? " · corrigiendo " + editar.placa : "");
  $("registroSub").textContent = glp ? "Revise el vehículo y marque SI o NO en cada requisito." : "Al escribir una placa conocida se llenan el propietario y el conductor.";
  $("registroAviso").classList.toggle("hidden", !ant);
  if (ant) $("registroAviso").textContent = "Todavía puede completar " + ant.titulo + " hasta el " + fechaLarga(ant.hasta) + ": elija una fecha de ese mes.";
}

export function pintarGuardados(lista, abiertos) {
  $("regGuardados").innerHTML = !lista.length ? "" : `<div class="guardados">
      <div><button id="verGuardados" class="button button-light" type="button">${abiertos ? "Ocultar lo guardado" : "Corregir lo guardado (" + lista.length + ")"}</button></div>
      ${abiertos ? lista.map((r) => `<div class="dispatch-card"><div class="dispatch-title">${esc(r.placa)}</div>
        <div class="dispatch-sub">${esc([r.propietario, r.conductor, r.producto, r.total && nf.format(r.total) + " gal", r.cumple === "NO" ? "No cumple" : ""].filter(Boolean).join(" · "))}</div>
        <div class="acciones"><button class="button button-light button-small" type="button" data-editar="${r.indice}">Editar</button>
        <button class="button button-danger button-small" type="button" data-borrar="${r.indice}">Borrar</button></div></div>`).join("") : ""}</div>`;
}
