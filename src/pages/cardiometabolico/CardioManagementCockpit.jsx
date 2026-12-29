import Button from '../../components/ui/Button';
import PageLayout from '../../components/layouts/PageLayout';
import WidgetGrid from '../../components/layouts/WidgetGrid';
import PageHeader from '../../components/ui/PageHeader';
import CardWidget from '../../components/ui/CardWidget';
import StatCard from '../../components/ui/StatCard';
import { TimelineEvents } from './TimelineCardiometabolico';
import './DashboardCardiometabolico.css';

const risks = [
  ['Crítico', 'critico', 'danger'], ['Alto', 'alto_risco', 'danger'],
  ['Moderado', 'moderado', 'warning'], ['Baixo', 'baixo', 'success'],
  ['Sem leitura', 'indisponivel', 'neutral'],
];
const continuities = [
  ['Regular', 'REGULAR', 'success'], ['Atenção', 'ATENCAO', 'warning'],
  ['Crítica', 'CRITICA', 'danger'], ['Não iniciada', 'NAO_INICIADA', 'neutral'],
];
const reasons = {
  RISCO_CLINICO_CRITICO: 'Risco clínico crítico', RISCO_CLINICO_ALTO: 'Risco clínico alto',
  CONTINUIDADE_CRITICA: 'Continuidade crítica', RISCO_CLINICO_MODERADO: 'Risco clínico moderado',
  CONTINUIDADE_ATENCAO: 'Continuidade em atenção',
};
// Presentation tones only; classifications and ordering come from the API.
const reasonTones = {
  RISCO_CLINICO_CRITICO: 'danger', RISCO_CLINICO_ALTO: 'danger',
  CONTINUIDADE_CRITICA: 'danger', RISCO_CLINICO_MODERADO: 'warning',
  CONTINUIDADE_ATENCAO: 'warning',
};
const riskTone = risk => risks.find(([, key]) => key === (risk === 'alto' ? 'alto_risco' : risk))?.[2] ?? 'neutral';
const continuityTone = value => continuities.find(([, key]) => key === value)?.[2] ?? 'neutral';
const count = value => value ?? 'Indisponível';
const riskLabel = risk => risk === 'alto' ? 'Alto' : risks.find(([, key]) => key === risk)?.[0] ?? 'Sem leitura';
const continuityLabel = value => continuities.find(([, key]) => key === value)?.[0] ?? 'Indisponível';
function clinicalDate(value) {
  if (value == null || value === '') return 'Não iniciado';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : 'Data indisponível';
}
function Distribution({ items, values }) {
  return <dl className="cardio-management-distribution">{items.map(([label, key, tone]) =>
    <div key={key} className={`cardio-management-metric cardio-management-tone--${tone}`}><dt>{label}</dt>
      <dd>{count(values?.[key])}</dd></div>)}</dl>;
}

