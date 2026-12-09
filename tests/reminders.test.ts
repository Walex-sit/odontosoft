import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/lib/email/resend', () => ({
  sendAppointmentReminderEmail: vi.fn(),
}))

import {
  getTomorrowDateInSaoPaulo,
  processDailyAppointmentReminders,
  type ExistingReminderRecord,
  type ReminderAppointmentRecord,
  type RemindersDbAdapter,
} from '@/app/lib/reminders'

function createInMemoryDb(appointments: ReminderAppointmentRecord[]): {
  db: RemindersDbAdapter
  records: Map<
    string,
    {
      status: 'pendente' | 'enviado' | 'falhou' | 'ignorado' | 'indeterminado'
      tentativas: number
      clinica_id: string
      processado_em?: string
    }
  >
} {
  const records = new Map<
    string,
    {
      status: 'pendente' | 'enviado' | 'falhou' | 'ignorado' | 'indeterminado'
      tentativas: number
      clinica_id: string
      processado_em?: string
    }
  >()

  const makeKey = (p: {
    agendamento_id: string
    canal: string
    data_consulta_alvo: string
    hora_consulta_alvo: string
  }) => `${p.agendamento_id}|${p.canal}|${p.data_consulta_alvo}|${p.hora_consulta_alvo}`

  const db: RemindersDbAdapter = {
    async fetchAppointmentsForDate(targetDate: string) {
      return appointments.filter((a) => a.data_consulta === targetDate)
    },
    async findExistingReminder(params): Promise<ExistingReminderRecord | null> {
      const found = records.get(makeKey(params))
      if (!found) return null
      return { id: 'rem-1', status: found.status, tentativas: found.tentativas }
    },
    async claimReminder(params) {
      const key = makeKey(params)
      const found = records.get(key)
      if (!found) {
        records.set(key, {
          status: 'pendente',
          tentativas: 1,
          clinica_id: params.clinica_id,
          processado_em: params.now,
        })
        return { claimed: true, tentativas: 1 }
      }
      const isStalePending =
        found.status === 'pendente' &&
        (!found.processado_em || found.processado_em <= params.staleBefore)
      const isOutsideIdempotencyWindow =
        found.status === 'pendente' &&
        (!found.processado_em || found.processado_em <= params.idempotencyCutoff)
      if (isOutsideIdempotencyWindow) {
        records.set(key, {
          ...found,
          status: 'indeterminado',
        })
        return { claimed: false, tentativas: 0 }
      }
      if (
        found.tentativas < params.maxAttempts &&
        (found.status === 'falhou' || isStalePending)
      ) {
        const next = found.tentativas + 1
        records.set(key, {
          status: 'pendente',
          tentativas: next,
          clinica_id: params.clinica_id,
          processado_em: params.now,
        })
        return { claimed: true, tentativas: next }
      }
      return { claimed: false, tentativas: 0 }
    },
    async upsertReminder(record) {
      records.set(makeKey(record), {
        status: record.status,
        tentativas: record.tentativas,
        clinica_id: record.clinica_id,
        processado_em: record.processado_em,
      })
      return {}
    },
  }

  return { db, records }
}

const baseClinic = {
  id: 'clinica-1',
  nome: 'Clínica Sorriso',
  telefone: '(11) 99999-0000',
  email: 'contato@clinicasorriso.com',
  ativo: true,
  status_assinatura: 'ativo',
  trial_ends_at: null,
}

const basePatient = {
  id: 'pac-1',
  nome: 'Maria Silva',
  email: 'maria@example.com',
  lembrete_automatico: 'Email',
  anonimizado: false,
}

