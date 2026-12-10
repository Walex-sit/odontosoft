'use server'

import { requireActiveClinic } from '@/app/lib/auth-guards'
import type {
  FilaPrioridade,
  FilaPeriodo,
  FilaStatus,
  FilaEsperaItem,
} from '@/app/lib/types/fila-espera'

const ALLOWED_ROLES = ['super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao']
const VALID_PRIORIDADES = ['baixa', 'normal', 'alta', 'urgente'] as const
const VALID_PERIODOS = ['manha', 'tarde', 'noite', 'qualquer'] as const

function assertAllowedRole(role?: string | null): boolean {
  return Boolean(role && ALLOWED_ROLES.includes(role))
}

function requireSelectedClinicId(ctx: Awaited<ReturnType<typeof requireActiveClinic>>): string | null {
  const clinicId = ctx.clinica?.id?.trim()
  return clinicId ? clinicId : null
}

export async function fetchFilaEspera(status: FilaStatus | 'todos' = 'aguardando'): Promise<{
  success: boolean
  data: FilaEsperaItem[]
  error?: string
}> {
  let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
  try {
    ctx = await requireActiveClinic()
  } catch (err: any) {
    return { success: false, data: [], error: err.message }
  }

  if (!assertAllowedRole(ctx.profile?.role)) {
    return { success: false, data: [], error: 'Sem permissão para acessar a fila de espera.' }
  }

  const clinicaId = requireSelectedClinicId(ctx)
  if (!clinicaId) {
    return { success: false, data: [], error: 'Selecione uma clínica no painel administrativo para continuar.' }
  }

  let query = ctx.supabase
    .from('agenda_fila_espera')
    .select(`
      id,
      clinica_id,
      paciente_id,
      dentista_id,
      procedimento,
      prioridade,
      preferencia_periodo,
      observacoes,
      status,
      agendamento_id,
      created_at,
      pacientes ( id, nome, telefone ),
      dentista:user_profiles!agenda_fila_espera_dentista_id_fkey ( id, nome )
    `)
    .eq('clinica_id', clinicaId)
    .order('created_at', { ascending: true })

  if (status !== 'todos') {
    query = query.eq('status', status)
  }

  const { data, error } = await query
  if (error) {
    return { success: false, data: [], error: error.message }
  }

  const items: FilaEsperaItem[] = (data ?? []).map((row: any) => ({
    id: row.id,
    clinica_id: row.clinica_id,
    paciente_id: row.paciente_id,
    paciente_nome: row.pacientes?.nome || 'Paciente',
    paciente_telefone: row.pacientes?.telefone ?? null,
    dentista_id: row.dentista_id ?? null,
    dentista_nome: row.dentista?.nome ?? null,
    procedimento: row.procedimento ?? null,
    prioridade: row.prioridade ?? 'normal',
    preferencia_periodo: row.preferencia_periodo ?? 'qualquer',
    observacoes: row.observacoes ?? null,
    status: row.status ?? 'aguardando',
    agendamento_id: row.agendamento_id ?? null,
    created_at: row.created_at,
  }))

  return { success: true, data: items }
}

