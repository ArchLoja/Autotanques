(() => {
  "use strict";

  const API = String((window.APP_CONFIG || {}).autotanquesApi || "");
  const PREFIJO = "autotanques:";
  const $ = (id) => document.getElementById(id);
  const PRODUCTOS = { DP: "Diésel Premium", PM: "Premezcla" };
  const REGISTROS = ["cldh", "glp"];
  const CONSULTAS = ["resultados", "inspecciones", "buscar", "informe"];

  const state = {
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

  /* ---------------- utilidades ---------------- */

  const nf = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 });
  const nf5 = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 5 });
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const placaLimpia = (s) => String(s || "").toUpperCase().replace(/[\s-]/g, "");
  const fmt = (v, f) => (v === "" || v == null ? "—" : typeof v === "number" ? (f || nf).format(v) : String(v));
  const suma = (l) => l.reduce((a, b) => a + b, 0);
  /** Desviación estándar de la muestra, igual que STDEV en el Excel. */
  const desviacion = (l) => { const m = suma(l) / l.length; return Math.sqrt(suma(l.map((v) => (v - m) ** 2)) / (l.length - 1)); };
  const pad = (n) => String(n).padStart(2, "0");

  function hoyYmd() {
    const d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function fechaLarga(ymd) {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(PREFIJO + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(PREFIJO + k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } },
    del(k) { try { localStorage.removeItem(PREFIJO + k); } catch (e) { /* nada */ } }
  };

  let msgTimer = null;
  function aviso(texto, error) {
    const el = $("message");
    el.textContent = texto;
    el.classList.toggle("error", !!error);
    el.classList.remove("hidden");
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => el.classList.add("hidden"), error ? 9000 : 3500);
  }

  /* ---------------- API ---------------- */

  const configurada = () => /^https:\/\/script\.google\.com\/.+\/exec$/.test(API);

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

  async function apiGet(mes) {
    const url = new URL(API);
    url.searchParams.set("accion", "datos");
    if (mes) url.searchParams.set("mes", mes);
    url.searchParams.set("t", Date.now());
    return pedir(url.toString(), { cache: "no-store" });
  }

  const apiPost = (cuerpo) => pedir(API, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(cuerpo)
  });

  function recibir(d) {
    state.meses[d.clave] = d;
    if (d.estado === "activo") {
      const seguia = !state.mesSel || (state.activo && state.mesSel === state.activo.clave);
      state.activo = d;
      if (seguia) state.mesSel = d.clave;
      store.set("activo", d);
    } else {
      if (state.activo) state.activo.meses = d.meses;
      store.set("mes:" + d.clave, d);
    }
    pintarMeses();
  }

  async function cargarMes(clave, forzar) {
    if (state.meses[clave] && !forzar) return true;
    const cache = store.get("mes:" + clave);
    if (cache && !forzar) { state.meses[clave] = cache; return true; }
    if (!navigator.onLine) { aviso("Ese mes no está guardado en este dispositivo y no hay conexión.", true); return false; }
    try { recibir(await apiGet(clave)); return true; }
    catch (err) { aviso("No se pudo abrir el mes: " + err.message, true); return false; }
  }

  async function sincronizar() {
    if (!configurada()) { aviso("Falta configurar la URL de Apps Script en config.js.", true); return; }
    if (!navigator.onLine) { aviso("No hay conexión: se muestran los datos guardados en este dispositivo.", true); return; }
    $("refreshButton").disabled = true;
    try {
      recibir(await apiGet());
      if (state.mesSel !== state.activo.clave) recibir(await apiGet(state.mesSel));
      render();
      aviso("Datos actualizados.");
    } catch (err) {
      aviso("No se pudo sincronizar: " + err.message, true);
    } finally {
      $("refreshButton").disabled = false;
      pintarEstado();
    }
  }

  /* ---------------- encabezado y navegación ---------------- */

  const datos = () => state.meses[state.mesSel] || state.activo;

  function pintarEstado() {
    const st = $("connectionStatus");
    st.textContent = navigator.onLine ? "● En línea" : "● Sin conexión (datos guardados)";
    st.classList.toggle("offline", !navigator.onLine);
    const d = datos();
    $("dataInfo").textContent = !configurada() ? "Sin conectar al Google Sheet."
      : !d ? "Cargando datos…"
      : d.titulo + (d.estado === "activo" ? " · mes en curso" : " · mes cerrado (solo consulta)") + " · datos del " + d.generado.replace("T", " ").slice(0, 16);
  }

  function pintarMeses() {
    const sel = $("monthSelect");
    sel.innerHTML = ((state.activo && state.activo.meses) || []).map((m) =>
      `<option value="${esc(m.clave)}">${esc(m.titulo)}${m.estado === "activo" ? " (en curso)" : ""}</option>`).join("");
    sel.value = state.mesSel;
  }

  const esRegistro = () => REGISTROS.includes(state.vista);

  function irA(vista) {
    if (vista !== "home" && !state.activo) {
      aviso(configurada() ? "Todavía se están cargando los datos." : "Falta conectar la app con el Google Sheet (config.js).", true);
      return;
    }
    // Al salir del informe se vuelve al mes que se estaba consultando.
    if (state.mesPrevio) { state.mesSel = state.mesPrevio; state.mesPrevio = ""; pintarMeses(); }
    state.vista = vista;
    state.editar = null;
    state.verGuardados = false;
    document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
    $((REGISTROS.includes(vista) ? "registro" : vista) + "View").classList.remove("hidden");
    $("regForm").innerHTML = "";
    if (vista === "buscar") { $("searchInput").value = ""; $("buscarContent").innerHTML = ""; }
    if (esRegistro()) state.fecha = "";
    if (vista === "informe") abrirInforme(); else render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function render() {
    pintarEstado();
    if (!state.activo) return;
    if (esRegistro()) renderRegistro();
    if (CONSULTAS.includes(state.vista)) {
      pintarRango();
      ({ resultados: renderResultados, inspecciones: renderInspecciones, buscar: renderBuscar, informe: renderInforme })[state.vista]();
    }
  }

  /* ---------------- REGISTRO ---------------- */

  const listaDe = (d, tipo) => (tipo === "glp" ? d.glp : d.sondeos);
  const regDatos = () => state.meses[state.fecha.slice(0, 7)] || state.activo;
  const formSucio = () => Array.from($("regForm").querySelectorAll("input, select")).some((i) =>
    i.type === "radio" || i.type === "checkbox" ? i.checked !== i.defaultChecked
      : i.tagName === "SELECT" ? !(i.selectedOptions[0] || {}).defaultSelected && i.value !== (i.dataset.inicial || "") : i.value !== i.defaultValue);
  const descartar = () => !formSucio() || window.confirm("Tiene datos sin guardar. ¿Descartarlos?");

  /** Sin conexión la app no se entera de que empezó otro mes: igual debe dejar registrar con la fecha de hoy. */
  const sinMesNuevo = (ultimo) => !navigator.onLine && hoyYmd() > ultimo;

  function renderRegistro() {
    const a = state.activo, ant = a.mesAnterior, glp = state.vista === "glp";
    const ultimo = a.clave + "-" + pad(a.diasMes);
    const inp = $("regDate");
    inp.min = (ant ? ant.clave : a.clave) + "-01";
    const max = [ultimo, sinMesNuevo(ultimo) ? hoyYmd() : "", state.editar ? state.editar.fecha : ""].sort().pop();
    inp.max = max;
    if (!state.fecha) state.fecha = hoyYmd() > max ? max : hoyYmd() < inp.min ? inp.min : hoyYmd();
    if (inp.value !== state.fecha) inp.value = state.fecha;
    $("registroTitle").textContent = (glp ? "Inspección de vehículo GLP" : "Sondeo de autotanque") + (state.editar ? " · corrigiendo " + state.editar.placa : "");
    $("registroSub").textContent = glp ? "Revise el vehículo y marque SI o NO en cada requisito." : "Al escribir una placa conocida se llenan el propietario y el conductor.";
    $("registroAviso").classList.toggle("hidden", !ant);
    if (ant) $("registroAviso").textContent = "Todavía puede completar " + ant.titulo + " hasta el " + fechaLarga(ant.hasta) + ": elija una fecha de ese mes.";
    if (!$("regForm").innerHTML) pintarForm();
    renderGuardados();
  }

  function campo(id, etiqueta, valor, extra) {
    return `<label class="field"><span>${etiqueta}</span><input name="${id}" value="${esc(valor)}" ${extra || 'type="text" maxlength="80"'}></label>`;
  }
  const NUM = 'type="number" step="any" inputmode="decimal"';

  function filaComp(i, c) {
    return `<div class="comp"><b>${i + 1}</b>
      <label class="field"><input data-vol ${NUM} placeholder="Galones" aria-label="Volumen del compartimiento ${i + 1}" value="${esc(c ? c.volumen : "")}"></label>
      <label class="field"><input data-sello ${NUM} placeholder="Sello" aria-label="Sello del compartimiento ${i + 1}" value="${esc(c ? c.sello : "")}"></label></div>`;
  }

  function pintarForm() {
    const glp = state.vista === "glp", r = state.editar || {};
    const req = state.activo.requisitos[state.vista];
    const conocidos = state.activo.vehiculos.filter((v) => v.tipo === (glp ? "GLP" : "CLDH"));
    const comp = r.compartimientos || [];
    const opciones = Object.assign({}, PRODUCTOS);
    if (r.producto && !opciones[r.producto]) opciones[r.producto] = r.producto;
    $("regForm").innerHTML = `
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
        ${req.map((q) => `<div class="sino" role="radiogroup" aria-label="${esc(q.etiqueta)}"><span>${esc(q.etiqueta)}</span><div class="sino-op">
          ${["SI", "NO"].map((v) => `<label><input type="radio" name="q_${q.id}" value="${v}"${(r.revision || {})[q.id] === v ? " checked" : ""}><span>${v}</span></label>`).join("")}</div></div>`).join("")}
      </fieldset>
      <div class="form-actions">
        <button class="button button-primary" type="submit">${state.editar ? "Guardar corrección" : "Guardar"}</button>
        <button id="cancelar" class="button button-outline" type="button">Cancelar</button>
      </div>`;
    calcular();
  }

  const val = (n) => $("regForm").elements[n].value.trim();
  const numero = (t) => (t === "" ? "" : Number(t));

  /** Factor de corrección a 60 °F según API y temperatura (ASTM D1250, tabla 6B). */
  function factorSugerido(api, temp) {
    if (api === "" || temp === "" || !(api > 0 && api < 100)) return "";
    const rho = 141.5 / (131.5 + api) * 999.016;
    let k;
    if (rho >= 838.3127) k = [103.872, 0.2701, 0];
    else if (rho >= 787.5195) k = [330.301, 0, 0];
    else if (rho >= 770.352) k = [1489.067, 0, -0.0018684];
    else k = [192.4571, 0.2438, 0];
    const al = k[0] / (rho * rho) + k[1] / rho + k[2], dt = temp - 60;
    return Math.round(Math.exp(-al * dt * (1 + 0.8 * al * dt)) * 1e5) / 1e5;
  }

  const papeleta = (p) => (p === "DP" || p === "DDP" ? state.activo.papeleta.DDP : state.activo.papeleta.OTROS);

  function kv(etiqueta, v, clase) {
    return `<div class="kv"><span class="kv-label">${esc(etiqueta)}</span><span class="kv-value ${clase || ""}">${esc(v)}</span></div>`;
  }

  function calcular() {
    if (state.vista !== "cldh") return;
    const total = suma(Array.from($("comps").querySelectorAll("[data-vol]")).map((i) => Number(i.value) || 0));
    const factor = numero(val("factor")), prod = val("producto");
    const v60 = total && factor ? total * factor : "";
    const faltan = [!total && "volumen", !factor && "factor"].filter(Boolean);
    const falta = (l) => "Falta " + l.join(" y ");
    $("calculo").innerHTML = kv("Volumen total por varilla", total ? nf.format(total) + " gal" : "Falta volumen") +
      kv("Volumen a 60 °F La Toma", v60 === "" ? falta(faltan) : nf.format(v60) + " gal") +
      kv("Papeleta a 60 °F", prod ? nf.format(papeleta(prod)) + " gal" : "Falta producto") +
      kv("Diferencia", v60 === "" || !prod ? falta(faltan.concat(prod ? [] : "producto")) : nf.format(v60 - papeleta(prod)) + " gal", v60 !== "" && prod && v60 < papeleta(prod) ? "bad" : "");
    const s = factorSugerido(numero(val("api")), numero(val("temperatura")));
    // Solo pasa al corregir: el factor guardado no sale de la API y la temperatura guardadas.
    $("avisoFactor").textContent = s === "" || factor === "" || Math.abs(s - factor) < 0.00002 ? ""
      : `Guardado: ${nf5.format(factor)}. Con esta API y temperatura sería ${nf5.format(s)}: revise esos datos.`;
  }

  /** El factor no se escribe: sale de la API y la temperatura. Al corregir, el guardado se conserva hasta que cambie una de ellas. */
  function ponerFactor() {
    $("regForm").elements.factor.value = factorSugerido(numero(val("api")), numero(val("temperatura")));
  }

  function autollenar() {
    const placa = placaLimpia(val("placa")), glp = state.vista === "glp";
    const v = state.activo.vehiculos.find((x) => x.placa === placa && x.tipo === (glp ? "GLP" : "CLDH"));
    if (!v || state.editar) return;
    const f = $("regForm").elements;
    ["propietario"].concat(glp ? [] : ["conductor"]).forEach((n) => {
      // Solo reemplaza lo que esté vacío o lo que puso el autollenado anterior.
      if (!f[n].value || f[n].value === f[n].dataset.auto) { f[n].value = v[n]; f[n].dataset.auto = v[n]; }
    });
  }

  /** Guía de remisión: 000-000-0000000. Se escriben solo números y los guiones se ponen solos. */
  function formatoGuia(inp, borrando) {
    const antes = inp.value.slice(0, inp.selectionStart).replace(/\D/g, "").length;
    const n = inp.value.replace(/\D/g, "");
    let t = n.slice(0, 3);
    if (n.length > 3 || (n.length === 3 && !borrando)) t += "-" + n.slice(3, 6);
    if (n.length > 6 || (n.length === 6 && !borrando)) t += "-" + n.slice(6);
    inp.value = t;
    // El cursor queda después del mismo número en el que estaba.
    let pos = 0;
    for (let k = 0; k < antes && pos < t.length; pos++) if (t[pos] !== "-") k++;
    if (!borrando && t[pos] === "-") pos++;
    inp.setSelectionRange(pos, pos);
  }

  function numerarSellos() {
    const base = numero(val("selloValvula"));
    $("comps").querySelectorAll("[data-sello]").forEach((inp, i) => {
      inp.value = base === "" || !isFinite(base) ? "" : String(base + 1 + i);
    });
  }

  function leerForm() {
    const glp = state.vista === "glp", form = $("regForm");
    const falta = (texto, inp) => { aviso(texto, true); if (inp) inp.focus(); return null; };
    const d = { placa: placaLimpia(val("placa")), propietario: val("propietario"), inspector: val("inspector").replace(/\s+/g, " ").toLocaleUpperCase("es"), revision: {} };
    if (!/^[A-Z0-9]{3,8}$/.test(d.placa)) return falta("Revise la placa.", form.elements.placa);
    const malo = Array.from(form.querySelectorAll("input[type=number]")).find((i) => i.validity.badInput || i.validity.rangeUnderflow || Number(i.value) < 0);
    if (malo) return falta("Hay un número no válido.", malo);
    if (!glp) {
      Object.assign(d, { conductor: val("conductor"), producto: val("producto"), guia: val("guia"), api: numero(val("api")),
        selloValvula: numero(val("selloValvula")), temperatura: numero(val("temperatura")), factor: numero(val("factor")) });
      if (!d.producto) return falta("Elija el producto.", form.elements.producto);
      if (!(d.api > 0 && d.api < 100)) return falta("Escriba la API de la guía (entre 0 y 100): con ella se calcula el factor.", form.elements.api);
    }
    if (!d.inspector) return falta("Escriba el nombre del inspector.", form.elements.inspector);
    if (!glp) {
      const filas = Array.from($("comps").children).map((c) => ({ v: c.querySelector("[data-vol]"), s: c.querySelector("[data-sello]") }));
      const vacio = filas.findIndex((x) => !(Number(x.v.value) > 0));
      if (vacio >= 0) return falta("Falta el volumen del compartimiento " + (vacio + 1) + ". Si no lo tiene, quítelo.", filas[vacio].v);
      d.compartimientos = filas.map((x) => ({ volumen: Number(x.v.value), sello: numero(x.s.value) }));
      if (d.temperatura === "") return falta("Escriba la temperatura.", form.elements.temperatura);
      if (!(d.factor >= 0.9 && d.factor <= 1.1)) return falta("El factor volumétrico no es válido: revise la API y la temperatura.", form.elements.temperatura);
    }
    for (const q of state.activo.requisitos[state.vista]) {
      d.revision[q.id] = form.elements["q_" + q.id].value;
      if (!d.revision[q.id]) return falta("Falta marcar SI o NO: " + q.etiqueta + ".", form.elements["q_" + q.id][0]);
    }
    return d;
  }

  function claveRegistro() {
    const k = $("regKey").value.trim();
    if (!k) { aviso("Escriba la clave de registro.", true); $("regKey").focus(); return ""; }
    if ($("regRemember").checked) store.set("clave", k); else store.del("clave");
    return k;
  }

  async function enviar(cuerpo, boton, ok) {
    if (state.ocupado) return false;
    if (state.enviandoCola) { aviso("Se están enviando los registros pendientes. Espere un momento.", true); return false; }
    if (!navigator.onLine) { aviso("Esto necesita internet: vuelva a intentarlo cuando tenga conexión.", true); return false; }
    state.ocupado = true;
    state.fallo = "";
    const texto = boton.textContent;
    boton.disabled = true;
    boton.textContent = "Guardando…";
    try {
      recibir(await apiPost(cuerpo));
      aviso(ok);
      return true;
    } catch (err) {
      state.fallo = err.servidor ? "servidor" : "red";
      aviso(err.message, true);
      return false;
    } finally {
      state.ocupado = false;
      boton.disabled = false;
      boton.textContent = texto;
    }
  }

  /* ---------------- registros sin conexión ---------------- */

  // Cada registro nuevo que no se pudo enviar espera aquí, en el dispositivo, hasta que la hoja lo confirme.
  const cola = {
    lista: () => store.get("pendientes") || [],
    // A diferencia de store.set, avisa si el dispositivo no pudo guardar.
    escribir(l) { localStorage.setItem(PREFIJO + "pendientes", JSON.stringify(l)); pintarPendientes(); },
    poner(p) { const l = cola.lista(), i = l.findIndex((x) => x.id === p.id); if (i < 0) l.push(p); else l[i] = p; cola.escribir(l); },
    cambiar(id, c) { cola.escribir(cola.lista().map((x) => (x.id === id ? Object.assign(x, c) : x))); },
    quitar(id) { cola.escribir(cola.lista().filter((x) => x.id !== id)); }
  };

  function encolar(p) {
    try { cola.poner(p); }
    catch (err) { aviso("Este dispositivo no pudo guardar el registro. No cierre la página: guárdelo cuando tenga internet.", true); return false; }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return true;
  }

  function pintarPendientes() {
    const l = cola.lista(), n = l.length;
    $("pendientes").classList.toggle("hidden", !n);
    $("pendientes").innerHTML = !n ? "" : `<div class="pend-head"><div><strong>${n} registro${n === 1 ? "" : "s"} sin enviar</strong>
        <small>${n === 1 ? "Está guardado" : "Están guardados"} solo en este dispositivo. ${state.enviandoCola ? "Enviando…" : "Se envía" + (n === 1 ? "" : "n") + " solo" + (n === 1 ? "" : "s") + " al volver el internet, con la app abierta."}</small></div>
        <button class="button button-light button-small" type="button" data-pend-enviar${state.enviandoCola ? " disabled" : ""}>Enviar ahora</button></div>` +
      l.map((p) => `<div class="dispatch-card pending"><div class="dispatch-title">${esc(p.datos.placa)} · ${p.tipo === "glp" ? "GLP" : "Autotanque"}</div>
        <div class="dispatch-sub">${esc([p.fecha, p.datos.propietario, p.datos.conductor, p.datos.producto].filter(Boolean).join(" · "))}</div>
        ${p.error ? `<div class="dispatch-sub bad-text">No se aceptó: ${esc(p.error)}</div>` : ""}
        <div class="acciones"><button class="button button-light button-small" type="button" data-pend-editar="${esc(p.id)}">Editar</button>
        <button class="button button-danger button-small" type="button" data-pend-borrar="${esc(p.id)}">Borrar</button></div></div>`).join("");
  }

  /** ¿Este pendiente ya está en la hoja? Se usa cuando un envío se cortó sin respuesta. */
  function yaEsta(p, d) {
    const x = p.datos, vols = (r) => (r.compartimientos || []).map((c) => Number(c.volumen)).join();
    return listaDe(d, p.tipo).some((r) => r.fecha === p.fecha && r.placa === x.placa &&
      Object.keys(x.revision).every((k) => r.revision[k] === x.revision[k]) &&
      (p.tipo === "glp" || (Number(r.temperatura) === x.temperatura && Number(r.api) === x.api && vols(r) === vols(x))));
  }

  /** Envía los pendientes de uno en uno. «todos» incluye los que la hoja ya rechazó; «manual» es el botón. */
  async function enviarPendientes(todos, manual) {
    if (!configurada() || !cola.lista().length || state.enviandoCola) return;
    if (!navigator.onLine) { if (manual) aviso("Todavía no hay conexión.", true); return; }
    // Al corregir, un envío movería los registros de lugar en la hoja: se espera a que termine.
    if (state.ocupado || state.editar) { if (manual) aviso("Termine o cancele primero lo que está corrigiendo.", true); return; }
    state.enviandoCola = true;
    pintarPendientes();
    try {
      // El candado evita que dos pestañas envíen lo mismo a la vez.
      if (navigator.locks) await navigator.locks.request("autotanques-pendientes", { ifAvailable: true }, (c) => (c ? vaciarCola(todos, manual) : null));
      else await vaciarCola(todos, manual);
    } catch (err) {
      aviso("No se pudieron enviar los pendientes: " + err.message, true);
    } finally {
      state.enviandoCola = false;
      pintarPendientes();
      render();
    }
  }

  async function vaciarCola(todos, manual) {
    const vistos = new Set(), escrita = $("regKey").value.trim();
    let bien = 0, error = "", p;
    while ((p = cola.lista().find((x) => !vistos.has(x.id) && (todos || !x.error)))) {
      vistos.add(p.id);
      if (p.duda) {
        // El envío anterior quizá aún se está procesando: se le da un minuto antes de comprobar.
        if (Date.now() - p.intento < 60000) { error = error || "En un minuto se comprueba si el último envío llegó."; continue; }
        try {
          const mes = p.fecha.slice(0, 7);
          let d = await apiGet();
          recibir(d);
          if (d.clave !== mes && (d.meses || []).some((m) => m.clave === mes)) { d = await apiGet(mes); recibir(d); }
          if (yaEsta(p, d)) { cola.quitar(p.id); bien++; continue; }
        } catch (err) { error = err.message; break; }
      }
      // Se anota antes de enviar: si la app se cierra a la mitad, la próxima vez se comprueba primero.
      cola.cambiar(p.id, { duda: true, intento: Date.now(), error: "" });
      try {
        const d = await apiPost({ accion: p.tipo === "glp" ? "guardarGlp" : "guardarSondeo", clave: (manual && escrita) || p.clave, fecha: p.fecha, datos: p.datos });
        cola.quitar(p.id);
        bien++;
        recibir(d);
      } catch (err) {
        error = err.message;
        if (!err.servidor) break;
        cola.cambiar(p.id, { duda: false, error: err.message });
      }
    }
    if (error && (manual || (todos && !bien))) aviso(error, true);
    else if (bien) aviso(bien + (bien === 1 ? " registro pendiente enviado" : " registros pendientes enviados") + " al Google Sheet.");
  }

  function accionPendiente(e) {
    const b = e.target.dataset;
    if ("pendEnviar" in b) { enviarPendientes(true, true); return; }
    const p = cola.lista().find((x) => x.id === (b.pendEditar || b.pendBorrar));
    if (!p) return;
    if (state.ocupado || state.enviandoCola) { aviso("Espere a que termine el envío.", true); return; }
    if (b.pendBorrar) {
      if (!window.confirm("¿Borrar el registro sin enviar de " + p.datos.placa + "?" + (p.duda ? "\n\nPuede que ya haya llegado a la hoja: revíselo después." : ""))) return;
      cola.quitar(p.id);
      if (state.editar && state.editar.pendiente === p.id) limpiarForm();
      return;
    }
    if (p.duda) { aviso("Puede que este registro ya haya llegado a la hoja. Se comprobará al volver el internet; después podrá corregirlo.", true); return; }
    if (!descartar()) return;
    irA(p.tipo);
    if (state.vista !== p.tipo) return;
    state.fecha = p.fecha;
    state.editar = Object.assign({}, p.datos, { fecha: p.fecha, pendiente: p.id });
    $("regForm").innerHTML = "";
    renderRegistro();
  }

  async function guardar(boton) {
    if (state.ocupado) return;
    const d = leerForm();
    if (!d) return;
    const e = state.editar, tipo = state.vista, pendiente = e && e.pendiente;
    if (pendiente && !cola.lista().some((p) => p.id === pendiente)) { aviso("Ese registro ya se envió. Cancele y corríjalo desde «Corregir lo guardado».", true); return; }
    const repetido = listaDe(regDatos(), tipo).some((r) => r.fecha === state.fecha && r.placa === d.placa) ||
      cola.lista().some((p) => p.tipo === tipo && p.fecha === state.fecha && p.datos.placa === d.placa);
    if (!e && repetido && !window.confirm(d.placa + " ya tiene un registro en esta fecha. ¿Guardar otro?")) return;
    const clave = claveRegistro();
    if (!clave) return;
    const espera = { id: pendiente || Date.now().toString(36) + Math.random().toString(36).slice(2, 8), tipo, clave, fecha: state.fecha, datos: d, duda: false, intento: 0, error: "" };
    if (pendiente || (!e && (!navigator.onLine || state.enviandoCola))) {
      if (!encolar(espera)) return;
      irA("home");
      aviso(d.placa + " guardado en este dispositivo. Se enviará al volver el internet.");
      enviarPendientes();
      return;
    }
    const cuerpo = { accion: tipo === "glp" ? "guardarGlp" : "guardarSondeo", clave, fecha: state.fecha, datos: d };
    if (e) Object.assign(cuerpo, { indice: e.indice, placaAnterior: e.placa });
    // Al guardar bien se limpia todo y se vuelve al menú; si falla, lo escrito se conserva.
    if (await enviar(cuerpo, boton, d.placa + " guardado en el Google Sheet.")) { irA("home"); return; }
    // Se cortó la conexión a la mitad: no se pierde, y antes de reenviarlo se comprueba si llegó.
    if (!e && state.fallo === "red" && encolar(Object.assign(espera, { duda: true, intento: Date.now() }))) {
      irA("home");
      aviso("La conexión falló. " + d.placa + " quedó en este dispositivo y se enviará solo.");
    }
  }

  function limpiarForm() {
    state.editar = null;
    $("regForm").innerHTML = "";
    renderRegistro();
  }

  const noCumple = (r, tipo) => state.activo.requisitos[tipo].filter((q) => r.revision[q.id] === "NO").map((q) => q.etiqueta);

  function renderGuardados() {
    const tipo = state.vista;
    const lista = listaDe(regDatos(), tipo).filter((r) => r.fecha === state.fecha);
    if (!lista.length) { $("regGuardados").innerHTML = ""; return; }
    $("regGuardados").innerHTML = `<div class="guardados">
      <div><button id="verGuardados" class="button button-light" type="button">${state.verGuardados ? "Ocultar lo guardado" : "Corregir lo guardado (" + lista.length + ")"}</button></div>
      ${state.verGuardados ? lista.map((r) => `<div class="dispatch-card"><div class="dispatch-title">${esc(r.placa)}</div>
        <div class="dispatch-sub">${esc([r.propietario, r.conductor, r.producto, r.total && nf.format(r.total) + " gal", r.cumple === "NO" ? "No cumple" : ""].filter(Boolean).join(" · "))}</div>
        <div class="acciones"><button class="button button-light button-small" type="button" data-editar="${r.indice}">Editar</button>
        <button class="button button-danger button-small" type="button" data-borrar="${r.indice}">Borrar</button></div></div>`).join("") : ""}</div>`;
  }

  async function borrar(r, boton) {
    if (!window.confirm("¿Borrar el registro de " + r.placa + " del " + fechaLarga(r.fecha) + "? Se quita del Google Sheet.")) return;
    const clave = claveRegistro();
    if (!clave) return;
    if (await enviar({ accion: "borrar", clave, tipo: state.vista === "glp" ? "glp" : "sondeo", fecha: r.fecha, indice: r.indice, placaAnterior: r.placa }, boton, r.placa + " borrado.")) {
      if (state.editar && state.editar.indice === r.indice) limpiarForm(); else renderRegistro();
    }
  }

  async function cerrarMes() {
    const a = state.activo;
    if (cola.lista().length) { aviso("Hay registros sin enviar en este dispositivo. Envíelos antes de cerrar el mes.", true); return; }
    if (!window.confirm("¿Cerrar " + a.titulo + "?\n\nSe guardará una copia en el Histórico y las hojas quedarán limpias para el mes siguiente. Esto no se puede deshacer desde la app.")) return;
    const clave = claveRegistro();
    if (!clave) return;
    if (await enviar({ accion: "cerrarMes", clave, mes: a.clave }, $("closeMonthButton"), a.titulo + " cerrado.")) irA("home");
  }

  /* ---------------- CONSULTAS ---------------- */

  function rango() {
    const d = datos(), ini = d.clave + "-01", fin = d.clave + "-" + pad(d.diasMes);
    const r = state.rangos[state.vista];
    if (r && r.desde.slice(0, 7) === d.clave) return r;
    return (state.rangos[state.vista] = { desde: ini, hasta: fin });
  }

  const enRango = (lista) => {
    const r = rango();
    return lista.filter((x) => x.fecha >= r.desde && x.fecha <= r.hasta).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.indice - b.indice));
  };

  function textoRango() {
    const r = rango();
    return r.desde === r.hasta ? fechaLarga(r.desde) : "del " + Number(r.desde.slice(8)) + " al " + Number(r.hasta.slice(8)) + " de " + datos().titulo;
  }

  function pintarRango() {
    const r = rango(), d = datos();
    document.querySelectorAll(".view:not(.hidden) [data-rango] input").forEach((inp) => {
      inp.min = d.clave + "-01";
      inp.max = d.clave + "-" + pad(d.diasMes);
      if (inp.value !== r[inp.dataset.extremo]) inp.value = r[inp.dataset.extremo];
    });
  }

  function cambiarRango(extremo, valor) {
    const d = datos();
    if (!valor || !d) return;
    if (valor.slice(0, 7) !== d.clave) { aviso("Elija fechas de " + d.titulo + ". Para otro mes, cámbielo arriba en «Mes».", true); return; }
    state.rangos[state.vista] = Object.assign({}, rango(), { [extremo]: valor });
    render();
  }

  const vacio = () => {
    const r = rango();
    return r.desde > r.hasta ? '<div class="notice">La fecha «Desde» debe ser anterior o igual a «Hasta».</div>'
      : `<div class="empty-state">No hay registros: ${esc(textoRango())}.</div>`;
  };

  function renderResultados() {
    const l = enRango(datos().sondeos), cont = $("resultadosContent");
    if (!l.length) { cont.innerHTML = vacio(); return; }
    const dif = l.map((r) => r.diferencia).filter((v) => typeof v === "number");
    cont.innerHTML = `<p class="muted"><strong>${esc(textoRango())}</strong> · ${l.length} autotanque${l.length === 1 ? "" : "s"}</p>
      ${dif.length ? `<div class="kv-grid" style="margin:12px 0">${kv("Diferencia promedio", nf.format(suma(dif) / dif.length) + " gal")}${kv("Desviación estándar", dif.length > 1 ? nf.format(desviacion(dif)) + " gal" : "—")}${kv("Suma de diferencias", nf.format(suma(dif)) + " gal")}${kv("Máxima", nf.format(Math.max(...dif)) + " gal")}${kv("Mínima", nf.format(Math.min(...dif)) + " gal")}</div>` : ""}
      <div class="table-wrap"><table><thead><tr><th>Día</th><th class="texto">Placa</th><th class="texto">Propietario</th><th class="texto">Conductor</th><th class="texto">Prod.</th><th>Varilla (gal)</th><th>Factor</th><th>Varilla a 60 °F</th><th>Papeleta a 60 °F</th><th>Diferencia</th></tr></thead>
      <tbody>${l.map((r) => `<tr><td>${r.fecha.slice(8)}</td><td class="texto">${esc(r.placa)}</td><td class="texto">${esc(r.propietario)}</td><td class="texto">${esc(r.conductor)}</td><td class="texto">${esc(r.producto)}</td>
        <td>${fmt(r.total)}</td><td>${fmt(r.factor, nf5)}</td><td>${fmt(r.vol60)}</td><td>${fmt(r.papeleta)}</td><td class="${r.diferencia < 0 ? "bad" : ""}">${fmt(r.diferencia)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  function renderInspecciones() {
    const clave = $("inspTipo").value, tipo = clave === "glp" ? "glp" : "cldh";
    const todos = enRango(datos()[clave]);
    const malos = todos.filter((r) => r.cumple === "NO" || noCumple(r, tipo).length);
    const l = $("inspNo").checked ? malos : todos, cont = $("inspeccionesContent");
    if (!todos.length) { cont.innerHTML = vacio(); return; }
    cont.innerHTML = `<p class="muted"><strong>${esc(textoRango())}</strong> · ${todos.length} revisado${todos.length === 1 ? "" : "s"} · ${malos.length
      ? `<span class="bad-text">${malos.length} no cumple${malos.length === 1 ? "" : "n"}</span>` : '<span class="ok-text">Todos cumplen</span>'}</p>
      ${l.length ? `<div class="table-wrap"><table><thead><tr><th>Día</th><th class="texto">Placa</th><th class="texto">Propietario</th><th class="texto">Cumple</th><th class="texto">Qué no cumple</th><th class="texto">Inspector</th></tr></thead>
      <tbody>${l.map((r) => `<tr><td>${r.fecha.slice(8)}</td><td class="texto">${esc(r.placa)}</td><td class="texto">${esc(r.propietario)}</td><td class="texto ${r.cumple === "NO" ? "bad" : ""}">${esc(r.cumple || "—")}</td><td class="largo">${esc(noCumple(r, tipo).join("; ") || "—")}</td><td class="texto">${esc(r.inspector || "—")}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
  }

  function renderBuscar() {
    const q = norm($("searchInput").value), cont = $("buscarContent");
    if (!q) { cont.innerHTML = '<div class="empty-state">Escriba un dato y pulse Buscar.</div>'; return; }
    const palabras = q.split(/\s+/);
    const pasa = (r) => palabras.every((p) => norm([r.placa, r.propietario, r.conductor, r.guia].join(" ")).includes(p));
    const d = datos();
    const l = enRango(d.sondeos).filter(pasa).map((r) => ({ r, tipo: "cldh" })).concat(enRango(d.glp).filter(pasa).map((r) => ({ r, tipo: "glp" })));
    cont.innerHTML = `<p class="muted">${l.length} resultado${l.length === 1 ? "" : "s"} · ${esc(textoRango())}</p>` + l.map(({ r, tipo }) => {
      const mal = noCumple(r, tipo);
      return `<div class="result-card"><div class="result-head"><div class="result-title">${esc(r.placa)} · ${tipo === "glp" ? "GLP" : "Autotanque"}</div>
        <div class="result-subtitle">${esc(fechaLarga(r.fecha))} · ${esc([r.propietario, r.conductor].filter(Boolean).join(" · "))}</div></div>
        <div class="result-body kv-grid">${tipo === "glp" ? "" : kv("Producto", r.producto || "—") + kv("Guía", r.guia || "—") + kv("API", fmt(r.api)) + kv("Sello válvula", fmt(r.selloValvula, { format: String })) +
          kv("Compartimientos", r.compartimientos.map((c) => nf.format(c.volumen)).join(" + ")) + kv("Sellos", r.compartimientos.map((c) => c.sello).filter((s) => s !== "").join(", ") || "—") +
          kv("Temperatura", fmt(r.temperatura) + " °F") + kv("Total por varilla", fmt(r.total) + " gal") + kv("A 60 °F La Toma", fmt(r.vol60) + " gal") + kv("Diferencia", fmt(r.diferencia) + " gal", r.diferencia < 0 ? "bad" : "")}
          ${kv("Inspección", r.cumple === "SI" ? "Cumple" : r.cumple === "NO" ? "No cumple" + (mal.length ? ": " + mal.join("; ") : "") : "—", r.cumple === "NO" ? "bad" : r.cumple === "SI" ? "good" : "")}${kv("Inspector", r.inspector || "—")}</div></div>`;
    }).join("");
  }

  /* ---------------- INFORME MENSUAL ---------------- */

  /** Párrafos del memorando: solo cambian el mes y el número de sondeos. */
  function parrafosInforme(d) {
    const [mes, anio] = d.titulo.toLowerCase().split(" "), n = d.sondeos.length;
    return [
      "De acuerdo a lo dispuesto en MEMORANDO CIRCULAR Nro. ME-081-ARCH-DCTD-TA-2013, se mantiene los sondeos a los Autotanques de Transferencia de las Rutas; Pascuales-La Toma, Libertad-La Toma y Terminal Cuenca – La Toma, en el Depósito de Productos Limpios operado por EP Petroecuador, en la ciudad de Catamayo.",
      `Durante el mes de ${mes} de ${anio} se han realizado sondeo a ${n} autotanque${n === 1 ? "" : "s"} de transferencia que transportan, tanto pre-mezcla como Diésel Premium. Este control se efectúa en base a la revisión y verificación de la información de la guía de remisión: número de esta; propietario, conductor, placa del vehículo, sellos de seguridad, temperatura API, para finalmente confrontar el volumen despachado desde los diferentes terminales versus el transportado en el vehículo por las rutas; Pascuales-La Toma, Libertad-La Toma y Terminal Cuenca – La Toma, recibido y varillado en el Depósito de Productos Limpios “La Toma”, operado por EP-Petroecuador.`,
      "Acorde a los resultados obtenidos en reporte anexo, debo comunicar que el volumen de producto entregado por los auto-tanques se encuentra dentro de rango, observando en algunos casos diferencias positivas o negativas, las que muy posiblemente se deben a los instrumentos y condiciones de medición en el momento de la toma de las mismas."
    ];
  }

  /** Un mes cerrado se puede completar unos días más: el informe pide los datos frescos si hay internet. */
  async function cargarMesInforme(clave) {
    state.cargandoInforme = true;
    render();
    const ok = (navigator.onLine && await cargarMes(clave, true)) || await cargarMes(clave);
    state.cargandoInforme = false;
    return ok;
  }

  /** El informe se hace al mes siguiente: abre en el mes anterior a hoy, salvo que ya se haya elegido otro. */
  async function abrirInforme() {
    const [y, m] = hoyYmd().split("-").map(Number), antes = state.mesSel;
    const anterior = m === 1 ? (y - 1) + "-12" : y + "-" + pad(m - 1);
    const clave = antes === state.activo.clave && (state.activo.meses || []).some((x) => x.clave === anterior) ? anterior : antes;
    $("monthSelect").disabled = true;
    const ok = await cargarMesInforme(clave);
    $("monthSelect").disabled = false;
    if (ok && state.vista === "informe" && clave !== antes) { state.mesPrevio = antes; state.mesSel = clave; pintarMeses(); }
    render();
  }

  function renderInforme() {
    const d = datos(), cont = $("informeContent"), ant = state.activo.mesAnterior;
    if (state.cargandoInforme) { cont.innerHTML = '<div class="empty-state">Cargando el mes…</div>'; return; }
    if (!d.sondeos.length) { cont.innerHTML = `<div class="empty-state">No hay autotanques registrados en ${esc(d.titulo)}.</div>`; return; }
    const sinEnviar = cola.lista().filter((p) => p.tipo === "cldh" && p.fecha.slice(0, 7) === d.clave).length;
    cont.innerHTML = `
      ${d.estado === "activo" ? `<div class="notice">${esc(d.titulo)} todavía no se cierra: el número de autotanques puede cambiar.</div>` : ""}
      ${ant && ant.clave === d.clave ? `<div class="notice">Todavía se puede completar ${esc(d.titulo)} hasta el ${esc(fechaLarga(ant.hasta))}: el número de autotanques puede cambiar.</div>` : ""}
      ${sinEnviar ? `<div class="notice">Hay ${sinEnviar} autotanque${sinEnviar === 1 ? "" : "s"} de este mes sin enviar: no se cuenta${sinEnviar === 1 ? "" : "n"} en el informe.</div>` : ""}
      <div class="result-card"><div class="result-head informe-head"><div class="result-title">${esc(d.titulo)}</div>
        <button id="copiarInforme" class="button button-primary button-small" type="button">Copiar texto</button></div>
        <div id="informeTexto" class="result-body informe-texto">${parrafosInforme(d).map((p) => `<p>${esc(p)}</p>`).join("")}</div></div>
      <div class="form-actions"><button id="descargarPdf" class="button button-light" type="button">Descargar hoja del mes (PDF)</button></div>`;
  }

  async function copiarInforme() {
    try {
      await navigator.clipboard.writeText(parrafosInforme(datos()).join("\n\n"));
      aviso("Texto copiado.");
    } catch (err) {
      // Sin permiso para el portapapeles: se deja el texto seleccionado.
      window.getSelection().selectAllChildren($("informeTexto"));
      aviso("No se pudo copiar solo. El texto quedó seleccionado: cópielo con Ctrl+C.", true);
    }
  }

  async function descargarPdf(boton) {
    if (!navigator.onLine) { aviso("El PDF necesita internet: vuelva a intentarlo cuando tenga conexión.", true); return; }
    const texto = boton.textContent;
    boton.disabled = true;
    boton.textContent = "Creando PDF…";
    try {
      const url = new URL(API);
      url.searchParams.set("accion", "pdf");
      url.searchParams.set("mes", datos().clave);
      url.searchParams.set("t", Date.now());
      const r = await pedir(url.toString(), { cache: "no-store" });
      const enlace = document.createElement("a");
      enlace.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.pdf), (c) => c.charCodeAt(0))], { type: "application/pdf" }));
      enlace.download = r.nombre;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 60000);
      aviso("PDF descargado.");
    } catch (err) {
      aviso(err.message === "Acción no reconocida." ? "Falta actualizar el código de Apps Script para crear el PDF." : "No se pudo crear el PDF: " + err.message, true);
    } finally {
      boton.disabled = false;
      boton.textContent = texto;
    }
  }

  /* ---------------- eventos ---------------- */

  function eventos() {
    document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => irA(b.dataset.view)));
    document.querySelectorAll(".back-home").forEach((b) => b.addEventListener("click", () => { if (!state.ocupado && descartar()) irA("home"); }));
    $("refreshButton").addEventListener("click", async () => { await sincronizar(); enviarPendientes(true); });
    $("pendientes").addEventListener("click", accionPendiente);
    window.addEventListener("storage", (e) => { if (e.key === PREFIJO + "pendientes") pintarPendientes(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) enviarPendientes(); });
    setInterval(() => enviarPendientes(), 60000);
    $("monthSelect").addEventListener("change", async (e) => {
      const clave = e.target.value;
      const informe = state.vista === "informe";
      e.target.disabled = true;
      const ok = informe ? await cargarMesInforme(clave) : await cargarMes(clave);
      e.target.disabled = false;
      if (ok) { state.mesSel = clave; state.mesPrevio = ""; }
      pintarMeses();
      render();
    });
    window.addEventListener("online", async () => { pintarEstado(); if (configurada()) { await sincronizar(); enviarPendientes(true); } });
    window.addEventListener("offline", pintarEstado);
    window.addEventListener("beforeunload", (e) => { if (formSucio()) { e.preventDefault(); e.returnValue = ""; } });

    $("regDate").addEventListener("change", async (e) => {
      const f = e.target.value, a = state.activo;
      if (!f) return;
      const clave = f.slice(0, 7);
      const permitido = state.editar ? clave === state.editar.fecha.slice(0, 7) : clave === a.clave || (a.mesAnterior && clave === a.mesAnterior.clave) ||
        (sinMesNuevo(a.clave + "-" + pad(a.diasMes)) && clave > a.clave && f <= hoyYmd());
      if (!permitido) { aviso("Esa fecha no se puede registrar aquí.", true); e.target.value = state.fecha; return; }
      // Sin conexión se puede registrar aunque ese mes no esté descargado.
      if ((navigator.onLine || store.get("mes:" + clave)) && !(await cargarMes(clave))) { e.target.value = state.fecha; return; }
      state.fecha = f;
      renderRegistro();
    });

    const form = $("regForm");
    form.addEventListener("submit", (e) => { e.preventDefault(); guardar(form.querySelector("[type=submit]")); });
    form.addEventListener("input", (e) => {
      if (e.target.name === "placa") autollenar();
      if (e.target.name === "guia") formatoGuia(e.target, /^delete/.test(e.inputType || ""));
      if (e.target.name === "selloValvula") numerarSellos();
      if (e.target.name === "api" || e.target.name === "temperatura") ponerFactor();
      calcular();
    });
    // Las flechas del teclado y la rueda o el panel táctil no deben cambiar un número ya escrito.
    form.addEventListener("keydown", (e) => {
      if (e.target.type === "number" && (e.key === "ArrowUp" || e.key === "ArrowDown")) e.preventDefault();
    });
    form.addEventListener("wheel", (e) => {
      if (e.target.type === "number" && e.target === document.activeElement) e.target.blur();
    }, { passive: true });
    form.addEventListener("click", (e) => {
      const id = e.target.id;
      if (id === "todoSi") form.querySelectorAll('input[value="SI"]').forEach((i) => { i.checked = true; });
      if (id === "masComp") {
        const n = $("comps").children.length;
        if (n >= 8) { aviso("Máximo 8 compartimientos.", true); return; }
        $("comps").insertAdjacentHTML("beforeend", filaComp(n));
        // Sigue la numeración del último, sin tocar los sellos ya guardados.
        const sellos = $("comps").querySelectorAll("[data-sello]");
        const previo = numero(n ? sellos[n - 1].value : val("selloValvula"));
        sellos[n].value = previo === "" ? "" : String(previo + 1);
      }
      if (id === "menosComp") {
        if ($("comps").children.length < 2) { aviso("Debe quedar al menos un compartimiento.", true); return; }
        $("comps").lastElementChild.remove();
        calcular();
      }
      if (id === "cancelar" && !state.ocupado) { limpiarForm(); aviso("Ingreso cancelado: no se guardó nada."); }
    });
    $("regGuardados").addEventListener("click", (e) => {
      if (e.target.id === "verGuardados") { state.verGuardados = !state.verGuardados; renderGuardados(); return; }
      const ref = e.target.dataset.editar || e.target.dataset.borrar;
      if (ref === undefined || state.ocupado) return;
      if (state.enviandoCola) { aviso("Se están enviando los registros pendientes. Espere un momento.", true); return; }
      const r = listaDe(regDatos(), state.vista).find((x) => x.indice === Number(ref));
      if (!r) return;
      if (e.target.dataset.borrar) { borrar(r, e.target); return; }
      if (!descartar()) return;
      state.editar = r;
      form.innerHTML = "";
      renderRegistro();
      form.scrollIntoView({ behavior: "smooth" });
    });
    $("closeMonthButton").addEventListener("click", cerrarMes);

    document.querySelectorAll("[data-rango]").forEach((caja) => {
      caja.innerHTML = `<label class="field"><span>Desde</span><input type="date" data-extremo="desde"></label>
        <label class="field"><span>Hasta</span><input type="date" data-extremo="hasta"></label>
        <button class="button button-light" type="button">Todo el mes</button>`;
      caja.addEventListener("change", (e) => cambiarRango(e.target.dataset.extremo, e.target.value));
      caja.querySelector("button").addEventListener("click", () => { delete state.rangos[state.vista]; render(); });
    });
    $("informeContent").addEventListener("click", (e) => {
      if (e.target.id === "copiarInforme") copiarInforme();
      if (e.target.id === "descargarPdf") descargarPdf(e.target);
    });
    $("inspTipo").addEventListener("change", renderInspecciones);
    $("inspNo").addEventListener("change", renderInspecciones);
    $("searchForm").addEventListener("submit", (e) => { e.preventDefault(); renderBuscar(); });
    $("clearButton").addEventListener("click", () => { $("searchInput").value = ""; renderBuscar(); });
  }

  async function iniciar() {
    eventos();
    const k = store.get("clave");
    if (k) { $("regKey").value = k; $("regRemember").checked = true; }
    $("sinConfigurar").classList.toggle("hidden", configurada());
    pintarEstado();
    pintarPendientes();
    if (!configurada()) return;
    const cache = store.get("activo");
    if (cache) { recibir(cache); render(); }
    if (navigator.onLine) {
      try { recibir(await apiGet()); render(); }
      catch (err) { aviso("No se pudieron cargar los datos: " + err.message, true); }
    }
    pintarEstado();
    enviarPendientes(true);
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {}));
  }

  iniciar();
})();