describe('Lembretes Automáticos de Consultas', () => {
  it('calcula corretamente o próximo dia no fuso America/Sao_Paulo', () => {
    // 2026-12-08T01:30:00Z = 2026-12-07T22:30:00-03:00 (ainda dia 07 em SP, amanhã é 08)
    const now = new Date('2026-12-08T01:30:00.000Z')
    expect(getTomorrowDateInSaoPaulo(now)).toBe('2026-12-08')
  })

  it('não executa quando APPOINTMENT_REMINDERS_ENABLED não está true', async () => {
    const { db } = createInMemoryDb([])
    const sendEmail = vi.fn()

    const res = await processDailyAppointmentReminders({
      now: new Date('2026-12-07T11:00:00.000Z'),
      db,
      sendEmail,
      isEnabled: false,
    })

    expect(res.enabled).toBe(false)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('envia e-mail com mock do Resend e garante idempotência em execuções repetidas', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-1',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '14:30:00',
      status: 'agendado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db } = createInMemoryDb([agendamento])
    const sendEmail = vi.fn().mockResolvedValue({ success: true, resendId: 're_123' })
    const now = new Date('2026-12-07T11:00:00.000Z')

    const first = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(first.sent).toBe(1)
    expect(first.skippedDuplicate).toBe(0)
    expect(sendEmail).toHaveBeenCalledTimes(1)

    // Segunda execução no mesmo dia para o mesmo horário
    const second = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(second.sent).toBe(0)
    expect(second.skippedDuplicate).toBe(1)
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it('permite novo lembrete quando a consulta é reagendada para novo horário', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-2',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '09:00:00',
      status: 'confirmado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db } = createInMemoryDb([agendamento])
    const sendEmail = vi.fn().mockResolvedValue({ success: true, resendId: 're_456' })
    const now = new Date('2026-12-07T11:00:00.000Z')

    await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(sendEmail).toHaveBeenCalledTimes(1)

    // Reagendada para 16:00:00
    agendamento.hora_consulta = '16:00:00'
    const rescheduled = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(rescheduled.sent).toBe(1)
    expect(sendEmail).toHaveBeenCalledTimes(2)
  })

  it('ignora consultas canceladas, atendidas ou passadas', async () => {
    const appointments: ReminderAppointmentRecord[] = [
      {
        id: 'ag-cancelado',
        clinica_id: 'clinica-1',
        data_consulta: '2026-12-08',
        hora_consulta: '10:00:00',
        status: 'cancelado',
        clinicas: baseClinic,
        pacientes: basePatient,
      },
      {
        id: 'ag-atendido',
        clinica_id: 'clinica-1',
        data_consulta: '2026-12-08',
        hora_consulta: '11:00:00',
        status: 'atendido',
        clinicas: baseClinic,
        pacientes: basePatient,
      },
      {
        id: 'ag-passado',
        clinica_id: 'clinica-1',
        data_consulta: '2026-12-06',
        hora_consulta: '11:00:00',
        status: 'agendado',
        clinicas: baseClinic,
        pacientes: basePatient,
      },
    ]
    const { db } = createInMemoryDb(appointments)
    const sendEmail = vi.fn()

    const res = await processDailyAppointmentReminders({
      now: new Date('2026-12-07T11:00:00.000Z'),
      db,
      sendEmail,
      isEnabled: true,
    })

    expect(res.sent).toBe(0)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('respeita autorização do paciente e isolamento/status da clínica', async () => {
    const appointments: ReminderAppointmentRecord[] = [
      {
        id: 'ag-sem-pref',
        clinica_id: 'clinica-1',
        data_consulta: '2026-12-08',
        hora_consulta: '10:00:00',
        status: 'agendado',
        clinicas: baseClinic,
        pacientes: { ...basePatient, lembrete_automatico: 'Nenhum' },
      },
      {
        id: 'ag-clinica-inativa',
        clinica_id: 'clinica-2',
        data_consulta: '2026-12-08',
        hora_consulta: '11:00:00',
        status: 'agendado',
        clinicas: { ...baseClinic, id: 'clinica-2', ativo: false },
        pacientes: basePatient,
      },
    ]
    const { db } = createInMemoryDb(appointments)
    const sendEmail = vi.fn()

    const res = await processDailyAppointmentReminders({
      now: new Date('2026-12-07T11:00:00.000Z'),
      db,
      sendEmail,
      isEnabled: true,
    })

    expect(res.sent).toBe(0)
    expect(res.ignored).toBe(1)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('1. registra status enviado com resend_id quando Resend confirma sucesso', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-sucesso',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '08:00:00',
      status: 'agendado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db, records } = createInMemoryDb([agendamento])
    const sendEmail = vi.fn().mockResolvedValue({
      success: true,
      outcome: 'enviado',
      resendId: 're_confirmed_001',
    })

    const res = await processDailyAppointmentReminders({
      now: new Date('2026-12-07T11:00:00.000Z'),
      db,
      sendEmail,
      isEnabled: true,
    })

    expect(res.sent).toBe(1)
    expect(res.indeterminate).toBe(0)
    expect(res.failed).toBe(0)
    const saved = records.get('ag-sucesso|email|2026-12-08|08:00:00')
    expect(saved?.status).toBe('enviado')
    expect(saved?.tentativas).toBe(1)
  })

  it('2. rejeição definitiva classifica como falhou e permite nova tentativa até o limite de 3', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-falhou',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '09:00:00',
      status: 'agendado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db, records } = createInMemoryDb([agendamento])
    const sendEmail = vi.fn().mockResolvedValue({
      success: false,
      outcome: 'falhou',
      errorCode: 'validation_error',
      error: 'Falha definitiva',
    })
    const now = new Date('2026-12-07T11:00:00.000Z')

    for (let i = 1; i <= 3; i++) {
      const res = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
      expect(res.failed).toBe(1)
      expect(records.get('ag-falhou|email|2026-12-08|09:00:00')?.status).toBe('falhou')
      expect(records.get('ag-falhou|email|2026-12-08|09:00:00')?.tentativas).toBe(i)
    }

    // 4ª tentativa deve ser bloqueada pelo limite de 3 tentativas
    const fourth = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(fourth.skippedDuplicate).toBe(1)
    expect(sendEmail).toHaveBeenCalledTimes(3)
  })

  it('3. timeout após possível aceitação classifica como indeterminado e não reenvia', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-timeout',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '10:00:00',
      status: 'agendado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db, records } = createInMemoryDb([agendamento])
    const sendEmail = vi.fn().mockRejectedValue(new Error('Request timed out (ETIMEDOUT)'))
    const now = new Date('2026-12-07T11:00:00.000Z')

    const first = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(first.indeterminate).toBe(1)
    expect(first.failed).toBe(0)
    expect(records.get('ag-timeout|email|2026-12-08|10:00:00')?.status).toBe('indeterminado')

    const second = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(second.skippedDuplicate).toBe(1)
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it('4. falha de conexão classifica como indeterminado e bloqueia reenvio automático', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-network',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '11:00:00',
      status: 'agendado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db, records } = createInMemoryDb([agendamento])
    const sendEmail = vi.fn().mockResolvedValue({
      success: false,
      outcome: 'indeterminado',
      errorCode: 'RESEND_NETWORK_ERROR',
      error: 'ECONNRESET',
    })
    const now = new Date('2026-12-07T11:00:00.000Z')

    const res = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(res.indeterminate).toBe(1)
    expect(records.get('ag-network|email|2026-12-08|11:00:00')?.status).toBe('indeterminado')

    const retry = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(retry.skippedDuplicate).toBe(1)
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it('5. resposta ambígua classifica como indeterminado e não permite reenvio', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-ambiguo',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '12:00:00',
      status: 'agendado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db, records } = createInMemoryDb([agendamento])
    const sendEmail = vi.fn().mockResolvedValue({
      success: false,
      outcome: 'indeterminado',
      errorCode: 'RESEND_AMBIGUOUS_RESPONSE',
      error: 'Resposta ambígua sem ID',
    })
    const now = new Date('2026-12-07T11:00:00.000Z')

    const res = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(res.indeterminate).toBe(1)
    expect(records.get('ag-ambiguo|email|2026-12-08|12:00:00')?.status).toBe('indeterminado')
  })

  it('6. registro indeterminado não é reenviado no dia seguinte após expirar janela de 23h', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-dia-seguinte',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '13:00:00',
      status: 'agendado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db, records } = createInMemoryDb([agendamento])
    records.set('ag-dia-seguinte|email|2026-12-08|13:00:00', {
      status: 'indeterminado',
      tentativas: 1,
      clinica_id: 'clinica-1',
      processado_em: '2026-12-06T10:00:00.000Z',
    })
    const sendEmail = vi.fn()

    // 25 horas depois (janela de 23h já expirou)
    const res = await processDailyAppointmentReminders({
      now: new Date('2026-12-07T11:00:00.000Z'),
      db,
      sendEmail,
      isEnabled: true,
    })

    expect(res.skippedDuplicate).toBe(1)
    expect(res.sent).toBe(0)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('7. repetição de execução do Cron não reenvia registros enviados ou indeterminados', async () => {
    const appointments: ReminderAppointmentRecord[] = [
      {
        id: 'ag-cron-1',
        clinica_id: 'clinica-1',
        data_consulta: '2026-12-08',
        hora_consulta: '14:00:00',
        status: 'agendado',
        clinicas: baseClinic,
        pacientes: basePatient,
      },
      {
        id: 'ag-cron-2',
        clinica_id: 'clinica-1',
        data_consulta: '2026-12-08',
        hora_consulta: '15:00:00',
        status: 'agendado',
        clinicas: baseClinic,
        pacientes: basePatient,
      },
    ]
    const { db } = createInMemoryDb(appointments)
    const sendEmail = vi
      .fn()
      .mockResolvedValueOnce({ success: true, outcome: 'enviado', resendId: 're_1' })
      .mockResolvedValueOnce({ success: false, outcome: 'indeterminado', errorCode: 'RESEND_TIMEOUT' })
    const now = new Date('2026-12-07T11:00:00.000Z')

    const run1 = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(run1.sent).toBe(1)
    expect(run1.indeterminate).toBe(1)

    const run2 = await processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true })
    expect(run2.sent).toBe(0)
    expect(run2.indeterminate).toBe(0)
    expect(run2.skippedDuplicate).toBe(2)
    expect(sendEmail).toHaveBeenCalledTimes(2)
  })

  it('8. preserva chave idempotente determinística no envio ao Resend', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-idem',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '16:30:00',
      status: 'confirmado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db } = createInMemoryDb([agendamento])
    const sendEmail = vi.fn().mockResolvedValue({ success: true, outcome: 'enviado', resendId: 're_idem' })

    await processDailyAppointmentReminders({
      now: new Date('2026-12-07T11:00:00.000Z'),
      db,
      sendEmail,
      isEnabled: true,
    })

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: 'reminder:ag-idem:email:2026-12-08:16:30:00',
      })
    )
  })

  it('9. reserva atômica impede envio duplicado em execuções concorrentes do Cron', async () => {
    const agendamento: ReminderAppointmentRecord = {
      id: 'ag-race',
      clinica_id: 'clinica-1',
      data_consulta: '2026-12-08',
      hora_consulta: '17:00:00',
      status: 'agendado',
      clinicas: baseClinic,
      pacientes: basePatient,
    }
    const { db } = createInMemoryDb([agendamento])
    const sendEmail = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 20))
      return { success: true, outcome: 'enviado', resendId: 're_race' }
    })
    const now = new Date('2026-12-07T11:00:00.000Z')

    const [r1, r2] = await Promise.all([
      processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true }),
      processDailyAppointmentReminders({ now, db, sendEmail, isEnabled: true }),
    ])

    expect(r1.sent + r2.sent).toBe(1)
    expect(r1.skippedDuplicate + r2.skippedDuplicate).toBe(1)
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })
})
