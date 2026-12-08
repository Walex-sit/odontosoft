import type { AgendaStatusKey } from './agenda-status';
import type { DashboardPeriodKey } from './date-sao-paulo';

export type DashboardRole =
  | 'super_admin'
  | 'admin_clinica'
  | 'admin'
  | 'dentista'
  | 'recepcao'
  | 'financeiro';

export interface ActiveClinicContext {
  clinicaId: string | null;
  clinicaNome?: string | null;
  userId: string;
  role: DashboardRole;
  operadorNome: string | null;
  isSuperAdmin?: boolean;
  isSuperAdminContext?: boolean;
}

export interface DashboardDaySummary {
  totalHoje: number;
  confirmadasHoje: number;
  aguardandoHoje: number;
  totalAgendados?: number;
  confirmados?: number;
  emEspera?: number;
  atendidos?: number;
  cancelados?: number;
  faltas?: number;
  proximoHorario?: string | null;
  proximoPaciente?: string | null;
  periodoLabel?: string;
}

export interface DashboardAgendaItem {
  id: string;
  dataConsulta: string;
  horaConsulta: string;
  horaFim?: string | null;
  pacienteId: string | null;
  pacienteNome: string;
  dentistaId: string | null;
  dentistaNome: string;
  procedimento: string | null;
  status: AgendaStatusKey;
}

export interface StatusDistributionItem {
  status: AgendaStatusKey;
  label: string;
  count: number;
  percentage: number;
  color: string;
}

export interface NewVsReturningPatients {
  novos: number;
  recorrentes: number;
  totalAtendidos: number;
}

export interface DashboardAgendaPayload {
  period?: DashboardPeriodKey;
  todayDate?: string;
  startDate: string;
  endDate: string;
  stripDates?: string[];
  items: DashboardAgendaItem[];
  totalPeriodCount: number;
  agendamentosPorData?: Record<string, DashboardAgendaItem[]>;
  summaryToday?: DashboardDaySummary;
  statusDistribution: StatusDistributionItem[];
  patientsBreakdown: NewVsReturningPatients;
}

export interface DashboardAlertItem {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  category:
    | 'estoque'
    | 'financeiro'
    | 'lgpd'
    | 'agenda'
    | 'sistema'
    | 'receitas'
    | 'despesas'
    | 'proximos_atendimentos'
    | 'confirmacao_agenda'
    | 'consultas_sem_baixa';
  title: string;
  description: string;
  href: string;
  actionLabel?: string;
  count: number;
}

export interface ClinicPlanUsage {
  planoId: string;
  planoNome: string;
  status: string;
  trialDaysLeft: number | null;
  vencimento: string | null;
  profissionaisAtivos: number;
  limiteProfissionais: number | null;
}

export interface OnboardingStepItem {
  id: string;
  title: string;
  description?: string;
  completed: boolean;
  href: string;
}

export interface DashboardAttentionPayload {
  alerts: DashboardAlertItem[];
  planUsage: ClinicPlanUsage | null;
  onboardingSteps: OnboardingStepItem[];
}

export interface DailyRevenuePoint {
  date: string;
  label: string;
  receita: number;
}

export interface DentistProductionItem {
  dentistaId: string;
  nome: string;
  producao: number;
  comissao: number;
  atendimentos: number;
}

export interface ReceitaDespesaMesPoint {
  mes: string;
  label: string;
  receitas: number;
  despesas: number;
}

export interface DashboardAnalyticsPayload {
  period?: DashboardPeriodKey;
  revenueBasisLabel?: string;
  dailyRevenue: DailyRevenuePoint[];
  dentistProduction: DentistProductionItem[];
  receitaDespesaMensal?: ReceitaDespesaMesPoint[];
}

export interface KpiMetricValue {
  value: number;
  deltaPercent: number | null;
}

export interface DashboardKpisResponse {
  receitaRecebida: KpiMetricValue;
  aReceber: number | null;
  comparecimento: KpiMetricValue;
  pacientesNovos: KpiMetricValue;
  procedimentosRealizados: KpiMetricValue;
  prontuariosRegistrados: KpiMetricValue;
}

export interface AgendamentoDia {
  id: string;
  hora_consulta: string;
  procedimento: string | null;
  status: string;
  paciente_nome: string;
}

export interface EstoqueCritico {
  id: string;
  nome: string;
  quantidade: number;
  minimo: number;
  unidade: string;
}

export interface DespesaVencida {
  id: string;
  descricao: string;
  valor: number;
  data_vencimento: string;
  dias_atraso: number;
}
