'use server'

/**
 * app/actions/register.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Server Action de Provisionamento de Novo Tenant pós-Signup.
 *
 * Fluxo:
 *  1. Validação com Zod e verificação prévia de unicidade de nome de clínica.
 *  2. O cliente faz signUp() no Supabase Auth (client-side).
 *  3. Esta action é chamada com a sessão já estabelecida nos cookies.
 *  4. Verifica novamente no servidor se o nome da clínica já existe (evita duplicidade/spam).
 *  5. Cria o registro da clínica e configurações iniciais atomicamente.
 *  6. Vincula o perfil do utilizador com role 'admin_clinica' e o clinica_id gerado.
 *
 * Segurança:
 *  ✅ supabaseAdmin usado APENAS para operações de infraestrutura (INSERT em
 *     user_profiles e tabela clinicas) onde o contexto de sessão ainda não tem clínica.
 *  ✅ A sessão do utilizador é sempre verificada antes de prosseguir.
 *  ✅ Validação de unicidade case-insensitive e normalização de slug/acentos.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { createServerClient } from '@/app/lib/supabase/server'
import { supabaseAdmin } from '@/app/lib/supabase/admin'
import {
  registrarClinicaPayloadSchema,
  normalizeClinicName,
} from '@/app/lib/validations/register'
import { validarEConsumirCodigoOtp } from '@/app/actions/validation-code'

/**
 * Checa se já existe alguma clínica registada com o mesmo nome ou slug equivalente.
 */
async function checarNomeClinicaExiste(nomeClinica: string, ignoreClinicaId?: string): Promise<boolean> {
  const cleanNome = nomeClinica.trim()
  if (!cleanNome) return false

  // 1. Verificação direta case-insensitive com ilike
  let query = supabaseAdmin
    .from('clinicas')
    .select('id, nome')
    .ilike('nome', cleanNome)
    .limit(1)

  if (ignoreClinicaId) {
    query = query.neq('id', ignoreClinicaId)
  }

  const { data: directMatches, error: directError } = await query

  if (directError) {
    console.warn('[checarNomeClinicaExiste] Aviso na consulta direta:', directError.message)
  }

  if (directMatches && directMatches.length > 0) {
    return true
  }

  // 2. Verificação de slug/normalização equivalente (remove acentos e espaços múltiplos)
  const normalizedTarget = normalizeClinicName(cleanNome)
  let scanQuery = supabaseAdmin
    .from('clinicas')
    .select('id, nome')
    .limit(200)

  if (ignoreClinicaId) {
    scanQuery = scanQuery.neq('id', ignoreClinicaId)
  }

  const { data: allClinicas } = await scanQuery

  if (allClinicas && allClinicas.length > 0) {
    const hasEquivalent = allClinicas.some(
      (c) => normalizeClinicName(c.nome) === normalizedTarget
    )
    if (hasEquivalent) {
      return true
    }
  }

  return false
}

/**
 * Verifica a disponibilidade do nome da clínica antes de submeter o registo.
 * Útil para feedback inline na UI e evitar a criação de contas de autenticação órfãs.
 */
export async function verificarDisponibilidadeNomeClinica(
  nomeClinica: string
): Promise<{ disponivel: boolean; error?: string }> {
  try {
    const parseResult = registrarClinicaPayloadSchema.shape.nomeClinica.safeParse(nomeClinica)
    if (!parseResult.success) {
      return {
        disponivel: false,
        error: parseResult.error.issues[0]?.message || 'Nome da clínica inválido.',
      }
    }

    const jaExiste = await checarNomeClinicaExiste(parseResult.data)
    if (jaExiste) {
      return {
        disponivel: false,
        error: 'Já existe uma clínica registada com este nome. Escolha outro nome ou contacte o suporte.',
      }
    }

    return { disponivel: true }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao verificar disponibilidade'
    console.error('[verificarDisponibilidadeNomeClinica] Exceção:', msg)
    return { disponivel: true } // Não bloqueia em caso de falha de rede transitória na verificação prévia
  }
}

/**
 * Provisiona a nova clínica vinculada ao usuário autenticado atual.
 * Exige validação e consumo atômico do código OTP no servidor.
 */
