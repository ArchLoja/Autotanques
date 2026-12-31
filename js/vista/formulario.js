// Formulario de sondeo de autotanque y de inspección de GLP.
import { PRODUCTOS } from "../modelo/registro.js";
import { $, esc, kv, nf, nf5 } from "./comun.js";

const NUM = 'type="number" step="any" inputmode="decimal"';
const form = () => $("regForm");
const sellos = () => $("comps").querySelectorAll("[data-sello]");

export const vaciarFormulario = () => { form().innerHTML = ""; };
export const formularioVacio = () => !form().innerHTML;
export const verFormulario = () => form().scrollIntoView({ behavior: "smooth" });
export const botonGuardar = () => form().querySelector("[type=submit]");

/* ---------------- dibujo ---------------- */

function campo(id, etiqueta, valor, extra) {
  return `<label class="field"><span>${etiqueta}</span><input name="${id}" value="${esc(valor)}" ${extra || 'type="text" maxlength="80"'}></label>`;
}

function filaComp(i, c) {
  return `<div class="comp"><b>${i + 1}</b>
      <label class="field"><input data-vol ${NUM} placeholder="Galones" aria-label="Volumen del compartimiento ${i + 1}" value="${esc(c ? c.volumen : "")}"></label>
      <label class="field"><input data-sello ${NUM} placeholder="Sello" aria-label="Sello del compartimiento ${i + 1}" value="${esc(c ? c.sello : "")}"></label></div>`;
}

/** editar: el registro que se corrige, o null. conocidos: vehículos de ese tipo ya registrados. */
export function pintarFormulario({ glp, editar, requisitos, conocidos }) {
  const r = editar || {}, comp = r.compartimientos || [];
  const opciones = Object.assign({}, PRODUCTOS);
  if (r.producto && !opciones[r.producto]) opciones[r.producto] = r.producto;
  form().innerHTML = `
      <fieldset class="group"><legend>${glp ? "Vehículo" : "Autotanque"}</legend><div class="group-grid">
        ${campo("placa", "Placa", r.placa, 'type="text" list="placas" maxlength="10" autocapitalize="characters" placeholder="Ej.: LAA3218"')}
        <datalist id="placas">${conocidos.map((v) => `<option value="${esc(v.placa)}">${esc(v.propietario)}</option>`).join("")}</datalist>
        ${campo("propietario", "Propietario", r.propietario)}
        ${glp ? "" : campo("conductor", "Conductor", r.conductor) + `
        <label class="field"><span>Producto</span><select name="producto" data-inicial="${esc(r.producto || "")}"><option value="">Elija…</option>
          ${Object.entries(opciones).map(([k, t]) => `<option value="${esc(k)}"${k === r.producto ? " selected" : ""}>${esc(k)} · ${esc(t)}</option>`).join("")}</select></label>
        ${campo("guia", "Guía de remisión", r.guia, 'type="text" inputmode="numeric" maxlength="40" placeholder="Ej.: 010-045-0058353"')}
        ${campo("api", "API de la guía", r.api, NUM)}`}
        ${campo("inspector", "Inspector", r.inspector, 'type="text" maxlength="80" autocapitalize="characters" class="mayus" required')}
      </div></fieldset>
      ${glp ? "" : `
      <fieldset class="group"><legend>Sellos y volumen por compartimiento</legend>
        <div class="group-grid">${campo("selloValvula", "Sello de válvula", r.selloValvula, NUM)}</div>
        <div id="comps">${Array.from({ length: comp.length || 4 }, (_, i) => filaComp(i, comp[i])).join("")}</div>
        <button id="masComp" class="button button-light button-small" type="button">+ Agregar compartimiento</button>
        <button id="menosComp" class="button button-outline button-small" type="button">− Quitar el último</button>
      </fieldset>
      <fieldset class="group"><legend>Medición</legend><div class="group-grid">
        ${campo("temperatura", "Temperatura °F", r.temperatura, NUM)}
        <div class="field"><label class="field"><span>Factor volumétrico (automático)</span><input name="factor" type="text" readonly tabindex="-1" placeholder="Con API y temperatura" value="${esc(r.factor)}"></label><small id="avisoFactor"></small></div>
      </div><div id="calculo" class="kv-grid" style="margin-top:12px"></div></fieldset>`}
      <fieldset class="group"><legend>Inspección técnica visual</legend>
        <button id="todoSi" class="button button-light button-small" type="button">Marcar todo SI</button>
        ${requisitos.map((q) => `<div class="sino" role="radiogroup" aria-label="${esc(q.etiqueta)}"><span>${esc(q.etiqueta)}</span><div class="sino-op">
          ${["SI", "NO"].map((v) => `<label><input type="radio" name="q_${q.id}" value="${v}"${(r.revision || {})[q.id] === v ? " checked" : ""}><span>${v}</span></label>`).join("")}</div></div>`).join("")}
      </fieldset>
      <div class="form-actions">
        <button class="button button-primary" type="submit">${editar ? "Guardar corrección" : "Guardar"}</button>
        <button id="cancelar" class="button button-outline" type="button">Cancelar</button>
      </div>`;
}

