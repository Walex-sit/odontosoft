export interface ClinicPlanDefinition {
  id: string;
  nome: string;
  limiteProfissionais: number | null; // null = ilimitado ou não definido
  limitePacientes: number | null;
}

export const CLINIC_PLANS: Record<string, ClinicPlanDefinition> = {
  trial: {
    id: 'trial',
    nome: 'Teste Gratuito',
    limiteProfissionais: 3,
    limitePacientes: 100,
  },
  essencial: {
    id: 'essencial',
    nome: 'Essencial',
    limiteProfissionais: 2,
    limitePacientes: 500,
  },
  controle: {
    id: 'controle',
    nome: 'Controle',
    limiteProfissionais: 5,
    limitePacientes: null,
  },
  avancado: {
    id: 'avancado',
    nome: 'Avançado',
    limiteProfissionais: 10,
    limitePacientes: null,
  },
};

export function resolveClinicPlan(rawPlan?: string | null): ClinicPlanDefinition {
  if (!rawPlan) {
    return {
      id: 'desconhecido',
      nome: 'Plano não informado',
      limiteProfissionais: null,
      limitePacientes: null,
    };
  }

  const normalized = rawPlan.trim().toLowerCase();
  if (normalized in CLINIC_PLANS) {
    return CLINIC_PLANS[normalized];
  }

  return {
    id: normalized,
    nome: rawPlan.charAt(0).toUpperCase() + rawPlan.slice(1),
    limiteProfissionais: null,
    limitePacientes: null,
  };
}
