import { AGENDA_STATUS_META, normalizeAgendaStatus, type AgendaStatusKey } from './agenda-status';
import { getSaoPauloHour } from './date-sao-paulo';
import type {
  NewVsReturningPatients,
  StatusDistributionItem,
} from './dashboard-types';

const PAID_REVENUE_STATUSES = new Set(['pago', 'recebido', 'concluido', 'concluído', 'liquidado']);
const PENDING_REVENUE_STATUSES = new Set(['pendente', 'aberto', 'aguardando', 'em_aberto']);
const ATTENDED_APPOINTMENT_STATUSES = new Set(['atendido', 'realizado', 'concluido', 'concluído']);
const ELIGIBLE_ATTENDANCE_STATUSES = new Set([
  'atendido',
  'realizado',
  'concluido',
  'concluído',
  'faltou',
]);

export interface ReceitaRecordLike {
  valor?: number | string | null;
  status?: string | null;
}

export interface ProcedimentoRecordLike {
  valor_cobrado?: number | string | null;
  comissao_gerada?: number | string | null;
}

export function parseNumericValue(raw: number | string | null | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (typeof raw === 'string') {
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/**
 * Sums only paid/received revenues from `receitas`.
 */
export function calcularReceitaRecebida(rows: ReceitaRecordLike[]): number {
  let total = 0;
  for (const row of rows) {
    const status = (row.status ?? '').trim().toLowerCase();
    if (PAID_REVENUE_STATUSES.has(status)) {
      total += parseNumericValue(row.valor);
    }
  }
  return total;
}

/**
 * Sums pending revenues (`pendente`, `aberto`, `aguardando`).
 */
export function calcularReceitaPendente(rows: ReceitaRecordLike[]): number {
  let total = 0;
  for (const row of rows) {
    const status = (row.status ?? '').trim().toLowerCase();
    if (PENDING_REVENUE_STATUSES.has(status)) {
      total += parseNumericValue(row.valor);
    }
  }
  return total;
}

/**
 * Sums clinical production (`valor_cobrado`) from `procedimentos_realizados`.
 */
export function calcularProducaoTotal(rows: ProcedimentoRecordLike[]): number {
  let total = 0;
  for (const row of rows) {
    total += parseNumericValue(row.valor_cobrado);
  }
  return total;
}

/**
 * Computes percentage variation vs previous period.
 * Returns null when there is no valid previous base (<= 0).
 */
export function calcularVariacaoPercentual(
  current: number | null,
  previous: number | null
): number | null {
  if (current === null || previous === null || previous <= 0) {
    return null;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/**
 * Computes attendance rate (%) over eligible appointments (attended + no-show).
 * Returns null when there are no eligible appointments.
 */
export function calcularTaxaComparecimento(statuses: Array<string | null | undefined>): number | null {
  let attended = 0;
  let eligible = 0;

  for (const raw of statuses) {
    const normalized = normalizeAgendaStatus(raw);
    if (ELIGIBLE_ATTENDANCE_STATUSES.has(normalized)) {
      eligible += 1;
      if (ATTENDED_APPOINTMENT_STATUSES.has(normalized)) {
        attended += 1;
      }
    }
  }

  if (eligible === 0) return null;
  return Math.round((attended / eligible) * 1000) / 10;
}

/**
 * Aggregates appointment status distribution for the donut chart.
 */
export function aggregateStatusDistribution(
  statuses: Array<string | null | undefined>
): StatusDistributionItem[] {
  const counts = new Map<AgendaStatusKey, number>();

  for (const raw of statuses) {
    const key = normalizeAgendaStatus(raw);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const total = statuses.length;
  if (total === 0) return [];

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([status, count]) => {
      const meta = AGENDA_STATUS_META[status];
      return {
        status,
        label: meta.label,
        count,
        percentage: Math.round((count / total) * 1000) / 10,
        color: meta.chartColor,
      };
    });
}

export interface PatientCreatedRecord {
  id: string;
  created_at?: string | null;
}

export interface AppointmentPatientRecord {
  paciente_id?: string | null;
  status?: string | null;
}

/**
 * Classifies patients in the period:
 * - Novos: patients whose `created_at` falls inside [periodStartIso, periodEndIso]
 * - Recorrentes: distinct patients attended in the period whose `created_at` is strictly before `periodStartIso`
 */
export function classifyNewVsReturningPatients(
  patientsInPeriod: PatientCreatedRecord[],
  appointmentsInPeriod: AppointmentPatientRecord[],
  patientCreatedAtLookup: Map<string, string | null>,
  periodStartIso: string
): NewVsReturningPatients {
  const periodStartMs = Date.parse(periodStartIso);
  const novos = patientsInPeriod.length;

  const attendedPatientIds = new Set<string>();
  for (const appt of appointmentsInPeriod) {
    if (!appt.paciente_id) continue;
    const status = normalizeAgendaStatus(appt.status);
    if (ATTENDED_APPOINTMENT_STATUSES.has(status) || status === 'confirmado') {
      attendedPatientIds.add(appt.paciente_id);
    }
  }

  let recorrentes = 0;
  for (const pacienteId of attendedPatientIds) {
    const createdAt = patientCreatedAtLookup.get(pacienteId);
    if (!createdAt) continue;
    const createdMs = Date.parse(createdAt);
    if (!Number.isNaN(createdMs) && !Number.isNaN(periodStartMs) && createdMs < periodStartMs) {
      recorrentes += 1;
    }
  }

  return {
    novos,
    recorrentes,
    totalAtendidos: attendedPatientIds.size,
  };
}

/**
 * Formats BRL currency in pt-BR, switching to compact notation at >= 1,000,000 to prevent layout overflow.
 */
export function formatCurrencyBRL(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  if (Math.abs(value) >= 1_000_000) {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      notation: 'compact',
      maximumFractionDigits: 2,
    }).format(value);
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

/**
 * Formats integer/decimal counts in pt-BR with compact notation >= 1,000,000.
 */
export function formatNumberCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  if (Math.abs(value) >= 1_000_000) {
    return new Intl.NumberFormat('pt-BR', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value);
  }
  return new Intl.NumberFormat('pt-BR').format(value);
}

export function getGreetingSaoPaulo(date: Date = new Date()): string {
  const hour = getSaoPauloHour(date);
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}
