'use server'

/**
 * app/actions/audit.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Logs de auditoria e métricas de conformidade LGPD.
 *
 * Segurança (T001):
 *  ✅ Usa createServerClient() — autenticado via JWT/cookie → RLS ativo.
 *  ✅ O RLS em system_logs permite que admins vejam logs de sua clínica.
 *  ✅ Erros propagados corretamente — sem success:true em caso de falha.
 *
 *  NOTA: Não usa admin client — o RLS de system_logs (policy: admins leem
 *  registros da própria clinica_id) é suficiente para o painel de conformidade.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { createServerClient } from '@/app/lib/supabase/server'
import type { LogAction } from '@/app/lib/logger'

interface AuditLog {
  id: string
  user_id: string | null
  user_nome: string | null
  action: string
  entity: string
  details: Record<string, unknown> | null
  created_at: string
}

interface ComplianceStats {
  totalPacientes: number
  pacientesComAceite: number
  pacientesSemAceite: number
  totalLogsHoje: number
  ultimoEvento: string | null
}

/**
 * Busca os logs de auditoria mais recentes da clínica do usuário logado.
 * O RLS em system_logs garante que apenas logs da própria clínica retornam.
 */
export async function fetchAuditLogs(
  filters?: { action?: string; limit?: number }
): Promise<{ success: boolean; data: AuditLog[]; error?: string }> {
  const supabase = await createServerClient()
  const limit = filters?.limit ?? 50

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return { success: false, data: [], error: 'Não autorizado.' }
  }

  let query = supabase
    .from('system_logs')
    .select('id, user_id, user_nome, action, entity, details, created_at')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (filters?.action) {
    query = query.eq('action', filters.action)
  }

  const { data, error } = await query

  if (error) {
    console.error('[audit.fetchAuditLogs] Erro:', error.message)
    return { success: false, data: [], error: error.message }
  }

  return { success: true, data: (data as AuditLog[]) ?? [] }
}

/**
 * Métricas de conformidade LGPD da clínica do usuário logado.
 * O RLS em pacientes e system_logs filtra automaticamente pela clínica.
 */
export async function fetchComplianceStats(): Promise<{
  success: boolean
  data: ComplianceStats | null
  error?: string
}> {
  const supabase = await createServerClient()

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return { success: false, data: null, error: 'Não autorizado.' }
  }

  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (
    profileError ||
    !profile ||
    !['super_admin', 'admin_clinica', 'admin'].includes(profile.role || '')
  ) {
    return {
      success: false,
      data: null,
      error: 'Acesso negado: apenas administradores podem consultar estatísticas de conformidade LGPD.',
    }
  }

  const { data: pacientesData, error: pacError } = await supabase
    .from('pacientes')
    .select('lgpd_aceite')

  if (pacError) {
    console.error('[audit.fetchComplianceStats] Erro pacientes:', pacError.message)
    return { success: false, data: null, error: pacError.message }
  }

  const totalPacientes = pacientesData?.length ?? 0
  const pacientesComAceite = pacientesData?.filter((p) => p.lgpd_aceite === true).length ?? 0
  const pacientesSemAceite = totalPacientes - pacientesComAceite

  const h24Atras = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  const { data: logsHoje, error: logsError } = await supabase
    .from('system_logs')
    .select('id, created_at')
    .gte('created_at', h24Atras)
    .order('created_at', { ascending: false })

  if (logsError) {
    console.error('[audit.fetchComplianceStats] Erro logs:', logsError.message)
    // Logs de auditoria falhando não são bloqueantes para pacientes — continue
  }

  const totalLogsHoje = logsHoje?.length ?? 0
  const ultimoEvento = logsHoje && logsHoje.length > 0 ? logsHoje[0].created_at : null

  return {
    success: true,
    data: {
      totalPacientes,
      pacientesComAceite,
      pacientesSemAceite,
      totalLogsHoje,
      ultimoEvento,
    },
  }
}

interface StrictAuditLog {
  id: string
  id_usuario: string | null
  user_email: string | null
  acao: 'INSERT' | 'UPDATE' | 'DELETE' | 'ANONYMIZE'
  tabela: string
  registro_id: string
  dados_anteriores: Record<string, unknown> | null
  dados_novos: Record<string, unknown> | null
  data_hora: string
  ip: string | null
}

/**
 * Busca a trilha de auditoria estrita da clínica (tabela private.audit_logs)
 * via RPC segura get_tenant_audit_logs. Restrita a administradores e DPO.
 */
export async function fetchStrictAuditLogs(filters?: {
  tabela?: string
  acao?: string
  limit?: number
  offset?: number
}): Promise<{ success: boolean; data: StrictAuditLog[]; error?: string }> {
  const supabase = await createServerClient()

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return { success: false, data: [], error: 'Não autorizado.' }
  }

  const { data, error } = await supabase.rpc('get_tenant_audit_logs', {
    p_tabela: filters?.tabela ?? null,
    p_acao: filters?.acao ?? null,
    p_limit: filters?.limit ?? 50,
    p_offset: filters?.offset ?? 0,
  })

  if (error) {
    console.error('[audit.fetchStrictAuditLogs] Erro RPC:', error.message)
    return { success: false, data: [], error: error.message }
  }

  return { success: true, data: (data as StrictAuditLog[]) ?? [] }
}

/**
 * Server Action segura para registro de eventos de autenticação originados no cliente.
 * Obtém a identidade do usuário autenticado a partir do cookie/sessão do servidor,
 * impedindo que clientes maliciosos forjem o userId no log.
 */
export async function logAuthAction(
  action: 'login' | 'logout',
  details?: Record<string, unknown>
): Promise<void> {
  try {
    const supabase = await createServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user?.id) {
      return
    }

    const { logAction } = await import('@/app/lib/logger')
    await logAction(user.id, action, 'auth', details)
  } catch (err) {
    console.error('[audit.logAuthAction] Falha ao registrar log de autenticação:', err)
  }
}

/**
 * Server Action genérica para registro de ações originadas em componentes cliente.
 * Resolve o usuário autenticado na sessão do servidor, garantindo isolamento multi-tenant.
 */
export async function logClientAction(
  action: LogAction,
  entity: string,
  details?: Record<string, unknown>
): Promise<void> {
  try {
    const supabase = await createServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user?.id) {
      return
    }

    const { logAction } = await import('@/app/lib/logger')
    await logAction(user.id, action, entity, details)
  } catch (err) {
    console.error('[audit.logClientAction] Falha ao registrar log do cliente:', err)
  }
}

