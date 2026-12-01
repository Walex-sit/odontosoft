import 'server-only';

import { supabaseAdmin } from './supabaseAdmin';

export interface ClinicQueryResult<T> {
  data: T[];
  error: string | null;
}

export interface ClinicFilterQuery {
  eq(column: string, value: unknown): ClinicFilterQuery;
  neq(column: string, value: unknown): ClinicFilterQuery;
  gt(column: string, value: unknown): ClinicFilterQuery;
  gte(column: string, value: unknown): ClinicFilterQuery;
  lt(column: string, value: unknown): ClinicFilterQuery;
  lte(column: string, value: unknown): ClinicFilterQuery;
  in(column: string, values: readonly unknown[]): ClinicFilterQuery;
  is(column: string, value: null | boolean): ClinicFilterQuery;
  order(column: string, options?: { ascending?: boolean }): ClinicFilterQuery;
  limit(count: number): ClinicFilterQuery;
}

/**
 * Executes a read-only select against a Supabase table, applying `clinica_id`
 * when available and gracefully falling back if the table does not yet have
 * a `clinica_id` column in this environment.
 */
export async function selectWithClinicScope<T>(
  table: string,
  columns: string,
  clinicaId: string | null,
  applyFilters: (query: ClinicFilterQuery) => unknown
): Promise<ClinicQueryResult<T>> {
  const buildQuery = (withClinic: boolean) => {
    let q = supabaseAdmin.from(table).select(columns) as unknown as ClinicFilterQuery;
    if (withClinic && clinicaId) {
      q = q.eq('clinica_id', clinicaId);
    }
    return applyFilters(q) as Promise<{
      data: T[] | null;
      error: { message: string; code?: string } | null;
    }>;
  };

  const firstAttempt = await buildQuery(Boolean(clinicaId));
  if (!firstAttempt.error) {
    return { data: firstAttempt.data ?? [], error: null };
  }

  const msg = firstAttempt.error.message.toLowerCase();
  if (
    clinicaId &&
    (msg.includes('clinica_id') || msg.includes('column') || firstAttempt.error.code === '42703')
  ) {
    const fallbackAttempt = await buildQuery(false);
    if (!fallbackAttempt.error) {
      return { data: fallbackAttempt.data ?? [], error: null };
    }
    return { data: [], error: fallbackAttempt.error.message };
  }

  return { data: [], error: firstAttempt.error.message };
}
