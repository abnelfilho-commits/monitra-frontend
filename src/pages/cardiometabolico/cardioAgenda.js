import { listarMinhasSessoesAssistenciais, listarSessoesPorPaciente, obterSessaoAssistencial } from "../../services/sessoesAssistenciais";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Cuiaba", year: "numeric", month: "2-digit", day: "2-digit",
});

export function sessionScope(params, user) {
  const lines = params.getAll("care_line");
  const mental = params.getAll("espaco").includes("saude-mental");
  if (!lines.length) return mental ? "MENTAL" : null;
  if (mental || lines.length !== 1) return "denied";
  const [line] = lines;
  if (["1", "NEURO"].includes(line)) {
    if (user?.perfil !== "PROFISSIONAL") return "NEURO_HISTORY";
    return user.modulos?.some(module => String(module.id) === "1") ? "NEURO" : "denied";
  }
  return ["2", "CARDIO"].includes(line) && user?.perfil === "PROFISSIONAL" &&
    user.modulos?.some(module => String(module.id) === "2") ? "CARDIO" : "denied";
}

export async function scopedSessions(line) {
  const moduleId = line === "CARDIO" ? 2 : 1;
  const rows = await listarMinhasSessoesAssistenciais(line);
  // The legacy contract identifies the line through the server-side filter.
  if (!Array.isArray(rows) || rows.some(row => !Number.isSafeInteger(row?.id) || row.id <= 0 ||
      row.contexto || (row.modulo_id != null && row.modulo_id !== moduleId) ||
      (row.care_line != null && ![line, moduleId, String(moduleId)].includes(row.care_line)) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.data_agendada) || typeof row.status !== "string" ||
      (row.hora_inicio != null && typeof row.hora_inicio !== "string"))) {
    throw new Error("Agenda indisponível.");
  }
  return rows;
}

export async function agendaSessions(scope, hasCardio, hasNeuro) {
  if (scope === "NEURO" || scope === "CARDIO") return scopedSessions(scope);
  const rows = await listarMinhasSessoesAssistenciais();
  if (scope === "MENTAL") return rows.filter(row => row.contexto);
  if (!hasCardio) return rows;
  // Never infer Neuro from absence in another line's result.
  const cardio = new Map((await scopedSessions("CARDIO")).map(row => [row.id, row.paciente_id]));
  const neuro = new Map(hasNeuro ? (await scopedSessions("NEURO")).map(row => [row.id, row.paciente_id]) : []);
  return rows.map(row => {
    if (row.contexto) return row;
    const cardioReadOnly = cardio.has(row.id) && cardio.get(row.id) === row.paciente_id;
    const readOnly = cardio.has(row.id) || !row.paciente_id || neuro.get(row.id) !== row.paciente_id;
    return { ...row, cardioReadOnly, readOnly };
  });
}

export async function sessionDetail(id, scope) {
  const unavailable = () => new Error("Sessão indisponível para esta linha.");
  const personal = scope === "NEURO" || scope === "CARDIO";
  let row;
  if (personal) {
    row = (await scopedSessions(scope)).find(item => item.id === id);
    if (!row) throw unavailable();
  }
  const detail = await obterSessaoAssistencial(id);
  if (detail?.sessao?.id !== id) throw unavailable();
  if (scope === "MENTAL" && !detail.contexto) throw unavailable();
  if (!scope || scope === "MENTAL") return detail;
  if (detail.contexto || !detail.paciente?.id) throw unavailable();
  // Patient history can include other executors. Its existing service filters by NEURO.
  if (scope === "NEURO_HISTORY") {
    row = (await listarSessoesPorPaciente(detail.paciente.id)).find(item => item.id === id);
  }
  if (row?.paciente_id !== detail.paciente.id) throw unavailable();
  return scope === "CARDIO" ? { ...detail, plannedMinutes: row.duracao_minutos } : detail;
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
