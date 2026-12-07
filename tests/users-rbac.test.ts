import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockRequireActiveClinic,
  mockCreateUser,
  mockGenerateLink,
  mockInviteUserByEmail,
  mockAdminDeleteUser,
  mockAdminUpsert,
  mockAdminDeleteEq,
  mockLogAction,
  mockGetAppUrl,
  mockTargetSingle,
  mockUpdateEq,
} = vi.hoisted(() => ({
  mockRequireActiveClinic: vi.fn(),
  mockCreateUser: vi.fn(),
  mockGenerateLink: vi.fn(),
  mockInviteUserByEmail: vi.fn(),
  mockAdminDeleteUser: vi.fn(),
  mockAdminUpsert: vi.fn(),
  mockAdminDeleteEq: vi.fn(),
  mockLogAction: vi.fn(),
  mockGetAppUrl: vi.fn(() => 'https://app.odontosoft.test'),
  mockTargetSingle: vi.fn(),
  mockUpdateEq: vi.fn(),
}))

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: vi.fn(),
}))

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: mockRequireActiveClinic,
}))

vi.mock('@/app/lib/logger', () => ({
  logAction: mockLogAction,
}))

vi.mock('@/app/lib/env', () => ({
  getAppUrl: mockGetAppUrl,
}))

vi.mock('@/app/lib/supabase/admin', () => ({
  supabaseAdmin: {
    auth: {
      admin: {
        createUser: mockCreateUser,
        generateLink: mockGenerateLink,
        inviteUserByEmail: mockInviteUserByEmail,
        deleteUser: mockAdminDeleteUser,
      },
    },
    from: vi.fn(() => ({
      upsert: mockAdminUpsert,
      delete: vi.fn(() => ({
        eq: mockAdminDeleteEq,
      })),
    })),
  },
}))

import {
  createUserAccount,
  inviteTeamMember,
  updateUserAccount,
  deleteUserAccount,
} from '../app/actions/users'

function mockCaller(role: string, clinicaId = 'clinic-1', userId = 'caller-1') {
  const supabaseMock = {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: mockTargetSingle,
        })),
      })),
      update: vi.fn(() => ({
        eq: mockUpdateEq,
      })),
    })),
  }

  mockRequireActiveClinic.mockResolvedValue({
    supabase: supabaseMock,
    user: { id: userId },
    profile: { id: userId, nome: 'Caller', role, clinica_id: clinicaId },
  })
}

