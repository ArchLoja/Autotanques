// Consultas: resultados de autotanques, inspecciones visuales y buscar vehículo.
import * as modelo from "../modelo/consultas.js";
import { datos } from "../modelo/datos.js";
import { norm } from "../modelo/numeros.js";
import { $, aviso } from "../vista/comun.js";
import * as vista from "../vista/consultas.js";
import { crearRangos, pintarRango } from "../vista/marco.js";
import { registrarPantalla, render } from "./navegacion.js";

const mostrarVacio = (id) => vista.pintarVacio(id, modelo.rangoInvalido(), modelo.textoRango());

function mostrarResultados() {
  const r = modelo.resultados();
  if (r.lista.length) vista.pintarResultados(r, modelo.textoRango()); else mostrarVacio("resultados");
}

function mostrarInspecciones() {
  const { clave, soloMalos } = vista.filtroInspecciones(), r = modelo.inspecciones(clave);
  if (r.todos.length) vista.pintarInspecciones(r, soloMalos, modelo.textoRango()); else mostrarVacio("inspecciones");
}

function mostrarBusqueda() {
  const texto = vista.textoBuscado();
  if (norm(texto)) vista.pintarBusqueda(modelo.buscarVehiculos(texto), modelo.textoRango()); else vista.pedirTexto();
}

function cambiarRango(extremo, valor) {
  const d = datos();
  if (!valor || !d) return;
  if (valor.slice(0, 7) !== d.clave) { aviso("Elija fechas de " + d.titulo + ". Para otro mes, cámbielo arriba en «Mes».", true); return; }
  modelo.moverRango(extremo, valor);
  render();
}

export function iniciarConsultas() {
  const conRango = (mostrar) => () => { pintarRango(modelo.rango(), modelo.limitesMes()); mostrar(); };
  registrarPantalla("resultados", { dibujar: conRango(mostrarResultados) });
  registrarPantalla("inspecciones", { dibujar: conRango(mostrarInspecciones) });
  registrarPantalla("buscar", { dibujar: conRango(mostrarBusqueda), alEntrar: vista.borrarBusqueda });
  crearRangos({ alCambiar: cambiarRango, alPedirTodo: () => { modelo.quitarRango(); render(); } });
  $("inspTipo").addEventListener("change", mostrarInspecciones);
  $("inspNo").addEventListener("change", mostrarInspecciones);
  $("searchForm").addEventListener("submit", (e) => { e.preventDefault(); mostrarBusqueda(); });
  $("clearButton").addEventListener("click", () => { vista.borrarBusqueda(); mostrarBusqueda(); });
}
