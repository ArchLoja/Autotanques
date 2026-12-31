// Punto de entrada: conecta los controladores y carga los datos.
import { iniciarConsultas } from "./controlador/consultas.js";
import { enviarPendientes } from "./controlador/envio.js";
import { iniciarInforme } from "./controlador/informe.js";
import { irA, pintarEstado } from "./controlador/navegacion.js";
import { iniciarPendientes } from "./controlador/pendientes.js";
import { descartar, iniciarRegistro } from "./controlador/registro.js";
import { cambiarMes, cargar, sincronizar } from "./controlador/sesion.js";
import { configurada } from "./modelo/api.js";
import { state } from "./modelo/estado.js";
import { $ } from "./vista/comun.js";

function iniciarMenu() {
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => irA(b.dataset.view)));
  document.querySelectorAll(".back-home").forEach((b) => b.addEventListener("click", () => { if (!state.ocupado && descartar()) irA("home"); }));
  $("refreshButton").addEventListener("click", async () => { await sincronizar(); enviarPendientes(true); });
  $("monthSelect").addEventListener("change", (e) => cambiarMes(e.target.value));
  window.addEventListener("online", async () => { pintarEstado(); if (configurada()) { await sincronizar(); enviarPendientes(true); } });
  window.addEventListener("offline", pintarEstado);
}

iniciarMenu();
iniciarRegistro();
iniciarPendientes();
iniciarConsultas();
iniciarInforme();
cargar().then(() => enviarPendientes(true));

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {}));
}
