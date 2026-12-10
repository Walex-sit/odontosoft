'use server'

import { requireActiveClinic } from '@/app/lib/auth-guards'
import type { Convenio } from '@/app/lib/types/convenios'

const ALLOWED_ROLES = ['super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao']

function hasPermission(role?: string | null): boolean {
  return Boolean(role && ALLOWED_ROLES.includes(role))
}

function requireSelectedClinicId(ctx: Awaited<ReturnType<typeof requireActiveClinic>>): string | null {
  const clinicId = ctx.clinica?.id?.trim()
  return clinicId ? clinicId : null
}

export async function fetchConvenios(apenasAtivos = false): Promise<{
  success: boolean
  data: Convenio[]
  error?: string
}> {
  let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
  try {
    ctx = await requireActiveClinic()
  } catch (err: any) {
    return { success: false, data: [], error: err.message }
  }

  if (!hasPermission(ctx.profile?.role)) {
    return { success: false, data: [], error: 'Sem permissão para consultar convênios.' }
  }

  const clinicaId = requireSelectedClinicId(ctx)
  if (!clinicaId) {
    return { success: false, data: [], error: 'Selecione uma clínica no painel administrativo para continuar.' }
  }

  let query = ctx.supabase
    .from('convenios')
    .select('id, clinica_id, nome, codigo_ans, cnpj, telefone, email, observacoes, ativo, created_at')
    .eq('clinica_id', clinicaId)
    .order('nome', { ascending: true })

  if (apenasAtivos) {
    query = query.eq('ativo', true)
  }

  const { data, error } = await query
  if (error) {
    return { success: false, data: [], error: error.message }
  }

  return { success: true, data: (data as Convenio[]) ?? [] }
}

export async function createConvenio(payload: {
  nome: string
  codigo_ans?: string | null
  cnpj?: string | null
  telefone?: string | null
  email?: string | null
  observacoes?: string | null
}): Promise<{ success: boolean; error?: string }> {
  if (!payload.nome?.trim()) {
    return { success: false, error: 'O nome do convênio é obrigatório.' }
  }

  let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
  try {
    ctx = await requireActiveClinic()
  } catch (err: any) {
    return { success: false, error: err.message }
  }

  if (!hasPermission(ctx.profile?.role)) {
    return { success: false, error: 'Sem permissão para cadastrar convênios.' }
  }

  const clinicaId = requireSelectedClinicId(ctx)
  if (!clinicaId) {
    return { success: false, error: 'Selecione uma clínica no painel administrativo para continuar.' }
  }

  const { error } = await ctx.supabase.from('convenios').insert({
    clinica_id: clinicaId,
    nome: payload.nome.trim(),
    codigo_ans: payload.codigo_ans?.trim() || null,
    cnpj: payload.cnpj?.trim() || null,
    telefone: payload.telefone?.trim() || null,
    email: payload.email?.trim() || null,
    observacoes: payload.observacoes?.trim() || null,
    ativo: true,
  })

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

export async function updateConvenio(
  id: string,
  payload: {
    nome: string
    codigo_ans?: string | null
    cnpj?: string | null
    telefone?: string | null
    email?: string | null
    observacoes?: string | null
  }
): Promise<{ success: boolean; error?: string }> {
  if (!id?.trim() || !payload.nome?.trim()) {
    return { success: false, error: 'ID e nome do convênio são obrigatórios.' }
  }

  let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
  try {
    ctx = await requireActiveClinic()
  } catch (err: any) {
    return { success: false, error: err.message }
  }

  if (!hasPermission(ctx.profile?.role)) {
    return { success: false, error: 'Sem permissão para editar convênios.' }
  }

  const clinicaId = requireSelectedClinicId(ctx)
  if (!clinicaId) {
    return { success: false, error: 'Selecione uma clínica no painel administrativo para continuar.' }
  }

  const { error } = await ctx.supabase
    .from('convenios')
    .update({
      nome: payload.nome.trim(),
      codigo_ans: payload.codigo_ans?.trim() || null,
      cnpj: payload.cnpj?.trim() || null,
      telefone: payload.telefone?.trim() || null,
      email: payload.email?.trim() || null,
      observacoes: payload.observacoes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('clinica_id', clinicaId)

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

export async function toggleConvenioAtivo(
  id: string,
  ativo: boolean
): Promise<{ success: boolean; error?: string }> {
  if (!id?.trim()) {
    return { success: false, error: 'Convênio inválido.' }
  }

  let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
  try {
    ctx = await requireActiveClinic()
  } catch (err: any) {
    return { success: false, error: err.message }
  }

  if (!hasPermission(ctx.profile?.role)) {
    return { success: false, error: 'Sem permissão para alterar status do convênio.' }
  }

  const { error } = await ctx.supabase
    .from('convenios')
    .update({ ativo, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('clinica_id', ctx.clinica.id)

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

export async function vincularPacienteConvenio(
  pacienteId: string,
  convenioId: string | null
): Promise<{ success: boolean; error?: string }> {
  if (!pacienteId?.trim()) {
    return { success: false, error: 'Selecione um paciente.' }
  }

  let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
  try {
    ctx = await requireActiveClinic()
  } catch (err: any) {
    return { success: false, error: err.message }
  }

  if (!hasPermission(ctx.profile?.role)) {
    return { success: false, error: 'Sem permissão para vincular paciente a convênio.' }
  }

  let nomeConvenio: string | null = null
  if (convenioId) {
    const { data: conv, error: convErr } = await ctx.supabase
      .from('convenios')
      .select('id, nome')
      .eq('id', convenioId)
      .eq('clinica_id', ctx.clinica.id)
      .single()

    if (convErr || !conv) {
      return { success: false, error: 'Convênio não encontrado.' }
    }
    nomeConvenio = conv.nome
  }

  const { error } = await ctx.supabase
    .from('pacientes')
    .update({
      convenio_id: convenioId,
      convenio: nomeConvenio,
    })
    .eq('id', pacienteId)
    .eq('clinica_id', ctx.clinica.id)

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}
