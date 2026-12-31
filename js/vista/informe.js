// Pantalla del informe mensual de sondeo.
import { fechaLarga } from "../modelo/fechas.js";
import { $, esc } from "./comun.js";

export const pintarCargando = () => { $("informeContent").innerHTML = '<div class="empty-state">Cargando el mes…</div>'; };
export const pintarSinSondeos = (d) => { $("informeContent").innerHTML = `<div class="empty-state">No hay autotanques registrados en ${esc(d.titulo)}.</div>`; };

/** ant: el mes anterior, mientras se pueda completar. sinEnviar: sondeos de ese mes que siguen en el dispositivo. */
export function pintarInforme(d, parrafos, ant, sinEnviar) {
  $("informeContent").innerHTML = `
      ${d.estado === "activo" ? `<div class="notice">${esc(d.titulo)} todavía no se cierra: el número de autotanques puede cambiar.</div>` : ""}
      ${ant && ant.clave === d.clave ? `<div class="notice">Todavía se puede completar ${esc(d.titulo)} hasta el ${esc(fechaLarga(ant.hasta))}: el número de autotanques puede cambiar.</div>` : ""}
      ${sinEnviar ? `<div class="notice">Hay ${sinEnviar} autotanque${sinEnviar === 1 ? "" : "s"} de este mes sin enviar: no se cuenta${sinEnviar === 1 ? "" : "n"} en el informe.</div>` : ""}
      <div class="result-card"><div class="result-head informe-head"><div class="result-title">${esc(d.titulo)}</div>
        <button id="copiarInforme" class="button button-primary button-small" type="button">Copiar texto</button></div>
        <div id="informeTexto" class="result-body informe-texto">${parrafos.map((p) => `<p>${esc(p)}</p>`).join("")}</div></div>
      <div class="form-actions"><button id="descargarPdf" class="button button-light" type="button">Descargar hoja del mes (PDF)</button></div>`;
}

export const seleccionarTexto = () => window.getSelection().selectAllChildren($("informeTexto"));

export function descargarPdf(nombre, base64) {
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "application/pdf" }));
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 60000);
}
