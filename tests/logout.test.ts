import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockExitClinicContextAction = vi.fn()
const mockLogAuthAction = vi.fn()

vi.mock('@/app/actions/admin-global', () => ({
  exitClinicContextAction: (...args: any[]) => mockExitClinicContextAction(...args),
}))

vi.mock('@/app/actions/audit', () => ({
  logAuthAction: (...args: any[]) => mockLogAuthAction(...args),
}))

import { performUnifiedLogout } from '@/app/lib/logout'

describe('performUnifiedLogout', () => {
  const mockSignOut = vi.fn()
  const mockGetSession = vi.fn()
  const mockSupabase = {
    auth: {
      signOut: mockSignOut,
      getSession: mockGetSession,
    },
  } as any

  beforeEach(() => {
    vi.clearAllMocks()
    mockExitClinicContextAction.mockResolvedValue({ success: true })
    mockLogAuthAction.mockResolvedValue(undefined)
    mockSignOut.mockResolvedValue({ error: null })
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null })
  })

  it('executa logout local normal preservando ordem e confirmando remoção da sessão', async () => {
    const order: string[] = []
    mockExitClinicContextAction.mockImplementation(async () => {
      order.push('exitContext')
      return { success: true }
    })
    mockLogAuthAction.mockImplementation(async () => {
      order.push('logAuth')
    })
    mockSignOut.mockImplementation(async () => {
      order.push('signOut')
      return { error: null }
    })
    mockGetSession.mockImplementation(async () => {
      order.push('getSession')
      return { data: { session: null }, error: null }
    })

    await performUnifiedLogout(mockSupabase)

    expect(order).toEqual(['exitContext', 'logAuth', 'signOut', 'getSession'])
    expect(mockExitClinicContextAction).toHaveBeenCalledTimes(1)
    expect(mockLogAuthAction).toHaveBeenCalledWith('logout')
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(mockGetSession).toHaveBeenCalledTimes(1)
  })

  it('não impede signOut se exitClinicContextAction falhar', async () => {
    mockExitClinicContextAction.mockRejectedValue(new Error('Not super_admin'))

    await performUnifiedLogout(mockSupabase)

    expect(mockLogAuthAction).toHaveBeenCalledWith('logout')
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(mockGetSession).toHaveBeenCalledTimes(1)
  })

  it('não impede signOut se logAuthAction falhar', async () => {
    mockLogAuthAction.mockRejectedValue(new Error('Audit failed'))

    await performUnifiedLogout(mockSupabase)

    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(mockGetSession).toHaveBeenCalledTimes(1)
  })

  it('propaga erro retornado em { error } pelo signOut', async () => {
    const signOutError = new Error('SignOut API error')
    mockSignOut.mockResolvedValue({ error: signOutError })

    await expect(performUnifiedLogout(mockSupabase)).rejects.toThrow('SignOut API error')
    expect(mockGetSession).not.toHaveBeenCalled()
  })

  it('propaga exceção/rejeição de rede no signOut', async () => {
    mockSignOut.mockRejectedValue(new Error('Network error'))

    await expect(performUnifiedLogout(mockSupabase)).rejects.toThrow('Network error')
    expect(mockGetSession).not.toHaveBeenCalled()
  })

  it('não conclui logout nem permite redirecionamento enquanto a sessão local permanecer ativa', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: 'still-active' } },
      error: null,
    })

    await expect(performUnifiedLogout(mockSupabase)).rejects.toThrow(
      'Sessão local ainda ativa após signOut.'
    )
  })
})
