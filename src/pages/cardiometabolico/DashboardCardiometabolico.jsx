import { Navigate, useMatch, useSearchParams } from "react-router-dom";
import AgendaAssistencial from "../AgendaAssistencial";
import useCareLineNavigate from "../../hooks/useCareLineNavigate";
import { obterCockpitProfissional } from "../../services/cockpit";
import { useAuth } from "../../context/AuthContext";
import { useEffect, useState } from 'react';

import { obterDashboardAnalytics } from '../../services/cardiometabolico';
import CardioManagementCockpit from './CardioManagementCockpit';
import CardioProfessionalCockpit from './CardioProfessionalCockpit';

export default function DashboardCardiometabolico({ professional = false }) {
  const { user } = useAuth();
  const moduleEntry = useMatch("/cardiometabolico");
  const [params] = useSearchParams();
  const professionalMode = professional || user?.perfil === "PROFISSIONAL";
  // Direct module entry uses the same authorized selector as the professional menu.
  if (professionalMode && !professional && (moduleEntry || params.get("care_line") !== "2" ||
      params.getAll("care_line").length !== 1 || !user.modulos?.some(module => String(module.id) === "2"))) {
    return <Navigate replace to="/dashboard?care_line=2" />;
  }
  return <DashboardContent professionalMode={professionalMode} user={user} />;
}

function DashboardContent({ professionalMode, user }) {
  const navigate = useCareLineNavigate();
  const [loaded, setData] = useState(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState(null);
  const data = loaded?.offset === offset ? loaded.result : null;
  useEffect(() => {
    let active = true;
    const request = professionalMode
      ? obterCockpitProfissional(2, offset, 20).then(result => result.composition)
      : obterDashboardAnalytics(offset);
    request.then(result => {
      if (active) {
        setData({offset, result});
        if (professionalMode) setError(null);
      }
    })
      .catch(() => { if (active) setError(offset); });
    return () => { active = false; };
  }, [offset, professionalMode]);
  if (professionalMode) return <CardioProfessionalCockpit
    data={data} loading={loaded?.offset !== offset && error !== offset} error={error === offset}
    name={user?.nome} offset={offset} agenda={<AgendaAssistencial compactCardio />}
    onPage={next => { setError(null); setData(null); setOffset(next); }}
    onPatient={id => navigate(`/cardiometabolico/pacientes/${id}?care_line=2`)} />;
  return <CardioManagementCockpit data={data} user={user} offset={offset}
    error={error === offset} onPage={next => { setError(null); setData(null); setOffset(next); }}
    onNavigate={navigate} />;
}
