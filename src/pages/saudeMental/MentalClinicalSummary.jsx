import CBIResult from './CBIResult';
import { displayTimestamp } from './bemEstarPresentation';
import { clinicalDateLabel } from '../../utils/clinicalDate';

// Present persisted results and the official synthesis verbatim; never rescore.
export default function MentalClinicalSummary({ jornada }) {
  const reading = jornada.clinical_reading;
  const instruments = [['phq9','PHQ-9',27],['gad7','GAD-7',21],['cbi','CBI',null]].map(([key,label,max]) => ({
    key,label,max,latest:[...(jornada[key]?.itens || [])].sort((a,b)=>(b.data_hora || '').localeCompare(a.data_hora || '') || b.id-a.id)[0],
  }));
  const alerts = [...new Set([...(reading?.alerts || []), ...instruments.flatMap(i => (jornada[i.key]?.itens || []).flatMap(a => a.resultado?.alertas || []))])];
  const support = Array.isArray(jornada.bem_estar?.checkins) ? jornada.bem_estar.checkins.filter(r=>r.respostas.pedido_ajuda==='SIM').length : 'Não informado';
  return <section className="mental-reading" aria-label="Resumo clínico automático">
    <header><div className="mental-reading__eyebrow">Apoio à avaliação profissional</div><h2>Resumo clínico automático</h2></header>
    <h3>Síntese longitudinal do bem-estar</h3>
    {reading?.clinical_state?.titulo && <strong>{reading.clinical_state.titulo}</strong>}
    {reading?.clinical_state?.descricao && <p>{reading.clinical_state.descricao}</p>}
    <p className="mental-official-summary">{reading?.summary || 'Leitura clínica indisponível nesta consulta.'}</p>
    <h3>Instrumentos de rastreamento</h3>
    <div className="mental-instrument-grid">{instruments.map(({key,label,max,latest})=><article key={key}>
      <h4>{label}</h4>{!latest ? <p>Nenhuma aplicação disponível nesta consulta.</p> : <>
        <p>Aplicação mais recente: {displayTimestamp(latest.data_hora)}</p>
        {key==='cbi' ? <CBIResult result={latest.resultado} /> : <>
          <p className="mental-instrument-score">{latest.resultado.score ?? 'Não informado'} / {latest.resultado.score_max ?? max}</p>
          <strong>{latest.resultado.classificacao}</strong><p>{latest.resultado.interpretacao}</p>
        </>}
      </>}
    </article>)}</div>
    <h3>Pontos de atenção assistencial</h3><p>Alertas das aplicações disponíveis e da leitura oficial; não representam confirmação de situação atual ou de resolução.</p>
    {alerts.length ? <ul className="mental-attention">{alerts.map((alert,i)=><li key={i}>{alert}</li>)}</ul> : <p>Nenhum alerta disponibilizado nesta leitura; ausência de alerta não comprova ausência de sintomas.</p>}
    <p>Solicitações de apoio autorreferidas: {support}. A resposta não estabelece isoladamente risco, urgência ou atendimento solicitado.</p>
    <h3>Acompanhamento terapêutico</h3>
    <p>Diagnósticos disponíveis: {Array.isArray(jornada.diagnosticos?.itens) ? jornada.diagnosticos.itens.length : 'Não informado'} · Intervenções: {jornada.intervencoes?.total ?? 'Não informado'}.</p>
    {Array.isArray(jornada.diagnosticos?.itens) && <p>Diagnósticos ativos: {jornada.diagnosticos.itens.filter(d => d.status === 'ATIVO').length}. Situação cadastral observada nesta consulta.</p>}
    <p>PTS, planejamentos e sessões permanecem nas ações e nos eventos deste contexto.</p>
    <details><summary>Base de evidências e limitações da interpretação</summary>
      <p>Check-ins considerados: {reading?.metadata?.total_registros ?? 'Não informado'}. Referência: {clinicalDateLabel(reading?.reference_date)}.</p>
      <p>A síntese e os resultados são apresentados conforme a leitura oficial. Check-ins são descritivos; rastreamentos não estabelecem diagnóstico. CBI mantém três domínios independentes, sem escore global.</p>
    </details>
  </section>;
}
