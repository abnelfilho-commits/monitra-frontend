import { useLocation, useSearchParams } from "react-router-dom";
import useCareLineNavigate from "../hooks/useCareLineNavigate";
import { useAuth } from "../context/AuthContext";
import { cardioDays, sessionScope, agendaSessions } from "./cardiometabolico/cardioAgenda";
import CardWidget from "../components/ui/CardWidget";
import "./cardiometabolico/CardioAgenda.css";
import Button from "../components/ui/Button";

import { useEffect, useMemo, useState } from "react";

function formatarData(data) {
  if (!data) return "—";

  return new Date(`${data}T00:00:00`).toLocaleDateString(
    "pt-BR"
  );
}

function formatarHora(hora) {
  if (!hora) return "Horário não definido";
  return hora.slice(0, 5);
}

export default function AgendaAssistencial({ compactCardio = false }) {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const scope = sessionScope(params, user);
  if (scope === "denied" || scope === "NEURO_HISTORY" || (compactCardio && scope !== "CARDIO")) return <p role="alert">Agenda indisponível para esta linha.</p>;
  const hasCardio = user?.modulos?.some(module => String(module.id) === "2");
  const hasNeuro = user?.modulos?.some(module => String(module.id) === "1");
  return <Agenda key={`${user?.id}:${scope}:${hasCardio}:${hasNeuro}`} scope={scope}
    hasCardio={hasCardio} hasNeuro={hasNeuro} compact={compactCardio} />;
}

