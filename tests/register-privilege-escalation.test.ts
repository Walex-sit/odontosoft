import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockGetUser,
  mockValidarEConsumirCodigoOtp,
  mockUserProfilesSelectMaybeSingle,
  mockUserProfilesUpdate,
  mockUserProfilesUpsert,
  mockClinicasInsert,
  mockClinicasSelect,
  mockClinicaSettingsInsert,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockValidarEConsumirCodigoOtp: vi.fn(),
  mockUserProfilesSelectMaybeSingle: vi.fn(),
  mockUserProfilesUpdate: vi.fn(),
  mockUserProfilesUpsert: vi.fn(),
  mockClinicasInsert: vi.fn(),
  mockClinicasSelect: vi.fn(),
  mockClinicaSettingsInsert: vi.fn(),
}))

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}))

vi.mock('@/app/actions/validation-code', () => ({
  validarEConsumirCodigoOtp: mockValidarEConsumirCodigoOtp,
}))

vi.mock('@/app/lib/validations/register', async () => {
  return await import('../app/lib/validations/register')
})

vi.mock('@/app/lib/supabase/admin', () => ({
  supabaseAdmin: {
    from: vi.fn((table: string) => {
      if (table === 'user_profiles') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: mockUserProfilesSelectMaybeSingle,
            })),
          })),
          update: mockUserProfilesUpdate,
          upsert: mockUserProfilesUpsert,
        }
      }

      if (table === 'clinicas') {
        return {
          select: mockClinicasSelect,
          insert: mockClinicasInsert,
          delete: vi.fn(() => ({ eq: vi.fn(async () => ({ error: null })) })),
        }
      }

      if (table === 'clinica_settings') {
        return {
          insert: mockClinicaSettingsInsert,
          delete: vi.fn(() => ({ eq: vi.fn(async () => ({ error: null })) })),
        }
      }

      throw new Error(`Tabela inesperada no mock: ${table}`)
    }),
  },
}))

import { registrarNovaClinica } from '../app/actions/register'

