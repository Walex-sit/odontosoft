import { sendAppointmentReminderEmail } from '@/app/lib/email/resend'

export const REMINDER_TIMEZONE = 'America/Sao_Paulo'
export const MAX_REMINDER_ATTEMPTS = 3
export const REMINDER_PENDING_TTL_MS = 10 * 60 * 1000
export const REMINDER_IDEMPOTENCY_WINDOW_MS = 23 * 60 * 60 * 1000

const ELIGIBLE_APPOINTMENT_STATUSES = new Set(['agendado', 'confirmado'])
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface ReminderClinicRecord {
  id: string
  nome: string
  telefone: string | null
  email: string | null
  ativo: boolean
  status_assinatura: string
  trial_ends_at: string | null
}

export interface ReminderPatientRecord {
  id: string
  nome: string
  email: string | null
  lembrete_automatico: string | null
  anonimizado?: boolean | null
}

export interface ReminderAppointmentRecord {
  id: string
  clinica_id: string
  data_consulta: string
  hora_consulta: string
  status: string | null
  clinicas: ReminderClinicRecord | null
  pacientes: ReminderPatientRecord | null
}

export interface ExistingReminderRecord {
  id: string
  status: 'pendente' | 'enviado' | 'falhou' | 'ignorado' | 'indeterminado'
  tentativas: number
}

export interface ProcessRemindersSummary {
  enabled: boolean
  targetDate: string
  totalFound: number
  sent: number
  failed: number
  indeterminate: number
  ignored: number
  skippedDuplicate: number
}

export interface RemindersDbAdapter {
  fetchAppointmentsForDate(targetDate: string): Promise<ReminderAppointmentRecord[]>
  findExistingReminder(params: {
    agendamento_id: string
    canal: 'email'
    data_consulta_alvo: string
    hora_consulta_alvo: string
  }): Promise<ExistingReminderRecord | null>
  claimReminder(params: {
    clinica_id: string
    agendamento_id: string
    canal: 'email'
    data_consulta_alvo: string
    hora_consulta_alvo: string
    maxAttempts: number
    staleBefore: string
    idempotencyCutoff: string
    now: string
  }): Promise<{ claimed: boolean; tentativas: number; error?: string }>
  upsertReminder(record: {
    clinica_id: string
    agendamento_id: string
    canal: 'email'
    data_consulta_alvo: string
    hora_consulta_alvo: string
    status: 'pendente' | 'enviado' | 'falhou' | 'ignorado' | 'indeterminado'
    tentativas: number
    resend_id?: string | null
    erro_codigo?: string | null
    erro_mensagem?: string | null
    processado_em: string
  }): Promise<{ error?: string }>
}

/**
 * Retorna a data de amanhã (YYYY-MM-DD) no fuso America/Sao_Paulo.
 */
export function getTomorrowDateInSaoPaulo(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: REMINDER_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const todayLocal = formatter.format(now) // YYYY-MM-DD
  const [year, month, day] = todayLocal.split('-').map(Number)
  const utcDate = new Date(Date.UTC(year, month - 1, day + 1))
  return utcDate.toISOString().slice(0, 10)
}

export function formatDatePtBr(dateStr: string): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-')
  if (!y || !m || !d) return dateStr
  return `${d}/${m}/${y}`
}

export function buildReminderIdempotencyKey(params: {
  agendamentoId: string
  canal: 'email'
  dataConsultaAlvo: string
  horaConsultaAlvo: string
}): string {
  return `reminder:${params.agendamentoId}:${params.canal}:${params.dataConsultaAlvo}:${params.horaConsultaAlvo}`
}

export function formatTimePtBr(timeStr: string): string {
  return timeStr.slice(0, 5)
}

