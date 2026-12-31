// Aviso con los registros que todavía no se envían.
import { $, esc } from "./comun.js";

export function pintarPendientes(l, enviando) {
  const n = l.length;
  $("pendientes").classList.toggle("hidden", !n);
  $("pendientes").innerHTML = !n ? "" : `<div class="pend-head"><div><strong>${n} registro${n === 1 ? "" : "s"} sin enviar</strong>
        <small>${n === 1 ? "Está guardado" : "Están guardados"} solo en este dispositivo. ${enviando ? "Enviando…" : "Se envía" + (n === 1 ? "" : "n") + " solo" + (n === 1 ? "" : "s") + " al volver el internet, con la app abierta."}</small></div>
        <button class="button button-light button-small" type="button" data-pend-enviar${enviando ? " disabled" : ""}>Enviar ahora</button></div>` +
    l.map((p) => `<div class="dispatch-card pending"><div class="dispatch-title">${esc(p.datos.placa)} · ${p.tipo === "glp" ? "GLP" : "Autotanque"}</div>
        <div class="dispatch-sub">${esc([p.fecha, p.datos.propietario, p.datos.conductor, p.datos.producto].filter(Boolean).join(" · "))}</div>
        ${p.error ? `<div class="dispatch-sub bad-text">No se aceptó: ${esc(p.error)}</div>` : ""}
        <div class="acciones"><button class="button button-light button-small" type="button" data-pend-editar="${esc(p.id)}">Editar</button>
        <button class="button button-danger button-small" type="button" data-pend-borrar="${esc(p.id)}">Borrar</button></div></div>`).join("");
}
