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
