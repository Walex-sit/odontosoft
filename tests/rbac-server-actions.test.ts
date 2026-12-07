import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('server-only', () => ({}))

const mockCheckServerAuth = vi.fn()
const mockRequireActiveClinic = vi.fn()

vi.mock('@/app/lib/rbac', () => ({
  checkServerAuth: (...args: any[]) => mockCheckServerAuth(...args),
}))

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: (...args: any[]) => mockRequireActiveClinic(...args),
  resolveAuthorizedClinicId: vi.fn().mockResolvedValue({ clinicaId: 'clinica-1', error: null }),
}))

vi.mock('@/app/lib/logger', () => ({
  logAction: vi.fn(),
  LogAction: {},
}))

vi.mock('@/app/lib/supabase/admin', () => ({
  supabaseAdmin: { rpc: vi.fn() },
}))

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: vi.fn(),
}))

vi.mock('@/app/lib/date-sao-paulo', () => ({
  getTodaySaoPaulo: () => '2026-12-06',
  getMonthBoundsSaoPaulo: () => ({ start: '2026-12-01', end: '2026-12-31' }),
  getDateRangeBoundsSaoPaulo: () => ({ start: '2026-11-06', end: '2026-12-06' }),
}))

vi.mock('@/app/lib/financeiro-utils', () => ({
  STATUS_RECEITA_PAGA: 'pago',
  isReceitaPaga: () => false,
  calcularReceitaRecebida: () => 0,
  calcularProducaoTotal: () => 0,
}))

vi.mock('@/app/lib/agenda-status', () => ({
  AGENDA_STATUS: { AGENDADA: 'agendada', CANCELADO: 'cancelado' },
}))

vi.mock('@/app/lib/disponibilidade-validation', () => ({
  validateDisponibilidadeSlot: () => ({ valid: true }),
  hasAgendamentoConflict: () => false,
}))

vi.mock('../app/lib/rbac', () => ({
  checkServerAuth: (...args: any[]) => mockCheckServerAuth(...args),
}))

vi.mock('../app/lib/auth-guards', () => ({
  requireActiveClinic: (...args: any[]) => mockRequireActiveClinic(...args),
  resolveAuthorizedClinicId: vi.fn().mockResolvedValue({ clinicaId: 'clinica-1', error: null }),
}))

vi.mock('../app/lib/logger', () => ({
  logAction: vi.fn(),
  LogAction: {},
}))

vi.mock('../app/lib/supabase/admin', () => ({
  supabaseAdmin: { rpc: vi.fn() },
}))

import { fetchProntuarios, criarProntuario } from '../app/actions/prontuarios'
import { fetchLancamentosFinanceiros } from '../app/actions/financeiro'
import { fetchPatients } from '../app/actions/pacientes'
import { createAgendamento } from '../app/actions/agenda'

function mockRole(role: string) {
  const fromMock = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockResolvedValue({ data: [], error: null }),
    gte: vi.fn().mockReturnThis(),
    lte: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    single: vi.fn().mockResolvedValue({ data: { clinica_id: 'clinica-1' }, error: null }),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    insert: vi.fn().mockReturnThis(),
  })

  mockCheckServerAuth.mockImplementation(async (allowedRoles?: string[]) => {
    if (allowedRoles && !allowedRoles.includes(role)) {
      throw new Error(`Acesso negado: Perfil '${role}' sem permissão para esta operação.`)
    }
    return {
      user: { id: 'user-1', email: 'user@clinica.local' },
      profile: { id: 'user-1', nome: 'Usuário Teste', role, clinica_id: 'clinica-1' },
      supabase: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }) },
        from: fromMock,
      },
    }
  })

  return fromMock
}

describe('RBAC Server Actions — Proteção por papel no servidor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireActiveClinic.mockResolvedValue({ clinicaId: 'clinica-1', userId: 'user-1' })
  })

  it('1. recepcao tentando consultar prontuários é bloqueada antes de acessar os dados', async () => {
    const fromMock = mockRole('recepcao')
    const res = await fetchProntuarios()
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toContain('Acesso negado')
    expect(fromMock).not.toHaveBeenCalled()
  })

  it('2. financeiro tentando consultar prontuários é bloqueado antes de acessar os dados', async () => {
    const fromMock = mockRole('financeiro')
    const res = await fetchProntuarios()
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toContain('Acesso negado')
    expect(fromMock).not.toHaveBeenCalled()
  })

  it('3. dentista consultando prontuários da própria clínica é permitido', async () => {
    const fromMock = mockRole('dentista')
    const res = await fetchProntuarios()
    expect(res.success).toBe(true)
    expect(fromMock).toHaveBeenCalledWith('prontuarios')
  })

  it('4. dentista acessando financeiro é bloqueado antes de acessar os dados', async () => {
    const fromMock = mockRole('dentista')
    const res = await fetchLancamentosFinanceiros({
      periodo: 'este_mes',
      status: 'todos',
      profissionalId: 'todos',
      busca: '',
    })
    expect(res.success).toBe(false)
    expect(res.error).toContain('Acesso negado')
    expect(fromMock).not.toHaveBeenCalled()
  })

  it('5. financeiro acessando financeiro da própria clínica é permitido', async () => {
    const fromMock = mockRole('financeiro')
    const res = await fetchLancamentosFinanceiros({
      periodo: 'este_mes',
      status: 'todos',
      profissionalId: 'todos',
      busca: '',
    })
    expect(res.success).toBe(true)
    expect(fromMock).toHaveBeenCalled()
  })

  it('6. recepcao utilizando pacientes e agenda autorizados é permitida', async () => {
    const fromMock = mockRole('recepcao')
    const resPacientes = await fetchPatients()
    expect(resPacientes.success).toBe(true)
    expect(fromMock).toHaveBeenCalledWith('pacientes')

    const resAgenda = await createAgendamento({
      paciente_id: 'pac-1',
      dentista_id: 'dent-1',
      data_consulta: '2026-12-10',
      hora_consulta: '10:00',
    })
    expect(resAgenda.success).toBe(true)
    expect(fromMock).toHaveBeenCalledWith('agendamentos')
  })

  it('7. financeiro tentando acessar pacientes ou agenda é bloqueado antes de acessar os dados', async () => {
    const fromMock = mockRole('financeiro')
    const resPacientes = await fetchPatients()
    expect(resPacientes.success).toBe(false)
    if (!resPacientes.success) expect(resPacientes.error).toContain('Acesso negado')

    const resAgenda = await createAgendamento({
      paciente_id: 'pac-1',
      dentista_id: 'dent-1',
      data_consulta: '2026-12-10',
      hora_consulta: '10:00',
    })
    expect(resAgenda.success).toBe(false)
    expect(resAgenda.error).toContain('Acesso negado')
    expect(fromMock).not.toHaveBeenCalled()
  })

  it('8. recepcao tentando criar prontuário diretamente é bloqueada', async () => {
    const fromMock = mockRole('recepcao')
    const res = await criarProntuario({
      paciente_id: 'pac-1',
      descricao: 'Tentativa não autorizada',
    })
    expect(res.success).toBe(false)
    expect(res.error).toContain('Acesso negado')
    expect(fromMock).not.toHaveBeenCalled()
  })
})
