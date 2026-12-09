'use server'

/**
 * app/actions/clinica.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Gerenciamento de configurações da clínica e upload de logotipo.
 *
 * Segurança (T001):
 *  ✅ Usa createServerClient() — autenticado via JWT/cookie → RLS ativo.
 *  ✅ Leitura e atualização são escopadas pela clínica do usuário autenticado.
 *  ✅ Apenas 'admin' pode alterar configurações cadastrais da clínica.
 *  ✅ Sem service_role para operações de leitura/escrita regulares.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { createServerClient } from '@/app/lib/supabase/server'
import { requireActiveClinic, resolveAuthorizedClinicId } from '@/app/lib/auth-guards'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface ClinicaSettings {
  id: string
  nome: string
  cnpj: string | null
  telefone: string | null
  email: string | null
  cro_responsavel: string | null
  endereco: string | null
  site: string | null
  logo_url: string | null
  nome_exibido: string | null
  updated_at: string
  clinica_id?: string | null
}

// ---------------------------------------------------------------------------
// fetchClinicaSettings — busca as configurações da clínica do usuário logado
// ---------------------------------------------------------------------------
export async function fetchClinicaSettings(targetClinicaId?: string): Promise<{
  success: boolean
  data: ClinicaSettings | null
  error?: string
}> {
  try {
    const supabase = await createServerClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return { success: false, data: null, error: 'Não autorizado.' }
    }

    // Busca o perfil para identificar a clinica_id e role
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('clinica_id, role')
      .eq('id', user.id)
      .single()

    if (!profile) {
      return { success: false, data: null, error: 'Perfil não encontrado.' }
    }

    // Resolução segura de clínica com validação de autorização contra IDOR
    const { clinicaId, error: authClinicError } = await resolveAuthorizedClinicId(
      supabase,
      user,
      profile,
      targetClinicaId
    )

    if (authClinicError) {
      return { success: false, data: null, error: authClinicError }
    }

    if (!clinicaId) {
      return { success: true, data: null }
    }

    // Busca settings estritamente escopado pelo clinica_id
    const { data: settingsData, error: settingsError } = await supabase
      .from('clinica_settings')
      .select('*')
      .eq('clinica_id', clinicaId)
      .limit(1)
      .maybeSingle()

    if (settingsError) {
      console.error('[clinica] fetchClinicaSettings error:', settingsError.message)
      return { success: false, data: null, error: settingsError.message }
    }

    let settings = settingsData as ClinicaSettings | null

    // Se temos clinica_id, sincroniza com os dados mais recentes da tabela clinicas
    if (clinicaId) {
      const { data: realClinica } = await supabase
        .from('clinicas')
        .select('id, nome, cnpj, telefone, email, endereco')
        .eq('id', clinicaId)
        .maybeSingle()

      if (realClinica) {
        if (!settings) {
          settings = {
            id: realClinica.id,
            nome: realClinica.nome,
            cnpj: realClinica.cnpj,
            telefone: realClinica.telefone,
            email: realClinica.email,
            cro_responsavel: null,
            endereco: realClinica.endereco,
            site: null,
            logo_url: null,
            nome_exibido: realClinica.nome,
            updated_at: new Date().toISOString(),
            clinica_id: realClinica.id,
          }
        } else {
          settings.nome = realClinica.nome || settings.nome
          settings.cnpj = realClinica.cnpj || settings.cnpj
          settings.telefone = realClinica.telefone || settings.telefone
          settings.email = realClinica.email || settings.email
          settings.endereco = realClinica.endereco || settings.endereco
        }
      }
    }

    return { success: true, data: settings }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido'
    console.error('[clinica] fetchClinicaSettings exception:', msg)
    return { success: false, data: null, error: msg }
  }
}

// ---------------------------------------------------------------------------
// updateClinicaSettings — atualiza os campos cadastrais da clínica
// ---------------------------------------------------------------------------
export async function updateClinicaSettings(payload: {
  id: string
  nome?: string
  cnpj?: string
  telefone?: string
  email?: string
  cro_responsavel?: string
  endereco?: string
  site?: string
  logo_url?: string | null
  nome_exibido?: string | null
  target_clinica_id?: string
}): Promise<{ success: boolean; error?: string }> {
  try {
    let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
    try { ctx = await requireActiveClinic() } catch (guardErr: any) { return { success: false, error: guardErr.message } }
    const { supabase, user, profile } = ctx

    // RBAC: apenas admin, admin_clinica ou super_admin (em contexto ativo) podem alterar configurações
    const callerRole = profile.role as string
    if (!['admin', 'admin_clinica', 'super_admin'].includes(callerRole)) {
      return { success: false, error: 'Apenas administradores podem alterar as configurações da clínica.' }
    }

    const { id: _ignoredId, target_clinica_id, ...fields } = payload
    const { clinicaId: targetClinicaId, error: authClinicError } = await resolveAuthorizedClinicId(
      supabase,
      user,
      { clinica_id: profile.clinica_id, role: callerRole },
      target_clinica_id
    )

    if (authClinicError) {
      return { success: false, error: authClinicError }
    }

    if (!targetClinicaId) {
      return { success: false, error: 'Clínica não identificada no contexto atual.' }
    }

    // 1. Atualiza a tabela clinicas estritamente escopada por targetClinicaId
    const updateClinicaPayload: {
      atualizado_em: string
      nome?: string
      cnpj?: string | null
      telefone?: string | null
      email?: string | null
      endereco?: string | null
    } = {
      atualizado_em: new Date().toISOString(),
    }
    if (fields.nome !== undefined) updateClinicaPayload.nome = fields.nome
    if (fields.cnpj !== undefined) updateClinicaPayload.cnpj = fields.cnpj
    if (fields.telefone !== undefined) updateClinicaPayload.telefone = fields.telefone
    if (fields.email !== undefined) updateClinicaPayload.email = fields.email
    if (fields.endereco !== undefined) updateClinicaPayload.endereco = fields.endereco

    const { error: clinicaErr } = await supabase
      .from('clinicas')
      .update(updateClinicaPayload)
      .eq('id', targetClinicaId)

    if (clinicaErr) {
      console.error('[clinica] Erro ao atualizar tabela clinicas:', clinicaErr.message)
      return { success: false, error: clinicaErr.message }
    }

    // 2. Atualiza ou insere na tabela clinica_settings com isolamento estrito por clinica_id
    const updateSettingsPayload: {
      nome?: string
      cnpj?: string | null
      telefone?: string | null
      email?: string | null
      cro_responsavel?: string | null
      endereco?: string | null
      site?: string | null
      logo_url?: string | null
      nome_exibido?: string | null
      updated_at: string
    } = {
      ...fields,
      updated_at: new Date().toISOString(),
    }

    const { data: existingSettings, error: fetchSettingsErr } = await supabase
      .from('clinica_settings')
      .select('id')
      .eq('clinica_id', targetClinicaId)
      .maybeSingle()

    if (fetchSettingsErr) {
      console.error('[clinica] fetchSettingsErr:', fetchSettingsErr.message)
      return { success: false, error: fetchSettingsErr.message }
    }

    if (existingSettings) {
      const { error } = await supabase
        .from('clinica_settings')
        .update(updateSettingsPayload)
        .eq('id', existingSettings.id)
        .eq('clinica_id', targetClinicaId)

      if (error) {
        console.error('[clinica] updateClinicaSettings error:', error.message)
        return { success: false, error: error.message }
      }
    } else {
      const { error } = await supabase
        .from('clinica_settings')
        .insert({
          ...updateSettingsPayload,
          clinica_id: targetClinicaId,
          nome: fields.nome || 'Minha Clínica',
        })

      if (error) {
        console.error('[clinica] insertClinicaSettings error:', error.message)
        return { success: false, error: error.message }
      }
    }

    return { success: true }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido'
    console.error('[clinica] updateClinicaSettings exception:', msg)
    return { success: false, error: msg }
  }
}

// ---------------------------------------------------------------------------
// uploadClinicaLogo — upload da logo para o storage
// ---------------------------------------------------------------------------
export async function uploadClinicaLogo(formData: FormData): Promise<{
  success: boolean
  logo_url?: string
  error?: string
}> {
  try {
    let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
    try { ctx = await requireActiveClinic() } catch (guardErr: any) { return { success: false, error: guardErr.message } }
    const { supabase, user } = ctx

    // RBAC e Isolamento Multi-Tenant: valida a clínica real do usuário logado e permissão de admin
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('clinica_id, role')
      .eq('id', user.id)
      .single()

    if (!profile || (profile.role !== 'admin' && profile.role !== 'admin_clinica') || !profile.clinica_id) {
      return { success: false, error: 'Apenas administradores podem alterar o logotipo da clínica.' }
    }

    const effectiveClinicaId = profile.clinica_id

    const file = formData.get('logo') as File | null
    if (!file) {
      return { success: false, error: 'Arquivo do logotipo não fornecido.' }
    }

    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
    if (!allowed.includes(file.type)) {
      return { success: false, error: 'Formato não suportado. Use PNG, JPG, WEBP ou SVG.' }
    }

    if (file.size > 2 * 1024 * 1024) {
      return { success: false, error: 'A imagem deve ter no máximo 2 MB.' }
    }

    const ext = file.name.split('.').pop() ?? 'png'
    const path = `${effectiveClinicaId}/logo.${ext}`

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    const { error: uploadError } = await supabase.storage
      .from('clinic-logos')
      .upload(path, buffer, {
        contentType: file.type,
        upsert: true,
      })

    if (uploadError) {
      console.error('[clinica] uploadClinicaLogo upload error:', uploadError.message)
      return { success: false, error: uploadError.message }
    }

    const { data: urlData } = supabase.storage
      .from('clinic-logos')
      .getPublicUrl(path)

    const logo_url = `${urlData.publicUrl}?t=${Date.now()}`

    const { error: updateError } = await supabase
      .from('clinica_settings')
      .update({ logo_url, updated_at: new Date().toISOString() })
      .eq('clinica_id', effectiveClinicaId)

    if (updateError) {
      console.error('[clinica] uploadClinicaLogo update error:', updateError.message)
    }

    return { success: true, logo_url }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido'
    console.error('[clinica] uploadClinicaLogo exception:', msg)
    return { success: false, error: msg }
  }
}

// ---------------------------------------------------------------------------
// removeClinicaLogo — remove a logo e limpa logo_url
// ---------------------------------------------------------------------------
export async function removeClinicaLogo(clinicaId?: string): Promise<{
  success: boolean
  error?: string
}> {
  try {
    let ctx: Awaited<ReturnType<typeof requireActiveClinic>>
    try { ctx = await requireActiveClinic() } catch (guardErr: any) { return { success: false, error: guardErr.message } }
    const { supabase, user } = ctx

    // RBAC e Isolamento Multi-Tenant: valida a clínica real do usuário logado e permissão de admin
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('clinica_id, role')
      .eq('id', user.id)
      .single()

    if (!profile || (profile.role !== 'admin' && profile.role !== 'admin_clinica') || !profile.clinica_id) {
      return { success: false, error: 'Apenas administradores podem remover o logotipo da clínica.' }
    }

    const effectiveClinicaId = profile.clinica_id

    await supabase.storage.from('clinic-logos').remove([
      `${effectiveClinicaId}/logo.png`,
      `${effectiveClinicaId}/logo.jpg`,
      `${effectiveClinicaId}/logo.jpeg`,
      `${effectiveClinicaId}/logo.webp`,
      `${effectiveClinicaId}/logo.svg`,
    ])

    const { error } = await supabase
      .from('clinica_settings')
      .update({ logo_url: null, updated_at: new Date().toISOString() })
      .eq('clinica_id', effectiveClinicaId)

    if (error) return { success: false, error: error.message }
    return { success: true }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido'
    return { success: false, error: msg }
  }
}

// ---------------------------------------------------------------------------
// completarOnboarding — salva os dados cadastrais da clínica no pós-pagamento
// ---------------------------------------------------------------------------
export async function completarOnboarding(payload: {
  nomeClinica: string
  cnpjOuCpf?: string
  telefone?: string
  endereco?: string
  croResponsavel?: string
  nomeResponsavel?: string
}): Promise<{ success: boolean; clinicaId?: string; error?: string }> {
  try {
    const supabase = await createServerClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return { success: false, error: 'Não autorizado: faça login novamente.' }
    }

    if (!payload.nomeClinica || !payload.nomeClinica.trim()) {
      return { success: false, error: 'O nome da clínica é obrigatório.' }
    }

    // Busca o perfil do usuário e valida vínculo e permissão
    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('id, clinica_id, role, nome')
      .eq('id', user.id)
      .maybeSingle()

    if (profileError || !profile) {
      return { success: false, error: 'Perfil do usuário não encontrado.' }
    }

    if (profile.role === 'super_admin') {
      return { success: false, error: 'Contas Super Admin não realizam onboarding de clínica por este fluxo.' }
    }

    if (!profile.clinica_id) {
      return {
        success: false,
        error: 'Nenhuma clínica vinculada à sua conta. Conclua o cadastro oficial ou aguarde a confirmação do pagamento.',
      }
    }

    if (!['admin', 'admin_clinica'].includes(profile.role)) {
      return {
        success: false,
        error: 'Apenas administradores da clínica podem concluir o onboarding cadastral.',
      }
    }

    const clinicaId = profile.clinica_id

    // Atualiza a clínica já existente e vinculada ao administrador
    const { error: clinicaUpdateErr } = await supabase
      .from('clinicas')
      .update({
        nome: payload.nomeClinica.trim(),
        cnpj: payload.cnpjOuCpf?.trim() || null,
        telefone: payload.telefone?.trim() || null,
        endereco: payload.endereco?.trim() || null,
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', clinicaId)

    if (clinicaUpdateErr) {
      console.error('[completarOnboarding] Erro ao atualizar clinica:', clinicaUpdateErr.message)
      return { success: false, error: clinicaUpdateErr.message }
    }

    // Atualiza ou insere clinica_settings
    const { data: existingSettings, error: settingsQueryErr } = await supabase
      .from('clinica_settings')
      .select('id')
      .eq('clinica_id', clinicaId)
      .maybeSingle()

    if (settingsQueryErr) {
      console.error('[completarOnboarding] Erro ao consultar clinica_settings:', settingsQueryErr.message)
      return { success: false, error: settingsQueryErr.message }
    }

    if (existingSettings) {
      const { error: settingsUpdateErr } = await supabase
        .from('clinica_settings')
        .update({
          nome: payload.nomeClinica.trim(),
          nome_exibido: payload.nomeClinica.trim(),
          cnpj: payload.cnpjOuCpf?.trim() || null,
          telefone: payload.telefone?.trim() || null,
          endereco: payload.endereco?.trim() || null,
          cro_responsavel: payload.croResponsavel?.trim() || null,
          nome_responsavel: payload.nomeResponsavel?.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingSettings.id)
        .eq('clinica_id', clinicaId)

      if (settingsUpdateErr) {
        console.error('[completarOnboarding] Erro ao atualizar clinica_settings:', settingsUpdateErr.message)
        return { success: false, error: settingsUpdateErr.message }
      }
    } else {
      const { error: settingsInsertErr } = await supabase
        .from('clinica_settings')
        .insert([{
          clinica_id: clinicaId,
          nome: payload.nomeClinica.trim(),
          nome_exibido: payload.nomeClinica.trim(),
          cnpj: payload.cnpjOuCpf?.trim() || null,
          telefone: payload.telefone?.trim() || null,
          endereco: payload.endereco?.trim() || null,
          cro_responsavel: payload.croResponsavel?.trim() || null,
          nome_responsavel: payload.nomeResponsavel?.trim() || profile.nome || null,
        }])

      if (settingsInsertErr) {
        console.error('[completarOnboarding] Erro ao inserir clinica_settings:', settingsInsertErr.message)
        return { success: false, error: settingsInsertErr.message }
      }
    }

    return { success: true, clinicaId }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido'
    console.error('[completarOnboarding] Exceção:', msg)
    return { success: false, error: msg }
  }
}

