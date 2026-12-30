import api from "./api";

export async function listarPTS(pacienteId, moduloId) {
  const res = await api.get(`/pts/paciente/${pacienteId}`, { params: moduloId ? { modulo_id: moduloId } : {} });
  return res.data;
}

export async function criarPTS(payload) {
  const res = await api.post("/pts", payload);
  return res.data;
}

export async function listarObjetivosPTS(ptsId) {
  const res = await api.get(`/pts/${ptsId}/objetivos`);
  return res.data;
}

export async function criarObjetivoPTS(ptsId, payload) {
  const res = await api.post(
    `/pts/${ptsId}/objetivos`,
    payload
  );
  return res.data;
}

export async function atualizarObjetivoPTS(
  objetivoId,
  payload
) {
  const res = await api.put(
    `/pts/objetivos/${objetivoId}`,
    payload
  );

  return res.data;
}

export async function encerrarPTS(ptsId) {
  const res = await api.put(`/pts/${ptsId}/encerrar`);
  return res.data;
}

export async function reabrirPTS(ptsId) {
  const res = await api.put(`/pts/${ptsId}/reabrir`);
  return res.data;
}

// UI affordance only. Persisted resource authorization remains on the backend.
export function canReadPTS(user, moduleId) {
  const role = (user?.perfil || '').trim().toUpperCase();
  if (['ADMIN', 'ADMINISTRADOR'].includes(role)) return true;
  if (!user?.clinica_id) return false;
  if (['ADMIN_CLINICA', 'SUPORTE'].includes(role)) return true;
  return role === 'PROFISSIONAL' && Boolean(user?.profissional_id)
    && user?.modulos?.some(module => Number(module.id) === moduleId);
}