/** c: calcularSondeo(). sugerido: el factor que saldría con la API y la temperatura escritas. */
export function pintarCalculo(c, factor, sugerido) {
  const gal = (v) => nf.format(v) + " gal", falta = (l) => "Falta " + l.join(" y ");
  $("calculo").innerHTML = kv("Volumen total por varilla", c.total ? gal(c.total) : "Falta volumen") +
    kv("Volumen a 60 °F La Toma", c.v60 === "" ? falta(c.faltan) : gal(c.v60)) +
    kv("Papeleta a 60 °F", c.papeleta === "" ? "Falta producto" : gal(c.papeleta)) +
    kv("Diferencia", c.diferencia === "" ? falta(c.faltan.concat(c.papeleta === "" ? "producto" : [])) : gal(c.diferencia), c.diferencia !== "" && c.diferencia < 0 ? "bad" : "");
  // Solo pasa al corregir: el factor guardado no sale de la API y la temperatura guardadas.
  $("avisoFactor").textContent = sugerido === "" || factor === "" || Math.abs(sugerido - factor) < 0.00002 ? ""
    : `Guardado: ${nf5.format(factor)}. Con esta API y temperatura sería ${nf5.format(sugerido)}: revise esos datos.`;
}

/* ---------------- lectura ---------------- */

export const valor = (nombre) => form().elements[nombre].value.trim();
export const ponerValor = (nombre, v) => { form().elements[nombre].value = v; };
export const volumenes = () => Array.from($("comps").querySelectorAll("[data-vol]"), (i) => Number(i.value) || 0);

const numeroMalo = () => Array.from(form().querySelectorAll("input[type=number]")).find((i) => i.validity.badInput || i.validity.rangeUnderflow || Number(i.value) < 0);

/** Todo lo escrito, sin revisar: la validación está en modelo/registro.js. */
export function leerFormulario(glp, requisitos) {
  const f = { numeroMalo: !!numeroMalo(), revision: {} };
  ["placa", "propietario", "inspector"].concat(glp ? [] : ["conductor", "producto", "guia", "api", "selloValvula", "temperatura", "factor"]).forEach((n) => { f[n] = valor(n); });
  if (!glp) f.compartimientos = Array.from($("comps").children, (c) => ({ volumen: c.querySelector("[data-vol]").value, sello: c.querySelector("[data-sello]").value }));
  requisitos.forEach((q) => { f.revision[q.id] = form().elements["q_" + q.id].value; });
  return f;
}

/** Lleva el cursor al campo que indicó la validación. */
export function enfocarCampo({ nombre, compartimiento, numeroMalo: malo }) {
  const el = malo ? numeroMalo() : nombre ? form().elements[nombre] : $("comps").children[compartimiento].querySelector("[data-vol]");
  if (el) (el instanceof RadioNodeList ? el[0] : el).focus();
}

export const estaSucio = () => Array.from(form().querySelectorAll("input, select")).some((i) =>
  i.type === "radio" || i.type === "checkbox" ? i.checked !== i.defaultChecked
    : i.tagName === "SELECT" ? !(i.selectedOptions[0] || {}).defaultSelected && i.value !== (i.dataset.inicial || "") : i.value !== i.defaultValue);

/* ---------------- ayudas al escribir ---------------- */

/** Solo reemplaza lo que esté vacío o lo que puso el autollenado anterior. */
export function autollenar(nombre, v) {
  const inp = form().elements[nombre];
  if (!inp.value || inp.value === inp.dataset.auto) { inp.value = v; inp.dataset.auto = v; }
}

/** primero: sello del primer compartimiento; los demás siguen la numeración. Con "" se borran. */
export function numerarSellos(primero) {
  sellos().forEach((inp, i) => { inp.value = primero === "" ? "" : String(primero + i); });
}

export const marcarTodoSi = () => form().querySelectorAll('input[value="SI"]').forEach((i) => { i.checked = true; });

export const cuantosCompartimientos = () => $("comps").children.length;
export const selloDe = (i) => sellos()[i].value;
export const quitarCompartimiento = () => $("comps").lastElementChild.remove();
export function agregarCompartimiento(sello) {
  $("comps").insertAdjacentHTML("beforeend", filaComp(cuantosCompartimientos()));
  sellos()[cuantosCompartimientos() - 1].value = sello;
}
