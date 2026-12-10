'use client'

import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../components/RequireAuth'
import { getCached, setCached, invalidateCache } from '../lib/cache'

interface ClinicaData {
  id: string
  nome: string
  logo_url: string | null
  /** Nome visual exibido na Topbar — desacoplado da Razão Social */
  nome_exibido: string | null
}

interface ClinicaContextType {
  clinica: ClinicaData | null
  loading: boolean
  isSuperAdminContext: boolean
  refreshClinica: () => Promise<void>
}

const ClinicaContext = createContext<ClinicaContextType>({
  clinica: null,
  loading: true,
  isSuperAdminContext: false,
  refreshClinica: async () => { },
})

export const useClinica = () => useContext(ClinicaContext)

export function getClinicaCacheKey(userId: string, clinicaId: string): string {
  return `clinica:info:${userId}:${clinicaId}`
}

export function ClinicaProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth()
  const [clinica, setClinica] = useState<ClinicaData | null>(null)
  const [isSuperAdminContext, setIsSuperAdminContext] = useState(false)
  const [loading, setLoading] = useState(true)

  const requestIdRef = useRef(0)
  const previousUserIdRef = useRef<string | null>(null)

  const fetchClinicaData = async (options?: { forceRefresh?: boolean }) => {
    const userId = session?.user?.id
    const requestId = ++requestIdRef.current

    if (!userId) {
      if (previousUserIdRef.current) {
        invalidateCache(`clinica:info:${previousUserIdRef.current}`)
        previousUserIdRef.current = null
      } else {
        invalidateCache('clinica:info')
      }
      setClinica(null)
      setIsSuperAdminContext(false)
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      // 1. Obter clinica_id e role do perfil do usuário autenticado (isolamento multi-tenant obrigatório)
      const { data: profile } = await supabase
        .from('user_profiles')
        .select('clinica_id, role')
        .eq('id', userId)
        .maybeSingle()

      if (requestId !== requestIdRef.current) return

      let targetClinicaId = profile?.role === 'super_admin' ? null : profile?.clinica_id
      let isSuperAdminCtx = false

      // Para super_admin: verificar apenas se há contexto administrativo ativo explícito
      if (profile?.role === 'super_admin') {
        const { data: ctx } = await supabase
          .from('super_admin_clinic_contexts')
          .select('clinica_id')
          .eq('user_id', userId)
          .maybeSingle()

        if (requestId !== requestIdRef.current) return

        if (ctx?.clinica_id) {
          targetClinicaId = ctx.clinica_id
          isSuperAdminCtx = true
        }
      }

      setIsSuperAdminContext(isSuperAdminCtx)

      if (!targetClinicaId) {
        setClinica(null)
        setLoading(false)
        return
      }

      const cacheKey = getClinicaCacheKey(userId, targetClinicaId)

      if (!options?.forceRefresh) {
        const cachedClinica = getCached<ClinicaData>(cacheKey)
        if (cachedClinica !== null) {
          setClinica(cachedClinica)
          setLoading(false)
          return
        }
      }

      // 2. Buscar em paralelo os dados da clínica e as configurações de visualização
      const [clinicaRes, settingsRes] = await Promise.all([
        supabase
          .from('clinicas')
          .select('id, nome')
          .eq('id', targetClinicaId)
          .maybeSingle(),
        supabase
          .from('clinica_settings')
          .select('logo_url, nome_exibido')
          .eq('clinica_id', targetClinicaId)
          .maybeSingle(),
      ])

      if (requestId !== requestIdRef.current) return

      const clinicInfo: ClinicaData = {
        id: clinicaRes.data?.id || targetClinicaId,
        nome: clinicaRes.data?.nome || '',
        logo_url: settingsRes.data?.logo_url || null,
        nome_exibido: settingsRes.data?.nome_exibido || null,
      }

      setCached(cacheKey, clinicInfo)
      setClinica(clinicInfo)
      setLoading(false)
    } catch (error) {
      if (requestId !== requestIdRef.current) return
      console.error('Erro ao buscar dados da clínica:', error)
      setLoading(false)
    }
  }

  useEffect(() => {
    const currentUserId = session?.user?.id ?? null

    if (previousUserIdRef.current && previousUserIdRef.current !== currentUserId) {
      invalidateCache(`clinica:info:${previousUserIdRef.current}`)
      setClinica(null)
      setIsSuperAdminContext(false)
    }

    previousUserIdRef.current = currentUserId
    fetchClinicaData()
  }, [session?.user?.id])

  const refreshClinica = async () => {
    const userId = session?.user?.id
    if (userId) {
      invalidateCache(`clinica:info:${userId}`)
    }
    setClinica(null)
    setLoading(true)
    await fetchClinicaData({ forceRefresh: true })
  }

  return (
    <ClinicaContext.Provider value={{ clinica, loading, isSuperAdminContext, refreshClinica }}>
      {children}
    </ClinicaContext.Provider>
  )
}
