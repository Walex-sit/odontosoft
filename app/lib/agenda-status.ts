export type AgendaStatusKey =
  | 'agendado'
  | 'confirmado'
  | 'aguardando'
  | 'em_atendimento'
  | 'atendido'
  | 'realizado'
  | 'concluido'
  | 'faltou'
  | 'cancelado'
  | 'sem_status';

export interface AgendaStatusMeta {
  key: AgendaStatusKey;
  label: string;
  badgeClass: string;
  dotClass: string;
  chartColor: string;
}

export const AGENDA_STATUS: Record<AgendaStatusKey, AgendaStatusMeta> = {
  agendado: {
    key: 'agendado',
    label: 'Agendado',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700',
    dotClass: 'bg-slate-500',
    chartColor: 'var(--chart-3)',
  },
  confirmado: {
    key: 'confirmado',
    label: 'Confirmado',
    badgeClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/80',
    dotClass: 'bg-teal-600 dark:bg-teal-400',
    chartColor: 'var(--chart-1)',
  },
  aguardando: {
    key: 'aguardando',
    label: 'Aguardando',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
    chartColor: 'var(--chart-4)',
  },
  em_atendimento: {
    key: 'em_atendimento',
    label: 'Em atendimento',
    badgeClass:
      'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/80',
    dotClass: 'bg-cyan-600 dark:bg-cyan-400',
    chartColor: 'var(--chart-2)',
  },
  atendido: {
    key: 'atendido',
    label: 'Atendido',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    chartColor: 'var(--chart-1)',
  },
  realizado: {
    key: 'realizado',
    label: 'Realizado',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    chartColor: 'var(--chart-1)',
  },
  concluido: {
    key: 'concluido',
    label: 'Concluído',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    chartColor: 'var(--chart-1)',
  },
  faltou: {
    key: 'faltou',
    label: 'Faltou',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
    chartColor: 'var(--chart-5)',
  },
  cancelado: {
    key: 'cancelado',
    label: 'Cancelado',
    badgeClass:
      'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-900/70 dark:text-stone-300 dark:border-stone-700',
    dotClass: 'bg-stone-500',
    chartColor: 'var(--chart-3)',
  },
  sem_status: {
    key: 'sem_status',
    label: 'Sem status',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-slate-400',
    chartColor: 'var(--chart-3)',
  },
};

export function normalizeAgendaStatus(raw?: string | null): AgendaStatusKey {
  if (!raw) return 'sem_status';
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '_');
  if (cleaned in AGENDA_STATUS) {
    return cleaned as AgendaStatusKey;
  }
  if (cleaned === 'concluído') return 'concluido';
  if (cleaned === 'no_show' || cleaned === 'ausente') return 'faltou';
  return 'sem_status';
}

export function getAgendaStatusMeta(raw?: string | null): AgendaStatusMeta {
  return AGENDA_STATUS[normalizeAgendaStatus(raw)];
}
