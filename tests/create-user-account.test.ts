import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockCheckServerAuth,
  mockCreateUser,
  mockDeleteUser,
  mockUpsert,
  mockLogAction,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockCheckServerAuth: vi.fn(),
  mockCreateUser: vi.fn(),
  mockDeleteUser: vi.fn(),
  mockUpsert: vi.fn(),
  mockLogAction: vi.fn(),
  mockRevalidatePath: vi.fn(),
}))

vi.mock('next/cache', () => ({
  revalidatePath: mockRevalidatePath,
}))

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: vi.fn(),
}))

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: mockCheckServerAuth,
}))

vi.mock('@/app/lib/auth/server', () => ({
  checkServerAuth: mockCheckServerAuth,
}))

vi.mock('@/app/lib/logger', () => ({
  logAction: mockLogAction,
}))

vi.mock('@/app/lib/supabase/admin', () => ({
  supabaseAdmin: {
    auth: {
      admin: {
        createUser: mockCreateUser,
        deleteUser: mockDeleteUser,
      },
    },
    from: vi.fn(() => ({
      upsert: mockUpsert,
    })),
  },
}))

import { createUserAccount } from '../app/actions/users'

describe('createUserAccount() — proteção de erros e exclusão compensatória', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockCheckServerAuth.mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@clinica.com' },
      profile: {
        id: 'admin-1',
        role: 'admin_clinica',
        clinica_id: 'clinica-111',
      },
      clinicaId: 'clinica-111',
    })

    mockCreateUser.mockResolvedValue({
      data: { user: { id: 'created-user-1' } },
      error: null,
    })

    mockUpsert.mockResolvedValue({ error: null })
    mockDeleteUser.mockResolvedValue({ error: null })
    mockLogAction.mockResolvedValue(undefined)
  })

  it('1. Falha do upsert não vaza erro interno do banco e registra erro técnico no servidor', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockUpsert.mockResolvedValue({
      error: { message: 'duplicate key value violates unique constraint "user_profiles_pkey"' },
    })

    const res = await createUserAccount({
      nome: 'Dra. Ana',
      email: 'ana@clinica.com',
      password: 'Password123!',
      role: 'dentista',
    })

    expect(res.success).toBe(false)
    expect(res.error).toBe('Não foi possível concluir o provisionamento do usuário. Tente novamente.')
    expect(res.error).not.toContain('duplicate key')
    expect(res.error).not.toContain('user_profiles_pkey')
    expect(mockDeleteUser).toHaveBeenCalledWith('created-user-1')
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[users.createUserAccount] Erro ao criar perfil:',
      'duplicate key value violates unique constraint "user_profiles_pkey"'
    )
    expect(mockLogAction).not.toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('2. Falha do upsert com erro retornado por deleteUser() registra authData.user.id e erro técnico', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockUpsert.mockResolvedValue({ error: { message: 'db constraint error' } })
    mockDeleteUser.mockResolvedValue({ error: { message: 'auth delete failed' } })

    const res = await createUserAccount({
      nome: 'Carlos',
      email: 'carlos@clinica.com',
      password: 'Password123!',
      role: 'financeiro',
    })

    expect(res.success).toBe(false)
    expect(res.error).toBe('Não foi possível concluir o provisionamento do usuário. Tente novamente.')
    expect(res.error).not.toContain('db constraint error')
    expect(res.error).not.toContain('auth delete failed')
    expect(mockDeleteUser).toHaveBeenCalledWith('created-user-1')
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Falha na exclusão compensatória do usuário created-user-1'),
      'auth delete failed'
    )
    expect(mockLogAction).not.toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('3. Falha do upsert com exceção lançada por deleteUser() registra authData.user.id e erro técnico', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockUpsert.mockResolvedValue({ error: { message: 'db timeout' } })
    mockDeleteUser.mockRejectedValue(new Error('network timeout on deleteUser'))

    const res = await createUserAccount({
      nome: 'Carlos',
      email: 'carlos@clinica.com',
      password: 'Password123!',
      role: 'recepcao',
    })

    expect(res.success).toBe(false)
    expect(res.error).toBe('Não foi possível concluir o provisionamento do usuário. Tente novamente.')
    expect(res.error).not.toContain('db timeout')
    expect(res.error).not.toContain('network timeout')
    expect(mockDeleteUser).toHaveBeenCalledWith('created-user-1')
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Exceção na exclusão compensatória do usuário created-user-1'),
      'network timeout on deleteUser'
    )
    expect(mockLogAction).not.toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('4. Fluxo de autorização existente bloqueia atribuição de super_admin por admin de clínica', async () => {
    const res = await createUserAccount({
      nome: 'Invasor',
      email: 'invasor@clinica.com',
      password: 'Password123!',
      role: 'super_admin',
    })

    expect(res.success).toBe(false)
    expect(mockCreateUser).not.toHaveBeenCalled()
    expect(mockUpsert).not.toHaveBeenCalled()
  })
})
