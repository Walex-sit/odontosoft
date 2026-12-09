import type { SupabaseClient } from '@supabase/supabase-js'
import { exitClinicContextAction } from '@/app/actions/admin-global'
import { logAuthAction } from '@/app/actions/audit'

/**
 * Encerra a sessão local do usuário de forma padronizada:
 * 1. Limpa o contexto administrativo de Super Admin (best-effort).
 * 2. Registra o evento de logout na trilha de auditoria (best-effort).
 * 3. Executa supabase.auth.signOut({ scope: 'local' }) preservando sessões de outros dispositivos.
 * 4. Confirma que a sessão local foi removida antes de concluir.
 */
export async function performUnifiedLogout(supabase: SupabaseClient<any>): Promise<void> {
  try {
    await exitClinicContextAction()
  } catch {
    // Não bloquear o logout caso o usuário não seja super_admin ou haja falha na RPC
  }

  try {
    await logAuthAction('logout')
  } catch {
    // Auditoria best-effort não deve impedir o encerramento da sessão
  }

  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) {
    throw error
  }

  const { data, error: sessionError } = await supabase.auth.getSession()
  if (sessionError) {
    throw sessionError
  }

  if (data.session) {
    throw new Error('Sessão local ainda ativa após signOut.')
  }
}