export function isClinicActiveForReminders(
  clinica: ReminderClinicRecord | null,
  now: Date = new Date()
): boolean {
  if (!clinica || !clinica.ativo) return false
  if (clinica.status_assinatura === 'inadimplente' || clinica.status_assinatura === 'cancelado') {
    return false
  }
  if (clinica.status_assinatura === 'trial' && clinica.trial_ends_at) {
    const trialEnd = new Date(clinica.trial_ends_at)
    if (!Number.isNaN(trialEnd.getTime()) && trialEnd.getTime() < now.getTime()) {
      return false
    }
  }
  return true
}

export function isPatientAuthorizedForEmailReminder(
  paciente: ReminderPatientRecord | null
): { ok: boolean; reason?: string } {
  if (!paciente) return { ok: false, reason: 'PACIENTE_AUSENTE' }
  if (paciente.anonimizado) return { ok: false, reason: 'PACIENTE_ANONIMIZADO' }

  const email = paciente.email?.trim() || ''
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, reason: 'EMAIL_INVALIDO' }
  }

  const pref = paciente.lembrete_automatico?.trim().toLowerCase() || ''
  if (pref !== 'email') {
    return { ok: false, reason: 'SEM_PREFERENCIA_EMAIL' }
  }

  return { ok: true }
}

export function isAppointmentEligible(
  agendamento: ReminderAppointmentRecord,
  targetDate: string
): boolean {
  if (!agendamento.clinica_id) return false
  if (agendamento.data_consulta.slice(0, 10) !== targetDate) return false
  const status = (agendamento.status || '').trim().toLowerCase()
  return ELIGIBLE_APPOINTMENT_STATUSES.has(status)
}

