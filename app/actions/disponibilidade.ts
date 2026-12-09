'use server'

import { createServerClient } from '@/app/lib/supabase/server'
import { requireActiveClinic, resolveAuthorizedClinicId } from '@/app/lib/auth-guards'
import { checkServerAuth } from '@/app/lib/rbac'
import {
  type BloqueioProfissional,
  type DisponibilidadeDia,
  normalizeTime,
} from '@/app/lib/disponibilidade-validation'

const VIEW_ALLOWED_ROLES = ['super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao']
const MANAGE_ALLOWED_ROLES = ['super_admin', 'admin_clinica', 'admin', 'dentista']

async function resolveAgendaContext(allowedRoles: string[]) {
  await requireActiveClinic()
  const auth = await checkServerAuth(allowedRoles)
  const supabase = auth.supabase as Awaited<ReturnType<typeof createServerClient>>

  const { clinicaId, error: resolveError } = await resolveAuthorizedClinicId(
    supabase,
    { id: auth.user.id },
    auth.profile
  )

  if (resolveError || !clinicaId) {
    throw new Error(resolveError || 'Perfil sem clínica associada.')
  }

  return {
    supabase,
    user: auth.user,
    profile: auth.profile,
    clinicaId,
  }
}

export async function getDisponibilidadeProfissional(profissionalId?: string): Promise<{
  success: boolean
  disponibilidades?: DisponibilidadeDia[]
  bloqueios?: BloqueioProfissional[]
  error?: string
}> {
  try {
    const { supabase, clinicaId } = await resolveAgendaContext(VIEW_ALLOWED_ROLES)

    let dispQuery = (supabase as any)
      .from('profissionais_disponibilidade')
      .select('id, clinica_id, profissional_id, dia_semana, ativo, hora_inicio, hora_fim, almoco_inicio, almoco_fim')
      .eq('clinica_id', clinicaId)
      .order('dia_semana', { ascending: true })

    let bloqQuery = (supabase as any)
      .from('profissionais_bloqueios')
      .select('id, clinica_id, profissional_id, tipo, data_inicio, data_fim, hora_inicio, hora_fim, motivo')
      .eq('clinica_id', clinicaId)
      .order('data_inicio', { ascending: true })

    if (profissionalId) {
      dispQuery = dispQuery.eq('profissional_id', profissionalId)
      bloqQuery = bloqQuery.eq('profissional_id', profissionalId)
    }

    const [{ data: dispData, error: dispErr }, { data: bloqData, error: bloqErr }] = await Promise.all([
      dispQuery,
      bloqQuery,
    ])

    if (dispErr) {
      return { success: false, error: dispErr.message }
    }
    if (bloqErr) {
      return { success: false, error: bloqErr.message }
    }

    return {
      success: true,
      disponibilidades: (dispData ?? []) as DisponibilidadeDia[],
      bloqueios: (bloqData ?? []) as BloqueioProfissional[],
    }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}

export async function upsertDisponibilidadeSemana(
  profissionalId: string,
  dias: DisponibilidadeDia[]
): Promise<{ success: boolean; error?: string }> {
  if (!profissionalId) {
    return { success: false, error: 'Profissional não informado.' }
  }

  try {
    const { supabase, user, profile, clinicaId } = await resolveAgendaContext(MANAGE_ALLOWED_ROLES)

    if (profile.role === 'dentista' && profissionalId !== user.id) {
      return {
        success: false,
        error: 'Acesso negado: Dentistas só podem gerenciar a própria disponibilidade.',
      }
    }

    const { data: profExists } = await supabase
      .from('user_profiles')
      .select('id')
      .eq('id', profissionalId)
      .eq('clinica_id', clinicaId)
      .maybeSingle()

    if (!profExists) {
      return {
        success: false,
        error: 'Profissional não encontrado na clínica ativa.',
      }
    }

    for (const d of dias) {
      if (d.dia_semana < 0 || d.dia_semana > 6) {
        return { success: false, error: 'Dia da semana inválido.' }
      }
      const inicio = normalizeTime(d.hora_inicio)
      const fim = normalizeTime(d.hora_fim)
      if (!inicio || !fim || inicio >= fim) {
        return { success: false, error: 'Horário inicial deve ser menor que o horário final.' }
      }
      if ((d.almoco_inicio && !d.almoco_fim) || (!d.almoco_inicio && d.almoco_fim)) {
        return { success: false, error: 'Informe início e fim do intervalo de almoço.' }
      }
      if (d.almoco_inicio && d.almoco_fim) {
        const aIni = normalizeTime(d.almoco_inicio)
        const aFim = normalizeTime(d.almoco_fim)
        if (aIni >= aFim || aIni < inicio || aFim > fim) {
          return {
            success: false,
            error: 'Intervalo de almoço deve estar dentro do horário de expediente.',
          }
        }
      }
    }

    const rows = dias.map((d) => ({
      clinica_id: clinicaId,
      profissional_id: profissionalId,
      dia_semana: d.dia_semana,
      ativo: d.ativo,
      hora_inicio: normalizeTime(d.hora_inicio),
      hora_fim: normalizeTime(d.hora_fim),
      almoco_inicio: d.almoco_inicio ? normalizeTime(d.almoco_inicio) : null,
      almoco_fim: d.almoco_fim ? normalizeTime(d.almoco_fim) : null,
    }))

    const { error } = await (supabase as any)
      .from('profissionais_disponibilidade')
      .upsert(rows, { onConflict: 'clinica_id,profissional_id,dia_semana' })

    if (error) {
      return { success: false, error: error.message }
    }

    return { success: true }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}

export async function createBloqueioProfissional(
  payload: Omit<BloqueioProfissional, 'id' | 'clinica_id'>
): Promise<{ success: boolean; id?: string; error?: string }> {
  if (!payload.profissional_id || !payload.data_inicio || !payload.data_fim) {
    return { success: false, error: 'Preencha profissional e período do bloqueio.' }
  }

  try {
    const { supabase, user, profile, clinicaId } = await resolveAgendaContext(MANAGE_ALLOWED_ROLES)

    if (profile.role === 'dentista' && payload.profissional_id !== user.id) {
      return {
        success: false,
        error: 'Acesso negado: Dentistas só podem gerenciar os próprios bloqueios.',
      }
    }

    const { data: profExists } = await supabase
      .from('user_profiles')
      .select('id')
      .eq('id', payload.profissional_id)
      .eq('clinica_id', clinicaId)
      .maybeSingle()

    if (!profExists) {
      return {
        success: false,
        error: 'Profissional não encontrado na clínica ativa.',
      }
    }

    if (payload.data_inicio > payload.data_fim) {
      return { success: false, error: 'A data inicial não pode ser maior que a data final.' }
    }

    if ((payload.hora_inicio && !payload.hora_fim) || (!payload.hora_inicio && payload.hora_fim)) {
      return { success: false, error: 'Informe horário inicial e final para bloqueio parcial.' }
    }

    if (payload.hora_inicio && payload.hora_fim) {
      const hIni = normalizeTime(payload.hora_inicio)
      const hFim = normalizeTime(payload.hora_fim)
      if (hIni >= hFim) {
        return { success: false, error: 'O horário inicial do bloqueio deve ser menor que o final.' }
      }
    }

    const { data, error } = await (supabase as any)
      .from('profissionais_bloqueios')
      .insert([{
        clinica_id: clinicaId,
        profissional_id: payload.profissional_id,
        tipo: payload.tipo,
        data_inicio: payload.data_inicio,
        data_fim: payload.data_fim,
        hora_inicio: payload.hora_inicio ? normalizeTime(payload.hora_inicio) : null,
        hora_fim: payload.hora_fim ? normalizeTime(payload.hora_fim) : null,
        motivo: payload.motivo || null,
      }])
      .select('id')
      .single()

    if (error) {
      return { success: false, error: error.message }
    }

    return { success: true, id: data.id }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}

export async function deleteBloqueioProfissional(
  bloqueioId: string
): Promise<{ success: boolean; error?: string }> {
  if (!bloqueioId) {
    return { success: false, error: 'ID do bloqueio não informado.' }
  }

  try {
    const { supabase, user, profile, clinicaId } = await resolveAgendaContext(MANAGE_ALLOWED_ROLES)

    let query = (supabase as any)
      .from('profissionais_bloqueios')
      .delete()
      .eq('id', bloqueioId)
      .eq('clinica_id', clinicaId)

    if (profile.role === 'dentista') {
      query = query.eq('profissional_id', user.id)
    }

    const { error } = await query

    if (error) {
      return { success: false, error: error.message }
    }

    return { success: true }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}