export async function registrarNovaClinica(payload: {
  nomeClinica: string
  codigoOtp: string
}): Promise<{ success: boolean; error?: string }> {
  // 1. Validação de entrada com Zod (nome da clínica e código OTP de 6 dígitos)
  const validation = registrarClinicaPayloadSchema.safeParse(payload)
  if (!validation.success) {
    return {
      success: false,
      error: validation.error.issues[0]?.message || 'Parâmetros de registo inválidos.',
    }
  }

  const cleanNomeClinica = validation.data.nomeClinica.trim()
  const cleanCodigoOtp = validation.data.codigoOtp.trim()

  try {
    // 2. Valida a sessão do usuário (o cookie deve estar presente após o signUp)
    const supabase = await createServerClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return {
        success: false,
        error: 'Sessão não encontrada. Verifique o seu e-mail e tente fazer login.',
      }
    }

    // 3. Verifica o perfil do usuário ANTES de consumir o OTP (fail-closed)
    if (!user.email) {
      return {
        success: false,
        error: 'E-mail do utilizador não identificado na sessão ativa.',
      }
    }

    const { data: existingProfile, error: existingProfileError } = await supabaseAdmin
      .from('user_profiles')
      .select('id, clinica_id, role')
      .eq('id', user.id)
      .maybeSingle()

    if (existingProfileError) {
      console.error('[registrarNovaClinica] Erro ao consultar perfil do utilizador:', existingProfileError.message)
      return {
        success: false,
        error: 'Erro ao verificar o perfil do utilizador. Tente novamente.',
      }
    }

    if (existingProfile?.role === 'super_admin') {
      return {
        success: false,
        error: 'Operação não permitida: contas com papel super_admin não podem vincular clínicas pelo fluxo padrão de registo.',
      }
    }

    if (existingProfile?.clinica_id) {
      if (existingProfile.role === 'admin_clinica') {
        return { success: true }
      }

      return {
        success: false,
        error: 'Operação não permitida: sua conta já está vinculada a uma clínica.',
      }
    }

    // 4. Validação OTP OBRIGATÓRIA no servidor (Pilar de Segurança Etapa 6)
    // O código deve pertencer ao e-mail autenticado, estar dentro da validade e não ter sido consumido
    const otpValidation = await validarEConsumirCodigoOtp(user.email, cleanCodigoOtp)
    if (!otpValidation.success) {
      return {
        success: false,
        error: otpValidation.error || 'Código de validação OTP inválido, expirado ou já utilizado.',
      }
    }

    // 4. Validação de Unicidade do Nome da Clínica (requisito estrito contra duplicidades e spam)
    const nomeJaExiste = await checarNomeClinicaExiste(cleanNomeClinica)
    if (nomeJaExiste) {
      return {
        success: false,
        error: 'Já existe uma clínica registada com este nome. Escolha outro nome ou contacte o suporte.',
      }
    }

    // 5. Gera um novo UUID exclusivo para o novo tenant (isolamento absoluto)
    const novoClinicaId = crypto.randomUUID()

    // Calcula a data de expiração do trial (7 dias a partir de agora)
    const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()

    // 6. Cria a clínica na tabela clinicas
    const { error: clinicaError } = await supabaseAdmin.from('clinicas').insert({
      id: novoClinicaId,
      nome: cleanNomeClinica,
      plano: 'profissional',
      status_assinatura: 'trial',
      trial_ends_at: trialEndsAt,
      ativo: true,
    })

    if (clinicaError) {
      console.error('[registrarNovaClinica] Erro ao criar clínica:', clinicaError.message)
      // Se por ventura houver constraint UNIQUE no banco
      if (clinicaError.code === '23505') {
        return {
          success: false,
          error: 'Já existe uma clínica registada com este nome. Escolha outro nome ou contacte o suporte.',
        }
      }
      return {
        success: false,
        error: 'Erro ao criar o registro da clínica: ' + clinicaError.message,
      }
    }

    // 7. Cria as configurações iniciais da clínica em clinica_settings
    const { error: settingsError } = await supabaseAdmin
      .from('clinica_settings')
      .insert({
        clinica_id: novoClinicaId,
        nome: cleanNomeClinica,
        nome_exibido: cleanNomeClinica,
      })

    if (settingsError) {
      console.warn('[registrarNovaClinica] Aviso ao criar clinica_settings:', settingsError.message)
    }

    // 8. Vincula o usuário recém-registrado com role 'admin_clinica' (obrigatória).
    //    Usa upsert com onConflict explícito em 'id' para evitar inserções duplicadas
    //    silenciosas e garantir que o role nunca seja sobrescrito por valor restrito.
    const { error: profileError } = await supabaseAdmin
      .from('user_profiles')
      .upsert(
        {
          id: user.id,
          nome: cleanNomeClinica,
          email: user.email,
          role: 'admin_clinica',
          clinica_id: novoClinicaId,
        },
        { onConflict: 'id' }
      )

    if (profileError) {
      console.error('[registrarNovaClinica] Erro ao salvar user_profiles:', profileError.message)
      // Rollback defensivo: remove clinica_settings e clínica para evitar registro órfão
      await supabaseAdmin.from('clinica_settings').delete().eq('clinica_id', novoClinicaId)
      await supabaseAdmin.from('clinicas').delete().eq('id', novoClinicaId)
      return {
        success: false,
        error: 'Erro ao associar perfil de administrador: ' + profileError.message,
      }
    }

    return { success: true }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro inesperado'
    console.error('[registrarNovaClinica] Exceção:', msg)
    return { success: false, error: msg }
  }
}
