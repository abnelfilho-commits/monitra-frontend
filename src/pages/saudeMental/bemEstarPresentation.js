// Display labels only; no score, inference or clinical interpretation.
export const responseLabels = { humor: "Humor", ansiedade: "Ansiedade / tensão", estresse: "Estresse percebido", sono: "Sono", energia: "Energia", funcionamento: "Funcionamento", trabalho: "Percepção relacionada ao trabalho", evento_relevante: "Evento relevante", evento_descricao: "Descrição do evento", pedido_ajuda: "Pedido de apoio" };
export const valueLabels = { SIM: "Sim", NAO: "Não", MUITO_RUIM: "Muito ruim", RUIM: "Ruim", REGULAR: "Regular", BOM: "Bom", MUITO_BOM: "Muito bom", NENHUMA: "Nenhuma", POUCA: "Pouca", MODERADA: "Moderada", MUITA: "Muita", EXTREMA: "Extrema", NAO_SE_APLICA: "Não se aplica" };

// Explicit ordinal categories from BEM_ESTAR_V1. No numeric score or inference.
const quality = ["MUITO_RUIM", "RUIM", "REGULAR", "BOM", "MUITO_BOM"];
const intensity = ["NENHUMA", "POUCA", "MODERADA", "MUITA", "EXTREMA"];
export const wellbeingDimensions = ["humor", "ansiedade", "estresse", "sono", "energia", "funcionamento", "trabalho"].map(key => ({
  key, label: responseLabels[key], categories: ["ansiedade", "estresse"].includes(key) ? intensity : quality,
}));
export const displayTimestamp = value => Number.isFinite(typeof value === "number" ? value : Date.parse(value))
  ? new Date(value).toLocaleString("pt-BR") : "Data/hora não informada";

export function orderedCheckins(checkins = []) {
  return [...checkins].sort((a, b) => {
    const left = Date.parse(a.data_hora), right = Date.parse(b.data_hora);
    if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : a.id - b.id;
    if (!Number.isFinite(right)) return -1;
    return left - right || a.id - b.id;
  });
}

export const displayCategories = dimension => ["ansiedade", "estresse"].includes(dimension.key) ? [...dimension.categories].reverse() : dimension.categories;

export function wellbeingSeries(checkins, dimension) {
  return orderedCheckins(checkins).filter(item => Number.isFinite(Date.parse(item.data_hora))).map(item => ({
    id: item.id, timestamp: Date.parse(item.data_hora),
    value: dimension.categories.includes(item.respostas[dimension.key]) ? item.respostas[dimension.key] : null,
    // Layout coordinate only: labels retain the persisted ordinal category. Never a clinical score.
    position: dimension.categories.includes(item.respostas[dimension.key]) ? displayCategories(dimension).indexOf(item.respostas[dimension.key]) : null,
    answer: valueLabels[item.respostas[dimension.key]] || item.respostas[dimension.key] || "Não informado",
  }));
}

// Common orientation is visual only; each dimension retains its real answer.
export function wellbeingOverview(checkins = []) {
  return orderedCheckins(checkins).filter(item => Number.isFinite(Date.parse(item.data_hora))).map(item => {
    const row = { id: item.id, timestamp: Date.parse(item.data_hora), answers: {} };
    wellbeingDimensions.forEach(dimension => {
      const answer = item.respostas[dimension.key];
      const position = dimension.categories.indexOf(answer);
      row[dimension.key] = position < 0 ? null
        : ["ansiedade", "estresse"].includes(dimension.key) ? dimension.categories.length - 1 - position : position;
      row.answers[dimension.key] = valueLabels[answer] || "Não informado";
    });
    return row;
  });
}

// Timeline presentation adapter; no legacy data acquisition.
export function wellbeingEvents(checkins, personName, personId) {
  return orderedCheckins(checkins).sort((a, b) => {
    const left = Date.parse(a.data_hora), right = Date.parse(b.data_hora);
    return (Number.isFinite(right) ? right : -Infinity) - (Number.isFinite(left) ? left : -Infinity) || a.id - b.id;
  }).map(item => ({
    id: `CHECKIN:${item.id}`, tipo: "Check-in de Bem-Estar",
    nome: item.baseline ? "Check-in Inicial · Baseline" : null,
    data: item.data_registro,
    created_at: Number.isFinite(Date.parse(item.data_hora)) ? item.data_hora : null,
    apoio: item.respostas.pedido_ajuda === "SIM",
    resumo: wellbeingDimensions.map(d => `${d.label}: ${valueLabels[item.respostas[d.key]] || "Não informado"}`).join(" · "),
    observacao: item.respostas.evento_descricao || null,
    registrador: item.registrador_profissional_id,
    origem: item.canal === "PORTAL_PROFISSIONAL" ? "Portal Profissional" : item.canal,
    respondente: item.respondente_pessoa_id === personId ? personName : "Identificação não disponível",
    modalidade: item.modalidade === "ASSISTIDO" ? "Assistida" : item.modalidade,
    descricao: `Respondente: ${item.respondente_pessoa_id === personId ? personName : "Identificação não disponível"}\nModalidade: ${item.modalidade === "ASSISTIDO" ? "Assistida" : item.modalidade}`,
    metadata: { answers: [
      ...Object.entries(item.respostas).map(([name, value]) => ({ field_id: name, name: responseLabels[name] || name, values: { resposta: valueLabels[value] || value } })),
      ...(item.registrador_profissional_id == null ? [] : [{ field_id: "registrador", name: "Identificação do profissional registrador", values: { id: item.registrador_profissional_id } }]),
    ] },
  }));
}

