// Registro de autotanques y vehículos GLP: escribir, guardar, corregir y borrar. También el cierre de mes.
import { calcularSondeo, factorSugerido } from "../modelo/calculo.js";
import { cola, nuevoPendiente } from "../modelo/cola.js";
import { listaDe, mesEnCache, regDatos, vehiculosDe } from "../modelo/datos.js";
import { state } from "../modelo/estado.js";
import { fechaLarga } from "../modelo/fechas.js";
import { numero, placaLimpia, suma } from "../modelo/numeros.js";
import { accionGuardar, fechaInicial, fechaPermitida, formatoGuia, limitesFecha, MAX_COMPARTIMIENTOS, REGISTROS, validarRegistro } from "../modelo/registro.js";
import { $, aviso, confirmar } from "../vista/comun.js";
import * as form from "../vista/formulario.js";
import { pintarGuardados, pintarRegistro, ponerFecha } from "../vista/registro.js";
import { encolar, enviarPendientes } from "./envio.js";
import { irA, registrarPantalla } from "./navegacion.js";
import { cargarMes, claveRegistro, enviar } from "./sesion.js";

const esGlp = () => state.vista === "glp";
const requisitos = () => state.activo.requisitos[state.vista];

/** ¿Se puede perder lo escrito? Pregunta solo si hay algo sin guardar. */
export const descartar = () => !form.estaSucio() || confirmar("Tiene datos sin guardar. ¿Descartarlos?");

/* ---------------- pantalla ---------------- */

function mostrarRegistro() {
  const limites = limitesFecha();
  if (!state.fecha) state.fecha = fechaInicial(limites);
  pintarRegistro({ glp: esGlp(), editar: state.editar, ant: state.activo.mesAnterior, fecha: state.fecha, limites });
  if (form.formularioVacio()) {
    form.pintarFormulario({ glp: esGlp(), editar: state.editar, requisitos: requisitos(), conocidos: vehiculosDe(state.vista) });
    calcular();
  }
  mostrarGuardados();
}

const mostrarGuardados = () => pintarGuardados(listaDe(regDatos(), state.vista).filter((r) => r.fecha === state.fecha), state.verGuardados);

/** Abre el formulario con un registro para corregirlo, o vacío con null. */
function abrirFormulario(r) {
  state.editar = r;
  form.vaciarFormulario();
  mostrarRegistro();
}

export const limpiarForm = () => abrirFormulario(null);

/** Abre un registro que todavía no se envía. */
export function corregirPendiente(p) {
  irA(p.tipo);
  if (state.vista !== p.tipo) return;
  state.fecha = p.fecha;
  abrirFormulario(Object.assign({}, p.datos, { fecha: p.fecha, pendiente: p.id }));
}

async function cambiarFecha(f) {
  if (!f) return;
  if (!fechaPermitida(f)) { aviso("Esa fecha no se puede registrar aquí.", true); ponerFecha(state.fecha); return; }
  const clave = f.slice(0, 7);
  // Sin conexión se puede registrar aunque ese mes no esté descargado.
  if ((navigator.onLine || mesEnCache(clave)) && !(await cargarMes(clave))) { ponerFecha(state.fecha); return; }
  state.fecha = f;
  mostrarRegistro();
}

/* ---------------- mientras se escribe ---------------- */

const factorEscrito = () => factorSugerido(numero(form.valor("api")), numero(form.valor("temperatura")));

function calcular() {
  if (esGlp()) return;
  const factor = numero(form.valor("factor"));
  form.pintarCalculo(calcularSondeo({ total: suma(form.volumenes()), factor, producto: form.valor("producto") }, state.activo.papeleta), factor, factorEscrito());
}

function autollenar() {
  const placa = placaLimpia(form.valor("placa")), v = vehiculosDe(state.vista).find((x) => x.placa === placa);
  if (!v || state.editar) return;
  ["propietario"].concat(esGlp() ? [] : ["conductor"]).forEach((n) => form.autollenar(n, v[n]));
}

function numerarSellos() {
  const base = numero(form.valor("selloValvula"));
  form.numerarSellos(base === "" || !isFinite(base) ? "" : base + 1);
}

function ponerGuiones(inp, borrando) {
  const { texto, pos } = formatoGuia(inp.value, inp.selectionStart, borrando);
  inp.value = texto;
  inp.setSelectionRange(pos, pos);
}

function alEscribir(e) {
  const nombre = e.target.name;
  if (nombre === "placa") autollenar();
  if (nombre === "guia") ponerGuiones(e.target, /^delete/.test(e.inputType || ""));
  if (nombre === "selloValvula") numerarSellos();
  // El factor no se escribe: sale de la API y la temperatura. Al corregir, el guardado se conserva hasta que cambie una de ellas.
  if (nombre === "api" || nombre === "temperatura") form.ponerValor("factor", factorEscrito());
  calcular();
}

function agregarCompartimiento() {
  const n = form.cuantosCompartimientos();
  if (n >= MAX_COMPARTIMIENTOS) { aviso("Máximo " + MAX_COMPARTIMIENTOS + " compartimientos.", true); return; }
  // Sigue la numeración del último, sin tocar los sellos ya guardados.
  const previo = numero(n ? form.selloDe(n - 1) : form.valor("selloValvula"));
  form.agregarCompartimiento(previo === "" ? "" : String(previo + 1));
}

function quitarCompartimiento() {
  if (form.cuantosCompartimientos() < 2) { aviso("Debe quedar al menos un compartimiento.", true); return; }
  form.quitarCompartimiento();
  calcular();
}