export default function CardioManagementCockpit({ data, user, offset, error, onPage, onNavigate }) {
  const has = key => data?.capabilities?.[key] === 'ACTIVE';
  const total = data?.pagination?.total;
  return <PageLayout className="cardio-management">
    <PageHeader title="Cockpit de Gestão — Cardiometabólico"
      description="Visão populacional e operacional da linha de cuidado.">
      <div className="cardio-management-context">
        {user?.perfil && <span>{user.perfil}</span>}
        <span>População autorizada na linha Cardiometabólica</span>
      </div>
      {data && !error && <nav className="cardio-actions" aria-label="Ações rápidas">
        <Button variant="secondary" onClick={() => onNavigate('/cardiometabolico/pacientes')}>Pacientes Cardio</Button>
        <Button onClick={() => onNavigate('/pacientes/novo?modulo=cardiometabolico')}>Novo paciente</Button>
        {has('daily_record') && <Button variant="secondary" onClick={() => onNavigate('/cardiometabolico/pacientes')}>Registro Diário</Button>}
        {has('interventions') && <Button variant="secondary" onClick={() => onNavigate('/cardiometabolico/pacientes')}>Intervenções</Button>}
      </nav>}
    </PageHeader>
    {error ? <CardWidget title="Dados indisponíveis">
      <p role="alert">Não foi possível carregar o Cockpit.</p>
      {offset > 0 && <Button variant="secondary" onClick={() => onPage(0)}>Voltar à primeira página</Button>}
    </CardWidget> : !data ? <p className="cardio-management-status" role="status">Carregando Cockpit...</p> : <>
      <section aria-labelledby="cardio-executive-title">
        <h2 id="cardio-executive-title">Visão Executiva</h2>
        <WidgetGrid columns={4}>
          <StatCard title="Pessoas acompanhadas" value={count(data.indicadores?.total_pacientes)} description="População ativa no escopo autorizado" />
          <StatCard title="Pessoas que requerem atenção" value={count(total)} tone="warning" description="Prioridades clínicas ou de continuidade" />
          <StatCard title="Pessoas com Registro Diário" value={count(data.evolution?.com_registro)} tone="info" description="Histórico com data clínica disponível" />
          <StatCard title="Pessoas sem Registro Diário" value={count(data.evolution?.sem_registro)} tone="neutral" description="Sem data clínica de Registro Diário disponível" />
        </WidgetGrid>
        <p className="cardio-management-note">O histórico de Registro Diário não comprova acompanhamento ativo no período.</p>
        {data.indicadores?.total_pacientes === 0 && <p role="status">Nenhuma pessoa ativa no escopo autorizado.</p>}
      </section>
      <section aria-labelledby="cardio-population-title">
        <h2 id="cardio-population-title">Situação da População</h2>
        <div className="cardio-management-panels">
          <CardWidget title="Situação Clínica" description="Ausência de leitura não significa baixo risco.">
            <Distribution items={risks} values={data.indicadores} />
          </CardWidget>
          <CardWidget title="Continuidade Longitudinal" description="Dimensão independente do risco clínico.">
            <Distribution items={continuities} values={data.continuidade} />
          </CardWidget>
        </div>
      </section>
      <CardWidget className="cardio-management-attention" title="Prioridades de Atenção" description="Ordenação operacional preservada, considerando risco clínico e continuidade.">
        {!data.pacientes_criticos?.length && <p>Nenhuma pessoa prioritária nesta página.</p>}
        <div className="cardio-management-priorities">{data.pacientes_criticos?.map(patient =>
          <article key={patient.id} className="cardio-priority">
            <div className="cardio-management-priority-heading">
              <div><h3>{patient.nome}</h3><p className={`cardio-management-reason cardio-management-tone--${reasonTones[patient.motivo_principal] ?? 'neutral'}`}>{reasons[patient.motivo_principal] ?? patient.motivo_principal}</p></div>
              <Button variant="secondary" onClick={() => onNavigate(`/cardiometabolico/pacientes/${patient.id}`)}>Abrir prontuário</Button>
            </div>
            <div className="cardio-management-signals">
              <span className={`cardio-management-tone--${riskTone(patient.risco)}`}>Risco clínico: <strong>{riskLabel(patient.risco)}</strong></span>
              <span className={`cardio-management-tone--${continuityTone(patient.continuidade?.classification)}`}>Continuidade: <strong>{continuityLabel(patient.continuidade?.classification)}</strong></span>
            </div>
            {patient.sinais?.filter(signal => signal !== patient.motivo_principal).length > 0 &&
              <ul>{patient.sinais.filter(signal => signal !== patient.motivo_principal).map(signal => <li key={signal}>{reasons[signal] ?? signal}</li>)}</ul>}
            <p>{patient.resumo ?? 'Leitura clínica indisponível.'}</p>
            <p className="cardio-management-note">Último registro clínico: {clinicalDate(patient.ultima_atualizacao)}</p>
          </article>)}</div>
        <nav className="cardio-pagination" aria-label="Páginas de prioridade">
          <Button variant="secondary" disabled={offset === 0} onClick={() => onPage(Math.max(0, offset - 20))}>Anterior</Button>
          <span>{total == null ? 'Total indisponível' : `${total} ${total === 1 ? 'pessoa prioritária' : 'pessoas prioritárias'}`}</span>
          <Button variant="secondary" disabled={total == null || offset + 20 >= total} onClick={() => onPage(offset + 20)}>Próxima</Button>
        </nav>
      </CardWidget>
      {has('timeline') && <CardWidget title="Atividade Recente" description="Eventos disponíveis no escopo autorizado; não representam totais operacionais.">
        <TimelineEvents events={data.recent_activity ?? []} />
      </CardWidget>}
    </>}
  </PageLayout>;
}
