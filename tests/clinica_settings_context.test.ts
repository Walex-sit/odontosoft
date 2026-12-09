import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock do createServerClient e auth-guards
const mockGetUser = vi.fn()
const mockFrom = vi.fn()
const mockRpc = vi.fn()

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    rpc: mockRpc,
  })),
}))

import { fetchClinicaSettings, updateClinicaSettings } from '@/app/actions/clinica'

function createChainMock(resolvedData: any, resolvedError: any = null) {
  const chain: any = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    update: vi.fn(() => chain),
    insert: vi.fn(() => chain),
    single: vi.fn(async () => ({ data: resolvedData, error: resolvedError })),
    maybeSingle: vi.fn(async () => ({ data: resolvedData, error: resolvedError })),
  }
  return chain
}

describe('Configurações da Clínica — Contexto Super Admin e Isolamento Multi-Tenant', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('1. Super Admin com contexto ativo consegue consultar a clínica selecionada', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'sa-1', email: 'sa@odontosoft.com' } }, error: null })
    mockRpc.mockResolvedValue({
      data: [{ clinica_id: 'clinica-A', nome: 'Clínica A', status_assinatura: 'ativo', ativo: true }],
      error: null,
    })

    mockFrom.mockImplementation((table: string) => {
      if (table === 'user_profiles') {
        return createChainMock({ id: 'sa-1', role: 'super_admin', clinica_id: null, is_lifetime: true })
      }
      if (table === 'clinica_settings') {
        return createChainMock({ id: 'set-A', clinica_id: 'clinica-A', nome: 'Clínica A', cnpj: '11.111.111/0001-11' })
      }
      if (table === 'clinicas') {
        return createChainMock({ id: 'clinica-A', nome: 'Clínica A', cnpj: '11.111.111/0001-11', telefone: '11999999999', email: 'a@clinica.com', endereco: 'Rua A' })
      }
      return createChainMock(null)
    })

    const res = await fetchClinicaSettings('clinica-A')
    expect(res.success).toBe(true)
    expect(res.data?.clinica_id).toBe('clinica-A')
    expect(res.data?.nome).toBe('Clínica A')
  })

  it('2. Super Admin com contexto ativo consegue salvar alterações permitidas na clínica selecionada', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'sa-1', email: 'sa@odontosoft.com' } }, error: null })
    mockRpc.mockResolvedValue({
      data: [{ clinica_id: 'clinica-A', nome: 'Clínica A', status_assinatura: 'ativo', ativo: true }],
      error: null,
    })

    mockFrom.mockImplementation((table: string) => {
      if (table === 'user_profiles') {
        return createChainMock({ id: 'sa-1', nome: 'Super Admin', role: 'super_admin', clinica_id: null, is_lifetime: true })
      }
      if (table === 'clinicas') {
        return createChainMock({ id: 'clinica-A' })
      }
      if (table === 'clinica_settings') {
        return createChainMock({ id: 'set-A' })
      }
      return createChainMock(null)
    })

    const res = await updateClinicaSettings({
      id: 'clinica-A',
      nome: 'Clínica A Atualizada',
      target_clinica_id: 'clinica-A',
    })
    expect(res.success).toBe(true)
  })

  it('3. Super Admin sem contexto ativo não consegue consultar uma clínica arbitrária', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'sa-1' } }, error: null })
    mockRpc.mockResolvedValue({ data: [], error: null })

    mockFrom.mockImplementation((table: string) => {
      if (table === 'user_profiles') {
        return createChainMock({ id: 'sa-1', role: 'super_admin', clinica_id: null })
      }
      return createChainMock(null)
    })

    const res = await fetchClinicaSettings('clinica-B')
    expect(res.success).toBe(true)
    expect(res.data).toBeNull()
  })

  it('4. Super Admin não consegue alterar uma segunda clínica enviando outro target_clinica_id', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'sa-1' } }, error: null })
    mockRpc.mockResolvedValue({
      data: [{ clinica_id: 'clinica-A', nome: 'Clínica A', status_assinatura: 'ativo', ativo: true }],
      error: null,
    })

    mockFrom.mockImplementation((table: string) => {
      if (table === 'user_profiles') {
        return createChainMock({ id: 'sa-1', nome: 'Super Admin', role: 'super_admin', clinica_id: null, is_lifetime: true })
      }
      return createChainMock(null)
    })

    const res = await updateClinicaSettings({
      id: 'clinica-B',
      nome: 'Tentativa IDOR',
      target_clinica_id: 'clinica-B',
    })
    expect(res.success).toBe(false)
    expect(res.error).toContain('Acesso negado')
  })

  it('5. Administrador da clínica consegue consultar e alterar sua própria clínica, ignorando targetClinicaId arbitrário', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'admin-1' } }, error: null })

    mockFrom.mockImplementation((table: string) => {
      if (table === 'user_profiles') {
        return createChainMock({ id: 'admin-1', nome: 'Admin', role: 'admin_clinica', clinica_id: 'clinica-A', is_lifetime: false })
      }
      if (table === 'clinicas') {
        return createChainMock({
          id: 'clinica-A',
          nome: 'Clínica A',
          status_assinatura: 'ativo',
          trial_ends_at: null,
          ativo: true,
        })
      }
      if (table === 'clinica_settings') {
        return createChainMock({ id: 'set-A', clinica_id: 'clinica-A', nome: 'Clínica A' })
      }
      return createChainMock(null)
    })

    const fetchRes = await fetchClinicaSettings('clinica-B-tentativa')
    expect(fetchRes.success).toBe(true)
    expect(fetchRes.data?.clinica_id).toBe('clinica-A')

    const updateRes = await updateClinicaSettings({
      id: 'clinica-B-tentativa',
      nome: 'Clínica A Nova',
      target_clinica_id: 'clinica-B-tentativa',
    })
    expect(updateRes.success).toBe(true)
  })

  it('6. Perfil sem permissão (dentista) é bloqueado ao tentar atualizar configurações da clínica', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'dent-1' } }, error: null })

    mockFrom.mockImplementation((table: string) => {
      if (table === 'user_profiles') {
        return createChainMock({ id: 'dent-1', nome: 'Dentista', role: 'dentista', clinica_id: 'clinica-A', is_lifetime: false })
      }
      if (table === 'clinicas') {
        return createChainMock({
          id: 'clinica-A',
          nome: 'Clínica A',
          status_assinatura: 'ativo',
          trial_ends_at: null,
          ativo: true,
        })
      }
      return createChainMock(null)
    })

    const res = await updateClinicaSettings({
      id: 'clinica-A',
      nome: 'Tentativa Dentista',
    })
    expect(res.success).toBe(false)
    expect(res.error).toContain('Apenas administradores')
  })
})
