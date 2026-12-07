'use server'

/**
 * app/actions/prontuarios-anexos.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Server Actions para upload, listagem, visualização (Signed URL) e exclusão
 * de anexos clínicos vinculados a prontuários.
 *
 * Segurança:
 *  - Bucket privado ('prontuarios-anexos'), sem URLs públicas permanentes.
 *  - Verificação de clínica ativa, papel RBAC e vínculo paciente <-> prontuário.
 *  - Caminhos de Storage gerados exclusivamente no servidor.
 *  - Remoção de arquivo órfão caso o cadastro de metadados falhe.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { requireActiveClinic } from '@/app/lib/auth-guards'
import { checkServerAuth } from '@/app/lib/rbac'
import { logAction, LogAction } from '@/app/lib/logger'
import {
  ANEXOS_BUCKET,
  ANEXO_SIGNED_URL_EXPIRES_IN,
  AnexoCategoria,
  buildAnexoStoragePath,
  isValidCategoria,
  validateAnexoFile,
} from '@/app/lib/prontuarios-anexos'

const ANEXOS_ALLOWED_ROLES = ['super_admin', 'admin_clinica', 'admin', 'dentista']
const ADMIN_ROLES = ['super_admin', 'admin_clinica', 'admin']

export interface ProntuarioAnexoItem {
  id: string
  clinica_id: string
  paciente_id: string
  prontuario_id: string
  nome_original: string
  categoria: AnexoCategoria
  mime_type: string
  tamanho_bytes: number
  descricao: string | null
  uploaded_by: string
  created_at: string
  profissional_nome?: string | null
}

type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string }

/**
 * Faz upload de um anexo clínico para o bucket privado e registra os metadados.
 */
