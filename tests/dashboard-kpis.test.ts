import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AGENDA_STATUS } from '@/app/lib/agenda-status'
import {
  getMonthBoundsSaoPaulo,
  getSaoPauloYearMonth,
} from '@/app/lib/date-sao-paulo'
import {
  calcVariacao,
  calcComparecimento,
  aggregateAReceber,
  aggregateComparecimento,
} from '@/app/lib/dashboard-kpis-utils'
import {
  calcularReceitaRecebida,
  calcularProducaoTotal,
} from '@/app/lib/financeiro-utils'

// ─── Mocks para testar a consistência entre Dashboard KPI e Financeiro ───────

const mockState = {
  receitas: [] as Array<Record<string, unknown>>,
  procedimentos_realizados: [] as Array<Record<string, unknown>>,
  procedimentos: [] as Array<Record<string, unknown>>,
  despesas: [] as Array<Record<string, unknown>>,
  agendamentos: [] as Array<Record<string, unknown>>,
  pacientes: [] as Array<Record<string, unknown>>,
  user_profiles: [] as Array<Record<string, unknown>>,
}

function createMockQuery(table: keyof typeof mockState) {
  let rows = [...mockState[table]] as Array<Record<string, unknown>>

  const builder: any = {
    select: () => builder,
    order: () => builder,
    eq: (col: string, val: unknown) => {
      rows = rows.filter((r) => r[col] === val)
      return builder
    },
    neq: (col: string, val: unknown) => {
      rows = rows.filter((r) => r[col] !== val)
      return builder
    },
    in: (col: string, vals: unknown[]) => {
      rows = rows.filter((r) => vals.includes(r[col]))
      return builder
    },
    gt: (col: string, val: number) => {
      rows = rows.filter((r) => Number(r[col] ?? 0) > val)
      return builder
    },
    gte: (col: string, val: string) => {
      rows = rows.filter((r) => String(r[col] ?? '') >= val)
      return builder
    },
    lte: (col: string, val: string) => {
      rows = rows.filter((r) => String(r[col] ?? '') <= val)
      return builder
    },
    lt: (col: string, val: string) => {
      rows = rows.filter((r) => String(r[col] ?? '') < val)
      return builder
    },
    single: async () => ({ data: rows[0] ?? null, error: null }),
    then: (resolve: (value: { data: unknown[]; count: number; error: null }) => void) =>
      resolve({ data: rows, count: rows.length, error: null }),
  }

  return builder
}

const mockSupabaseClient = {
  auth: {
    getUser: async () => ({
      data: { user: { id: 'user-admin-1', email: 'admin@clinica.test' } },
      error: null,
    }),
  },
  from: (table: string) => {
    if (table in mockState) {
      return createMockQuery(table as keyof typeof mockState)
    }
    const emptyBuilder: any = {
      select: () => emptyBuilder,
      order: () => emptyBuilder,
      eq: () => emptyBuilder,
      single: async () => ({ data: null, error: null }),
      then: (resolve: (v: { data: unknown[]; count: number; error: null }) => void) =>
        resolve({ data: [], count: 0, error: null }),
    }
    return emptyBuilder
  },
}

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: async () => mockSupabaseClient,
}))

const mockAuthContext = {
  user: { id: 'user-admin-1', email: 'admin@clinica.test' },
  profile: {
    id: 'user-admin-1',
    nome: 'Admin Clínica',
    role: 'admin_clinica',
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
  supabase: mockSupabaseClient,
}

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: async () => mockAuthContext,
  checkServerAuth: async () => mockAuthContext,
}))

// ─────────────────────────────────────────────────────────────────────────────
// Testes unitários das fórmulas dos 4 KPIs do Dashboard (Blocos C e D)
// ─────────────────────────────────────────────────────────────────────────────

describe('KPI — calcVariacao (Receita e Pacientes Novos)', () => {
  it('retorna null quando anterior = 0 (sem base de comparação)', () => {
    expect(calcVariacao(500, 0)).toBeNull()
    expect(calcVariacao(0, 0)).toBeNull()
  })

  it('retorna 0 quando atual = anterior', () => {
    expect(calcVariacao(1000, 1000)).toBe(0)
  })

  it('retorna percentual positivo e negativo corretamente', () => {
    expect(calcVariacao(1500, 1000)).toBe(50)
    expect(calcVariacao(500, 1000)).toBe(-50)
    expect(calcVariacao(0, 1000)).toBe(-100)
  })
})