// Real diagnosis events from the authorized contextual aggregate only.
export function diagnosisEvents(diagnoses = []) {
  return diagnoses.map(item => ({
    id: `DIAGNOSTICO:${item.id}`, tipo: "Diagnóstico", nome: ({ HIPOTESE: "Hipótese", DIAGNOSTICO: "Diagnóstico", REVISAO: "Revisão" })[item.tipo] || item.tipo, data: item.data_diagnostico,
    created_at: item.created_at, descricao: item.descricao_clinica,
    metadata: { answers: [
      { field_id: "tipo", name: "Tipo", values: { valor: ({ HIPOTESE: "Hipótese", DIAGNOSTICO: "Diagnóstico", REVISAO: "Revisão" })[item.tipo] || item.tipo } },
      { field_id: "status", name: "Status", values: { valor: item.status } },
      ...[["cid", "CID"], ["medico_nome", "Médico informado"], ["medico_especialidade", "Especialidade"], ["medico_crm", "CRM"], ["observacoes", "Observações"], ["registrador_usuario_id", "Conta registradora"], ["registrador_profissional_id", "Profissional registrador"]]
        .filter(([key]) => item[key] != null && item[key] !== "").map(([key, name]) => ({ field_id: key, name, values: { valor: item[key] } })),
    ] },
  }));
}

// Real interventions: presentation only, with no effect on clinical reading or evolution.
export function interventionEvents(interventions = []) {
  return interventions.map(item => ({
    id: `INTERVENCAO:${item.id}`, tipo: "Intervenção", nome: item.tipo,
    data_hora: item.data_intervencao, created_at: item.created_at, descricao: item.descricao,
    metadata: { answers: [{ field_id: "registrador", name: "Profissional registrador",
      values: { nome: item.registrador_nome || "Identificação não disponível" } }] },
  }));
}

// Persisted framework result only: never calculate or classify PHQ-9 in the browser.
export function phq9Events(items = []) {
  return items.map(item => ({
    id: `PHQ9:${item.id}`, tipo: "PHQ-9", created_at: item.data_hora,
    resultado: item.resultado,
    metadata: { answers: [
      ...Object.entries(item.resultado.metadata?.respostas || {}).map(([key, value]) => ({
        field_id: key, name: `Questão ${key.replace("phq9_", "")}`, values: { resposta: ({ 0: "Nenhuma vez", 1: "Vários dias", 2: "Mais da metade dos dias", 3: "Quase todos os dias" })[value] ?? value },
      })),
      { field_id: "autor", name: "Profissional registrador", values: { id: item.registrador_profissional_id } },
      { field_id: "versao", name: "Versão do instrumento", values: { versao: item.resultado.versao } },
    ] },
  }));
}

// GAD-7 uses the same Timeline renderer; only persisted instrument data is presented.
export function gad7Events(items = []) {
  return items.map(item => ({
    id: `GAD7:${item.id}`, tipo: "GAD-7", created_at: item.data_hora,
    resultado: item.resultado,
    metadata: { answers: [
      ...Object.entries(item.resultado.metadata?.respostas || {}).map(([key, value]) => ({
        field_id: key, name: `Questão ${key.replace("gad7_", "")}`, values: { resposta: ({ 0: "Nenhuma vez", 1: "Vários dias", 2: "Mais da metade dos dias", 3: "Quase todos os dias" })[value] ?? value },
      })),
      { field_id: "autor", name: "Profissional registrador", values: { id: item.registrador_profissional_id } },
      { field_id: "versao", name: "Versão do instrumento", values: { versao: item.resultado.versao } },
    ] },
  }));
}

// CBI domain scores and response labels come from the persisted assessment.
export function cbiEvents(items = []) {
  return items.map(item => ({
    id: `CBI:${item.id}`, tipo: "CBI", created_at: item.data_hora, resultado: item.resultado,
    metadata: { answers: [
      ...Object.keys(item.resultado.metadata.respostas).map(key => ({
        field_id: key, name: key.replace("cbi_", "").toUpperCase(),
        values: { resposta: item.resultado.metadata.rotulos_respostas[key], dominio: item.resultado.metadata.dominio_por_item[key] },
      })),
      { field_id: "autor", name: "Profissional registrador", values: { id: item.registrador_profissional_id } },
      { field_id: "versao", name: "Versão do instrumento", values: { versao: item.resultado.versao } },
    ] },
  }));
}


export function sessionEvents(items = []) {
  return items.filter(item => item.status === "REALIZADA" && item.registro_longitudinal_id).map(item => ({
    id: `SESSAO:${item.id}`, tipo: "Sessão assistencial", nome: `Sessão ${item.numero_sessao} · Realizada`,
    data: item.data_realizacao || item.data_agendada, data_agendada: item.data_agendada, data_realizacao: item.data_realizacao, created_at: item.registrado_em, descricao: item.narrativa,
    metadata: { answers: [
      ...(item.profissional_nome ? [{ field_id: "executor", name: "Profissional executor", values: { nome: item.profissional_nome } }] : []),
      ...(item.autor_nome ? [{ field_id: "autor", name: "Registrado por", values: { nome: item.autor_nome } }] : []),
      ...(item.proximos_passos?.length ? [{ field_id: "proximos", name: "Próximos passos", values: { itens: item.proximos_passos.join(", ") } }] : []),
    ] },
  }));
}

// Civil clinical date first; a technical timestamp is an explicitly identified fallback.
export function compareMentalEvents(a, b) {
  const key = e => e.data || e.data_hora?.slice(0, 10) || e.created_at?.slice(0, 10) || "";
  return key(b).localeCompare(key(a)) || (b.created_at || "").localeCompare(a.created_at || "") || String(b.id).localeCompare(String(a.id));
}
