import 'server-only'

import { supabaseAdmin } from '@/app/lib/supabase/admin'
import type {
  ExistingReminderRecord,
  ReminderAppointmentRecord,
  RemindersDbAdapter,
} from '@/app/lib/reminders'

export function createSupabaseRemindersAdapter(): RemindersDbAdapter {
  return {
    async fetchAppointmentsForDate(targetDate: string): Promise<ReminderAppointmentRecord[]> {
      const { data, error } = await (supabaseAdmin as any)
        .from('agendamentos')
        .select(
          `
          id,
          clinica_id,
          data_consulta,
          hora_consulta,
          status,
          clinicas (
            id,
            nome,
            telefone,
            email,
            ativo,
            status_assinatura,
            trial_ends_at
          ),
          pacientes (
            id,
            nome,
            email,
            lembrete_automatico,
            anonimizado
          )
        `
        )
        .eq('data_consulta', targetDate)
        .in('status', ['agendado', 'confirmado'])

      if (error) {
        throw new Error(`Erro ao buscar agendamentos para lembretes: ${error.message}`)
      }

      return (data ?? []) as ReminderAppointmentRecord[]
    },

    async findExistingReminder(params): Promise<ExistingReminderRecord | null> {
      const { data, error } = await (supabaseAdmin as any)
        .from('agendamento_lembretes')
        .select('id, status, tentativas')
        .eq('agendamento_id', params.agendamento_id)
        .eq('canal', params.canal)
        .eq('data_consulta_alvo', params.data_consulta_alvo)
        .eq('hora_consulta_alvo', params.hora_consulta_alvo)
        .maybeSingle()

      if (error) {
        throw new Error(`Erro ao consultar histórico de lembretes: ${error.message}`)
      }

      return (data as ExistingReminderRecord | null) ?? null
    },

    async claimReminder(params) {
      const { data, error } = await (supabaseAdmin as any).rpc('claim_agendamento_lembrete', {
        p_clinica_id: params.clinica_id,
        p_agendamento_id: params.agendamento_id,
        p_canal: params.canal,
        p_data_consulta_alvo: params.data_consulta_alvo,
        p_hora_consulta_alvo: params.hora_consulta_alvo,
        p_max_attempts: params.maxAttempts,
        p_stale_before: params.staleBefore,
        p_idempotency_cutoff: params.idempotencyCutoff,
        p_now: params.now,
      })

      if (error) {
        return { claimed: false, tentativas: 0, error: error.message }
      }

      const row = Array.isArray(data) ? data[0] : data
      return {
        claimed: Boolean(row?.claimed),
        tentativas: Number(row?.tentativas ?? 0),
      }
    },

    async upsertReminder(record): Promise<{ error?: string }> {
      const { error } = await (supabaseAdmin as any)
        .from('agendamento_lembretes')
        .upsert(
          {
            clinica_id: record.clinica_id,
            agendamento_id: record.agendamento_id,
            canal: record.canal,
            data_consulta_alvo: record.data_consulta_alvo,
            hora_consulta_alvo: record.hora_consulta_alvo,
            status: record.status,
            tentativas: record.tentativas,
            resend_id: record.resend_id ?? null,
            erro_codigo: record.erro_codigo ?? null,
            erro_mensagem: record.erro_mensagem ?? null,
            processado_em: record.processado_em,
            updated_at: new Date().toISOString(),
          },
          {
            onConflict: 'agendamento_id,canal,data_consulta_alvo,hora_consulta_alvo',
          }
        )

      if (error) {
        return { error: error.message }
      }
      return {}
    },
  }
}
