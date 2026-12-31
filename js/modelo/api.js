// Comunicación con el Google Sheet (Apps Script).
import { CONFIG } from "../config.js";

const API = String(CONFIG.autotanquesApi || "");

export const configurada = () => /^https:\/\/script\.google\.com\/.+\/exec$/.test(API);

async function leer(r) {
  if (!r.ok) throw new Error("El servidor respondió HTTP " + r.status);
  const d = await r.json();
  // «servidor»: la hoja contestó que no. Cualquier otro error deja la duda de si el envío llegó.
  if (!d || !d.ok) throw Object.assign(new Error((d && d.error) || "Respuesta no válida."), { servidor: !!(d && d.error) });
  return d;
}

/** fetch con tiempo límite: con mala señal no se queda esperando para siempre. */
async function pedir(url, opciones) {
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 60000);
  try { return await leer(await fetch(url, Object.assign({ signal: corte.signal }, opciones))); }
  catch (err) {
    if (err.name === "AbortError" || err instanceof TypeError) throw new Error("No hubo respuesta: revise la conexión.");
    throw err;
  } finally { clearTimeout(reloj); }
}

function direccion(accion, mes) {
  const url = new URL(API);
  url.searchParams.set("accion", accion);
  if (mes) url.searchParams.set("mes", mes);
  url.searchParams.set("t", Date.now());
  return url.toString();
}

/** Datos de un mes; sin mes, los del mes en curso. */
export const apiGet = (mes) => pedir(direccion("datos", mes), { cache: "no-store" });

/** Hoja del mes en PDF: { nombre, pdf } con el archivo en base64. */
export const apiPdf = (mes) => pedir(direccion("pdf", mes), { cache: "no-store" });

export const apiPost = (cuerpo) => pedir(API, {
  method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(cuerpo)
});
