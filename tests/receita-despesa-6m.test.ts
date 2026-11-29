import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  buildSixMonthWindow,
  resolveDespesaYearMonth,
  aggregateReceitaDespesa6Meses,
} from '@/app/lib/receita-despesa-utils'

// ─── Mocks para testar validação de papel na Server Action ────────────────────

let currentRole: string = 'admin_clinica'
const fromSpy = vi.fn()

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: async () => ({
    user: { id: 'u1', email: 'u1@clinica.test' },
    profile: {
      id: 'u1',
      nome: 'Usuário Teste',
      role: currentRole,
      clinica_id: 'clinica-1',
      is_lifetime: false,
    },
    clinica: {
      id: 'clinica-1',
      nome: 'Clínica Teste',
      status_assinatura: 'ativo',
      trial_ends_at: null,
      ativo: true,
    },
    supabase: {
      from: (table: string) => {
        fromSpy(table)
        const empty: {
          select: () => typeof empty
          in: () => typeof empty
          gte: () => typeof empty
          lte: () => typeof empty
          or: () => typeof empty
          then: (resolve: (v: { data: unknown[]; error: null }) => void) => void
        } = {
          select: () => empty,
          in: () => empty,
          gte: () => empty,
          lte: () => empty,
          or: () => empty,
          then: (resolve: (v: { data: unknown[]; error: null }) => void) =>
            resolve({ data: [], error: null }),
        }
        return empty
      },
    },
  }),
}))

describe('Etapa 3 — Receita × Despesa (6 meses): janela e agregação', () => {
  it('buildSixMonthWindow gera exatamente 6 meses consecutivos virando ano se necessário', () => {
    const w = buildSixMonthWindow(2026, 2) // Março 2026 (0-indexed = 2) → Out/25..Mar/26
    expect(w.months.map((m) => m.yearMonth)).toEqual([
      '2025-10',
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
    ])
    expect(w.months.map((m) => m.label)).toEqual([
      'Out/25',
      'Nov/25',
      'Dez/25',
      'Jan/26',
      'Fev/26',
      'Mar/26',
    ])
    expect(w.windowStartDate).toBe('2025-10-01')
    expect(w.windowEndDate).toBe('2026-03-31')
  })

  it('preenche meses sem lançamento com 0 e sinaliza hasAnyData = false quando tudo é 0', () => {
    const res = aggregateReceitaDespesa6Meses(2026, 10, [], [], [])
    expect(res.series).toHaveLength(6)
    expect(res.series.every((p) => p.receitas === 0 && p.despesas === 0)).toBe(true)
    expect(res.totalReceitas6m).toBe(0)
    expect(res.totalDespesas6m).toBe(0)
    expect(res.hasAnyData).toBe(false)
  })

  it('resolveDespesaYearMonth usa data_pagamento e faz fallback para data_vencimento e created_at', () => {
    expect(
      resolveDespesaYearMonth({
        valor: 100,
        status: 'pago',
        data_pagamento: '2026-10-05',
        data_vencimento: '2026-09-28',
        created_at: '2026-09-01T12:00:00.000Z',
      }),
    ).toBe('2026-10')

    // Fallback para data_vencimento quando data_pagamento é nulo
    expect(
      resolveDespesaYearMonth({
        valor: 100,
        status: 'pago',
        data_pagamento: null,
        data_vencimento: '2026-09-28',
        created_at: '2026-08-01T12:00:00.000Z',
      }),
    ).toBe('2026-09')

    // Fallback final para created_at em America/Sao_Paulo (31/08 22h BRT = 01/09 01h UTC → 2026-08)
    expect(
      resolveDespesaYearMonth({
        valor: 100,
        status: 'pago',
        data_pagamento: null,
        data_vencimento: null,
        created_at: '2026-09-01T01:00:00.000Z',
      }),
    ).toBe('2026-08')
  })

  it('agrega receitas pagas + procedimentos em America/Sao_Paulo e despesas pagas ignorando pendentes', () => {
    const res = aggregateReceitaDespesa6Meses(
      2026,
      10, // Jun/26..Nov/26
      [
        { valor: 500, status: 'pago', created_at: '2026-10-10T12:00:00.000Z' },
        // 30/11 às 22h BRT (01/12 01h UTC) → entra em Nov/26!
        { valor: 250, status: 'recebido', created_at: '2026-12-01T01:00:00.000Z' },
        // Pendente, ativo (prescrição) e cancelado não devem somar
        { valor: 999, status: 'pendente', created_at: '2026-11-10T12:00:00.000Z' },
        { valor: 0, status: 'ativo', created_at: '2026-11-10T12:00:00.000Z' },
        { valor: 888, status: null, created_at: '2026-11-10T12:00:00.000Z' },
      ],
      [
        { valor_cobrado: 350, data_realizacao: '2026-11-15T15:00:00.000Z' },
      ],
      [
        { valor: 120, status: 'pago', data_pagamento: '2026-10-20', data_vencimento: '2026-10-10' },
        { valor: 80, status: 'paga', data_pagamento: null, data_vencimento: '2026-11-05' },
        { valor: 400, status: 'pendente', data_pagamento: null, data_vencimento: '2026-11-05' }, // ignora pendente
      ],
    )

    expect(res.hasAnyData).toBe(true)
    expect(res.totalReceitas6m).toBe(1100) // 500 + 250 + 350
    expect(res.totalDespesas6m).toBe(200) // 120 + 80

    const out = res.series.find((p) => p.yearMonth === '2026-10')
    const nov = res.series.find((p) => p.yearMonth === '2026-11')
    const jun = res.series.find((p) => p.yearMonth === '2026-06')

    expect(out).toEqual({ yearMonth: '2026-10', label: 'Out/26', receitas: 500, despesas: 120 })
    expect(nov).toEqual({ yearMonth: '2026-11', label: 'Nov/26', receitas: 600, despesas: 80 })
    expect(jun).toEqual({ yearMonth: '2026-06', label: 'Jun/26', receitas: 0, despesas: 0 })
  })
})

describe('Etapa 3 — Validação de papel em fetchReceitaDespesa6Meses', () => {
  beforeEach(() => {
    fromSpy.mockClear()
  })

  it('bloqueia dentista e recepcao ANTES de consultar o banco', async () => {
    const { fetchReceitaDespesa6Meses } = await import('@/app/actions/dashboard-receita-despesa')

    for (const deniedRole of ['dentista', 'recepcao']) {
      currentRole = deniedRole
      const res = await fetchReceitaDespesa6Meses(2026, 10)
      expect(res.success).toBe(false)
      expect(fromSpy).not.toHaveBeenCalled()
    }
  })

  it('permite admin_clinica, admin, super_admin e financeiro', async () => {
    const { fetchReceitaDespesa6Meses } = await import('@/app/actions/dashboard-receita-despesa')

    for (const allowedRole of ['admin_clinica', 'admin', 'super_admin', 'financeiro']) {
      fromSpy.mockClear()
      currentRole = allowedRole
      const res = await fetchReceitaDespesa6Meses(2026, 10)
      expect(res.success).toBe(true)
      expect(res.data?.series).toHaveLength(6)
      expect(fromSpy).toHaveBeenCalledTimes(3)
    }
  })
})
