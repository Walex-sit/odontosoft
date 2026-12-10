import { describe, expect, it, vi, beforeEach } from 'vitest'
import { calcComissao, resolveTaxaComissao } from '@/app/lib/commissions'

const mockGetUser = vi.fn()
const mockFrom = vi.fn()
const mockRequireActiveClinic = vi.fn()

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}))

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: () => mockRequireActiveClinic(),
}))

import { fetchProcedures, fetchCommissions, setCommission } from '@/app/actions/commissions'

describe('Cálculo de comissões (app/lib/commissions)', () => {
  it('calcula comissão padrão corretamente com arredondamento para 2 casas decimais', () => {
    expect(calcComissao(200, 40)).toBe(80)
    expect(calcComissao(100.1, 30)).toBe(30.03)
    expect(calcComissao(333.33, 33.33)).toBe(111.1)
    expect(calcComissao(150, 0)).toBe(0)
    expect(calcComissao(0, 40)).toBe(0)
  })

  it('retorna 0 para valores negativos ou não finitos', () => {
    expect(calcComissao(-100, 40)).toBe(0)
    expect(calcComissao(100, -10)).toBe(0)
    expect(calcComissao(Number.NaN, 40)).toBe(0)
    expect(calcComissao(100, Number.POSITIVE_INFINITY)).toBe(0)
  })

  it('prioriza regra específica do procedimento sobre a taxa padrão', () => {
    const taxa = resolveTaxaComissao({
      valor: 500,
      procedimentoId: 'proc-2',
      taxaPadrao: 40,
      dentRegras: [
        { procedimento_id: 'proc-1', dentista_id: 'dent-1', porcentagem: 35 },
        { procedimento_id: 'proc-2', dentista_id: 'dent-1', porcentagem: 55 },
      ],
    })
    expect(taxa).toBe(55)
  })

  it('usa taxa padrão quando não há regra específica para o procedimento', () => {
    const taxa = resolveTaxaComissao({
      valor: 500,
      procedimentoId: 'proc-99',
      taxaPadrao: 40,
      dentRegras: [{ procedimento_id: 'proc-1', dentista_id: 'dent-1', porcentagem: 35 }],
    })
    expect(taxa).toBe(40)
  })

  it('preserva precisão decimal e valor zero quando comissao_gerada já está persistida', () => {
    expect(
      resolveTaxaComissao({
        valor: 100,
        procedimentoId: 'proc-1',
        taxaPadrao: 40,
        dentRegras: [],
        comissaoGerada: 33.33,
      })
    ).toBe(33.33)

    expect(
      resolveTaxaComissao({
        valor: 100,
        procedimentoId: 'proc-1',
        taxaPadrao: 40,
        dentRegras: [],
        comissaoGerada: 0,
      })
    ).toBe(0)
  })
})

describe('Server Actions de comissões (app/actions/commissions)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetchProcedures retorna não autorizado quando usuário não está autenticado', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null })

    const res = await fetchProcedures()
    expect(res).toEqual({ success: false, data: [], error: 'Não autorizado.' })
  })

  it('fetchProcedures retorna lista de procedimentos ordenada', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
    mockFrom.mockReturnValue({
      select: () => ({
        order: async () => ({
          data: [{ id: 'p1', nome: 'Limpeza', valor_padrao: 150 }],
          error: null,
        }),
      }),
    })

    const res = await fetchProcedures()
    expect(res.success).toBe(true)
    expect(res.data).toHaveLength(1)
    expect(res.data[0].nome).toBe('Limpeza')
  })

  it('fetchCommissions faz join de procedimento e dentista com fallback Desconhecido', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
    mockFrom.mockImplementation((table: string) => {
      if (table === 'comissoes') {
        return {
          select: async () => ({
            data: [
              { id: 'c1', procedimento_id: 'p1', dentista_id: 'd1', porcentagem: 45 },
              { id: 'c2', procedimento_id: 'p-missing', dentista_id: 'd-missing', porcentagem: 30 },
            ],
            error: null,
          }),
        }
      }
      if (table === 'procedimentos') {
        return {
          select: async () => ({
            data: [{ id: 'p1', nome: 'Canal' }],
            error: null,
          }),
        }
      }
      if (table === 'user_profiles') {
        return {
          select: () => ({
            eq: async () => ({
              data: [{ id: 'd1', nome: 'Dra. Ana' }],
              error: null,
            }),
          }),
        }
      }
      throw new Error(`Tabela inesperada: ${table}`)
    })

    const res = await fetchCommissions()
    expect(res.success).toBe(true)
    expect(res.data).toEqual([
      {
        id: 'c1',
        procedimento_id: 'p1',
        dentista_id: 'd1',
        porcentagem: 45,
        procedimento_nome: 'Canal',
        dentista_nome: 'Dra. Ana',
      },
      {
        id: 'c2',
        procedimento_id: 'p-missing',
        dentista_id: 'd-missing',
        porcentagem: 30,
        procedimento_nome: 'Desconhecido',
        dentista_nome: 'Desconhecido',
      },
    ])
  })

  it('setCommission rejeita porcentagem inválida ou IDs vazios antes de chamar o banco', async () => {
    expect(await setCommission({ procedimento_id: '', dentista_id: 'd1', porcentagem: 40 })).toEqual({
      success: false,
      error: 'Procedimento e dentista são obrigatórios.',
    })
    expect(await setCommission({ procedimento_id: 'p1', dentista_id: 'd1', porcentagem: -1 })).toEqual({
      success: false,
      error: 'A porcentagem deve ser um número entre 0 e 100.',
    })
    expect(await setCommission({ procedimento_id: 'p1', dentista_id: 'd1', porcentagem: 101 })).toEqual({
      success: false,
      error: 'A porcentagem deve ser um número entre 0 e 100.',
    })
    expect(mockRequireActiveClinic).not.toHaveBeenCalled()
  })

  it('setCommission persiste comissão com clinica_id via upsert', async () => {
    const upsertMock = vi.fn().mockResolvedValue({ error: null })
    mockRequireActiveClinic.mockResolvedValue({
      clinica: { id: 'clinica-1' },
      supabase: {
        from: () => ({ upsert: upsertMock }),
      },
    })

    const res = await setCommission({
      procedimento_id: 'p1',
      dentista_id: 'd1',
      porcentagem: 50,
    })

    expect(res).toEqual({ success: true })
    expect(upsertMock).toHaveBeenCalledWith(
      {
        clinica_id: 'clinica-1',
        procedimento_id: 'p1',
        dentista_id: 'd1',
        porcentagem: 50,
      },
      { onConflict: 'procedimento_id, dentista_id' }
    )
  })
})
