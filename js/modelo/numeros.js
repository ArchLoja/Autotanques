// Textos y números, sin nada de pantalla.

export const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const placaLimpia = (s) => String(s || "").toUpperCase().replace(/[\s-]/g, "");
export const suma = (l) => l.reduce((a, b) => a + b, 0);
/** Desviación estándar de la muestra, igual que STDEV en el Excel. */
export const desviacion = (l) => { const m = suma(l) / l.length; return Math.sqrt(suma(l.map((v) => (v - m) ** 2)) / (l.length - 1)); };
export const numero = (t) => (t === "" ? "" : Number(t));
