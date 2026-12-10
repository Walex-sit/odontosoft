import { describe, expect, it, vi, beforeEach } from 'vitest'

const mockRequireActiveClinic = vi.fn()

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: () => mockRequireActiveClinic(),
}))

import {
  fetchFilaEspera,
  addToFilaEspera,
  removeFromFilaEspera,
  aproveitarVagaFilaEspera,
} from '@/app/actions/fila-espera'

describe('Fila de Espera da Agenda (app/actions/fila-espera)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('bloqueia acesso quando o perfil não tem permissão RBAC', async () => {
    mockRequireActiveClinic.mockResolvedValue({
      user: { id: 'u1' },
      clinica: { id: 'c1' },
      profile: { role: 'paciente' },
      supabase: {},
    })

    const res = await fetchFilaEspera()
    expect(res).toEqual({
      success: false,
      data: [],
      error: 'Sem permissão para acessar a fila de espera.',
    })
  })

  it('addToFilaEspera valida paciente e prioridade e insere com clinica_id', async () => {
    expect(await addToFilaEspera({ paciente_id: '' })).toEqual({
      success: false,
      error: 'Selecione um paciente.',
    })

    const insertMock = vi.fn().mockResolvedValue({ error: null })
    mockRequireActiveClinic.mockResolvedValue({
      user: { id: 'u1' },
      clinica: { id: 'c1' },
      profile: { role: 'recepcao' },
      supabase: {
        from: () => ({ insert: insertMock }),
      },
    })

    const res = await addToFilaEspera({
      paciente_id: 'p1',
      dentista_id: 'd1',
      procedimento: 'Limpeza',
      prioridade: 'alta',
      preferencia_periodo: 'manha',
    })

    expect(res).toEqual({ success: true })
    expect(insertMock).toHaveBeenCalledWith({
      clinica_id: 'c1',
      paciente_id: 'p1',
      dentista_id: 'd1',
      procedimento: 'Limpeza',
      prioridade: 'alta',
      preferencia_periodo: 'manha',
      observacoes: null,
      status: 'aguardando',
      created_by: 'u1',
    })
  })

  it('removeFromFilaEspera filtra por id e clinica_id', async () => {
    const eqClinicaMock = vi.fn().mockResolvedValue({ error: null })
    const eqIdMock = vi.fn().mockReturnValue({ eq: eqClinicaMock })
    const deleteMock = vi.fn().mockReturnValue({ eq: eqIdMock })

    mockRequireActiveClinic.mockResolvedValue({
      user: { id: 'u1' },
      clinica: { id: 'c1' },
      profile: { role: 'admin_clinica' },
      supabase: {
        from: () => ({ delete: deleteMock }),
      },
    })

    const res = await removeFromFilaEspera('f1')
    expect(res).toEqual({ success: true })
    expect(eqIdMock).toHaveBeenCalledWith('id', 'f1')
    expect(eqClinicaMock).toHaveBeenCalledWith('clinica_id', 'c1')
  })

  it('aproveitarVagaFilaEspera cria agendamento e atualiza item da fila para agendado', async () => {
    const updateEqClinica = vi.fn().mockResolvedValue({ error: null })
    const updateEqId = vi.fn().mockReturnValue({ eq: updateEqClinica })
    const updateMock = vi.fn().mockReturnValue({ eq: updateEqId })

    mockRequireActiveClinic.mockResolvedValue({
      user: { id: 'u1' },
      clinica: { id: 'c1' },
      profile: { role: 'dentista' },
      supabase: {
        from: (table: string) => {
          if (table === 'agenda_fila_espera') {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    single: async () => ({
                      data: {
                        id: 'f1',
                        paciente_id: 'p1',
                        dentista_id: 'd1',
                        procedimento: 'Restauração',
                        status: 'aguardando',
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
              update: updateMock,
            }
          }
          if (table === 'agendamentos') {
            return {
              insert: () => ({
                select: () => ({
                  single: async () => ({
                    data: { id: 'ag-new' },
                    error: null,
                  }),
                }),
              }),
            }
          }
          throw new Error(`Tabela inesperada: ${table}`)
        },
      },
    })

    const res = await aproveitarVagaFilaEspera({
      filaId: 'f1',
      dataHora: '2026-12-10T14:00:00.000Z',
      duracaoMinutos: 45,
    })

    expect(res).toEqual({ success: true, agendamentoId: 'ag-new' })
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'agendado',
        agendamento_id: 'ag-new',
      })
    )
  })
})