function Agenda({ scope, hasCardio, hasNeuro, compact }) {
  const navigate = useCareLineNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const mentalSpace = params.get("espaco") === "saude-mental";
  const ptsOrigin = mentalSpace && typeof state?.returnTo === "string" && /^\/saude-mental\/pessoas\/[1-9]\d*\/contextos\/[1-9]\d*\/pts\?instituicao_id=[1-9]\d*$/.test(state.returnTo) ? state.returnTo : null;

  const [sessoes, setSessoes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let active = true;
    const request = agendaSessions(scope, hasCardio, hasNeuro);
    request.then(data => {
      if (active) setSessoes(Array.isArray(data) ? data : []);
    }).catch(() => {
      if (active) setErro("Não foi possível carregar sua Agenda Assistencial.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [scope, hasCardio, hasNeuro]);

  if (scope === "CARDIO") return <CardioSchedule {...{ sessoes, loading, erro, compact, navigate }} />;
  return <SharedSchedule {...{ sessoes, loading, erro, navigate, mentalSpace, ptsOrigin }} />;
}

function SharedSchedule({ sessoes, loading, erro, navigate, mentalSpace, ptsOrigin }) {
  const hoje = useMemo(() => {
    const agora = new Date();

    const ano = agora.getFullYear();
    const mes = String(
      agora.getMonth() + 1
    ).padStart(2, "0");
    const dia = String(
      agora.getDate()
    ).padStart(2, "0");

    return `${ano}-${mes}-${dia}`;
  }, []);

  const sessoesHoje = useMemo(
    () =>
      sessoes.filter(
        (sessao) =>
          sessao.data_agendada === hoje &&
          !["CANCELADA", "REALIZADA"].includes(
            sessao.status
          )
      ),
    [sessoes, hoje]
  );

  const proximasSessoes = useMemo(
    () =>
      sessoes.filter(
        (sessao) =>
          sessao.data_agendada > hoje &&
          !["CANCELADA", "REALIZADA"].includes(
            sessao.status
          )
      ),
    [sessoes, hoje]
  );

  function renderSessao(sessao) {
    return (
      <div
        key={sessao.id}
        style={{
          border: "1px solid #e5e7eb",
          borderRadius: 12,
          padding: 16,
          marginBottom: 12,
          background: "#fff",
        }}
      >
        <div
          style={{
            fontWeight: 700,
            fontSize: 16,
          }}
        >
          {formatarHora(sessao.hora_inicio)}
          {" • "}
          {sessao.pessoa || sessao.paciente}
        </div>

        <div
          style={{
            marginTop: 6,
            color: "#4b5563",
          }}
        >
          {sessao.atividade || "Atividade assistencial"}
        </div>

        <div
          style={{
            marginTop: 6,
            color: "#6b7280",
            fontSize: 14,
          }}
        >
          {sessao.contexto && "Saúde Mental • "}Sessão {sessao.numero_sessao}
          {" • "}
          {sessao.duracao_minutos} min
          {" • "}
          {sessao.status}
        </div>

        <div
          style={{
            display: "flex",
            gap: 8,
            marginTop: 14,
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={() =>
              navigate(
                `/sessoes-assistenciais/${sessao.id}${sessao.contexto ? "?espaco=saude-mental" : sessao.cardioReadOnly ? "?care_line=2" : ""}`
              )
            }
          >
            Visualizar Sessão
          </button>

          {!sessao.readOnly && <button
            type="button"
            disabled={sessao.pode_registrar === false}
            onClick={() =>
              navigate(
                `/sessoes-assistenciais/${sessao.id}/executar${sessao.contexto ? "?espaco=saude-mental" : ""}`
              )
            }
          >
            Registrar Atendimento
          </button>}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ padding: 24 }}>
        Carregando Agenda Assistencial...
      </div>
    );
  }

  return (
    <div
      style={{
        padding: 24,
        maxWidth: 1100,
        margin: "0 auto",
      }}
    >
      <Button
        variant="secondary"
        onClick={() => navigate(ptsOrigin || (mentalSpace ? "/saude-mental" : "/dashboard"))}
      >
        ← Voltar
      </Button>

      <div style={{ marginBottom: 28 }}>
        <h1 style={{ marginBottom: 6 }}>
          📅 Agenda Assistencial
        </h1>

        <p
          style={{
            margin: 0,
            color: "#6b7280",
          }}
        >
          Seus atendimentos organizados para dar
          continuidade à jornada de cuidado.
        </p>
      </div>

      {erro && (
        <div
          style={{
            padding: 16,
            marginBottom: 20,
            border: "1px solid #fecaca",
            borderRadius: 10,
          }}
        >
          {erro}
        </div>
      )}

      <section style={{ marginBottom: 32 }}>
        <h2>Hoje</h2>

        {sessoesHoje.length === 0 ? (
          <p style={{ color: "#6b7280" }}>
            Você não possui atendimentos agendados
            para hoje.
          </p>
        ) : (
          sessoesHoje.map(renderSessao)
        )}
      </section>

      <section>
        <h2>Próximos atendimentos</h2>

        {proximasSessoes.length === 0 ? (
          <p style={{ color: "#6b7280" }}>
            Nenhum próximo atendimento agendado.
          </p>
        ) : (
          proximasSessoes.map((sessao) => (
            <div key={sessao.id}>
              <div
                style={{
                  fontWeight: 600,
                  marginBottom: 8,
                }}
              >
                {formatarData(sessao.data_agendada)}
              </div>

              {renderSessao(sessao)}
            </div>
          ))
        )}
      </section>
    </div>
  );
}

function CardioSchedule({ sessoes, loading, erro, compact, navigate }) {
  const { day, today, upcoming, done } = cardioDays(sessoes);
  const returnTo = compact ? "/dashboard?care_line=2" : "/agenda-assistencial?care_line=2";
  function list(rows, empty) {
    if (!rows.length) return <p className="ca-muted">{empty}</p>;
    return <ul>{(compact ? rows.slice(0, 3) : rows).map(row => (
      <li key={row.id}>
        <div className="ca-time">
          {row.data_agendada !== day && <small>{formatarData(row.data_agendada)}</small>}
          {formatarHora(row.hora_inicio)}
        </div>
        <div className="ca-person">
          <strong>{row.paciente || "Paciente não informado"}</strong>
          <small>{row.atividade || "Atividade assistencial"} · Sessão {row.numero_sessao}</small>
        </div>
        <span className="ca-status" data-status={row.status}>
          {{AGENDADA: "Agendada", CONFIRMADA: "Confirmada", EM_ANDAMENTO: "Em andamento", REALIZADA: "Realizada"}[row.status]}
        </span>
        <Button variant="secondary" onClick={() => navigate(
          `/sessoes-assistenciais/${row.id}?care_line=2`, { state: { returnTo } }
        )}>Ver sessão</Button>
      </li>
    ))}</ul>;
  }
  return <div className={compact ? "cardio-agenda" : "cardio-agenda ca-full"}>
    {!compact && <Button variant="secondary" onClick={() => navigate("/dashboard?care_line=2")}>← Voltar para Cockpit</Button>}
    <CardWidget icon="📅" title={compact ? "Minha Agenda Hoje" : "Agenda Assistencial"}
      description={`Cardiometabólico · ${formatarData(day)} · Horário de Cuiabá`}
      action={compact && <Button onClick={() => navigate("/agenda-assistencial?care_line=2")}>Agenda Assistencial →</Button>}>
      {loading ? <p role="status">Carregando Agenda Assistencial...</p>
        : erro ? <p role="alert">{erro}</p>
        : !sessoes.length ? <p className="ca-muted">Nenhuma sessão na Agenda Assistencial.</p>
        : <>
          <dl>
            <div><dt>Atendimentos de hoje</dt><dd>{today.length}</dd></div>
            <div><dt>Realizadas da agenda de hoje</dt><dd>{done}</dd></div>
            <div><dt>Próximos atendimentos</dt><dd>{upcoming.length}</dd></div>
          </dl>
          <p className="ca-muted">Contagem por data agendada. O status de realização não indica a data efetiva.</p>
          <h3>Hoje{compact && today.length > 3 && " · 3 de " + today.length}</h3>
          {list(today, "Nenhum atendimento agendado para hoje.")}
          <h3>Próximos atendimentos{compact && upcoming.length > 3 && " · 3 de " + upcoming.length}</h3>
          {list(upcoming, "Nenhum atendimento agendado para os próximos dias.")}
        </>}
    </CardWidget>
  </div>;
}