export async function addToFilaEspera(payload: {
  paciente_id: string
  dentista_id?: string | null
  procedimento?: string | null
  prioridade?: FilaPrioridade
  preferencia_periodo?: FilaPeriodo
  observacoes?: string | null
}): Promise<{ success: boolean; error?: string }> {
  if (!payload.paciente_id?.trim()) {
    return { success: false, error: 'Selecione um paciente.' }
  }

  const prioridade = payload.prioridade ?? 'normal'
  if (!VALID_PRIORIDADES.includes(prioridade)) {
    return { success: false, error: 'Prioridade inválida.' }
  }

  const preferencia_periodo = payload.preferencia_periodo ?? 'qualquer'
  if (!VALID_PERIODOS.includes(preferencia_periodo)) {
    return { success: false, error: 'Período de preferência inválido.' }
  }

  let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
  try {
    ctx = await requireActiveClinic()
  } catch (err: any) {
    return { success: false, error: err.message }
  }

  if (!assertAllowedRole(ctx.profile?.role)) {
    return { success: false, error: 'Sem permissão para adicionar à fila de espera.' }
  }

  const clinicaId = requireSelectedClinicId(ctx)
  if (!clinicaId) {
    return { success: false, error: 'Selecione uma clínica no painel administrativo para continuar.' }
  }

  const { error } = await ctx.supabase.from('agenda_fila_espera').insert({
    clinica_id: clinicaId,
    paciente_id: payload.paciente_id,
    dentista_id: payload.dentista_id || null,
    procedimento: payload.procedimento?.trim() || null,
    prioridade,
    preferencia_periodo,
    observacoes: payload.observacoes?.trim() || null,
    status: 'aguardando',
    created_by: ctx.user.id,
  })

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

export async function removeFromFilaEspera(id: string): Promise<{ success: boolean; error?: string }> {
  if (!id?.trim()) {
    return { success: false, error: 'Registro inválido.' }
  }

  let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
  try {
    ctx = await requireActiveClinic()
  } catch (err: any) {
    return { success: false, error: err.message }
  }

  if (!assertAllowedRole(ctx.profile?.role)) {
    return { success: false, error: 'Sem permissão para remover da fila de espera.' }
  }

  const { error } = await ctx.supabase
    .from('agenda_fila_espera')
    .delete()
    .eq('id', id)
    .eq('clinica_id', ctx.clinica.id)

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

export async function aproveitarVagaFilaEspera(payload: {
  filaId: string
  dataHora: string
  duracaoMinutos?: number
  dentistaId?: string | null
  procedimento?: string | null
}): Promise<{ success: boolean; agendamentoId?: string; error?: string }> {
  if (!payload.filaId?.trim() || !payload.dataHora?.trim()) {
    return { success: false, error: 'Informe o item da fila e a data/hora da vaga.' }
  }

  const duracao = payload.duracaoMinutos ?? 30
  if (!Number.isFinite(duracao) || duracao < 10 || duracao > 480) {
    return { success: false, error: 'Duração inválida (entre 10 e 480 minutos).' }
  }

  let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
  try {
    ctx = await requireActiveClinic()
  } catch (err: any) {
    return { success: false, error: err.message }
  }

  if (!assertAllowedRole(ctx.profile?.role)) {
    return { success: false, error: 'Sem permissão para reagendar pela fila de espera.' }
  }

  const { data: item, error: fetchErr } = await ctx.supabase
    .from('agenda_fila_espera')
    .select('id, paciente_id, dentista_id, procedimento, status')
    .eq('id', payload.filaId)
    .eq('clinica_id', ctx.clinica.id)
    .single()

  if (fetchErr || !item) {
    return { success: false, error: 'Item da fila de espera não encontrado.' }
  }

  if (item.status !== 'aguardando') {
    return { success: false, error: 'Este item não está mais aguardando vaga.' }
  }

  const dentistaFinal = payload.dentistaId ?? item.dentista_id ?? null
  const procedimentoFinal = payload.procedimento?.trim() || item.procedimento || 'Reagendamento (Fila de Espera)'

  const { data: novoAgendamento, error: insertErr } = await ctx.supabase
    .from('agendamentos')
    .insert({
      clinica_id: ctx.clinica.id,
      paciente_id: item.paciente_id,
      dentista_id: dentistaFinal,
      data_hora: payload.dataHora,
      duracao_minutos: duracao,
      procedimento: procedimentoFinal,
      status: 'agendado',
    })
    .select('id')
    .single()

  if (insertErr || !novoAgendamento) {
    return { success: false, error: insertErr?.message || 'Erro ao criar agendamento.' }
  }

  const { error: updateErr } = await ctx.supabase
    .from('agenda_fila_espera')
    .update({
      status: 'agendado',
      agendamento_id: novoAgendamento.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', item.id)
    .eq('clinica_id', ctx.clinica.id)

  if (updateErr) {
    return { success: false, error: updateErr.message }
  }

  return { success: true, agendamentoId: novoAgendamento.id }
}