describe('KPI — calcComparecimento e AGENDA_STATUS', () => {
  const TODAY = '2026-11-28'

  it('retorna null quando não há base (atendidos + faltas = 0) — NUNCA 0%', () => {
    expect(calcComparecimento(0, 0)).toBeNull()
  })

  it('exclui consultas na data de hoje e futuras (>= todayISO)', () => {
    const res = aggregateComparecimento(
      [
        { data_consulta: '2026-11-27', status: AGENDA_STATUS.ATENDIDO },
        { data_consulta: '2026-11-28', status: AGENDA_STATUS.ATENDIDO }, // hoje — ignora
        { data_consulta: '2026-11-29', status: AGENDA_STATUS.ATENDIDO }, // futura — ignora
      ],
      TODAY,
    )
    expect(res).toEqual({ percentual: 100, atendidos: 1, faltas: 0 })
  })

  it('CONFIRMADO, AGENDADO e ESPERA da Agenda NÃO contam como atendido', () => {
    const res = aggregateComparecimento(
      [
        { data_consulta: '2026-11-10', status: AGENDA_STATUS.CONFIRMADO },
        { data_consulta: '2026-11-11', status: AGENDA_STATUS.AGENDADO },
        { data_consulta: '2026-11-12', status: AGENDA_STATUS.ESPERA },
      ],
      TODAY,
    )
    expect(res).toEqual({ percentual: null, atendidos: 0, faltas: 0 })
  })

  it('exclui AGENDA_STATUS.CANCELADO e status = null, reconhecendo apenas strings reais da Agenda', () => {
    const res = aggregateComparecimento(
      [
        { data_consulta: '2026-11-05', status: AGENDA_STATUS.ATENDIDO },
        { data_consulta: '2026-11-06', status: AGENDA_STATUS.CANCELADO },
        { data_consulta: '2026-11-07', status: AGENDA_STATUS.CONFIRMADO },
        { data_consulta: '2026-11-08', status: null },
      ],
      TODAY,
    )
    expect(res).toEqual({ percentual: 100, atendidos: 1, faltas: 0 })
  })
})

describe('KPI — aggregateAReceber (todas as pendentes até hoje + divisão mensal)', () => {
  it('soma todas as receitas pendentes até hoje, separa mês atual vs anteriores e ignora null/ativo', () => {
    const novBounds = getMonthBoundsSaoPaulo(2026, 10) // Novembro 2026
    const res = aggregateAReceber(
      [
        { valor: 300, status: 'pendente', created_at: '2026-10-15T14:00:00.000Z' }, // mês anterior
        { valor: 200, status: 'em_aberto', created_at: '2026-11-10T14:00:00.000Z' }, // deste mês
        { valor: 150, status: 'vencido', created_at: '2026-11-30T22:00:00-03:00' }, // 22h último dia BRT → Nov!
        { valor: 999, status: null, created_at: '2026-11-12T12:00:00.000Z' }, // null não conta
        { valor: 500, status: 'ativo', created_at: '2026-11-12T12:00:00.000Z' }, // prescrição não conta
        { valor: 400, status: 'pago', created_at: '2026-11-12T12:00:00.000Z' }, // paga não conta
        { valor: 0, status: 'pendente', created_at: '2026-11-12T12:00:00.000Z' }, // valor 0 não conta
      ],
      novBounds.startISO,
      novBounds.endISO,
    )

    expect(res).toEqual({
      aReceber: 650,
      count: 3,
      desteMes: 350,
      mesesAnteriores: 300,
    })
  })
})

describe('Fuso America/Sao_Paulo — fronteira às 22h do último dia do mês', () => {
  it('lançamento em 30/11 às 22:00 BRT (01/12 01:00 UTC) pertence a Novembro e NÃO a Dezembro', () => {
    const nov = getMonthBoundsSaoPaulo(2026, 10) // Novembro (0-indexed = 10)
    const dez = getMonthBoundsSaoPaulo(2026, 11) // Dezembro (0-indexed = 11)
    const lancamentoISO = '2026-12-01T01:00:00.000Z' // 2026-11-30 22:00:00-03:00

    expect(lancamentoISO >= nov.startISO && lancamentoISO <= nov.endISO).toBe(true)
    expect(lancamentoISO >= dez.startISO && lancamentoISO <= dez.endISO).toBe(false)
    expect(getSaoPauloYearMonth(lancamentoISO)).toBe('2026-11')
  })
})

