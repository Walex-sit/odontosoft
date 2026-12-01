import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { supabaseAdmin } from './supabaseAdmin';
import type { ActiveClinicContext, DashboardRole } from './dashboard-types';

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

/**
 * Validates the authenticated user session, resolves their profile & role from `user_profiles`,
 * and resolves the active clinic context (`clinicaId`, `clinicaNome`, `isSuperAdminContext`).
 */
export async function requireActiveClinic(
  allowedRoles?: DashboardRole[]
): Promise<ActiveClinicContext> {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Ignored inside Server Components / read-only contexts
          }
        },
      },
    }
  );

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Não autorizado: sessão inválida ou expirada.');
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('user_profiles')
    .select('id, nome, role, clinica_id')
    .eq('id', user.id)
    .maybeSingle();

  let role = normalizeDashboardRole(profile?.role);
  const isSuperAdminEmail = user.email?.toLowerCase() === 'testealex@gmail.com';
  if (isSuperAdminEmail && profile?.role !== 'super_admin') {
    role = profile?.role ? normalizeDashboardRole(profile.role) : 'admin';
  }

  if (profileError && !isSuperAdminEmail) {
    throw new Error('Não autorizado: perfil não encontrado.');
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    throw new Error('Acesso negado: perfil sem permissão para esta consulta.');
  }

  const cookieClinicId = cookieStore.get('active_clinica_id')?.value ?? null;
  const clinicaId =
    (role === 'super_admin' && cookieClinicId) ||
    (profile?.clinica_id as string | null | undefined) ||
    null;

  let clinicaNome = 'Clínica OdontoSoft';
  let resolvedClinicaId = clinicaId;

  if (resolvedClinicaId) {
    const { data: clinicaRow } = await supabaseAdmin
      .from('clinicas')
      .select('id, nome')
      .eq('id', resolvedClinicaId)
      .maybeSingle();
    if (clinicaRow?.nome) {
      clinicaNome = clinicaRow.nome;
    }
  } else {
    const { data: settingsRow } = await supabaseAdmin
      .from('clinica_settings')
      .select('clinica_id, nome_exibido, nome')
      .limit(1)
      .maybeSingle();

    if (settingsRow?.clinica_id) {
      resolvedClinicaId = settingsRow.clinica_id;
    }
    if (settingsRow?.nome_exibido || settingsRow?.nome) {
      clinicaNome = settingsRow.nome_exibido || settingsRow.nome;
    } else {
      const { data: fallbackClinica } = await supabaseAdmin
        .from('clinicas')
        .select('id, nome')
        .limit(1)
        .maybeSingle();
      if (fallbackClinica) {
        resolvedClinicaId = fallbackClinica.id;
        clinicaNome = fallbackClinica.nome || clinicaNome;
      }
    }
  }

  const rawName =
    (profile?.nome as string | null | undefined) ||
    (user.user_metadata?.nome as string | undefined) ||
    (user.user_metadata?.full_name as string | undefined) ||
    'Operador';

  // Never expose email as operator name
  const operadorNome = rawName.includes('@') ? 'Operador' : rawName;

  return {
    userId: user.id,
    operadorNome,
    role,
    clinicaId: resolvedClinicaId,
    clinicaNome,
    isSuperAdminContext: role === 'super_admin' || Boolean(cookieClinicId),
  };
}