const BOTONES = {
  todoSi: form.marcarTodoSi,
  masComp: agregarCompartimiento,
  menosComp: quitarCompartimiento,
  cancelar: () => { if (!state.ocupado) { limpiarForm(); aviso("Ingreso cancelado: no se guardó nada."); } }
};

/* ---------------- guardar ---------------- */

async function guardar(boton) {
  if (state.ocupado) return;
  const { datos: d, error, campo } = validarRegistro(form.leerFormulario(esGlp(), requisitos()), state.vista, requisitos());
  if (error) { aviso(error, true); form.enfocarCampo(campo); return; }
  const e = state.editar, tipo = state.vista, fecha = state.fecha, pendiente = e && e.pendiente;
  if (pendiente && !cola.lista().some((p) => p.id === pendiente)) { aviso("Ese registro ya se envió. Cancele y corríjalo desde «Corregir lo guardado».", true); return; }
  const repetido = listaDe(regDatos(), tipo).some((r) => r.fecha === fecha && r.placa === d.placa) ||
    cola.lista().some((p) => p.tipo === tipo && p.fecha === fecha && p.datos.placa === d.placa);
  if (!e && repetido && !confirmar(d.placa + " ya tiene un registro en esta fecha. ¿Guardar otro?")) return;
  const clave = claveRegistro();
  if (!clave) return;
  const espera = nuevoPendiente(pendiente, { tipo, clave, fecha, datos: d });
  if (pendiente || (!e && (!navigator.onLine || state.enviandoCola))) {
    if (!encolar(espera)) return;
    irA("home");
    aviso(d.placa + " guardado en este dispositivo. Se enviará al volver el internet.");
    enviarPendientes();
    return;
  }
  const cuerpo = { accion: accionGuardar(tipo), clave, fecha, datos: d };
  if (e) Object.assign(cuerpo, { indice: e.indice, placaAnterior: e.placa });
  // Al guardar bien se limpia todo y se vuelve al menú; si falla, lo escrito se conserva.
  if (await enviar(cuerpo, boton, d.placa + " guardado en el Google Sheet.")) { irA("home"); return; }
  // Se cortó la conexión a la mitad: no se pierde, y antes de reenviarlo se comprueba si llegó.
  if (!e && state.fallo === "red" && encolar(Object.assign(espera, { duda: true, intento: Date.now() }))) {
    irA("home");
    aviso("La conexión falló. " + d.placa + " quedó en este dispositivo y se enviará solo.");
  }
}

/* ---------------- lo ya guardado ---------------- */

async function borrar(r, boton) {
  if (!confirmar("¿Borrar el registro de " + r.placa + " del " + fechaLarga(r.fecha) + "? Se quita del Google Sheet.")) return;
  const clave = claveRegistro();
  if (!clave) return;
  if (await enviar({ accion: "borrar", clave, tipo: esGlp() ? "glp" : "sondeo", fecha: r.fecha, indice: r.indice, placaAnterior: r.placa }, boton, r.placa + " borrado.")) {
    if (state.editar && state.editar.indice === r.indice) limpiarForm(); else mostrarRegistro();
  }
}

function accionGuardado(e) {
  if (e.target.id === "verGuardados") { state.verGuardados = !state.verGuardados; mostrarGuardados(); return; }
  const { editar, borrar: quitar } = e.target.dataset, ref = editar || quitar;
  if (ref === undefined || state.ocupado) return;
  if (state.enviandoCola) { aviso("Se están enviando los registros pendientes. Espere un momento.", true); return; }
  const r = listaDe(regDatos(), state.vista).find((x) => x.indice === Number(ref));
  if (!r) return;
  if (quitar) { borrar(r, e.target); return; }
  if (!descartar()) return;
  abrirFormulario(r);
  form.verFormulario();
}

async function cerrarMes() {
  const a = state.activo;
  if (cola.lista().length) { aviso("Hay registros sin enviar en este dispositivo. Envíelos antes de cerrar el mes.", true); return; }
  if (!confirmar("¿Cerrar " + a.titulo + "?\n\nSe guardará una copia en el Histórico y las hojas quedarán limpias para el mes siguiente. Esto no se puede deshacer desde la app.")) return;
  const clave = claveRegistro();
  if (!clave) return;
  if (await enviar({ accion: "cerrarMes", clave, mes: a.clave }, $("closeMonthButton"), a.titulo + " cerrado.")) irA("home");
}

export function iniciarRegistro() {
  REGISTROS.forEach((tipo) => registrarPantalla(tipo, { id: "registroView", dibujar: mostrarRegistro, alEntrar: () => { state.fecha = ""; } }));
  $("regDate").addEventListener("change", (e) => cambiarFecha(e.target.value));
  const caja = $("regForm");
  caja.addEventListener("submit", (e) => { e.preventDefault(); guardar(form.botonGuardar()); });
  caja.addEventListener("input", alEscribir);
  // Las flechas del teclado y la rueda o el panel táctil no deben cambiar un número ya escrito.
  caja.addEventListener("keydown", (e) => {
    if (e.target.type === "number" && (e.key === "ArrowUp" || e.key === "ArrowDown")) e.preventDefault();
  });
  caja.addEventListener("wheel", (e) => {
    if (e.target.type === "number" && e.target === document.activeElement) e.target.blur();
  }, { passive: true });
  caja.addEventListener("click", (e) => { const accion = BOTONES[e.target.id]; if (accion) accion(); });
  $("regGuardados").addEventListener("click", accionGuardado);
  $("closeMonthButton").addEventListener("click", cerrarMes);
  window.addEventListener("beforeunload", (e) => { if (form.estaSucio()) { e.preventDefault(); e.returnValue = ""; } });
}
