// Lo que rodea a las pantallas: encabezado, selector de mes, cambio de pantalla y bloque de fechas.
import { $, esc } from "./comun.js";

export function pintarEstado(d, configurada) {
  const st = $("connectionStatus");
  st.textContent = navigator.onLine ? "● En línea" : "● Sin conexión (datos guardados)";
  st.classList.toggle("offline", !navigator.onLine);
  $("dataInfo").textContent = !configurada ? "Sin conectar al Google Sheet."
    : !d ? "Cargando datos…"
    : d.titulo + (d.estado === "activo" ? " · mes en curso" : " · mes cerrado (solo consulta)") + " · datos del " + d.generado.replace("T", " ").slice(0, 16);
}

export const pintarConfigurada = (si) => $("sinConfigurar").classList.toggle("hidden", si);

export function pintarMeses(meses, elegido) {
  const sel = $("monthSelect");
  sel.innerHTML = meses.map((m) =>
    `<option value="${esc(m.clave)}">${esc(m.titulo)}${m.estado === "activo" ? " (en curso)" : ""}</option>`).join("");
  sel.value = elegido;
}

export const bloquearMeses = (si) => { $("monthSelect").disabled = si; };
export const bloquearSincronizar = (si) => { $("refreshButton").disabled = si; };

export function mostrarVista(id) {
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  $(id).classList.remove("hidden");
}

export const subir = () => window.scrollTo({ top: 0, behavior: "smooth" });

/** Dibuja los bloques de fechas vacíos; se llenan al abrir cada consulta. */
export function crearRangos({ alCambiar, alPedirTodo }) {
  document.querySelectorAll("[data-rango]").forEach((caja) => {
    caja.innerHTML = `<label class="field"><span>Desde</span><input type="date" data-extremo="desde"></label>
        <label class="field"><span>Hasta</span><input type="date" data-extremo="hasta"></label>
        <button class="button button-light" type="button">Todo el mes</button>`;
    caja.addEventListener("change", (e) => alCambiar(e.target.dataset.extremo, e.target.value));
    caja.querySelector("button").addEventListener("click", alPedirTodo);
  });
}

export function pintarRango(r, limites) {
  document.querySelectorAll(".view:not(.hidden) [data-rango] input").forEach((inp) => {
    inp.min = limites.desde;
    inp.max = limites.hasta;
    if (inp.value !== r[inp.dataset.extremo]) inp.value = r[inp.dataset.extremo];
  });
}

/* ---- clave de registro ---- */

export const leerClave = () => ({ clave: $("regKey").value.trim(), recordar: $("regRemember").checked });
export const enfocarClave = () => $("regKey").focus();
export function ponerClave(clave) { $("regKey").value = clave; $("regRemember").checked = true; }