describe('registrarNovaClinica — proteção contra autopromoção e vínculo duplicado', () => {
  const validPayload = {
    nomeClinica: 'Clínica Odonto Teste',
    codigoOtp: '123456',
  }

  beforeEach(() => {
    vi.clearAllMocks()

    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: '11111111-1111-1111-1111-111111111111',
          email: 'usuario@clinica.com',
        },
      },
      error: null,
    })

    mockValidarEConsumirCodigoOtp.mockResolvedValue({ success: true })

    mockUserProfilesUpdate.mockReturnValue({
      eq: vi.fn(async () => ({ error: null })),
    })
    mockUserProfilesUpsert.mockResolvedValue({ error: null })
    mockClinicasInsert.mockResolvedValue({ error: null })
    mockClinicaSettingsInsert.mockResolvedValue({ error: null })

    mockClinicasSelect.mockImplementation(() => {
      const chain = {
        ilike: vi.fn(() => chain),
        neq: vi.fn(() => chain),
        limit: vi.fn(async () => ({ data: [], error: null })),
      }
      return chain
    })
  })

  it('Cenário A: nega autopromoção para usuário com papel dentista já vinculado a uma clínica', async () => {
    mockUserProfilesSelectMaybeSingle.mockResolvedValue({
      data: {
        id: '11111111-1111-1111-1111-111111111111',
        clinica_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        role: 'dentista',
      },
      error: null,
    })

    const result = await registrarNovaClinica(validPayload)

    expect(result.success).toBe(false)
    expect(result.error).toMatch(/já está vinculada a uma clínica/i)
    expect(mockUserProfilesUpdate).not.toHaveBeenCalled()
    expect(mockUserProfilesUpsert).not.toHaveBeenCalled()
    expect(mockClinicasInsert).not.toHaveBeenCalled()
    expect(mockValidarEConsumirCodigoOtp).not.toHaveBeenCalled()
  })

  it('Cenário B: nega autopromoção para usuário com papel recepcao já vinculado a uma clínica', async () => {
    mockUserProfilesSelectMaybeSingle.mockResolvedValue({
      data: {
        id: '11111111-1111-1111-1111-111111111111',
        clinica_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        role: 'recepcao',
      },
      error: null,
    })

    const result = await registrarNovaClinica(validPayload)

    expect(result.success).toBe(false)
    expect(result.error).toMatch(/já está vinculada a uma clínica/i)
    expect(mockUserProfilesUpdate).not.toHaveBeenCalled()
    expect(mockUserProfilesUpsert).not.toHaveBeenCalled()
    expect(mockClinicasInsert).not.toHaveBeenCalled()
    expect(mockValidarEConsumirCodigoOtp).not.toHaveBeenCalled()
  })

  it('Cenário C: nega autopromoção para usuário com papel financeiro já vinculado a uma clínica', async () => {
    mockUserProfilesSelectMaybeSingle.mockResolvedValue({
      data: {
        id: '11111111-1111-1111-1111-111111111111',
        clinica_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        role: 'financeiro',
      },
      error: null,
    })

    const result = await registrarNovaClinica(validPayload)

    expect(result.success).toBe(false)
    expect(result.error).toMatch(/já está vinculada a uma clínica/i)
    expect(mockUserProfilesUpdate).not.toHaveBeenCalled()
    expect(mockUserProfilesUpsert).not.toHaveBeenCalled()
    expect(mockClinicasInsert).not.toHaveBeenCalled()
    expect(mockValidarEConsumirCodigoOtp).not.toHaveBeenCalled()
  })

  it('Cenário D: retorna sucesso idempotente para admin_clinica já vinculado sem alterar perfil nem criar clínica', async () => {
    mockUserProfilesSelectMaybeSingle.mockResolvedValue({
      data: {
        id: '11111111-1111-1111-1111-111111111111',
        clinica_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        role: 'admin_clinica',
      },
      error: null,
    })

    const result = await registrarNovaClinica(validPayload)

    expect(result).toEqual({ success: true })
    expect(mockUserProfilesUpdate).not.toHaveBeenCalled()
    expect(mockUserProfilesUpsert).not.toHaveBeenCalled()
    expect(mockClinicasInsert).not.toHaveBeenCalled()
  })

  it('Cenário E: nega operação para super_admin sem alterar perfil nem criar clínica', async () => {
    mockUserProfilesSelectMaybeSingle.mockResolvedValue({
      data: {
        id: '11111111-1111-1111-1111-111111111111',
        clinica_id: null,
        role: 'super_admin',
      },
      error: null,
    })

    const result = await registrarNovaClinica(validPayload)

    expect(result.success).toBe(false)
    expect(result.error).toMatch(/super_admin/i)
    expect(mockUserProfilesUpdate).not.toHaveBeenCalled()
    expect(mockUserProfilesUpsert).not.toHaveBeenCalled()
    expect(mockClinicasInsert).not.toHaveBeenCalled()
    expect(mockValidarEConsumirCodigoOtp).not.toHaveBeenCalled()
  })

  it('Cenário F: permite onboarding legítimo de novo usuário sem clínica vinculada com OTP válido', async () => {
    mockUserProfilesSelectMaybeSingle.mockResolvedValue({
      data: {
        id: '11111111-1111-1111-1111-111111111111',
        clinica_id: null,
        role: 'admin_clinica',
      },
      error: null,
    })

    const result = await registrarNovaClinica(validPayload)

    expect(result).toEqual({ success: true })
    expect(mockValidarEConsumirCodigoOtp).toHaveBeenCalledWith('usuario@clinica.com', '123456')
    expect(mockClinicasInsert).toHaveBeenCalledTimes(1)
    expect(mockClinicaSettingsInsert).toHaveBeenCalledTimes(1)
    expect(mockUserProfilesUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: '11111111-1111-1111-1111-111111111111',
        role: 'admin_clinica',
        clinica_id: expect.any(String),
      }),
      { onConflict: 'id' }
    )
  })

  it('Cenário G: falha fechada quando ocorre erro na consulta de perfil', async () => {
    mockUserProfilesSelectMaybeSingle.mockResolvedValue({
      data: null,
      error: { message: 'connection refused' },
    })

    const result = await registrarNovaClinica(validPayload)

    expect(result.success).toBe(false)
    expect(result.error).toMatch(/verificar o perfil/i)
    expect(mockUserProfilesUpdate).not.toHaveBeenCalled()
    expect(mockUserProfilesUpsert).not.toHaveBeenCalled()
    expect(mockClinicasInsert).not.toHaveBeenCalled()
    expect(mockValidarEConsumirCodigoOtp).not.toHaveBeenCalled()
  })
})
