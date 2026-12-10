import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearCache, getCached, setCached } from '../app/lib/cache'

// Mini-harness síncrono de hooks React para ambiente Node (sem jsdom)
const hookState = {
  states: [] as any[],
  refs: [] as { current: any }[],
  stateIdx: 0,
  refIdx: 0,
  effectDeps: undefined as any[] | undefined,
  pendingEffect: null as (() => void) | null,
  contextValue: null as any,
}

function resetHarness() {
  hookState.states = []
  hookState.refs = []
  hookState.stateIdx = 0
  hookState.refIdx = 0
  hookState.effectDeps = undefined
  hookState.pendingEffect = null
  hookState.contextValue = null
}

vi.mock('react', () => {
  const createContext = (defaultValue: any) => {
    const ctx: any = { _defaultValue: defaultValue }
    ctx.Provider = ({ value, children }: any) => {
      hookState.contextValue = value
      return children
    }
    return ctx
  }

  return {
    default: { createContext },
    createContext,
    useContext: () => hookState.contextValue,
    useState: (initial: any) => {
      const idx = hookState.stateIdx++
      if (!(idx in hookState.states)) {
        hookState.states[idx] = typeof initial === 'function' ? initial() : initial
      }
      const setState = (val: any) => {
        hookState.states[idx] = typeof val === 'function' ? val(hookState.states[idx]) : val
      }
      return [hookState.states[idx], setState]
    },
    useRef: (initial: any) => {
      const idx = hookState.refIdx++
      if (!(idx in hookState.refs)) {
        hookState.refs[idx] = { current: initial }
      }
      return hookState.refs[idx]
    },
    useEffect: (fn: () => void, deps?: any[]) => {
      const prev = hookState.effectDeps
      const changed = !prev || !deps || deps.some((d, i) => d !== prev[i])
      if (changed) {
        hookState.effectDeps = deps ? [...deps] : undefined
        hookState.pendingEffect = fn
      }
    },
  }
})

// Mock do useAuth
let mockSession: { user: { id: string } } | null = null
vi.mock('../app/components/RequireAuth', () => ({
  useAuth: () => ({ session: mockSession }),
}))

// Estrutura configurável para simular respostas do Supabase
type QueryHandler = (table: string, filters: Record<string, unknown>) => Promise<{ data: any }>
let queryHandler: QueryHandler

vi.mock('../app/lib/supabaseClient', () => ({
  supabase: {
    from: (table: string) => {
      const filters: Record<string, unknown> = {}
      const builder: any = {
        select: () => builder,
        eq: (col: string, val: unknown) => {
          filters[col] = val
          return builder
        },
        maybeSingle: () => queryHandler(table, filters),
      }
      return builder
    },
  },
}))

