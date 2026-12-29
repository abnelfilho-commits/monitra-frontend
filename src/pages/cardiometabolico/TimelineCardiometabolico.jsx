import { useEffect, useState } from 'react';
import CardWidget from '../../components/ui/CardWidget';
import { buscarTimelineCardiometabolica } from '../../services/cardiometabolico/timeline';

export function TimelineEvents({ events }) {
  return events.length ? <div className="space-y-4">{events.map(event => <article key={event.id} className="cardio-timeline-card">
    <h3>{event.tipo}{event.nome ? ` — ${event.nome}` : ''}</h3>
    <p>{event.data ? `Data clínica: ${event.data.split('-').reverse().join('/')}` : 'Data clínica não informada'}
      {event.created_at ? ` · Registrado em: ${new Date(event.created_at).toLocaleString('pt-BR')}` : ''}</p>
    {event.origem && <p>Canal: {event.origem}</p>}
    {event.actor && <p>Autoria: {event.actor.name ?? `${event.actor.namespace} #${event.actor.id}`}</p>}
    {event.descricao && <p style={{whiteSpace:'pre-wrap'}}>{event.descricao}</p>}
    {event.metadata?.cid && <p>CID: {event.metadata.cid}</p>}
    {event.metadata?.observacoes != null && <p style={{whiteSpace:'pre-wrap'}}>Observações: {event.metadata.observacoes}</p>}
    {event.metadata?.answers?.length > 0 && <details><summary>Detalhes do registro</summary>
      <ul>{event.metadata.answers.map((answer, index) => <li key={`${answer.field_id}:${index}`}>
        {answer.name}: {Object.values(answer.values).map(value => typeof value === 'object' ? JSON.stringify(value) : String(value)).join(', ')}
      </li>)}</ul></details>}
  </article>)}</div> : <p>Nenhum evento encontrado.</p>;
}
// Record-only presentation: the exported cockpit renderer above remains unchanged.
const eventTones = { 'Registro Diário': 'daily', 'Diagnóstico': 'diagnosis', 'Intervenção': 'intervention' };
function RecordTimelineEvents({ events }) {
  return events.length ? <div className="cardio-record-events">{events.map(event => <article key={event.id} className={`cardio-timeline-card cardio-record-event--${Object.hasOwn(eventTones, event.tipo) ? eventTones[event.tipo] : 'neutral'}`}>
    <header className="cardio-record-event-heading">
      <h3><span aria-hidden="true" className="cardio-record-event-dot">●</span>{event.tipo}{event.nome ? ` — ${event.nome}` : ''}</h3>
      {event.origem && <span className="cardio-record-channel">Canal: {event.origem}</span>}
    </header>
    <div className="cardio-record-event-dates">
      <p><strong>Data clínica:</strong> {event.data ? event.data.split('-').reverse().join('/') : 'Não informada'}</p>
      {event.created_at && <p><strong>Registrado em:</strong> {new Date(event.created_at).toLocaleString('pt-BR')}</p>}
    </div>
    {event.actor && <p className="cardio-record-event-author"><strong>Autoria:</strong> {event.actor.name ?? `${event.actor.namespace} #${event.actor.id}`}</p>}
    {event.descricao && <p className="cardio-record-text">{event.descricao}</p>}
    {event.metadata?.cid && <p><strong>CID:</strong> {event.metadata.cid}</p>}
    {event.metadata?.observacoes != null && <div className="cardio-record-event-observations"><strong>Observações:</strong><p>{event.metadata.observacoes}</p></div>}
    {event.metadata?.answers?.length > 0 && <details><summary>Detalhes do registro</summary>
      <ul>{event.metadata.answers.map((answer, index) => <li key={`${answer.field_id}:${index}`}>
        {answer.name}: {Object.values(answer.values).map(value => typeof value === 'object' ? JSON.stringify(value) : String(value)).join(', ')}
      </li>)}</ul></details>}
  </article>)}</div> : <p>Nenhum evento encontrado.</p>;
}
export default function TimelineCardiometabolico({ pacienteId }) {
  const [loaded, setEvents] = useState(null);
  const events = loaded?.id === pacienteId ? loaded.data : null;
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState({ patientId: pacienteId, type: '' });
  const type = filter.patientId === pacienteId ? filter.type : '';
  const types = [...new Set((events ?? []).map(event => event.tipo).filter(Boolean))];
  const visible = type ? (events ?? []).filter(event => event.tipo === type) : events;
  useEffect(() => {
    let active = true;
    buscarTimelineCardiometabolica(pacienteId).then(data => { if (active) setEvents({id: pacienteId, data}); })
      .catch(() => { if (active) setError(pacienteId); });
    return () => { active = false; };
  }, [pacienteId]);
  return <CardWidget title="Timeline Clínica" className="cardio-record-timeline">
    {error === pacienteId ? <p role="alert">Não foi possível carregar a Timeline.</p> : events ? <>
      <div className="cardio-record-timeline-filter">
        <label>Tipo de evento <select value={type} onChange={e => setFilter({ patientId: pacienteId, type: e.target.value })}>
          <option value="">Todos os tipos carregados</option>
          {types.map(value => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <p className="cardio-record-note">Filtro local dos eventos carregados ({visible.length} de {events.length}). Não consulta outros períodos ou páginas do histórico.</p>
      </div>
      <RecordTimelineEvents events={visible} />
    </> : <p role="status">Carregando Timeline...</p>}
  </CardWidget>;
}
