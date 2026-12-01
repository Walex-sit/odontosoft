import type { AgendaStatusKey } from './agenda-status';
import type { DashboardPeriodKey } from './date-sao-paulo';

export type DashboardRole =
  | 'admin'
  | 'admin_clinica'
  | 'super_admin'
  | 'financeiro'
  | 'dentista'
  | 'recepcao';

export interface ActiveClinicContext {
  userId: string;
  operadorNome: string;
  role: DashboardRole;
  clinicaId: string | null;
  clinicaNome: string;
  isSuperAdminContext: boolean;
}

export interface KpiMetric {
  value: number | null;
  previousValue: number | null;
  deltaPercent: number | null;
}

export interface DashboardDaySummary {
  totalHoje: number;
  confirmadasHoje: number;
  aguardandoHoje: number;
}

export interface DashboardKpisResponse {
  context: ActiveClinicContext;
  periodKey: DashboardPeriodKey;
  periodLabel: string;
  daySummary: DashboardDaySummary;
  receitaRecebida: KpiMetric | null;
  aReceber: number | null;
  comparecimento: KpiMetric | null;
  pacientesNovos: KpiMetric | null;
}

export interface ReceitaDespesaMesPoint {
  key: string;
  label: string;
  receitas: number;
  despesas: number;
}

export interface DashboardAgendaItem {
  id: string;
  dataConsulta: string; // YYYY-MM-DD
  horaConsulta: string; // HH:MM
  horaFim: string | null;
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
  startDate: string;
  endDate: string;
  items: DashboardAgendaItem[];
  statusDistribution: StatusDistributionItem[];
  totalPeriodCount: number;
  patientsBreakdown: NewVsReturningPatients;
}

export interface DailyRevenuePoint {
  date: string; // YYYY-MM-DD
  label: string; // DD/MM
  receita: number;
}

export interface DentistProductionItem {
  dentistaId: string;
  nome: string;
  atendimentos: number;
  producao: number;
  comissao: number;
}

export interface DashboardAnalyticsPayload {
  dailyRevenue: DailyRevenuePoint[];
  revenueBasisLabel: string;
  dentistProduction: DentistProductionItem[];
}

export interface DashboardAlertItem {
  id: string;
  category: 'estoque' | 'lgpd' | 'receitas' | 'consultas_sem_baixa';
  title: string;
  description: string;
  count: number;
  severity: 'info' | 'warning' | 'critical';
  href: string;
  actionLabel: string;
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
  completed: boolean;
  href: string;
}

export interface DashboardAttentionPayload {
  alerts: DashboardAlertItem[];
  planUsage: ClinicPlanUsage | null;
  onboardingSteps: OnboardingStepItem[];
}
