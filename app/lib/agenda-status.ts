/**
 * app/lib/agenda-status.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Fonte única de verdade para os status de `agendamentos`.
 * Corresponde exatamente às strings gravadas pela Agenda (`agenda/page.tsx`,
 * `DetalhesAgendamentoModal.tsx`, `app/actions/agenda.ts`) e ao default do banco
 * (`status TEXT NOT NULL DEFAULT 'agendado'` em `20260824000001_initial_schema.sql`).
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const AGENDA_STATUS = {
  AGENDADO: 'agendado',
  CONFIRMADO: 'confirmado',
  ESPERA: 'espera',
  ATENDIDO: 'atendido',
  CANCELADO: 'cancelado',
} as const;

export type AgendaStatus = (typeof AGENDA_STATUS)[keyof typeof AGENDA_STATUS];

export const AGENDA_STATUS_LIST: readonly AgendaStatus[] = [
  AGENDA_STATUS.AGENDADO,
  AGENDA_STATUS.CONFIRMADO,
  AGENDA_STATUS.ESPERA,
  AGENDA_STATUS.ATENDIDO,
  AGENDA_STATUS.CANCELADO,
];

export type AgendaStatusKey =
  | AgendaStatus
  | 'em_atendimento'
  | 'faltou'
  | 'sem_status';

export interface AgendaStatusMeta {
  label: string;
  chartColor: string;
  badgeClass: string;
  dotClass: string;
}

export const AGENDA_STATUS_META: Record<AgendaStatusKey, AgendaStatusMeta> = {
  agendado: {
    label: 'Agendado',
    chartColor: '#6366f1',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  confirmado: {
    label: 'Confirmado',
    chartColor: '#0ea5e9',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  espera: {
    label: 'Em espera',
    chartColor: '#f59e0b',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  em_atendimento: {
    label: 'Em atendimento',
    chartColor: '#8b5cf6',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    dotClass: 'bg-violet-500',
  },
  atendido: {
    label: 'Atendido',
    chartColor: '#10b981',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  faltou: {
    label: 'Faltou',
    chartColor: '#f97316',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    dotClass: 'bg-orange-500',
  },
  cancelado: {
    label: 'Cancelado',
    chartColor: '#ef4444',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  sem_status: {
    label: 'Sem status',
    chartColor: '#94a3b8',
    badgeClass: 'bg-slate-50 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export function normalizeAgendaStatus(raw: string | null | undefined): AgendaStatusKey {
  const normalized = (raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_');

  if (!normalized) return 'sem_status';

  switch (normalized) {
    case 'confirmado':
    case 'confirmed':
      return 'confirmado';
    case 'espera':
    case 'aguardando':
    case 'waiting':
      return 'espera';
    case 'em_atendimento':
    case 'atendimento':
    case 'in_progress':
      return 'em_atendimento';
    case 'atendido':
    case 'realizado':
    case 'concluido':
    case 'finalizado':
    case 'completed':
      return 'atendido';
    case 'faltou':
    case 'falta':
    case 'no_show':
    case 'ausente':
      return 'faltou';
    case 'cancelado':
    case 'canceled':
    case 'cancelled':
      return 'cancelado';
    case 'agendado':
    case 'scheduled':
    default:
      return 'agendado';
  }
}
