'use server'

/**
 * app/actions/agenda.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Gerenciamento de agendamentos.
 *
 * Segurança (T001):
 *  ✅ Usa createServerClient() — autenticado via JWT/cookie → RLS ativo.
 *  ✅ clinica_id injetado pelo banco via trigger set_clinica_id().
 *  ✅ Sem fallback de schema — erros de coluna inexistente são propagados.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { createServerClient } from '@/app/lib/supabase/server'
import { requireActiveClinic, resolveAuthorizedClinicId } from '@/app/lib/auth-guards'
import { AGENDA_STATUS } from '@/app/lib/agenda-status'
import { checkServerAuth } from '@/app/lib/rbac'
import {
  type BloqueioProfissional,
  type DisponibilidadeDia,
  hasAgendamentoConflict,
  validateDisponibilidadeSlot,
} from '@/app/lib/disponibilidade-validation'

const AGENDA_ALLOWED_ROLES = ['super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao']

function addMinutesToTime(timeStr: string, minutes = 30): string {
  const [h, m] = timeStr.slice(0, 5).split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr
  const total = h * 60 + m + minutes
  const hh = Math.floor(total / 60) % 24
  const mm = total % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

async function validateAgendamentoDisponibilidadeEConflitos(params: {
  supabase: Awaited<ReturnType<typeof createServerClient>>
  clinicaId: string
  dentistaId: string
  dataConsulta: string
  horaConsulta: string
  horaFim: string
  excludeAgendamentoId?: string
}): Promise<{ ok: boolean; error?: string }> {
  const { supabase, clinicaId, dentistaId, dataConsulta, horaConsulta, horaFim, excludeAgendamentoId } = params

  const [{ data: dispData, error: dispErr }, { data: bloqData, error: bloqErr }, { data: conflitosData, error: conflitoErr }] =
    await Promise.all([
      (supabase as any)
        .from('profissionais_disponibilidade')
        .select('id, clinica_id, profissional_id, dia_semana, ativo, hora_inicio, hora_fim, almoco_inicio, almoco_fim')
        .eq('clinica_id', clinicaId)
        .eq('profissional_id', dentistaId),
      (supabase as any)
        .from('profissionais_bloqueios')
        .select('id, clinica_id, profissional_id, tipo, data_inicio, data_fim, hora_inicio, hora_fim, motivo')
        .eq('clinica_id', clinicaId)
        .eq('profissional_id', dentistaId)
        .lte('data_inicio', dataConsulta)
        .gte('data_fim', dataConsulta),
      supabase
        .from('agendamentos')
        .select('id, hora_consulta, hora_fim')
        .eq('clinica_id', clinicaId)
        .eq('dentista_id', dentistaId)
        .eq('data_consulta', dataConsulta)
        .neq('status', AGENDA_STATUS.CANCELADO),
    ])

  if (dispErr) return { ok: false, error: dispErr.message }
  if (bloqErr) return { ok: false, error: bloqErr.message }
  if (conflitoErr) return { ok: false, error: conflitoErr.message }

  const dispResult = validateDisponibilidadeSlot({
    data_consulta: dataConsulta,
    hora_consulta: horaConsulta,
    hora_fim: horaFim,
    disponibilidades: (dispData ?? []) as DisponibilidadeDia[],
    bloqueios: (bloqData ?? []) as BloqueioProfissional[],
  })

  if (!dispResult.valid) {
    return { ok: false, error: dispResult.reason }
  }

  if (hasAgendamentoConflict(horaConsulta, horaFim, conflitosData ?? [], excludeAgendamentoId)) {
    return {
      ok: false,
      error: 'Conflito de horário! O dentista selecionado já possui um agendamento neste horário.',
    }
  }

  return { ok: true }
}

interface AgendamentoPayload {
  paciente_id: string
  dentista_id: string
  data_consulta: string
  hora_consulta: string
  hora_fim?: string | null
  procedimento?: string | null
  observacoes?: string | null
  status?: string
}

export async function createAgendamento(
  payload: AgendamentoPayload
): Promise<{ success: boolean; id?: string; error?: string }> {
  let supabase: Awaited<ReturnType<typeof createServerClient>>
  try {
    await requireActiveClinic()
    const auth = await checkServerAuth(AGENDA_ALLOWED_ROLES)
    supabase = auth.supabase
  } catch (guardErr: any) {
    return { success: false, error: guardErr.message }
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return { success: false, error: 'Não autorizado: sessão inválida.' }
  }

  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('clinica_id, role')
    .eq('id', user.id)
    .single()

  if (profileError || !profile) {
    return { success: false, error: 'Perfil não encontrado. Contacte o suporte.' }
  }

  const { clinicaId, error: resolveError } = await resolveAuthorizedClinicId(
    supabase,
    { id: user.id },
    profile
  )

  if (resolveError || !clinicaId) {
    return { success: false, error: resolveError || 'Perfil sem clínica associada. Contacte o suporte.' }
  }

  const horaFimEfetiva = payload.hora_fim || addMinutesToTime(payload.hora_consulta, 30)

  // 1. Validação de disponibilidade e conflito de horário no servidor
  const validacao = await validateAgendamentoDisponibilidadeEConflitos({
    supabase,
    clinicaId,
    dentistaId: payload.dentista_id,
    dataConsulta: payload.data_consulta,
    horaConsulta: payload.hora_consulta,
    horaFim: horaFimEfetiva,
  })

  if (!validacao.ok) {
    return { success: false, error: validacao.error }
  }

  // 2. Insere o agendamento com clinica_id explícito (não depende apenas do trigger)
  const { data, error } = await supabase
    .from('agendamentos')
    .insert([{
      clinica_id: clinicaId,
      paciente_id: payload.paciente_id,
      dentista_id: payload.dentista_id,
      data_consulta: payload.data_consulta,
      hora_consulta: payload.hora_consulta,
      hora_fim: payload.hora_fim ?? null,
      procedimento: payload.procedimento ?? null,
      observacoes: payload.observacoes ?? null,
      status: payload.status ?? AGENDA_STATUS.AGENDADO,
    }])
    .select('id')
    .single()

  if (error) {
    console.error('[agenda.createAgendamento] Erro:', error.message)
    if (error.code === '23P01' || error.message?.includes('agendamentos_no_overlap_gist')) {
      return {
        success: false,
        error: 'Conflito de horário! Este horário acabou de ser reservado para o dentista selecionado.',
      }
    }
    return { success: false, error: error.message }
  }

  return { success: true, id: data.id }
}

export async function updateAgendamentoStatus(
  id: string,
  status: string
): Promise<{ success: boolean; error?: string }> {
  if (!id) return { success: false, error: 'ID de agendamento não informado.' }

  let supabase: Awaited<ReturnType<typeof createServerClient>>
  try {
    await requireActiveClinic()
    const auth = await checkServerAuth(AGENDA_ALLOWED_ROLES)
    supabase = auth.supabase
  } catch (guardErr: any) {
    return { success: false, error: guardErr.message }
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return { success: false, error: 'Não autorizado.' }
  }

  // Isola o update ao tenant do utilizador autenticado (previne IDOR cross-tenant)
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('clinica_id')
    .eq('id', user.id)
    .single()

  if (!profile?.clinica_id) {
    return { success: false, error: 'Perfil sem clínica associada.' }
  }

  const { error } = await supabase
    .from('agendamentos')
    .update({ status })
    .eq('id', id)
    .eq('clinica_id', profile.clinica_id)

  if (error) {
    console.error('[agenda.updateAgendamentoStatus] Erro:', error.message)
    return { success: false, error: error.message }
  }

  return { success: true }
}

export async function updateAgendamento(
  id: string,
  payload: AgendamentoPayload
): Promise<{ success: boolean; error?: string }> {
  if (!id) return { success: false, error: 'ID de agendamento não informado.' }

  let supabase: Awaited<ReturnType<typeof createServerClient>>
  try {
    await requireActiveClinic()
    const auth = await checkServerAuth(AGENDA_ALLOWED_ROLES)
    supabase = auth.supabase
  } catch (guardErr: any) {
    return { success: false, error: guardErr.message }
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return { success: false, error: 'Não autorizado.' }
  }

  // Isola o update ao tenant do utilizador autenticado (previne IDOR cross-tenant)
  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('clinica_id, role')
    .eq('id', user.id)
    .single()

  if (profileError || !profile) {
    return { success: false, error: 'Perfil não encontrado.' }
  }

  const { clinicaId, error: resolveError } = await resolveAuthorizedClinicId(
    supabase,
    { id: user.id },
    profile
  )

  if (resolveError || !clinicaId) {
    return { success: false, error: resolveError || 'Perfil sem clínica associada.' }
  }

  const horaFimEfetiva = payload.hora_fim || addMinutesToTime(payload.hora_consulta, 30)

  const validacao = await validateAgendamentoDisponibilidadeEConflitos({
    supabase,
    clinicaId,
    dentistaId: payload.dentista_id,
    dataConsulta: payload.data_consulta,
    horaConsulta: payload.hora_consulta,
    horaFim: horaFimEfetiva,
    excludeAgendamentoId: id,
  })

  if (!validacao.ok) {
    return { success: false, error: validacao.error }
  }

  const { error } = await supabase
    .from('agendamentos')
    .update({
      dentista_id: payload.dentista_id,
      data_consulta: payload.data_consulta,
      hora_consulta: payload.hora_consulta,
      hora_fim: payload.hora_fim ?? null,
      procedimento: payload.procedimento ?? null,
      observacoes: payload.observacoes ?? null,
      status: payload.status,
    })
    .eq('id', id)
    .eq('clinica_id', clinicaId)

  if (error) {
    console.error('[agenda.updateAgendamento] Erro:', error.message)
    if (error.code === '23P01' || error.message?.includes('agendamentos_no_overlap_gist')) {
      return {
        success: false,
        error: 'Conflito de horário! Este horário acabou de ser reservado para o dentista selecionado.',
      }
    }
    return { success: false, error: error.message }
  }

  return { success: true }
}
