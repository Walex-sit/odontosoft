import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockRequireActiveClinic,
  mockGenerateLink,
  mockInviteUserByEmail,
  mockDeleteUser,
  mockUpsert,
  mockLogAction,
} = vi.hoisted(() => ({
  mockRequireActiveClinic: vi.fn(),
  mockGenerateLink: vi.fn(),
  mockInviteUserByEmail: vi.fn(),
  mockDeleteUser: vi.fn(),
  mockUpsert: vi.fn(),
  mockLogAction: vi.fn(),
}))

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: vi.fn(),
}))

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: mockRequireActiveClinic,
}))

vi.mock('@/app/lib/supabase/admin', () => ({
  supabaseAdmin: {
    auth: {
      admin: {
        generateLink: mockGenerateLink,
        inviteUserByEmail: mockInviteUserByEmail,
        deleteUser: mockDeleteUser,
      },
    },
    from: vi.fn(() => ({
      upsert: mockUpsert,
    })),
  },
}))

vi.mock('@/app/lib/logger', () => ({
  logAction: mockLogAction,
}))

vi.mock('@/app/lib/env', () => ({
  getAppUrl: () => 'https://app.odontosoft.local',
}))

import { inviteTeamMember } from '../app/actions/users'

describe('inviteTeamMember() — provisionamento seguro de convites (Etapa 2H)', () => {
  const adminContext = {
    user: { id: 'admin-user-id' },
    profile: {
      id: 'admin-user-id',
      nome: 'Admin Clínica',
      role: 'admin_clinica',
      clinica_id: 'clinica-111',
    },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireActiveClinic.mockResolvedValue(adminContext)
    mockGenerateLink.mockResolvedValue({
      data: {
        user: { id: 'invited-user-1' },
        properties: { action_link: 'https://app.odontosoft.local/auth/confirm?token=abc' },
      },
      error: null,
    })
    mockUpsert.mockResolvedValue({ error: null })
    mockDeleteUser.mockResolvedValue({ error: null })
    mockLogAction.mockResolvedValue(undefined)
  })

  it('A. Convite concluído com sucesso, verificando papel e clínica corretos', async () => {
    const res = await inviteTeamMember({
      nome: 'Dra. Ana',
      email: 'Ana@Clinica.com',
      role: 'dentista',
      especialidade: 'Ortodontia',
    })

    expect(res).toEqual({
      success: true,
      inviteLink: 'https://app.odontosoft.local/auth/confirm?token=abc',
    })
    expect(mockUpsert).toHaveBeenCalledWith({
      id: 'invited-user-1',
      nome: 'Dra. Ana',
      email: 'ana@clinica.com',
      role: 'dentista',
      especialidade: 'Ortodontia',
      clinica_id: 'clinica-111',
    })
    expect(mockLogAction).toHaveBeenCalledTimes(1)
    expect(mockDeleteUser).not.toHaveBeenCalled()
  })

  it('B. Falha de generateLink() e do fallback inviteUserByEmail()', async () => {
    mockGenerateLink.mockResolvedValue({
      data: { user: null, properties: null },
      error: { message: 'SMTP unavailable' },
    })
    mockInviteUserByEmail.mockResolvedValue({
      data: { user: null },
      error: { message: 'Rate limit exceeded' },
    })

    const res = await inviteTeamMember({
      nome: 'João',
      email: 'joao@clinica.com',
      role: 'recepcao',
    })

    expect(res.success).toBe(false)
    expect(res.error).toContain('Rate limit exceeded')
    expect(mockUpsert).not.toHaveBeenCalled()
    expect(mockLogAction).not.toHaveBeenCalled()
  })

  it('C. E-mail já cadastrado', async () => {
    mockGenerateLink.mockResolvedValue({
      data: { user: null, properties: null },
      error: { message: 'User already registered' },
    })

    const res = await inviteTeamMember({
      nome: 'João',
      email: 'joao@clinica.com',
      role: 'recepcao',
    })

    expect(res).toEqual({
      success: false,
      error: 'Este e-mail já possui uma conta no sistema.',
    })
    expect(mockInviteUserByEmail).not.toHaveBeenCalled()
    expect(mockUpsert).not.toHaveBeenCalled()
  })

  it('D. Falha do upsert, com sucesso de deleteUser()', async () => {
    mockUpsert.mockResolvedValue({ error: { message: 'DB constraint error' } })

    const res = await inviteTeamMember({
      nome: 'Carlos',
      email: 'carlos@clinica.com',
      role: 'financeiro',
    })

    expect(res.success).toBe(false)
    expect(res.error).toBe('Não foi possível concluir o provisionamento do usuário. Tente novamente.')
    expect(res.error).not.toContain('DB constraint error')
    expect(mockDeleteUser).toHaveBeenCalledWith('invited-user-1')
    expect(mockLogAction).not.toHaveBeenCalled()
  })

  it('E. Falha do upsert e falha de deleteUser(), verificando registro do erro e ausência de retorno de sucesso', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockUpsert.mockResolvedValue({ error: { message: 'upsert failed' } })
    mockDeleteUser.mockResolvedValue({ error: { message: 'delete failed' } })

    const res = await inviteTeamMember({
      nome: 'Carlos',
      email: 'carlos@clinica.com',
      role: 'financeiro',
    })

    expect(res.success).toBe(false)
    expect(res.error).toBe('Não foi possível concluir o provisionamento do usuário. Tente novamente.')
    expect(res.error).not.toContain('upsert failed')
    expect(res.inviteLink).toBeUndefined()
    expect(mockDeleteUser).toHaveBeenCalledWith('invited-user-1')
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[users.inviteTeamMember] Erro ao provisionar perfil:',
      'upsert failed'
    )
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Falha na exclusão compensatória do usuário invited-user-1'),
      'delete failed'
    )
    expect(mockLogAction).not.toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('E2. Falha do upsert com exceção lançada por deleteUser() registra invitedUserId e erro técnico sem vazar mensagem interna', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockUpsert.mockResolvedValue({ error: { message: 'constraint violation secret_col' } })
    mockDeleteUser.mockRejectedValue(new Error('network timeout on delete'))

    const res = await inviteTeamMember({
      nome: 'Carlos',
      email: 'carlos@clinica.com',
      role: 'financeiro',
    })

    expect(res.success).toBe(false)
    expect(res.error).toBe('Não foi possível concluir o provisionamento do usuário. Tente novamente.')
    expect(res.error).not.toContain('constraint violation')
    expect(res.error).not.toContain('network timeout')
    expect(res.inviteLink).toBeUndefined()
    expect(mockDeleteUser).toHaveBeenCalledWith('invited-user-1')
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[users.inviteTeamMember] Erro ao provisionar perfil:',
      'constraint violation secret_col'
    )
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Exceção na exclusão compensatória do usuário invited-user-1'),
      'network timeout on delete'
    )
    expect(mockLogAction).not.toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('F. Tentativa de atribuir super_admin por usuário não autorizado', async () => {
    const res = await inviteTeamMember({
      nome: 'Invasor',
      email: 'invasor@clinica.com',
      role: 'super_admin',
    })

    expect(res.success).toBe(false)
    expect(mockGenerateLink).not.toHaveBeenCalled()
    expect(mockUpsert).not.toHaveBeenCalled()
  })

  it('G. Tentativa de atribuir papel fora da allowlist', async () => {
    const res = await inviteTeamMember({
      nome: 'Invasor',
      email: 'invasor@clinica.com',
      role: 'owner_root',
    })

    expect(res).toEqual({
      success: false,
      error: 'Perfil de acesso inválido.',
    })
    expect(mockGenerateLink).not.toHaveBeenCalled()
    expect(mockUpsert).not.toHaveBeenCalled()
  })

  it('H. Garantia de que clinica_id é obtido do servidor e não pode ser substituído por dado do cliente', async () => {
    const payloadComClinicaForjada = {
      nome: 'Dra. Bia',
      email: 'bia@clinica.com',
      role: 'dentista',
      clinica_id: 'clinica-outra-999',
    } as Parameters<typeof inviteTeamMember>[0]

    await inviteTeamMember(payloadComClinicaForjada)

    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        clinica_id: 'clinica-111',
      })
    )
  })

  it('I. Resultado sem invitedUserId falha fechado sem retornar sucesso', async () => {
    mockGenerateLink.mockResolvedValue({
      data: { user: null, properties: { action_link: 'https://app.odontosoft.local/x' } },
      error: null,
    })

    const res = await inviteTeamMember({
      nome: 'Sem ID',
      email: 'semid@clinica.com',
      role: 'dentista',
    })

    expect(res.success).toBe(false)
    expect(mockUpsert).not.toHaveBeenCalled()
    expect(mockLogAction).not.toHaveBeenCalled()
  })

  it('J. Garantia de que logAction de criação concluída não é chamado quando o provisionamento falha', async () => {
    mockUpsert.mockResolvedValue({ error: { message: 'timeout' } })

    await inviteTeamMember({
      nome: 'Teste',
      email: 'teste@clinica.com',
      role: 'recepcao',
    })

    expect(mockLogAction).not.toHaveBeenCalled()
  })

  it('K. Fluxo de convite de Super Admin autorizado respeita as regras atuais', async () => {
    mockRequireActiveClinic.mockResolvedValue({
      user: { id: 'super-1' },
      profile: {
        id: 'super-1',
        nome: 'Super Admin',
        role: 'super_admin',
        clinica_id: 'clinica-111',
      },
    })

    const res = await inviteTeamMember({
      nome: 'Novo Super',
      email: 'super2@odontosoft.com',
      role: 'super_admin',
    })

    expect(res.success).toBe(true)
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        role: 'super_admin',
        clinica_id: 'clinica-111',
      })
    )
  })

  it('L. Falha da auditoria após provisionamento bem-sucedido não exclui o usuário provisionado', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockLogAction.mockRejectedValue(new Error('audit service down'))

    const res = await inviteTeamMember({
      nome: 'Dra. Clara',
      email: 'clara@clinica.com',
      role: 'dentista',
    })

    expect(res.success).toBe(true)
    expect(res.inviteLink).toBe('https://app.odontosoft.local/auth/confirm?token=abc')
    expect(mockDeleteUser).not.toHaveBeenCalled()
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[users.inviteTeamMember] Falha ao registrar auditoria:',
      'audit service down'
    )

    consoleErrorSpy.mockRestore()
  })
})