import {
  ClinicaProvider,
  getClinicaCacheKey,
} from '../app/contexts/ClinicaContext'

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const flushMicrotasks = async () => {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('ClinicaContext - Isolamento de Cache e Concorrência', () => {
  beforeEach(() => {
    clearCache()
    resetHarness()
    mockSession = null
  })

  afterEach(() => {
    clearCache()
  })

  const invokeProvider = () => {
    hookState.stateIdx = 0
    hookState.refIdx = 0
    const el: any = ClinicaProvider({ children: null })
    hookState.contextValue = el?.props?.value ?? null
  }

  const renderProvider = async () => {
    hookState.pendingEffect = null
    invokeProvider()
    const effect = hookState.pendingEffect as (() => unknown) | null
    if (effect) {
      await effect()
    }
    await flushMicrotasks()
    // Re-render para refletir o estado atualizado no contextValue
    invokeProvider()
    return hookState.contextValue as {
      clinica: { id: string; nome: string; logo_url: string | null; nome_exibido: string | null } | null
      loading: boolean
      isSuperAdminContext: boolean
      refreshClinica: () => Promise<void>
    }
  }

  it('1 e 6. Carrega normalmente quando não existe cache e escopa a chave por user.id e clinicaId', async () => {
    mockSession = { user: { id: 'user-A' } }
    queryHandler = async (table, filters) => {
      if (table === 'user_profiles') {
        return { data: { clinica_id: 'clinica-A', role: 'admin' } }
      }
      if (table === 'clinicas' && filters.id === 'clinica-A') {
        return { data: { id: 'clinica-A', nome: 'Clínica Alpha' } }
      }
      if (table === 'clinica_settings' && filters.clinica_id === 'clinica-A') {
        return { data: { logo_url: 'https://logo-a.png', nome_exibido: 'Alpha Odonto' } }
      }
      return { data: null }
    }

    const state = await renderProvider()

    expect(state.loading).toBe(false)
    expect(state.isSuperAdminContext).toBe(false)
    expect(state.clinica).toEqual({
      id: 'clinica-A',
      nome: 'Clínica Alpha',
      logo_url: 'https://logo-a.png',
      nome_exibido: 'Alpha Odonto',
    })

    // Verifica se o cache foi salvo na chave escopada e não na chave global antiga
    expect(getCached('clinica:info')).toBeNull()
    expect(getCached(getClinicaCacheKey('user-A', 'clinica-A'))).toEqual(state.clinica)
  })

  it('2 e 3. Troca da clínica A para clínica B (Super Admin) sem reutilizar cache da clínica A', async () => {
    mockSession = { user: { id: 'super-1' } }
    let activeClinicId = 'clinica-A'

    queryHandler = async (table, filters) => {
      if (table === 'user_profiles') {
        return { data: { clinica_id: null, role: 'super_admin' } }
      }
      if (table === 'super_admin_clinic_contexts') {
        return { data: { clinica_id: activeClinicId } }
      }
      if (table === 'clinicas') {
        return {
          data: {
            id: filters.id,
            nome: filters.id === 'clinica-A' ? 'Clínica Alpha' : 'Clínica Beta',
          },
        }
      }
      if (table === 'clinica_settings') {
        return {
          data: {
            logo_url: filters.clinica_id === 'clinica-A' ? 'logo-a.png' : 'logo-b.png',
            nome_exibido: filters.clinica_id === 'clinica-A' ? 'Alpha' : 'Beta',
          },
        }
      }
      return { data: null }
    }

    let state = await renderProvider()
    expect(state.clinica?.id).toBe('clinica-A')
    expect(state.clinica?.nome_exibido).toBe('Alpha')
    expect(state.isSuperAdminContext).toBe(true)

    // Super Admin troca de contexto para clínica B
    activeClinicId = 'clinica-B'
    await state.refreshClinica()
    state = await renderProvider()

    expect(state.loading).toBe(false)
    expect(state.clinica).toEqual({
      id: 'clinica-B',
      nome: 'Clínica Beta',
      logo_url: 'logo-b.png',
      nome_exibido: 'Beta',
    })
    expect(getCached(getClinicaCacheKey('super-1', 'clinica-A'))).toBeNull()
    expect(getCached(getClinicaCacheKey('super-1', 'clinica-B'))).toEqual(state.clinica)
  })

  it('4. Troca de usuário limpa dados do usuário anterior e carrega dados do novo usuário', async () => {
    setCached(getClinicaCacheKey('user-A', 'clinica-A'), {
      id: 'clinica-A',
      nome: 'Clínica Alpha',
      logo_url: null,
      nome_exibido: 'Alpha',
    })

    mockSession = { user: { id: 'user-A' } }
    queryHandler = async (table, filters) => {
      if (table === 'user_profiles') {
        if (filters.id === 'user-A') return { data: { clinica_id: 'clinica-A', role: 'admin' } }
        if (filters.id === 'user-B') return { data: { clinica_id: 'clinica-B', role: 'admin' } }
      }
      if (table === 'clinicas') {
        return { data: { id: filters.id, nome: filters.id === 'clinica-A' ? 'Clínica Alpha' : 'Clínica Beta' } }
      }
      if (table === 'clinica_settings') {
        return { data: { logo_url: null, nome_exibido: filters.clinica_id === 'clinica-A' ? 'Alpha' : 'Beta' } }
      }
      return { data: null }
    }

    let state = await renderProvider()
    expect(state.clinica?.id).toBe('clinica-A')

    // Troca direta para user-B
    mockSession = { user: { id: 'user-B' } }
    state = await renderProvider()

    expect(state.loading).toBe(false)
    expect(state.clinica?.id).toBe('clinica-B')
    expect(state.clinica?.nome_exibido).toBe('Beta')
    expect(getCached(getClinicaCacheKey('user-A', 'clinica-A'))).toBeNull()
  })

  it('5. Logout limpa o estado e o cache, e novo login carrega a clínica do novo usuário', async () => {
    mockSession = { user: { id: 'user-A' } }
    queryHandler = async (table, filters) => {
      if (table === 'user_profiles') {
        return {
          data: {
            clinica_id: filters.id === 'user-A' ? 'clinica-A' : 'clinica-C',
            role: 'admin',
          },
        }
      }
      if (table === 'clinicas') {
        return { data: { id: filters.id, nome: `Nome ${filters.id}` } }
      }
      if (table === 'clinica_settings') {
        return { data: { logo_url: null, nome_exibido: `Exibido ${filters.clinica_id}` } }
      }
      return { data: null }
    }

    let state = await renderProvider()
    expect(state.clinica?.id).toBe('clinica-A')

    // Logout
    mockSession = null
    state = await renderProvider()
    expect(state.clinica).toBeNull()
    expect(state.loading).toBe(false)
    expect(getCached(getClinicaCacheKey('user-A', 'clinica-A'))).toBeNull()

    // Novo login com user-C
    mockSession = { user: { id: 'user-C' } }
    state = await renderProvider()
    expect(state.clinica?.id).toBe('clinica-C')
    expect(state.clinica?.nome_exibido).toBe('Exibido clinica-C')
  })

  it('7. Protege contra respostas assíncronas antigas sobrescrevendo a clínica recém-selecionada', async () => {
    mockSession = { user: { id: 'super-1' } }
    const deferredClinicaA = createDeferred<{ data: any }>()
    let activeClinicId = 'clinica-A'

    queryHandler = async (table, filters) => {
      if (table === 'user_profiles') {
        return { data: { clinica_id: null, role: 'super_admin' } }
      }
      if (table === 'super_admin_clinic_contexts') {
        return { data: { clinica_id: activeClinicId } }
      }
      if (table === 'clinicas') {
        if (filters.id === 'clinica-A') {
          return deferredClinicaA.promise
        }
        return { data: { id: 'clinica-B', nome: 'Clínica Beta' } }
      }
      if (table === 'clinica_settings') {
        return {
          data: {
            logo_url: null,
            nome_exibido: filters.clinica_id === 'clinica-A' ? 'Alpha Lenta' : 'Beta Rápida',
          },
        }
      }
      return { data: null }
    }

    // Inicia carregamento da Clínica A (ficará pendente em clinicas)
    invokeProvider()
    const slowPromise = hookState.pendingEffect!()
    await flushMicrotasks()

    // Antes da Clínica A responder, troca para Clínica B
    activeClinicId = 'clinica-B'
    invokeProvider()
    await hookState.contextValue.refreshClinica()
    await flushMicrotasks()

    invokeProvider()
    expect(hookState.contextValue.clinica?.id).toBe('clinica-B')
    expect(hookState.contextValue.clinica?.nome_exibido).toBe('Beta Rápida')

    // Agora a resposta antiga da Clínica A resolve tardiamente
    deferredClinicaA.resolve({ data: { id: 'clinica-A', nome: 'Clínica Alpha Antiga' } })
    await slowPromise
    await flushMicrotasks()

    invokeProvider()

    expect(hookState.contextValue.clinica?.id).toBe('clinica-B')
    expect(hookState.contextValue.clinica?.nome_exibido).toBe('Beta Rápida')
    expect(getCached(getClinicaCacheKey('super-1', 'clinica-A'))).toBeNull()
  })
})