describe('RBAC — Hierarquia de usuários em app/actions/users.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCreateUser.mockResolvedValue({ data: { user: { id: 'new-user-1' } }, error: null })
    mockGenerateLink.mockResolvedValue({
      data: { user: { id: 'invited-1' }, properties: { action_link: 'https://link' } },
      error: null,
    })
    mockAdminUpsert.mockResolvedValue({ error: null })
    mockAdminDeleteEq.mockResolvedValue({ error: null })
    mockAdminDeleteUser.mockResolvedValue({ error: null })
    mockUpdateEq.mockResolvedValue({ error: null })
    mockLogAction.mockResolvedValue(undefined)
  })

  describe('1. Papéis não administradores (dentista, recepcao, financeiro)', () => {
    it.each(['dentista', 'recepcao', 'financeiro'])(
      '%s não pode criar, convidar, editar ou excluir usuários e não chama supabaseAdmin',
      async (role) => {
        mockCaller(role)

        const c = await createUserAccount({
          nome: 'Teste',
          email: 't@teste.com',
          password: 'password123',
          role: 'dentista',
        })
        const i = await inviteTeamMember({
          nome: 'Teste',
          email: 't@teste.com',
          role: 'dentista',
        })
        const u = await updateUserAccount({
          id: 'target-1',
          nome: 'Novo',
          role: 'dentista',
        })
        const d = await deleteUserAccount('target-1')

        expect(c.success).toBe(false)
        expect(i.success).toBe(false)
        expect(u.success).toBe(false)
        expect(d.success).toBe(false)
        expect(mockCreateUser).not.toHaveBeenCalled()
        expect(mockGenerateLink).not.toHaveBeenCalled()
        expect(mockAdminDeleteUser).not.toHaveBeenCalled()
      }
    )
  })

  describe('2. ADMIN — somente dentista, recepcao e financeiro', () => {
    it.each(['admin', 'admin_clinica', 'super_admin'])(
      'bloqueia admin tentando criar ou convidar %s antes de chamar supabaseAdmin',
      async (targetRole) => {
        mockCaller('admin')

        const c = await createUserAccount({
          nome: 'Elevado',
          email: 'elevado@teste.com',
          password: 'password123',
          role: targetRole,
        })
        const i = await inviteTeamMember({
          nome: 'Elevado',
          email: 'elevado@teste.com',
          role: targetRole,
        })

        expect(c.success).toBe(false)
        expect(i.success).toBe(false)
        expect(mockCreateUser).not.toHaveBeenCalled()
        expect(mockGenerateLink).not.toHaveBeenCalled()
      }
    )

    it.each(['admin', 'admin_clinica', 'super_admin'])(
      'bloqueia admin tentando alterar ou excluir usuário com papel %s',
      async (targetRole) => {
        mockCaller('admin')
        mockTargetSingle.mockResolvedValue({
          data: { id: 'target-1', nome: 'Alvo', email: 'a@t.com', role: targetRole, clinica_id: 'clinic-1' },
        })

        const u = await updateUserAccount({
          id: 'target-1',
          nome: 'Alvo Editado',
          role: 'dentista',
        })
        const d = await deleteUserAccount('target-1')

        expect(u.success).toBe(false)
        expect(d.success).toBe(false)
        expect(mockUpdateEq).not.toHaveBeenCalled()
        expect(mockAdminDeleteUser).not.toHaveBeenCalled()
      }
    )

    it('bloqueia auto-elevação de admin para admin_clinica ou super_admin', async () => {
      mockCaller('admin', 'clinic-1', 'admin-self')
      mockTargetSingle.mockResolvedValue({
        data: { id: 'admin-self', role: 'admin', clinica_id: 'clinic-1' },
      })

      const u = await updateUserAccount({
        id: 'admin-self',
        nome: 'Admin Self',
        role: 'admin_clinica',
      })

      expect(u.success).toBe(false)
      expect(mockUpdateEq).not.toHaveBeenCalled()
    })

    it('permite admin criar, editar e excluir dentista/recepcao/financeiro da mesma clínica', async () => {
      mockCaller('admin')
      mockTargetSingle.mockResolvedValue({
        data: { id: 'target-1', nome: 'Dentista', email: 'd@t.com', role: 'dentista', clinica_id: 'clinic-1' },
      })

      const c = await createUserAccount({
        nome: 'Dentista',
        email: 'd@t.com',
        password: 'password123',
        role: 'dentista',
      })
      const u = await updateUserAccount({
        id: 'target-1',
        nome: 'Dentista Atualizado',
        role: 'recepcao',
      })
      const d = await deleteUserAccount('target-1')

      expect(c.success).toBe(true)
      expect(u.success).toBe(true)
      expect(d.success).toBe(true)
    })
  })

  describe('3. ADMIN_CLINICA — admin, dentista, recepcao e financeiro', () => {
    it.each(['admin_clinica', 'super_admin'])(
      'bloqueia admin_clinica tentando criar ou convidar %s',
      async (targetRole) => {
        mockCaller('admin_clinica')

        const c = await createUserAccount({
          nome: 'Elevado',
          email: 'e@t.com',
          password: 'password123',
          role: targetRole,
        })
        const i = await inviteTeamMember({
          nome: 'Elevado',
          email: 'e@t.com',
          role: targetRole,
        })

        expect(c.success).toBe(false)
        expect(i.success).toBe(false)
        expect(mockCreateUser).not.toHaveBeenCalled()
        expect(mockGenerateLink).not.toHaveBeenCalled()
      }
    )

    it('bloqueia admin_clinica tentando alterar ou excluir outro admin_clinica', async () => {
      mockCaller('admin_clinica', 'clinic-1', 'ac-1')
      mockTargetSingle.mockResolvedValue({
        data: { id: 'ac-2', nome: 'Outro AC', email: 'ac2@t.com', role: 'admin_clinica', clinica_id: 'clinic-1' },
      })

      const u = await updateUserAccount({
        id: 'ac-2',
        nome: 'Rebaixado',
        role: 'dentista',
      })
      const d = await deleteUserAccount('ac-2')

      expect(u.success).toBe(false)
      expect(d.success).toBe(false)
      expect(mockUpdateEq).not.toHaveBeenCalled()
      expect(mockAdminDeleteUser).not.toHaveBeenCalled()
    })

    it('permite admin_clinica criar e gerenciar admin, dentista, recepcao e financeiro', async () => {
      mockCaller('admin_clinica')
      mockTargetSingle.mockResolvedValue({
        data: { id: 'target-admin', nome: 'Admin', email: 'a@t.com', role: 'admin', clinica_id: 'clinic-1' },
      })

      const c = await createUserAccount({
        nome: 'Novo Admin',
        email: 'a@t.com',
        password: 'password123',
        role: 'admin',
      })
      const u = await updateUserAccount({
        id: 'target-admin',
        nome: 'Admin Editado',
        role: 'financeiro',
      })
      const d = await deleteUserAccount('target-admin')

      expect(c.success).toBe(true)
      expect(u.success).toBe(true)
      expect(d.success).toBe(true)
    })
  })

  describe('4. SUPER_ADMIN — proteção contra alteração/exclusão de outro Super Admin', () => {
    it('bloqueia super_admin tentando rebaixar ou excluir outro super_admin', async () => {
      mockCaller('super_admin', 'clinic-1', 'sa-1')
      mockTargetSingle.mockResolvedValue({
        data: { id: 'sa-2', nome: 'Outro SA', email: 'sa2@t.com', role: 'super_admin', clinica_id: 'clinic-1' },
      })

      const u = await updateUserAccount({
        id: 'sa-2',
        nome: 'Rebaixado',
        role: 'admin',
      })
      const d = await deleteUserAccount('sa-2')

      expect(u.success).toBe(false)
      expect(d.success).toBe(false)
      expect(mockUpdateEq).not.toHaveBeenCalled()
      expect(mockAdminDeleteUser).not.toHaveBeenCalled()
    })

    it('permite super_admin criar admin_clinica e super_admin', async () => {
      mockCaller('super_admin')

      const c1 = await createUserAccount({
        nome: 'AC',
        email: 'ac@t.com',
        password: 'password123',
        role: 'admin_clinica',
      })
      const c2 = await createUserAccount({
        nome: 'SA',
        email: 'sa@t.com',
        password: 'password123',
        role: 'super_admin',
      })

      expect(c1.success).toBe(true)
      expect(c2.success).toBe(true)
    })
  })

  describe('5. Isolamento multi-tenant (clínicas diferentes)', () => {
    it('bloqueia edição e exclusão de usuário de outra clínica antes de chamar supabaseAdmin', async () => {
      mockCaller('admin_clinica', 'clinic-1')
      mockTargetSingle.mockResolvedValue({
        data: { id: 'target-other', nome: 'Outro', email: 'o@t.com', role: 'dentista', clinica_id: 'clinic-2' },
      })

      const u = await updateUserAccount({
        id: 'target-other',
        nome: 'Hack',
        role: 'dentista',
      })
      const d = await deleteUserAccount('target-other')

      expect(u.success).toBe(false)
      expect(d.success).toBe(false)
      expect(mockUpdateEq).not.toHaveBeenCalled()
      expect(mockAdminDeleteUser).not.toHaveBeenCalled()
    })
  })
})
