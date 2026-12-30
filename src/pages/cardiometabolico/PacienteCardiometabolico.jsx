import useCareLineNavigate from '../../hooks/useCareLineNavigate';
import ReportDownload from '../../components/ReportDownload';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { listarDiagnosticos } from '../../services/diagnosticos';
import { buscarPacienteCardiometabolico } from '../../services/cardiometabolico';
import PageLayout from '../../components/layouts/PageLayout';
import PageHeader from '../../components/ui/PageHeader';
import CardWidget from '../../components/ui/CardWidget';
import StatCard from '../../components/ui/StatCard';
import Button from '../../components/ui/Button';
import GraficosCardiometabolico from './GraficosCardiometabolico';
import TimelineCardiometabolico from './TimelineCardiometabolico';
import './PacienteCardiometabolico.css';
import { useAuth } from '../../context/AuthContext';
import { canReadPTS } from '../../services/pts';

const risks = { critico: ['Crítico', 'danger'], alto: ['Alto', 'danger'], moderado: ['Moderado', 'warning'], baixo: ['Baixo', 'success'] };
const continuities = { REGULAR: ['Regular', 'success'], ATENCAO: ['Atenção', 'warning'], CRITICA: ['Crítica', 'danger'], NAO_INICIADA: ['Não iniciada', 'neutral'] };
const trends = { estavel: 'Estável', melhora: 'Melhora Clínica', piora: 'Piora Clínica', 'alto risco persistente': 'Alto Risco Persistente', 'monitoramento inicial': 'Indisponível' };
const protocols = { preventivo: 'Preventivo', acompanhamento_clinico: 'Acompanhamento Clínico', intensivo_cardiometabolico: 'Intensivo Cardiometabólico', busca_ativa: 'Busca Ativa', monitoramento_preventivo: 'Monitoramento Preventivo' };
function dateLabel(value) {
  if (!value) return 'Não informada';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}
function Badge({ label, value, tone }) {
  return <span className={`cardio-record-badge cardio-record-tone--${tone}`}>{label}: <strong>{value}</strong></span>;
}