export async function uploadProntuarioAnexo(
  formData: FormData
): Promise<ActionResult<ProntuarioAnexoItem>> {
  const file = formData.get('file')
  const prontuarioId = String(formData.get('prontuario_id') || '').trim()
  const pacienteId = String(formData.get('paciente_id') || '').trim()
  const categoriaRaw = String(formData.get('categoria') || '').trim()
  const descricaoRaw = formData.get('descricao')
  const descricao =
    typeof descricaoRaw === 'string' && descricaoRaw.trim()
      ? descricaoRaw.trim().slice(0, 500)
      : null

  if (!prontuarioId || !pacienteId) {
    return { success: false, error: 'Prontuário e paciente são obrigatórios.' }
  }

  if (!isValidCategoria(categoriaRaw)) {
    return { success: false, error: 'Categoria de documento inválida.' }
  }

  if (!(file instanceof File)) {
    return { success: false, error: 'Arquivo inválido ou ausente.' }
  }

  const validation = validateAnexoFile({
    name: file.name,
    type: file.type,
    size: file.size,
  })

  if (!validation.valid) {
    return { success: false, error: validation.error }
  }

  let user: { id: string }
  let role: string
  let clinicaId: string | null
  let supabase: Awaited<ReturnType<typeof checkServerAuth>>['supabase']

  try {
    await requireActiveClinic()
    const auth = await checkServerAuth(ANEXOS_ALLOWED_ROLES)
    user = auth.user
    role = auth.profile.role
    clinicaId = auth.profile.clinica_id
    supabase = auth.supabase
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Acesso negado.'
    return { success: false, error: message }
  }

  // Valida prontuário e clínica
  const { data: prontuario, error: prnErr } = await supabase
    .from('prontuarios')
    .select('id, clinica_id, paciente_id')
    .eq('id', prontuarioId)
    .single()

  if (prnErr || !prontuario) {
    return { success: false, error: 'Prontuário não encontrado ou sem permissão de acesso.' }
  }

  if (role !== 'super_admin' && prontuario.clinica_id !== clinicaId) {
    return { success: false, error: 'Acesso negado: prontuário pertence a outra clínica.' }
  }

  if (prontuario.paciente_id !== pacienteId) {
    return { success: false, error: 'O paciente informado não corresponde ao prontuário.' }
  }

  // Valida paciente e clínica
  const { data: paciente, error: pacErr } = await supabase
    .from('pacientes')
    .select('id, clinica_id')
    .eq('id', pacienteId)
    .single()

  if (pacErr || !paciente) {
    return { success: false, error: 'Paciente não encontrado ou sem permissão de acesso.' }
  }

  if (paciente.clinica_id !== prontuario.clinica_id) {
    return { success: false, error: 'Inconsistência de clínica entre paciente e prontuário.' }
  }

  const targetClinicaId = prontuario.clinica_id
  if (!targetClinicaId) {
    return { success: false, error: 'Clínica não identificada para o prontuário.' }
  }

  const storagePath = buildAnexoStoragePath({
    clinicaId: targetClinicaId,
    pacienteId,
    prontuarioId,
    extension: validation.extension,
  })

  const { error: uploadErr } = await supabase.storage
    .from(ANEXOS_BUCKET)
    .upload(storagePath, file, {
      contentType: validation.mimeType,
      upsert: false,
    })

  if (uploadErr) {
    return { success: false, error: `Falha ao enviar arquivo: ${uploadErr.message}` }
  }

  const { data: inserted, error: insertErr } = await (supabase as any)
    .from('prontuarios_anexos')
    .insert([
      {
        clinica_id: targetClinicaId,
        paciente_id: pacienteId,
        prontuario_id: prontuarioId,
        nome_original: validation.safeName,
        storage_path: storagePath,
        categoria: categoriaRaw,
        mime_type: validation.mimeType,
        tamanho_bytes: file.size,
        descricao,
        uploaded_by: user.id,
      },
    ])
    .select('id, clinica_id, paciente_id, prontuario_id, nome_original, categoria, mime_type, tamanho_bytes, descricao, uploaded_by, created_at')
    .single()

  if (insertErr || !inserted) {
    // Evita arquivo órfão no Storage caso o cadastro dos metadados falhe
    await supabase.storage.from(ANEXOS_BUCKET).remove([storagePath])
    return {
      success: false,
      error: `Falha ao registrar metadados do anexo: ${insertErr?.message || 'erro desconhecido'}`,
    }
  }

  await logAction(user.id, 'criacao' as LogAction, 'prontuarios_anexos', {
    anexo_id: inserted.id,
    prontuario_id: prontuarioId,
    paciente_id: pacienteId,
    categoria: categoriaRaw,
  })

  return {
    success: true,
    data: inserted as ProntuarioAnexoItem,
  }
}

/**
 * Lista os anexos clínicos de um prontuário específico da clínica ativa.
 */
export async function listProntuarioAnexos(
  prontuarioId: string
): Promise<ActionResult<ProntuarioAnexoItem[]>> {
  if (!prontuarioId) {
    return { success: false, error: 'Identificador do prontuário é obrigatório.' }
  }

  let role: string
  let clinicaId: string | null
  let supabase: Awaited<ReturnType<typeof checkServerAuth>>['supabase']

  try {
    await requireActiveClinic()
    const auth = await checkServerAuth(ANEXOS_ALLOWED_ROLES)
    role = auth.profile.role
    clinicaId = auth.profile.clinica_id
    supabase = auth.supabase
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Acesso negado.'
    return { success: false, error: message }
  }

  const { data: prontuario, error: prnErr } = await supabase
    .from('prontuarios')
    .select('id, clinica_id')
    .eq('id', prontuarioId)
    .single()

  if (prnErr || !prontuario) {
    return { success: false, error: 'Prontuário não encontrado.' }
  }

  if (role !== 'super_admin' && prontuario.clinica_id !== clinicaId) {
    return { success: false, error: 'Acesso negado ao prontuário de outra clínica.' }
  }

  const { data, error } = await (supabase as any)
    .from('prontuarios_anexos')
    .select('id, clinica_id, paciente_id, prontuario_id, nome_original, categoria, mime_type, tamanho_bytes, descricao, uploaded_by, created_at')
    .eq('prontuario_id', prontuarioId)
    .order('created_at', { ascending: false })

  if (error) {
    return { success: false, error: error.message }
  }

  return {
    success: true,
    data: (data || []) as ProntuarioAnexoItem[],
  }
}

