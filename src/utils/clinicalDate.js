// Civil clinical dates must not be shifted through the browser timezone.
export function clinicalDateLabel(value) {
  if (!value) return "Não informada";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Não informada" : parsed.toLocaleDateString("pt-BR");
}
export const eventDate = (event) => event.data_assistencial || event.data;
export function compareClinicalEvents(a, b) {
  const day = (event) => event.data_assistencial || String(event.data || "").slice(0, 10);
  return day(b).localeCompare(day(a)) || String(b.lancado_em || b.data || "").localeCompare(String(a.lancado_em || a.data || "")) || String(a.tipo_evento || "").localeCompare(String(b.tipo_evento || "")) || (b.id || 0) - (a.id || 0);
}