export default function PacienteCardiometabolico() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useCareLineNavigate();
  const [diagnosticos, setDiagnosticos] = useState([]);
  const [paciente, setPaciente] = useState(null);
  const [erro, setErro] = useState(null);
  useEffect(() => {
    let active = true;
    Promise.all([buscarPacienteCardiometabolico(id), listarDiagnosticos(id, 'CARDIO')])
      .then(([patient, diagnoses]) => { if (active) { setPaciente(patient); setDiagnosticos(diagnoses); } })
      .catch(() => { if (active) setErro(id); });
    return () => { active = false; };
  }, [id]);
  if (erro === id) return <PageLayout className="cardio-record"><p role="alert">Não foi possível carregar o prontuário.</p></PageLayout>;
  if (!paciente || String(paciente.id) !== id) return <PageLayout className="cardio-record"><p role="status">Carregando paciente...</p></PageLayout>;
  const [risk, riskTone] = risks[paciente.risco] ?? [paciente.risco ?? 'Indisponível', 'neutral'];
  const [continuity, continuityTone] = continuities[paciente.continuidade?.classification] ?? [paciente.continuidade?.classification ?? 'Indisponível', 'neutral'];
  const trend = trends[paciente.tendencia] || paciente.tendencia || 'Indisponível';
  const protocol = protocols[paciente.protocolo] ?? paciente.protocolo ?? 'Indisponível';
  return <PageLayout className="cardio-record">
    <PageHeader title="Prontuário 360° Cardiometabólico" description="Monitoramento longitudinal cardiometabólico">
      <h2 className="cardio-record-patient">{paciente.nome}</h2>
      <div className="cardio-record-badges">
        <Badge label="Risco clínico" value={risk} tone={riskTone} />
        <Badge label="Continuidade" value={continuity} tone={continuityTone} />
      </div>
      <nav className="cardio-record-actions" aria-label="Ações do prontuário">
        <Button variant="secondary" onClick={() => navigate('/cardiometabolico/pacientes')}>← Voltar</Button>
        <Button variant="secondary" onClick={() => navigate(`/cardiometabolico/pacientes/${id}/registro-diario`)}>+ Registro diário</Button>
        <Button variant="secondary" onClick={() => navigate(`/pacientes/${id}/diagnosticos/novo?care_line=CARDIO`)}>+ Diagnóstico</Button>
        {canReadPTS(user, 2) && <Button variant="secondary" onClick={() => navigate(`/cardiometabolico/pacientes/${id}/pts`)}>PTS</Button>}
        <Button variant="secondary" onClick={() => navigate(`/cardiometabolico/pacientes/${id}/intervencao`)}>+ Nova intervenção</Button>
        <ReportDownload patientId={id} careLine="CARDIO" />
      </nav>
    </PageHeader>
    <section aria-labelledby="cardio-record-measures">
      <h2 id="cardio-record-measures">Indicadores clínicos</h2>
      <div className="cardio-record-metrics">
        <StatCard title="Pressão arterial" value={paciente.pressao ?? 'Indisponível'} description="mmHg" />
        <StatCard title="Glicemia em jejum" value={paciente.glicemia ?? 'Indisponível'} description="mg/dL" />
        <StatCard title="Peso" value={paciente.peso ?? 'Indisponível'} description="kg" />
        <StatCard title="IMC" value={paciente.imc ?? 'Indisponível'} description="kg/m²" />
      </div>
      <p className="cardio-record-note">Data clínica da leitura: {dateLabel(paciente.ultima_atualizacao)}. Valores disponíveis na leitura atual.</p>
    </section>
    <CardWidget title="Inteligência Clínica" className={`cardio-record-intelligence cardio-record-tone--${riskTone}`} description="Resumo clínico automático">
      <div className="cardio-record-reading"><h3>Leitura Automatizada</h3><p>{paciente.leitura_clinica || 'Leitura clínica indisponível.'}</p></div>
      <dl className="cardio-record-facts">
        <div><dt>Risco clínico</dt><dd>{risk}</dd></div>
        <div><dt>Score clínico</dt><dd>{paciente.score_clinico ?? 'Indisponível'}</dd></div>
        <div><dt>Tendência clínica</dt><dd>{trend}</dd></div>
        <div><dt>Protocolo — classificação legada</dt><dd>{protocol}</dd></div>
      </dl>
      <p className="cardio-record-note">A classificação legada de protocolo não representa um plano assistencial estruturado.</p>
    </CardWidget>
    <CardWidget title="Continuidade Longitudinal" description="Dimensão independente do risco clínico.">
      <Badge label="Continuidade" value={continuity} tone={continuityTone} />
      <p>Último registro clínico: {dateLabel(paciente.ultima_atualizacao)}</p>
    </CardWidget>
    <CardWidget title="Diagnósticos">
      {diagnosticos.length === 0 && <p>Nenhum diagnóstico registrado.</p>}
      <div className="cardio-record-diagnoses">{diagnosticos.map(d => <article key={d.id}>
        <div className="cardio-record-diagnosis-heading"><h3>{d.descricao_clinica || 'Descrição não informada'}</h3><span>{d.status ?? 'Status não informado'}</span></div>
        <dl className="cardio-record-facts">
          {d.tipo && <div><dt>Tipo</dt><dd>{d.tipo}</dd></div>}
          {d.cid && <div><dt>CID</dt><dd>{d.cid}</dd></div>}
          {d.data_diagnostico && <div><dt>Data do diagnóstico</dt><dd>{dateLabel(d.data_diagnostico)}</dd></div>}
          {d.medico_nome && <div><dt>Médico</dt><dd>{d.medico_nome}</dd></div>}
          {d.medico_especialidade && <div><dt>Especialidade</dt><dd>{d.medico_especialidade}</dd></div>}
          {d.medico_crm && <div><dt>CRM</dt><dd>{d.medico_crm}</dd></div>}
        </dl>
        {d.observacoes && <p className="cardio-record-text">{d.observacoes}</p>}
        <Button variant="secondary" onClick={() => navigate(`/diagnosticos/${d.id}?care_line=CARDIO`)}>Ver diagnóstico</Button>
      </article>)}</div>
    </CardWidget>
    <section aria-labelledby="cardio-record-evolution"><h2 id="cardio-record-evolution">Evolução Clínica Longitudinal</h2><GraficosCardiometabolico pacienteId={id} /></section>
    <TimelineCardiometabolico pacienteId={id} />
  </PageLayout>;
}
