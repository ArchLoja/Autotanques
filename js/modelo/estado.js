// Lo que la aplicación tiene en memoria. Aquí no hay nada de pantalla.
export const state = {
  activo: null,     // datos del mes en curso
  meses: {},        // datos por mes ya cargados
  mesSel: "",       // mes que se consulta
  vista: "home",
  fecha: "",
  editar: null,     // registro guardado que se está corrigiendo
  verGuardados: false,
  mesPrevio: "",    // mes que se consultaba antes de abrir el informe
  cargandoInforme: false,
  rangos: {},
  ocupado: false,
  fallo: "",        // por qué falló el último envío: "red" o "servidor"
  enviandoCola: false
};
