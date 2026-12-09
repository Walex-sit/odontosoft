import * as fs from 'fs'
import * as path from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('../app/lib/rbac', () => ({
  checkServerAuth: async () => {
    const { createServerClient } = await import('@/app/lib/supabase/server')
    const supabase = await createServerClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (error || !user) {
      throw new Error('Não autorizado.')
    }
    return {
      user,
      profile: { id: user.id, nome: 'Teste', role: 'dentista', clinica_id: 'clinica-1' },
      supabase,
    }
  },
}))

const {
  mockGetUser,
  mockFrom,
  mockSelect,
  mockEq,
  mockOrder,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockSelect: vi.fn(),
  mockEq: vi.fn(),
  mockOrder: vi.fn(),
}))

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  })),
}))

vi.mock('@/app/lib/supabase/admin', () => ({
  supabaseAdmin: {
    from: vi.fn(() => {
      throw new Error('supabaseAdmin não deve ser utilizado em getConformidadeConsentimentos')
    }),
    rpc: vi.fn(() => {
      throw new Error('supabaseAdmin.rpc não deve ser utilizado em getConformidadeConsentimentos')
    }),
  },
}))

vi.mock('@/app/lib/logger', () => ({
  logAction: vi.fn(),
}))

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: vi.fn(),
  resolveAuthorizedClinicId: vi.fn(),
}))

import { getConformidadeConsentimentos } from '../app/actions/pacientes'

describe('vw_conformidade_consentimentos — migration incremental e compatibilidade da aplicação', () => {
  const migrationPath = path.join(
    process.cwd(),
    'supabase',
    'migrations',
    '20261205000001_fix_vw_conformidade_consentimentos_security_invoker.sql'
  )

  beforeEach(() => {
    vi.clearAllMocks()

    mockOrder.mockResolvedValue({
      data: [
        {
          paciente_id: 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
          paciente_nome: 'Paciente Fictício',
          clinica_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          tipo_termo: 'LGPD',
          versao_termo: '1.0',
          consentimento_id: 'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a4a4',
          status: 'ativo',
          manifestado_em: '2026-12-01T10:00:00Z',
          revogado_em: null,
          meio: 'eletronico_interno',
          responsavel_nome: null,
          responsavel_tipo: 'proprio_paciente',
          finalidades: { tratamento: true },
          possui_evidencia: false,
          registrado_em: '2026-12-01T10:00:00Z',
        },
      ],
      error: null,
    })

    mockEq.mockReturnValue({ order: mockOrder })
    mockSelect.mockReturnValue({ eq: mockEq })
    mockFrom.mockReturnValue({ select: mockSelect })
  })

  it('migration ativa security_invoker = true e aplica privilégio mínimo sem recriar a view', () => {
    const sql = fs.readFileSync(migrationPath, 'utf-8')

    expect(sql).toMatch(/ALTER\s+VIEW\s+public\.vw_conformidade_consentimentos\s+SET\s*\(\s*security_invoker\s*=\s*true\s*\)\s*;/i)
    expect(sql).toMatch(/REVOKE\s+ALL\s+ON\s+TABLE\s+public\.vw_conformidade_consentimentos\s+FROM\s+PUBLIC\s*;/i)
    expect(sql).toMatch(/REVOKE\s+ALL\s+ON\s+TABLE\s+public\.vw_conformidade_consentimentos\s+FROM\s+anon\s*;/i)
    expect(sql).toMatch(/REVOKE\s+ALL\s+ON\s+TABLE\s+public\.vw_conformidade_consentimentos\s+FROM\s+authenticated\s*;/i)
    expect(sql).toMatch(/GRANT\s+SELECT\s+ON\s+TABLE\s+public\.vw_conformidade_consentimentos\s+TO\s+authenticated\s*;/i)

    expect(sql).not.toMatch(/CREATE\s+(OR\s+REPLACE\s+)?VIEW/i)
    expect(sql).not.toMatch(/\bservice_role\b.*\b(GRANT|REVOKE)\b|\b(GRANT|REVOKE)\b.*\bservice_role\b/i)
    expect(sql).not.toMatch(/OWNER\s+TO/i)
  })

  it('getConformidadeConsentimentos rejeita chamada sem sessão autenticada', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: null,
    })

    const result = await getConformidadeConsentimentos('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1')

    expect(result).toEqual({
      success: false,
      error: 'Não autorizado.',
    })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('getConformidadeConsentimentos consulta a view usando createServerClient(), filtro por paciente_id e ordenação por registrado_em', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: '11111111-1111-1111-1111-111111111111',
          email: 'usuario@ficticio.local',
        },
      },
      error: null,
    })

    const pacienteId = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'
    const result = await getConformidadeConsentimentos(pacienteId)

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data).toHaveLength(1)
      expect(result.data[0].paciente_id).toBe(pacienteId)
    }

    expect(mockFrom).toHaveBeenCalledWith('vw_conformidade_consentimentos')
    expect(mockSelect).toHaveBeenCalledWith('*')
    expect(mockEq).toHaveBeenCalledWith('paciente_id', pacienteId)
    expect(mockOrder).toHaveBeenCalledWith('registrado_em', { ascending: false })
  })
})
