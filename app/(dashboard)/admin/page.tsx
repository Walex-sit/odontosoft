'use client'

/**
 * app/(dashboard)/admin/page.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * PAINEL GLOBAL DA PLATAFORMA (SUPER ADMIN) — VISÃO GERAL
 * Rota: /admin
 *
 * Módulos integrados:
 *  1. Dashboard executivo da plataforma com indicadores consolidados (MRR, Clínicas, Usuários, Pacientes).
 *  2. Distribuição por Plano SaaS e Situação Operacional das Clínicas.
 *  3. Abas de navegação direta para rotas reais (/admin/clinicas, /admin/usuarios, /admin/assinaturas).
 *  4. Compatibilidade regressiva com query params (?tab=clinicas -> /admin/clinicas, etc.).
 *
 * Segurança:
 *  ✅ Protegido por proxy (Next.js 16) e RouteGuard (role 'super_admin').
 *  ✅ Server Actions com checkServerAuth(['super_admin']).
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  Building2,
  Users,
  DollarSign,
  TrendingUp,
  ArrowRight,
  AlertTriangle,
  Clock,
  Activity,
  CheckCircle2,
} from 'lucide-react'
import { AdminHeader } from './AdminHeader'
import { DB_PLAN_CATALOG } from '@/app/lib/plans'
import {
  getGlobalPlatformMetrics,
  getGlobalClinicsList,
  getGlobalUsersList,
  getRecentAdminActivityAction,
} from '@/app/actions/admin-global'
import type { RecentAdminActivityItem } from '@/app/lib/admin-global-types'
import type { GlobalMetrics, GlobalClinicaItem } from '@/app/lib/admin-types'

function formatCurrency(val?: number | null) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val || 0)
}

export default function SuperAdminGlobalPanel() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // Compatibilidade com links antigos que usavam ?tab=...
  const tabParam = searchParams.get('tab')
  useEffect(() => {
    if (tabParam === 'clinicas') {
      router.replace('/admin/clinicas')
    } else if (tabParam === 'usuarios') {
      router.replace('/admin/usuarios')
    } else if (tabParam === 'assinaturas') {
      router.replace('/admin/assinaturas')
    }
  }, [tabParam, router])

  const [metrics, setMetrics] = useState<GlobalMetrics | null>(null)
  const [clinicas, setClinicas] = useState<GlobalClinicaItem[]>([])
  const [recentActivity, setRecentActivity] = useState<RecentAdminActivityItem[]>([])
  const [clinicasCount, setClinicasCount] = useState<number | undefined>(undefined)
  const [usuariosCount, setUsuariosCount] = useState<number | undefined>(undefined)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [now] = useState(() => Date.now())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      const [metricsRes, clinicasRes, usuariosRes, activityRes] = await Promise.all([
        getGlobalPlatformMetrics(),
        getGlobalClinicsList(),
        getGlobalUsersList(),
        getRecentAdminActivityAction(8),
      ])

      if (metricsRes.success && metricsRes.data) {
        setMetrics(metricsRes.data)
      } else if (metricsRes.error) {
        toast.error(`Métricas: ${metricsRes.error}`)
      }

      if (clinicasRes.success && clinicasRes.data) {
        setClinicas(clinicasRes.data)
        setClinicasCount(clinicasRes.data.length)
      }

      if (usuariosRes.success && usuariosRes.data) {
        setUsuariosCount(usuariosRes.data.length)
      }

      if (activityRes.success && activityRes.data) {
        setRecentActivity(activityRes.data)
      }

      setLastUpdated(new Date())
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar dados do painel global.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  return (
    <div className="flex-1 w-full bg-[var(--bg-base)] text-[var(--text-primary)] overflow-y-auto min-h-screen">
      <AdminHeader
        title="Painel Global da Plataforma"
        subtitle="Controle central de clínicas, usuários, assinaturas SaaS e indicadores da infraestrutura OdontoSoft."
        onRefresh={() => loadData(true)}
        refreshing={refreshing}
        clinicasCount={clinicasCount}
        usuariosCount={usuariosCount}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6">
        {loading && !refreshing ? (
          <div className="py-20 flex flex-col items-center justify-center text-center space-y-3">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[var(--primary)]" />
            <p className="text-xs text-[var(--text-secondary)] font-medium">Carregando métricas da plataforma...</p>
          </div>
        ) : metrics ? (
          <div className="space-y-6 animate-in fade-in-50 duration-200">
            {lastUpdated && (
              <div className="flex items-center justify-end text-xs text-[var(--text-secondary)]">
                <span>
                  Última atualização:{' '}
                  <b className="text-[var(--text-primary)]">
                    {lastUpdated.toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </b>
                </span>
              </div>
            )}

            {/* 4 Cards Principais de Indicadores Globais */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Total Clínicas */}
              <Link
                href="/admin/clinicas"
                className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border)] shadow-2xs hover:border-[var(--primary)] transition-all group block"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-secondary)] group-hover:text-[var(--primary)] transition-colors">
                    Total de Clínicas
                  </span>
                  <div className="p-2 rounded-xl bg-[var(--primary-subtle)] text-[var(--primary)] border border-[var(--primary)]/20">
                    <Building2 className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-black text-[var(--text-primary)]">
                    {metrics.totalClinicas}
                  </span>
                  <span className="text-xs text-[var(--success)] font-bold">
                    {metrics.clinicasAtivas} ativas
                  </span>
                </div>
                <div className="mt-3 pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Trial: <b>{metrics.clinicasTrial}</b></span>
                  <span>Inadimplentes: <b className="text-[var(--error)]">{metrics.clinicasInadimplentes}</b></span>
                </div>
              </Link>

              {/* MRR Estimado */}
              <Link
                href="/admin/assinaturas"
                className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border)] shadow-2xs hover:border-[var(--primary)] transition-all group block"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-secondary)] group-hover:text-[var(--primary)] transition-colors">
                    MRR Estimado (SaaS)
                  </span>
                  <div className="p-2 rounded-xl bg-[var(--primary-subtle)] text-[var(--primary)] border border-[var(--primary)]/20">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-black text-[var(--text-primary)]">
                    {formatCurrency(metrics.mrrEstimado)}
                  </span>
                </div>
                <div className="mt-3 pt-3 border-t border-[var(--border)] text-xs text-[var(--text-secondary)] flex items-center justify-between">
                  <span>Recorrente mensal</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--primary)]" />
                </div>
              </Link>

              {/* Usuários Globais */}
              <Link
                href="/admin/usuarios"
                className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border)] shadow-2xs hover:border-[var(--primary)] transition-all group block"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-secondary)] group-hover:text-[var(--primary)] transition-colors">
                    Usuários Ativos
                  </span>
                  <div className="p-2 rounded-xl bg-[var(--primary-subtle)] text-[var(--primary)] border border-[var(--primary)]/20">
                    <Users className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-black text-[var(--text-primary)]">
                    {metrics.totalUsuarios}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)] font-medium">
                    na rede
                  </span>
                </div>
                <div className="mt-3 pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                  <span>Dentistas: <b>{metrics.usuariosPorRole.dentista}</b></span>
                  <span>Admins: <b>{metrics.usuariosPorRole.admin_clinica}</b></span>
                  {(() => {
                    const outros =
                      metrics.totalUsuarios -
                      metrics.usuariosPorRole.dentista -
                      metrics.usuariosPorRole.admin_clinica
                    return outros > 0 ? (
                      <span>Outros: <b>{outros}</b></span>
                    ) : null
                  })()}
                </div>
              </Link>

              {/* Volume de Pacientes */}
              <Link
                href="/admin/clinicas"
                className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border)] shadow-2xs hover:border-[var(--primary)] transition-all group block"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-secondary)] group-hover:text-[var(--primary)] transition-colors">
                    Pacientes na Base
                  </span>
                  <div className="p-2 rounded-xl bg-[var(--bg-base)] text-[var(--text-secondary)] group-hover:text-[var(--primary)] border border-[var(--border)] transition-colors">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-black text-[var(--text-primary)]">
                    {metrics.totalPacientes}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)] font-medium">
                    em {metrics.totalClinicas} clínicas
                  </span>
                </div>
                <div className="mt-3 pt-3 border-t border-[var(--border)] text-xs text-[var(--text-secondary)] flex items-center justify-between">
                  <span>Consultas registradas: <b>{metrics.totalConsultas}</b></span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--primary)]" />
                </div>
              </Link>
            </div>

            {/* Distribuição de Planos e Status Operacional */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Planos */}
              <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border)] shadow-2xs">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Distribuição por Plano de Assinatura
                  </h3>
                  <Link
                    href="/admin/assinaturas"
                    className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-1"
                  >
                    <span>Ver detalhes</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                <div className="space-y-3">
                  {[
                    { key: 'profissional' as const, opacity: '', count: metrics.planosDistribuicao.profissional },
                    { key: 'enterprise' as const, opacity: 'opacity-75', count: metrics.planosDistribuicao.enterprise },
                    { key: 'basico' as const, opacity: 'opacity-55', count: metrics.planosDistribuicao.basico },
                  ].map((item) => {
                    const planInfo = DB_PLAN_CATALOG[item.key]
                    return (
                      <div key={item.key}>
                        <div className="flex justify-between text-xs font-semibold mb-1">
                          <span className="text-[var(--text-secondary)]">
                            {planInfo.nome} (R$ {planInfo.precoMensal}/mês)
                          </span>
                          <span className="font-bold">{item.count} clínicas</span>
                        </div>
                        <div className="w-full bg-[var(--border)] h-2 rounded-full overflow-hidden">
                          <div
                            className={`bg-[var(--primary-fill)] h-full rounded-full ${item.opacity}`}
                            style={{
                              width: `${(item.count / (metrics.totalClinicas || 1)) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Situação Operacional */}
              <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border)] shadow-2xs">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Situação Operacional das Clínicas
                  </h3>
                  <Link
                    href="/admin/clinicas"
                    className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-1"
                  >
                    <span>Gerenciar clínicas</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <Link
                    href="/admin/clinicas?status=ativo"
                    className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--success)]/45 hover:border-[var(--success)] transition-all block"
                  >
                    <span className="text-[var(--success)] font-semibold block">Ativas e Pagantes</span>
                    <span className="text-2xl font-black text-[var(--success)] mt-1 block">
                      {metrics.clinicasAtivas}
                    </span>
                  </Link>

                  <Link
                    href="/admin/clinicas?status=trial"
                    className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--primary)]/45 hover:border-[var(--primary)] transition-all block"
                  >
                    <span className="text-[var(--primary)] font-semibold block">Em Período de Trial</span>
                    <span className="text-2xl font-black text-[var(--primary)] mt-1 block">
                      {metrics.clinicasTrial}
                    </span>
                  </Link>

                  <Link
                    href="/admin/clinicas?status=inadimplente"
                    className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--error)]/45 hover:border-[var(--error)] transition-all block"
                  >
                    <span className="text-[var(--error)] font-semibold block">Inadimplentes</span>
                    <span className="text-2xl font-black text-[var(--error)] mt-1 block">
                      {metrics.clinicasInadimplentes}
                    </span>
                  </Link>

                  <Link
                    href="/admin/clinicas?status=cancelado"
                    className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--text-secondary)] transition-all block"
                  >
                    <span className="text-[var(--text-secondary)] font-semibold block">Canceladas ou Inativas</span>
                    <span className="text-2xl font-black text-[var(--text-primary)] mt-1 block">
                      {metrics.clinicasCanceladas}
                    </span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Painéis Operacionais: Atenção, Trials e Atividade Recente */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Clínicas que precisam de atenção */}
              <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border)] shadow-2xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[var(--error)]" />
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Clínicas que Precisam de Atenção
                    </h3>
                  </div>
                  <Link
                    href="/admin/clinicas"
                    className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-1"
                  >
                    <span>Ver todas</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {(() => {
                  const now = new Date()
                  const attentionClinics = clinicas.filter((c) => {
                    const isExpiredTrial =
                      c.status_assinatura === 'trial' &&
                      c.trial_ends_at &&
                      new Date(c.trial_ends_at) < now
                    return (
                      c.status_assinatura === 'inadimplente' ||
                      c.status_assinatura === 'pendente' ||
                      c.status_assinatura === 'cancelado' ||
                      !c.ativo ||
                      isExpiredTrial
                    )
                  })

                  if (attentionClinics.length === 0) {
                    return (
                      <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                        <CheckCircle2 className="h-8 w-8 text-[var(--success)]/70 mb-2" />
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          Tudo em ordem
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] mt-1">
                          Nenhuma clínica precisa de atenção no momento.
                        </p>
                      </div>
                    )
                  }

                  return (
                    <div className="space-y-2.5">
                      {attentionClinics.slice(0, 5).map((c) => {
                        const reason =
                          c.status_assinatura === 'inadimplente'
                            ? 'Inadimplente'
                            : c.status_assinatura === 'cancelado'
                              ? 'Cancelada'
                              : !c.ativo
                                ? 'Inativa'
                                : c.status_assinatura === 'pendente'
                                  ? 'Pendente'
                                  : 'Trial expirado'

                        return (
                          <Link
                            key={c.id}
                            href="/admin/clinicas"
                            className="flex items-center justify-between p-3 rounded-xl border border-[var(--border)] hover:border-[var(--primary)] transition-all text-xs"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="font-bold text-[var(--text-primary)] truncate">{c.nome}</p>
                              <p className="text-[var(--text-secondary)] capitalize">{c.plano}</p>
                            </div>
                            <span className="shrink-0 px-2 py-0.5 rounded-full font-semibold bg-[var(--error)]/10 text-[var(--error)]">
                              {reason}
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  )
                })()}
              </div>

              {/* Trials próximos do vencimento */}
              <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border)] shadow-2xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[var(--primary)]" />
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Trials Próximos do Vencimento
                    </h3>
                  </div>
                  <Link
                    href="/admin/assinaturas"
                    className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-1"
                  >
                    <span>Assinaturas</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {(() => {
                  const trialClinics = clinicas
                    .filter((c) => c.status_assinatura === 'trial' && c.ativo && c.trial_ends_at)
                    .sort(
                      (a, b) =>
                        new Date(a.trial_ends_at!).getTime() - new Date(b.trial_ends_at!).getTime()
                    )

                  if (trialClinics.length === 0) {
                    return (
                      <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                        <Clock className="h-8 w-8 text-[var(--text-secondary)]/50 mb-2" />
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          Nenhum trial ativo
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] mt-1">
                          Não há clínicas em período de trial no momento.
                        </p>
                      </div>
                    )
                  }

                  return (
                    <div className="space-y-2.5">
                      {trialClinics.slice(0, 5).map((c) => {
                        const diffDays = Math.ceil(
                          (new Date(c.trial_ends_at!).getTime() - now) / (1000 * 60 * 60 * 24)
                        )
                        const badgeText =
                          diffDays < 0
                            ? `Expirado há ${Math.abs(diffDays)}d`
                            : diffDays === 0
                              ? 'Vence hoje'
                              : `${diffDays}d restantes`

                        return (
                          <Link
                            key={c.id}
                            href="/admin/assinaturas"
                            className="flex items-center justify-between p-3 rounded-xl border border-[var(--border)] hover:border-[var(--primary)] transition-all text-xs"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="font-bold text-[var(--text-primary)] truncate">{c.nome}</p>
                              <p className="text-[var(--text-secondary)]">
                                Vence em {new Date(c.trial_ends_at!).toLocaleDateString('pt-BR')}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-full font-semibold ${
                                diffDays <= 3
                                  ? 'bg-[var(--error)]/10 text-[var(--error)]'
                                  : 'bg-[var(--primary-subtle)] text-[var(--primary)]'
                              }`}
                            >
                              {badgeText}
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  )
                })()}
              </div>

              {/* Atividade administrativa recente */}
              <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border)] shadow-2xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[var(--primary)]" />
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Atividade Administrativa Recente
                    </h3>
                  </div>
                </div>

                {recentActivity.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                    <Activity className="h-8 w-8 text-[var(--text-secondary)]/50 mb-2" />
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Sem registros recentes
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      Nenhuma atividade administrativa recente registrada.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {recentActivity.slice(0, 5).map((log) => (
                      <div
                        key={log.id}
                        className="p-3 rounded-xl border border-[var(--border)] text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[var(--text-primary)] truncate">
                            {log.action}
                          </span>
                          <span className="shrink-0 text-[11px] text-[var(--text-secondary)]">
                            {log.created_at
                              ? new Date(log.created_at).toLocaleString('pt-BR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : '—'}
                          </span>
                        </div>
                        <p className="text-[var(--text-secondary)] truncate">
                          {log.entity ? `Entidade: ${log.entity}` : 'Registro administrativo'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-20 text-center text-[var(--text-secondary)]">
            Nenhum dado encontrado para exibição.
          </div>
        )}
      </div>
    </div>
  )
}
