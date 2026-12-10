import { describe, expect, it, vi, beforeEach } from 'vitest'

const mockRequireActiveClinic = vi.fn()

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: () => mockRequireActiveClinic(),
}))

import {
  fetchConvenios,
  createConvenio,
  updateConvenio,
  toggleConvenioAtivo,
  vincularPacienteConvenio,
} from '@/app/actions/convenios'

describe('Módulo de Convênios (app/actions/convenios)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('bloqueia acesso quando o perfil não tem permissão RBAC', async () => {
    mockRequireActiveClinic.mockResolvedValue({
      clinica: { id: 'c1' },
      profile: { role: 'financeiro' },
      supabase: {},
    })

    const res = await fetchConvenios()
    expect(res).toEqual({
      success: false,
      data: [],
      error: 'Sem permissão para consultar convênios.',
    })
  })

  it('createConvenio valida nome obrigatório e insere com clinica_id', async () => {
    expect(await createConvenio({ nome: '   ' })).toEqual({
      success: false,
      error: 'O nome do convênio é obrigatório.',
    })

    const insertMock = vi.fn().mockResolvedValue({ error: null })
    mockRequireActiveClinic.mockResolvedValue({
      clinica: { id: 'c1' },
      profile: { role: 'admin_clinica' },
      supabase: { from: () => ({ insert: insertMock }) },
    })

    const res = await createConvenio({
      nome: 'OdontoPrev',
      codigo_ans: '301949',
    })

    expect(res).toEqual({ success: true })
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        clinica_id: 'c1',
        nome: 'OdontoPrev',
        codigo_ans: '301949',
        ativo: true,
      })
    )
  })

  it('updateConvenio e toggleConvenioAtivo filtram por id e clinica_id', async () => {
    const eqClinica = vi.fn().mockResolvedValue({ error: null })
    const eqId = vi.fn().mockReturnValue({ eq: eqClinica })
    const updateMock = vi.fn().mockReturnValue({ eq: eqId })

    mockRequireActiveClinic.mockResolvedValue({
      clinica: { id: 'c1' },
      profile: { role: 'recepcao' },
      supabase: { from: () => ({ update: updateMock }) },
    })

    expect(await updateConvenio('conv-1', { nome: 'Amil Dental' })).toEqual({ success: true })
    expect(eqId).toHaveBeenCalledWith('id', 'conv-1')
    expect(eqClinica).toHaveBeenCalledWith('clinica_id', 'c1')

    expect(await toggleConvenioAtivo('conv-1', false)).toEqual({ success: true })
    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ ativo: false }))
  })

  it('vincularPacienteConvenio atualiza convenio_id e convenio no paciente da clínica', async () => {
    const eqClinica = vi.fn().mockResolvedValue({ error: null })
    const eqId = vi.fn().mockReturnValue({ eq: eqClinica })
    const updateMock = vi.fn().mockReturnValue({ eq: eqId })

    mockRequireActiveClinic.mockResolvedValue({
      clinica: { id: 'c1' },
      profile: { role: 'recepcao' },
      supabase: {
        from: (table: string) => {
          if (table === 'convenios') {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    single: async () => ({
                      data: { id: 'conv-1', nome: 'Bradesco Dental' },
                      error: null,
                    }),
                  }),
                }),
              }),
            }
          }
          if (table === 'pacientes') {
            return { update: updateMock }
          }
          throw new Error(`Tabela inesperada: ${table}`)
        },
      },
    })

    const res = await vincularPacienteConvenio('pac-1', 'conv-1')
    expect(res).toEqual({ success: true })
    expect(updateMock).toHaveBeenCalledWith({
      convenio_id: 'conv-1',
      convenio: 'Bradesco Dental',
    })
    expect(eqId).toHaveBeenCalledWith('id', 'pac-1')
    expect(eqClinica).toHaveBeenCalledWith('clinica_id', 'c1')
  })
})
