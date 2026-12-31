// Lo que se guarda en este dispositivo (localStorage).
export const PREFIJO = "autotanques:";

export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(PREFIJO + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(PREFIJO + k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } },
  del(k) { try { localStorage.removeItem(PREFIJO + k); } catch (e) { /* nada */ } }
};