export async function processDailyAppointmentReminders(options?: {
  now?: Date
  db?: RemindersDbAdapter
  sendEmail?: typeof sendAppointmentReminderEmail
  isEnabled?: boolean
}): Promise<ProcessRemindersSummary> {
  const now = options?.now ?? new Date()
  const targetDate = getTomorrowDateInSaoPaulo(now)
  const enabled =
    options?.isEnabled ?? process.env.APPOINTMENT_REMINDERS_ENABLED === 'true'

  const summary: ProcessRemindersSummary = {
    enabled,
    targetDate,
    totalFound: 0,
    sent: 0,
    failed: 0,
    indeterminate: 0,
    ignored: 0,
    skippedDuplicate: 0,
  }

  if (!enabled) {
    return summary
  }

  // Nunca enviar e-mails reais em ambiente Preview da Vercel
  if (process.env.VERCEL_ENV === 'preview') {
    return summary
  }

  if (!options?.db) {
    throw new Error('RemindersDbAdapter é obrigatório.')
  }

  const db = options.db
  const sendEmail = options?.sendEmail ?? sendAppointmentReminderEmail
  const appointments = await db.fetchAppointmentsForDate(targetDate)
  summary.totalFound = appointments.length

  for (const ag of appointments) {
    if (!isAppointmentEligible(ag, targetDate)) {
      continue
    }

    if (!isClinicActiveForReminders(ag.clinicas, now)) {
      continue
    }

    const horaAlvo = ag.hora_consulta.slice(0, 8)
    const authCheck = isPatientAuthorizedForEmailReminder(ag.pacientes)
    const processedAt = now.toISOString()

    if (!authCheck.ok) {
      const existing = await db.findExistingReminder({
        agendamento_id: ag.id,
        canal: 'email',
        data_consulta_alvo: targetDate,
        hora_consulta_alvo: horaAlvo,
      })
      if (
        existing &&
        (existing.status === 'enviado' ||
          existing.status === 'pendente' ||
          existing.status === 'indeterminado')
      ) {
        summary.skippedDuplicate += 1
        continue
      }
      await db.upsertReminder({
        clinica_id: ag.clinica_id,
        agendamento_id: ag.id,
        canal: 'email',
        data_consulta_alvo: targetDate,
        hora_consulta_alvo: horaAlvo,
        status: 'ignorado',
        tentativas: existing?.tentativas ?? 0,
        erro_codigo: authCheck.reason ?? 'NAO_ELEGIVEL',
        erro_mensagem: 'Paciente sem e-mail válido ou sem preferência para lembrete por e-mail.',
        processado_em: processedAt,
      })
      summary.ignored += 1
      continue
    }

    // Reserva atômica no banco para impedir envio duplicado entre crons simultâneos
    // e permitir recuperação de registros 'pendente' abandonados após TTL.
    const staleBefore = new Date(now.getTime() - REMINDER_PENDING_TTL_MS).toISOString()
    const idempotencyCutoff = new Date(now.getTime() - REMINDER_IDEMPOTENCY_WINDOW_MS).toISOString()
    const claimRes = await db.claimReminder({
      clinica_id: ag.clinica_id,
      agendamento_id: ag.id,
      canal: 'email',
      data_consulta_alvo: targetDate,
      hora_consulta_alvo: horaAlvo,
      maxAttempts: MAX_REMINDER_ATTEMPTS,
      staleBefore,
      idempotencyCutoff,
      now: processedAt,
    })

    if (claimRes.error) {
      summary.failed += 1
      continue
    }

    if (!claimRes.claimed) {
      summary.skippedDuplicate += 1
      continue
    }

    const nextAttempt = claimRes.tentativas
    const idempotencyKey = buildReminderIdempotencyKey({
      agendamentoId: ag.id,
      canal: 'email',
      dataConsultaAlvo: targetDate,
      horaConsultaAlvo: horaAlvo,
    })

    let emailResult: Awaited<ReturnType<typeof sendEmail>>
    try {
      emailResult = await sendEmail({
        to: ag.pacientes!.email!.trim(),
        dataFormatada: formatDatePtBr(targetDate),
        horaFormatada: formatTimePtBr(ag.hora_consulta),
        clinicaNome: ag.clinicas!.nome,
        clinicaTelefone: ag.clinicas!.telefone,
        clinicaEmail: ag.clinicas!.email,
        idempotencyKey,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'EXCECAO_ENVIO_INDETERMINADA'
      emailResult = {
        success: false,
        outcome: 'indeterminado',
        errorCode: 'RESEND_EXCEPTION_INDETERMINADA',
        error: msg.slice(0, 120),
      }
    }

    const outcome =
      emailResult.outcome ?? (emailResult.success ? 'enviado' : 'falhou')

    if (outcome === 'enviado') {
      await db.upsertReminder({
        clinica_id: ag.clinica_id,
        agendamento_id: ag.id,
        canal: 'email',
        data_consulta_alvo: targetDate,
        hora_consulta_alvo: horaAlvo,
        status: 'enviado',
        tentativas: nextAttempt,
        resend_id: emailResult.resendId ?? null,
        erro_codigo: null,
        erro_mensagem: null,
        processado_em: new Date().toISOString(),
      })
      summary.sent += 1
    } else if (outcome === 'indeterminado') {
      await db.upsertReminder({
        clinica_id: ag.clinica_id,
        agendamento_id: ag.id,
        canal: 'email',
        data_consulta_alvo: targetDate,
        hora_consulta_alvo: horaAlvo,
        status: 'indeterminado',
        tentativas: nextAttempt,
        erro_codigo: emailResult.errorCode ?? 'ENVIO_INDETERMINADO',
        erro_mensagem:
          emailResult.error ??
          'Resultado indeterminado no provedor; requer reconciliação.',
        processado_em: new Date().toISOString(),
      })
      summary.indeterminate += 1
    } else {
      await db.upsertReminder({
        clinica_id: ag.clinica_id,
        agendamento_id: ag.id,
        canal: 'email',
        data_consulta_alvo: targetDate,
        hora_consulta_alvo: horaAlvo,
        status: 'falhou',
        tentativas: nextAttempt,
        erro_codigo: emailResult.errorCode ?? 'FALHA_ENVIO',
        erro_mensagem: emailResult.error ?? 'Falha ao enviar lembrete por e-mail.',
        processado_em: new Date().toISOString(),
      })
      summary.failed += 1
    }
  }

  return summary
}