describe('Consistência Dashboard KPI × Módulo Financeiro — mesmo mês, mesmo total', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Fixa "hoje" em 28/11/2026 23:00 BRT (= 29/11 02:00 UTC)
    vi.setSystemTime(new Date('2026-11-28T23:00:00-03:00'))

    mockState.receitas = [
      // Pago dentro do mês
      {
        id: 'r1',
        valor: 450,
        status: 'pago',
        created_at: '2026-11-10T15:00:00.000Z',
        descricao: 'Clareamento',
        profissional_id: null,
        tipo_receituario: 'Estética',
        observacoes: 'Pix',
      },
      // Pago às 22h do último dia do mês anterior (31/10 22h BRT = 01/11 01h UTC) -> OUTUBRO!
      {
        id: 'r-out-late',
        valor: 999,
        status: 'pago',
        created_at: '2026-11-01T01:00:00.000Z',
        descricao: 'Lançamento Outubro 22h BRT',
        profissional_id: null,
        tipo_receituario: 'Geral',
        observacoes: 'Pix',
      },
      // Pendente no mês (entra em A Receber, não entra em Receita do mês)
      {
        id: 'r2',
        valor: 300,
        status: 'pendente',
        created_at: '2026-11-15T12:00:00.000Z',
        descricao: 'Parcela',
        profissional_id: null,
        tipo_receituario: 'Ortodontia',
        observacoes: 'Boleto',
      },
      // Prescrição clínica (status ativo, valor 0) -> ignorada
      {
        id: 'r3',
        valor: 0,
        status: 'ativo',
        created_at: '2026-11-18T12:00:00.000Z',
        descricao: null,
        profissional_id: null,
        tipo_receituario: 'simples',
        observacoes: '',
      },
    ]

    mockState.procedimentos_realizados = [
      {
        id: 'p1',
        valor_cobrado: 350,
        comissao_gerada: 140,
        data_realizacao: '2026-11-20T18:00:00.000Z',
        created_at: '2026-11-20T18:00:00.000Z',
        dentista_id: null,
        procedimento_id: null,
        paciente_id: null,
      },
    ]

    mockState.agendamentos = []
    mockState.pacientes = []
    mockState.user_profiles = [
      {
        id: 'user-admin-1',
        nome: 'Admin Clínica',
        role: 'admin_clinica',
        clinica_id: 'clinica-1',
      },
    ]
  })

  it('fetchDashboardKpis e fetchLancamentosFinanceiros (este_mes) retornam o mesmo total de receita', async () => {
    const { fetchDashboardKpis } = await import('@/app/actions/dashboard-kpis')
    const { fetchLancamentosFinanceiros } = await import('@/app/actions/financeiro')

    const [kpiRes, finRes] = await Promise.all([
      fetchDashboardKpis(2026, 10), // Novembro 2026 (0-indexed = 10)
      fetchLancamentosFinanceiros({
        periodo: 'este_mes',
        status: 'todos',
        profissionalId: 'todos',
        busca: '',
      }),
    ])

    expect(kpiRes.success).toBe(true)
    expect(finRes.success).toBe(true)
    // 450 (receita paga Nov); r-out-late (999) fica em Outubro; procedimento (350) fica em Produção!
    expect(kpiRes.receitaMes?.receitaMes).toBe(450)
    expect(finRes.kpis.totalRecebido).toBe(450)
    expect(finRes.kpis.producaoTotal).toBe(350)
    expect(kpiRes.receitaMes?.receitaMes).toBe(finRes.kpis.totalRecebido)

    // Confirma que calcularReceitaRecebida produz o mesmo valor puro
    expect(
      calcularReceitaRecebida([{ valor: 450, status: 'pago' }]),
    ).toBe(450)

    vi.useRealTimers()
  })

  it('procedimento de R$ 200 + pagamento de R$ 200 resulta em receita de R$ 200 (sem duplicação)', () => {
    const receita = calcularReceitaRecebida([{ valor: 200, status: 'pago' }])
    const producao = calcularProducaoTotal([{ valor_cobrado: 200 }])
    expect(receita).toBe(200)
    expect(producao).toBe(200)
  })

  it('apenas receitas pagas (pago/recebido/concluido) contam; pendente, receituário ativo e valor 0 são ignorados', () => {
    const receita = calcularReceitaRecebida([
      { valor: 100, status: 'pago' },
      { valor: 150, status: 'recebido' },
      { valor: 50, status: 'concluido' },
      { valor: 300, status: 'pendente' },
      { valor: 200, status: 'ativo' },
      { valor: 0, status: 'pago' },
      { valor: 0, status: 'ativo' },
      { valor: 120, status: null },
    ])
    expect(receita).toBe(300)
  })

  it('produção clínica (procedimentos_realizados) é calculada à parte e nunca somada à receita', () => {
    const producao = calcularProducaoTotal([
      { valor_cobrado: 350 },
      { valor_cobrado: 200 },
      { valor_cobrado: null },
    ])
    const receitaSemPagamentos = calcularReceitaRecebida([])
    expect(producao).toBe(550)
    expect(receitaSemPagamentos).toBe(0)
  })
})