/**
 * Gera uma Signed URL temporária para visualização ou download autorizado.
 */
export async function getAnexoSignedUrl(
  anexoId: string,
  download = false
): Promise<ActionResult<{ url: string; nome_original: string; mime_type: string }>> {
  if (!anexoId) {
    return { success: false, error: 'Identificador do anexo é obrigatório.' }
  }

  let role: string
  let clinicaId: string | null
  let supabase: Awaited<ReturnType<typeof checkServerAuth>>['supabase']

  try {
    await requireActiveClinic()
    const auth = await checkServerAuth(ANEXOS_ALLOWED_ROLES)
    role = auth.profile.role
    clinicaId = auth.profile.clinica_id
    supabase = auth.supabase
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Acesso negado.'
    return { success: false, error: message }
  }

  const { data: anexo, error: fetchErr } = await (supabase as any)
    .from('prontuarios_anexos')
    .select('id, clinica_id, storage_path, nome_original, mime_type')
    .eq('id', anexoId)
    .single()

  if (fetchErr || !anexo) {
    return { success: false, error: 'Anexo não encontrado ou sem permissão de acesso.' }
  }

  if (role !== 'super_admin' && anexo.clinica_id !== clinicaId) {
    return { success: false, error: 'Acesso negado: anexo pertence a outra clínica.' }
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from(ANEXOS_BUCKET)
    .createSignedUrl(
      anexo.storage_path,
      ANEXO_SIGNED_URL_EXPIRES_IN,
      download ? { download: anexo.nome_original } : undefined
    )

  if (signErr || !signed?.signedUrl) {
    return { success: false, error: 'Não foi possível gerar o link temporário de acesso.' }
  }

  return {
    success: true,
    data: {
      url: signed.signedUrl,
      nome_original: anexo.nome_original,
      mime_type: anexo.mime_type,
    },
  }
}

/**
 * Exclui um anexo clínico respeitando as permissões de prontuário.
 */
export async function deleteProntuarioAnexo(anexoId: string): Promise<ActionResult> {
  if (!anexoId) {
    return { success: false, error: 'Identificador do anexo é obrigatório.' }
  }

  let user: { id: string }
  let role: string
  let clinicaId: string | null
  let supabase: Awaited<ReturnType<typeof checkServerAuth>>['supabase']

  try {
    await requireActiveClinic()
    const auth = await checkServerAuth(ANEXOS_ALLOWED_ROLES)
    user = auth.user
    role = auth.profile.role
    clinicaId = auth.profile.clinica_id
    supabase = auth.supabase
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Acesso negado.'
    return { success: false, error: message }
  }

  const { data: anexo, error: fetchErr } = await (supabase as any)
    .from('prontuarios_anexos')
    .select('id, clinica_id, prontuario_id, storage_path, uploaded_by')
    .eq('id', anexoId)
    .single()

  if (fetchErr || !anexo) {
    return { success: false, error: 'Anexo não encontrado ou sem permissão de acesso.' }
  }

  if (role !== 'super_admin' && anexo.clinica_id !== clinicaId) {
    return { success: false, error: 'Acesso negado: anexo pertence a outra clínica.' }
  }

  const isAdmin = ADMIN_ROLES.includes(role)
  if (!isAdmin && anexo.uploaded_by !== user.id) {
    return {
      success: false,
      error: 'Apenas administradores ou o profissional que enviou o anexo podem excluí-lo.',
    }
  }

  const { error: delMetaErr } = await (supabase as any)
    .from('prontuarios_anexos')
    .delete()
    .eq('id', anexoId)

  if (delMetaErr) {
    return { success: false, error: `Falha ao excluir registro do anexo: ${delMetaErr.message}` }
  }

  await supabase.storage.from(ANEXOS_BUCKET).remove([anexo.storage_path])

  await logAction(user.id, 'exclusao' as LogAction, 'prontuarios_anexos', {
    anexo_id: anexoId,
    prontuario_id: anexo.prontuario_id,
  })

  return { success: true, data: undefined }
}
