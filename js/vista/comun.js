// Piezas que usan todas las pantallas.
export const $ = (id) => document.getElementById(id);
export const nf = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 });
export const nf5 = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 5 });
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fmt = (v, f) => (v === "" || v == null ? "—" : typeof v === "number" ? (f || nf).format(v) : String(v));

let msgTimer = null;
export function aviso(texto, error) {
  const el = $("message");
  el.textContent = texto;
  el.classList.toggle("error", !!error);
  el.classList.remove("hidden");
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => el.classList.add("hidden"), error ? 9000 : 3500);
}

export const confirmar = (texto) => window.confirm(texto);

export function kv(etiqueta, v, clase) {
  return `<div class="kv"><span class="kv-label">${esc(etiqueta)}</span><span class="kv-value ${clase || ""}">${esc(v)}</span></div>`;
}

/** Bloquea el botón mientras dura un trabajo. Devuelve la función que lo deja como estaba. */
export function ocuparBoton(boton, texto) {
  const antes = boton.textContent;
  boton.disabled = true;
  boton.textContent = texto;
  return () => { boton.disabled = false; boton.textContent = antes; };
}
