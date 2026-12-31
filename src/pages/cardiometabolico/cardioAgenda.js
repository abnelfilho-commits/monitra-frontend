import { listarMinhasSessoesAssistenciais, obterSessaoAssistencial } from "../../services/sessoesAssistenciais";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Cuiaba", year: "numeric", month: "2-digit", day: "2-digit",
});

export function cardioScope(params, user) {
  const lines = params.getAll("care_line");
  if (!lines.some(line => ["2", "CARDIO"].includes(line))) return null;
  return params.get("espaco") !== "saude-mental" && lines.length === 1 && user?.perfil === "PROFISSIONAL" &&
    user.modulos?.some(module => String(module.id) === "2") ? "CARDIO" : "denied";
}

export async function cardioSessions() {
  const rows = await listarMinhasSessoesAssistenciais("CARDIO");
  // The legacy contract identifies the line through the server-side filter.
  if (!Array.isArray(rows) || rows.some(row => !Number.isSafeInteger(row?.id) || row.id <= 0 ||
      row.contexto || (row.modulo_id != null && row.modulo_id !== 2) ||
      (row.care_line != null && !["CARDIO", 2, "2"].includes(row.care_line)) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.data_agendada) || typeof row.status !== "string" ||
      (row.hora_inicio != null && typeof row.hora_inicio !== "string"))) {
    throw new Error("Agenda indisponível.");
  }
  return rows;
}

export async function cardioDetail(id) {
  // Detail has no care_line field. Check personal membership even after a reload.
  const row = (await cardioSessions()).find(item => item.id === id);
  if (!row) throw new Error("Sessão indisponível.");
  const detail = await obterSessaoAssistencial(id);
  if (detail?.sessao?.id !== id || detail.contexto || !row.paciente_id ||
      detail.paciente?.id !== row.paciente_id) throw new Error("Sessão indisponível.");
  return detail;
}

export function cardioToday() {
  return dayFormat.format(new Date());
}

export function cardioDays(rows) {
  const day = cardioToday();
  const pending = ["AGENDADA", "CONFIRMADA", "EM_ANDAMENTO"];
  const ordered = rows.filter(row => pending.includes(row.status) || row.status === "REALIZADA")
    .sort((a, b) => a.data_agendada.localeCompare(b.data_agendada) ||
      (a.hora_inicio || "99").localeCompare(b.hora_inicio || "99") || a.id - b.id);
  const today = ordered.filter(row => row.data_agendada === day);
  const upcoming = ordered.filter(row => row.data_agendada > day && pending.includes(row.status));
  return { day, today, upcoming, done: today.filter(row => row.status === "REALIZADA").length };
}
