import 'server-only';

import { requireActiveClinic } from './auth-guards';
import type { ActiveClinicContext, DashboardRole } from './dashboard-types';
import { supabaseAdmin } from './supabaseAdmin';

const ALLOWED_DASHBOARD_ROLES = new Set<DashboardRole>([
  'admin',
  'admin_clinica',
  'super_admin',
  'financeiro',
  'dentista',
  'recepcao',
]);

export function normalizeDashboardRole(raw?: string | null): DashboardRole {
  const value = (raw ?? '').trim().toLowerCase();
  if (ALLOWED_DASHBOARD_ROLES.has(value as DashboardRole)) {
    return value as DashboardRole;
  }
  return 'recepcao';
}

export function isClinicAdminRole(role: DashboardRole): boolean {
  return role === 'admin' || role === 'admin_clinica' || role === 'super_admin';
}

export function canViewFinancialWidgets(role: DashboardRole): boolean {
  return isClinicAdminRole(role) || role === 'financeiro';
}

export function canViewClinicalWidgets(role: DashboardRole): boolean {
  return isClinicAdminRole(role) || role === 'dentista' || role === 'recepcao';
}

export async function requireDashboardClinic(
  allowedRoles?: DashboardRole[]
): Promise<ActiveClinicContext> {
  const ctx = await requireActiveClinic();
  const role = normalizeDashboardRole(ctx.profile.role);

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    throw new Error('Acesso negado: perfil sem permissão para esta consulta.');
  }

  const rawName = ctx.profile.nome || 'Operador';
  const operadorNome = rawName.includes('@') ? 'Operador' : rawName;

  return {
    userId: ctx.user.id,
    operadorNome,
    role,
    clinicaId: ctx.clinica.id || ctx.profile.clinica_id || null,
    clinicaNome: ctx.clinica.nome || 'Clínica OdontoSoft',
    isSuperAdminContext: role === 'super_admin' && Boolean(ctx.clinica.id),
  };
}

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

export async function selectWithClinicScope<T>(
  table: string,
  columns: string,
  clinicaId: string | null,
  applyFilters: (query: ClinicFilterQuery) => unknown
): Promise<ClinicQueryResult<T>> {
  const buildQuery = (withClinic: boolean) => {
    let q = supabaseAdmin.from(table as never).select(columns) as unknown as ClinicFilterQuery;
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
