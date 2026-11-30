'use client'

import { useState, useEffect, useMemo } from 'react'
import {
  TrendingUp, Users,
  Activity, CalendarDays, ClipboardList,
  ArrowUpRight, ArrowDownRight, AlertTriangle, Package,
  Clock, CheckCircle2, Circle, Banknote, Plus,
} from 'lucide-react'
import {
  XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell,
} from 'recharts'
import {
  fetchDashboardMetrics,
  fetchDashboardCharts,
  fetchDashboardAlerts,
} from '@/app/actions/dashboard'
import type {
  AgendamentoDia,
  EstoqueCritico,
  DespesaVencida,
} from '@/app/lib/dashboard-types'
import {
  fetchDashboardKpis,
} from '@/app/actions/dashboard-kpis'
import type { DashboardKpisResult } from '@/app/lib/dashboard-kpis-utils'
import {
  fetchReceitaDespesa6Meses,
} from '@/app/actions/dashboard-receita-despesa'
import type { ReceitaDespesa6MesesData } from '@/app/lib/receita-despesa-utils'
import { useAuth } from '@/app/components/RequireAuth'
import { useClinica } from '@/app/contexts/ClinicaContext'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '@/app/lib/supabaseClient'
import NovoAgendamentoModal from '@/app/components/NovoAgendamentoModal'
import NovoPacienteSlideOver from '@/app/components/NovoPacienteSlideOver'


// ─── Título de seção discreto ─────────────────────────────────────────────────
function SectionHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-xs font-extrabold uppercase tracking-widest text-[var(--text-muted)]">
        {title}
      </h2>
      {description && (
        <p className="text-xs text-[var(--text-muted)] mt-0.5 font-medium">{description}</p>
      )}
    </div>
  )
}

// ─── Status badge do agendamento ─────────────────────────────────────────────
const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  agendado: { label: 'Agendado', color: 'bg-[var(--primary-subtle)] text-[var(--primary)] border-[var(--primary)]/30', icon: <Circle size={10} /> },
  confirmado: { label: 'Confirmado', color: 'bg-[var(--success-bg)] text-[var(--success)] border-[var(--success)]/30', icon: <CheckCircle2 size={10} /> },
  atendido: { label: 'Atendido', color: 'bg-[var(--primary-subtle)] text-[var(--primary)] border-[var(--primary)]/30', icon: <CheckCircle2 size={10} /> },
  realizado: { label: 'Realizado', color: 'bg-[var(--success-bg)] text-[var(--success)] border-[var(--success)]/30', icon: <CheckCircle2 size={10} /> },
  concluido: { label: 'Concluído', color: 'bg-[var(--bg-base)] text-[var(--text-secondary)] border-[var(--border)]', icon: <CheckCircle2 size={10} /> },
}
function getStatusConf(status: string) {
  return STATUS_CONFIG[status?.toLowerCase()] ?? { label: status, color: 'bg-[var(--bg-base)] text-[var(--text-secondary)] border-[var(--border)]', icon: <Circle size={10} /> }
}

function formatHora(hora: string) {
  return hora?.slice(0, 5) ?? '--:--'
}

// ─── Bloco: próximos agendamentos do dia ─────────────────────────────────────
function AgendamentosDia({ agendamentos, carregando }: { agendamentos: AgendamentoDia[]; carregando: boolean }) {
  if (carregando) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map(i => (
          <div key={i} className="h-12 rounded-2xl bg-[var(--bg-base)] dark:bg-[var(--border)] animate-pulse" />
        ))}
      </div>
    )
  }
  if (!agendamentos.length) {
    return (
      <div className="flex items-center gap-3 py-4 px-4 rounded-2xl bg-[var(--bg-base)] border border-[var(--border)]">
        <CalendarDays size={16} className="text-[var(--border-medium)] shrink-0" />
        <span className="text-xs text-[var(--text-muted)] font-medium">Nenhuma consulta agendada para hoje.</span>
      </div>
    )
  }
  return (
    <div className="space-y-2">
      {agendamentos.map(a => {
        const sc = getStatusConf(a.status)
        return (
          <div key={a.id} className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-[var(--bg-base)] border border-[var(--border)] hover:border-[var(--primary)]/40 dark:hover:border-[var(--primary)]/30 transition-colors">
            {/* Horário */}
            <div className="shrink-0 w-11 text-center">
              <span className="text-sm font-black text-[var(--text-primary)] leading-none">{formatHora(a.hora_consulta)}</span>
            </div>
            <div className="w-px h-7 bg-[var(--border)] dark:bg-[var(--border)] shrink-0" />
            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="font-bold text-xs text-[var(--text-primary)] truncate">{a.paciente_nome}</div>
              {a.procedimento && (
                <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">{a.procedimento}</div>
              )}
            </div>
            {/* Status */}
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold border shrink-0 ${sc.color}`}>
              {sc.icon}
              {sc.label}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ─── Bloco: alertas rápidos ───────────────────────────────────────────────────
function AlertasRapidos({
  estoque,
  despesas,
  carregando,
  formatCurrency,
}: {
  estoque: EstoqueCritico[]
  despesas: DespesaVencida[]
  carregando: boolean
  formatCurrency: (v: number) => string
}) {
  const total = estoque.length + despesas.length

  if (carregando) {
    return (
      <div className="space-y-2">
        {[1, 2].map(i => (
          <div key={i} className="h-12 rounded-2xl bg-[var(--bg-base)] dark:bg-[var(--border)] animate-pulse" />
        ))}
      </div>
    )
  }

  if (total === 0) return null   // Sem alertas → não renderiza nada

  return (
    <div className="space-y-2">
      {estoque.map(e => (
        <div key={e.id} className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40">
          <Package size={14} className="text-amber-500 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-[var(--text-primary)] truncate">{e.nome}</div>
            <div className="text-xs text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
              Estoque crítico: {e.quantidade} {e.unidade} (mín. {e.minimo})
            </div>
          </div>
          <Link href="/estoque" className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:text-amber-700 shrink-0 flex items-center gap-0.5 transition-colors">
            Ver <ArrowUpRight size={11} />
          </Link>
        </div>
      ))}

      {despesas.map(d => {
        return (
          <div key={d.id} className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-800/40">
            <AlertTriangle size={14} className="text-rose-500 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-[var(--text-primary)] truncate">{d.descricao}</div>
              <div className="text-xs text-rose-600 dark:text-rose-400 font-semibold mt-0.5">
                {formatCurrency(d.valor)} · vencida há {d.dias_atraso} {d.dias_atraso === 1 ? 'dia' : 'dias'}
              </div>
            </div>
            <Link href="/financeiro" className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:text-rose-700 shrink-0 flex items-center gap-0.5 transition-colors">
              Ver <ArrowUpRight size={11} />
            </Link>
          </div>
        )
      })}
    </div>
  )
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function DashboardOverview() {
  const { profile, session } = useAuth()
  const { clinica, isSuperAdminContext, loading: clinicaLoading } = useClinica()
  const router = useRouter()
  const isFinanceiroOrAdmin = profile?.role === 'admin' || profile?.role === 'admin_clinica' || profile?.role === 'financeiro' || profile?.role === 'super_admin'
  const canCreateClinical = profile?.role === 'admin' || profile?.role === 'admin_clinica' || profile?.role === 'dentista' || profile?.role === 'recepcao' || profile?.role === 'super_admin'
  const canCreateBilling = profile?.role === 'admin' || profile?.role === 'admin_clinica' || profile?.role === 'financeiro' || profile?.role === 'super_admin'

  const [imageError, setImageError] = useState(false)
  const [novaConsultaOpen, setNovaConsultaOpen] = useState(false)
  const [novoPacienteOpen, setNovoPacienteOpen] = useState(false)
  const [modalPacientes, setModalPacientes] = useState<{ id: string; nome: string }[]>([])
  const [modalDentistas, setModalDentistas] = useState<{ id: string; nome: string }[]>([])

  // Super Admin em modo global → Painel Global
  useEffect(() => {
    if (!clinicaLoading && profile?.role === 'super_admin' && !isSuperAdminContext) {
      router.replace('/admin')
    }
  }, [clinicaLoading, profile?.role, isSuperAdminContext, router])

  const agora = new Date()
  const mesAtualStr = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`

  const [mesSelecionado, setMesSelecionado] = useState(mesAtualStr)
  const [metrics, setMetrics] = useState<any>(null)
  const [kpis, setKpis] = useState<DashboardKpisResult | null>(null)
  const [receitaDespesa, setReceitaDespesa] = useState<ReceitaDespesa6MesesData | null>(null)
  const [charts, setCharts] = useState<any>(null)
  const [alerts, setAlerts] = useState<{
    agendamentosDia: AgendamentoDia[]
    estoqueCritico: EstoqueCritico[]
    despesasVencidas: DespesaVencida[]
  } | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [carregandoAlerts, setCarregandoAlerts] = useState(true)

  // Saudação por horário
  const saudacao = useMemo(() => {
    const hora = new Date().getHours()
    if (hora >= 5 && hora < 12) return 'Bom dia'
    if (hora >= 12 && hora < 18) return 'Boa tarde'
    return 'Boa noite'
  }, [])

  // Nome de exibição limpo
  const displayName = useMemo(() => {
    const rawNome = profile?.nome || session?.user?.user_metadata?.nome || ''
    const cleanNome = rawNome.replace(/^dr\(a\)\.?\s*/i, '').trim()
    if (!cleanNome) return profile?.role === 'dentista' ? 'Doutor(a)' : 'Usuário'
    const isClinicalRole = profile?.role === 'dentista'
    if (/^(dr|dra)\.?\s+/i.test(cleanNome)) {
      return isClinicalRole ? cleanNome : cleanNome.replace(/^(dr|dra)\.?\s+/i, '').trim()
    }
    if (isClinicalRole) {
      const firstName = cleanNome.split(/\s+/)[0].toLowerCase()
      const isFeminine = firstName.endsWith('a') || ['aline', 'simone', 'monique', 'janice', 'viviane', 'tatiane', 'cristiane'].includes(firstName)
      return `${isFeminine ? 'Dra.' : 'Dr.'} ${cleanNome}`
    }
    return cleanNome
  }, [profile?.nome, profile?.role, session?.user?.user_metadata])

  const avatarUrl = useMemo(() => (
    (profile as any)?.avatar_url ||
    (profile as any)?.foto_url ||
    session?.user?.user_metadata?.avatar_url ||
    session?.user?.user_metadata?.picture ||
    session?.user?.user_metadata?.foto_url ||
    null
  ), [profile, session?.user?.user_metadata])

  const initials = useMemo(() => {
    const rawNome = profile?.nome || session?.user?.user_metadata?.nome || ''
    if (!rawNome.trim()) return 'US'
    const clean = rawNome.replace(/^(dr|dra|dr\(a\))\.\s*/i, '').trim()
    const parts = clean.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
    return clean.substring(0, 2).toUpperCase() || 'US'
  }, [profile?.nome, session?.user?.user_metadata])

  const clinicaNome = clinica?.nome_exibido || clinica?.nome || 'Clínica Odontológica'

  const roleDisplayMap: Record<string, { label: string; color: string }> = {
    super_admin: { label: 'Super Admin', color: 'bg-[var(--primary-subtle)] text-[var(--primary)] border-[var(--primary)]/30' },
    admin: { label: 'Administrador', color: 'bg-[var(--primary-subtle)] text-[var(--primary)] border-[var(--primary)]/30' },
    admin_clinica: { label: 'Administrador', color: 'bg-[var(--primary-subtle)] text-[var(--primary)] border-[var(--primary)]/30' },
    dentista: { label: 'Cirurgião-Dentista', color: 'bg-[var(--success-bg)] text-[var(--success)] border-[var(--success)]/30' },
    financeiro: { label: 'Gestor Financeiro', color: 'bg-[var(--warning-bg)] text-[var(--warning)] border-[var(--warning)]/30' },
    recepcao: { label: 'Recepção & Atendimento', color: 'bg-[var(--primary-subtle)] text-[var(--primary)] border-[var(--primary)]/30' },
  }
  const roleInfo = profile?.role ? (roleDisplayMap[profile.role] ?? null) : null

  const dataExtenso = useMemo(() =>
    new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()),
    [])

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

  async function loadData(valorMes: string) {
    setCarregando(true)
    const [ano, mes] = valorMes.split('-').map(Number)
    const [m, c, k, rd] = await Promise.all([
      fetchDashboardMetrics(ano, mes - 1),
      fetchDashboardCharts(),
      fetchDashboardKpis(ano, mes - 1),
      isFinanceiroOrAdmin
        ? fetchReceitaDespesa6Meses(ano, mes - 1)
        : Promise.resolve({ success: false, data: undefined }),
    ])
    if (m.success) setMetrics(m.data)
    if (c.success) setCharts(c.data)
    setKpis(k.success ? k : null)
    setReceitaDespesa(rd.success && rd.data ? rd.data : null)
    setCarregando(false)
  }

  async function loadAlerts() {
    setCarregandoAlerts(true)
    const a = await fetchDashboardAlerts()
    if (a.success) setAlerts(a.data)
    setCarregandoAlerts(false)
  }

  useEffect(() => { loadData(mesSelecionado) }, [mesSelecionado, isFinanceiroOrAdmin])
  useEffect(() => { loadAlerts() }, [])

  async function abrirNovaConsulta() {
    setNovaConsultaOpen(true)
    if (modalPacientes.length === 0 || modalDentistas.length === 0) {
      const [pacRes, dentRes] = await Promise.all([
        supabase.from('pacientes').select('id, nome').order('nome', { ascending: true }),
        supabase.from('user_profiles').select('id, nome').eq('role', 'dentista').order('nome', { ascending: true }),
      ])
      if (pacRes.data) setModalPacientes(pacRes.data)
      if (dentRes.data) setModalDentistas(dentRes.data)
    }
  }

  // Contagem total de alertas para badge
  const totalAlertas = (alerts?.estoqueCritico.length ?? 0) + (alerts?.despesasVencidas.length ?? 0)

  return (
    <div className="flex flex-col min-h-dvh w-full h-full bg-[var(--bg-base)] text-[var(--text-primary)] overflow-y-auto print:bg-white print:text-[var(--text-primary)]">
      <style dangerouslySetInnerHTML={{
        __html: `
        @media print {
          body * { visibility: hidden; }
          #printable-dashboard, #printable-dashboard * { visibility: visible; }
          #printable-dashboard { position: absolute; left: 0; top: 0; width: 100%; }
          .no-print { display: none !important; }
        }
      `}} />

      {/* ── Cabeçalho ─────────────────────────────────────────────────────── */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between p-4 sm:p-6 lg:p-8 border-b border-[var(--border)] bg-[var(--bg-surface)] shadow-2xs shrink-0 no-print gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-black text-[var(--text-primary)] tracking-tight">
            {isFinanceiroOrAdmin ? 'Visão geral da clínica' : 'Dashboard Clínico'}
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-[var(--text-muted)] mt-1">
            {isFinanceiroOrAdmin
              ? 'Acompanhamento gerencial, financeiro e operacional da clínica'
              : 'Resumo diário e atalhos operacionais rápidos'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl px-3.5 py-2 shadow-2xs transition-all hover:border-[var(--border-medium)]">
            <label htmlFor="overview-periodo" className="text-xs font-extrabold text-[var(--text-muted)] uppercase tracking-wider">
              Período:
            </label>
            <input
              id="overview-periodo"
              type="month"
              value={mesSelecionado}
              onChange={(e) => setMesSelecionado(e.target.value)}
              className="bg-transparent border-none focus:outline-none text-xs sm:text-sm font-bold text-[var(--text-primary)] cursor-pointer"
            />
          </div>

          {canCreateClinical && (
            <>
              <button
                type="button"
                onClick={abrirNovaConsulta}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[var(--primary-fill)] hover:bg-[var(--primary-fill-hover)] text-[var(--on-primary)] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                <Plus size={15} />
                Nova consulta
              </button>
              <button
                type="button"
                onClick={() => setNovoPacienteOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs sm:text-sm font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Plus size={15} className="text-[var(--primary)]" />
                Novo paciente
              </button>
            </>
          )}

          {canCreateBilling && (
            <Link
              href="/financeiro"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs sm:text-sm font-bold text-[var(--text-primary)] transition-colors"
            >
              <Plus size={15} className="text-[var(--primary)]" />
              Nova cobrança
            </Link>
          )}
        </div>
      </header>

      <main id="printable-dashboard" className="flex-1 p-6 sm:p-8 max-w-[1400px] mx-auto w-full flex flex-col gap-10 sm:gap-12 min-w-0">

        {/* Print header */}
        <div className="hidden print:block mb-8">
          <h1 className="text-3xl font-extrabold text-[var(--text-primary)]">Relatório Gerencial - OdontoSoft</h1>
          <p className="text-[var(--text-secondary)]">Gerado em {new Date().toLocaleDateString('pt-BR')}</p>
        </div>

        {/* ════════════════════════════════════════════════════════════════════
            SEÇÃO 1 — VISÃO DO DIA
        ════════════════════════════════════════════════════════════════════ */}
        <section aria-label="Visão do Dia">
          <SectionHeader title="Visão do Dia" />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            {/* Card de boas-vindas (7 col) */}
            <div className="lg:col-span-7 bg-[var(--bg-surface)] rounded-3xl p-6 sm:p-8 border border-[var(--border)] shadow-bento relative overflow-hidden flex flex-col justify-between min-w-0">
              <div className="relative z-10">
                <div className="flex items-start sm:items-center gap-4 sm:gap-5 min-w-0">
                  {/* Avatar */}
                  <div className="relative shrink-0">
                    {avatarUrl && !imageError ? (
                      <img
                        src={avatarUrl}
                        alt={displayName}
                        onError={() => setImageError(true)}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[var(--border)]"
                      />
                    ) : (
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[var(--primary-fill)] flex items-center justify-center text-[var(--on-primary)] font-black text-xl sm:text-2xl border-2 border-[var(--border)] shrink-0 select-none">
                        {initials}
                      </div>
                    )}
                    <span title="Usuário conectado ao OdontoSoft" className="absolute -bottom-1 -right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[var(--bg-surface)] ring-2 ring-[var(--bg-surface)]">
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[var(--success)]" />
                    </span>
                  </div>

                  {/* Saudação */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-[var(--text-primary)] tracking-tight leading-tight">
                        {saudacao},{' '}
                        <span className="text-[var(--primary)]">{displayName}</span>!
                      </h2>
                      {roleInfo && (
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${roleInfo.color}`}>
                          {roleInfo.label}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5 font-medium flex items-center gap-2 flex-wrap">
                      <span>{dataExtenso}</span>
                      {clinicaNome && (
                        <>
                          <span className="text-[var(--text-secondary)]">•</span>
                          <span className="font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary-fill)]" />
                            {clinicaNome}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Links rápidos */}
              <div className="relative z-10 mt-6 pt-5 border-t border-[var(--border)] flex flex-wrap items-center justify-end gap-4 text-xs">
                <Link href="/agenda" className="font-bold text-[var(--primary)] hover:text-[var(--primary-hover)] flex items-center gap-1 transition-colors">
                  Grade Semanal <ArrowUpRight size={14} />
                </Link>
                <Link href="/pacientes" className="font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 transition-colors">
                  Buscar Paciente <ArrowUpRight size={14} />
                </Link>
              </div>
            </div>

            {/* Painel do dia: contador + próximos agendamentos (5 col) */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {/* Contador compacto */}
              <div className="bg-[var(--bg-surface)] rounded-3xl p-5 border border-[var(--border)] shadow-bento">
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-[var(--primary-subtle)] text-[var(--primary)] border border-[var(--primary)]/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary-fill)]" />
                    Operacional do Dia
                  </span>
                  <div className="p-2 rounded-xl bg-[var(--primary-subtle)] text-[var(--primary)] border border-[var(--primary)]/30">
                    <CalendarDays size={16} />
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div>
                    <div className="text-3xl font-black text-[var(--text-primary)] tracking-tight leading-none">
                      {carregando ? '...' : metrics?.consultasHoje || 0}
                    </div>
                    <div className="text-xs font-semibold text-[var(--text-secondary)] mt-1">consultas hoje</div>
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <span className="w-2 h-2 rounded-full bg-[var(--success)]" />
                        {metrics?.consultasRealizadasHoje || 0} realizadas
                      </span>
                      <span className="text-[var(--primary)] font-bold">{metrics?.taxaComparecimento || 0}%</span>
                    </div>
                    <div className="w-full bg-[var(--bg-base)] h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-[var(--primary-fill)] h-full rounded-full transition-all duration-700"
                        style={{ width: `${Math.min(metrics?.taxaComparecimento || 0, 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Lista dos próximos agendamentos */}
              <div className="bg-[var(--bg-surface)] rounded-3xl p-5 border border-[var(--border)] shadow-bento flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Clock size={13} className="text-[var(--text-secondary)]" />
                    Próximas consultas
                  </span>
                  <Link href="/agenda" className="text-xs font-bold text-[var(--primary)] hover:text-[var(--primary-hover)] flex items-center gap-0.5 transition-colors">
                    Ver agenda <ArrowUpRight size={12} />
                  </Link>
                </div>
                <AgendamentosDia
                  agendamentos={alerts?.agendamentosDia ?? []}
                  carregando={carregandoAlerts}
                />
              </div>
            </div>
          </div>

          {/* Atalhos clínicos para não-financeiros */}
          {!isFinanceiroOrAdmin && (
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Link href="/agenda" className="group bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--primary)]/40 p-5 sm:p-6 rounded-3xl shadow-bento transition-all flex items-center justify-between">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--primary)]">Operacional</span>
                  <h3 className="font-extrabold text-[var(--text-primary)] text-lg mt-0.5 group-hover:text-[var(--primary)] transition-colors">Acessar Agenda</h3>
                  <p className="text-[var(--text-secondary)] text-xs sm:text-sm mt-0.5">Visualize e gerencie consultas do dia</p>
                </div>
                <div className="p-3.5 bg-[var(--primary-subtle)] text-[var(--primary)] rounded-2xl shrink-0 group-hover:scale-105 transition-transform">
                  <CalendarDays size={22} />
                </div>
              </Link>
              <Link href="/pacientes" className="group bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--primary)]/40 p-5 sm:p-6 rounded-3xl shadow-bento transition-all flex items-center justify-between">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--primary)]">Clínica</span>
                  <h3 className="font-extrabold text-[var(--text-primary)] text-lg mt-0.5 group-hover:text-[var(--primary)] transition-colors">Prontuários e Pacientes</h3>
                  <p className="text-[var(--text-secondary)] text-xs sm:text-sm mt-0.5">Histórico clínico e cadastro de pacientes</p>
                </div>
                <div className="p-3.5 bg-[var(--primary-subtle)] text-[var(--primary)] rounded-2xl shrink-0 group-hover:scale-105 transition-transform">
                  <ClipboardList size={22} />
                </div>
              </Link>
            </div>
          )}
        </section>

        {/* ════════════════════════════════════════════════════════════════════
            SEÇÃO 2 — 4 KPIs EM LINHA CHEIA
        ════════════════════════════════════════════════════════════════════ */}
        <section aria-label="Indicadores Principais">
          <SectionHeader
            title="Indicadores Principais"
            description="Dados por data de lançamento · período selecionado"
          />

          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isFinanceiroOrAdmin && profile?.role !== 'financeiro' ? 'lg:grid-cols-4' : ''} gap-5`}>

            {/* ── KPI 1: Receita do Mês ─────────────────────────────────── */}
            {isFinanceiroOrAdmin && (() => {
              const r = kpis?.receitaMes
              const valor = r?.receitaMes ?? null
              const variacao = r?.variacaoPercent ?? null
              const temDados = valor !== null && valor > 0
              return (
                <div className="bento-card bento-card-interactive p-6 rounded-3xl shadow-bento flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider">Receita + Produção do Mês</span>
                    <div className="h-9 w-9 bg-[var(--primary-subtle)] text-[var(--chart-1)] border border-[var(--primary)]/20 rounded-2xl flex items-center justify-center shrink-0">
                      <TrendingUp size={16} />
                    </div>
                  </div>

                  {carregando ? (
                    <div className="h-9 w-32 rounded-xl bg-[var(--bg-base)] animate-pulse" />
                  ) : temDados ? (
                    <>
                      <span className="text-3xl font-black text-[var(--text-primary)] tracking-tight leading-none">
                        {formatCurrency(valor!)}
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        {variacao !== null ? (
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-lg border flex items-center gap-1 ${
                              variacao >= 0
                                ? 'text-[var(--success)] bg-[var(--success-bg)] border-[var(--success)]/30'
                                : 'text-[var(--error)] bg-[var(--error-bg)] border-[var(--error)]/30'
                            }`}
                          >
                            {variacao >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                            {variacao >= 0 ? '+' : ''}{variacao}%
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-[var(--text-muted)] bg-[var(--bg-base)] border border-[var(--border)] px-2 py-0.5 rounded-lg">
                            —
                          </span>
                        )}
                        <span className="text-xs font-semibold text-[var(--text-muted)]">vs. mês anterior</span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] font-medium mt-auto pt-2 border-t border-[var(--border)]/60">
                        Receita recebida + produção realizada · data de lançamento
                      </p>
                    </>
                  ) : (
                    <div className="flex flex-col gap-1 mt-auto">
                      <span className="text-2xl font-black text-[var(--text-muted)]">—</span>
                      <p className="text-xs text-[var(--text-muted)] font-medium">Nenhuma receita paga no período.</p>
                      <Link href="/financeiro" className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-0.5 mt-1">
                        Registrar receita <ArrowUpRight size={12} />
                      </Link>
                    </div>
                  )}
                </div>
              )
            })()}

            {/* ── KPI 2: A Receber ─────────────────────────────────────── */}
            {isFinanceiroOrAdmin && (() => {
              const r = kpis?.aReceber
              const temDados = r !== undefined && r.count > 0
              return (
                <div className="bento-card bento-card-interactive p-6 rounded-3xl shadow-bento flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider">A Receber</span>
                    <div className="h-9 w-9 bg-[var(--warning-bg)] text-[var(--chart-3)] border border-[var(--warning)]/30 rounded-2xl flex items-center justify-center shrink-0">
                      <Banknote size={16} />
                    </div>
                  </div>

                  {carregando ? (
                    <div className="h-9 w-32 rounded-xl bg-[var(--bg-base)] animate-pulse" />
                  ) : temDados ? (
                    <>
                      <span className="text-3xl font-black text-[var(--warning)] tracking-tight leading-none">
                        {formatCurrency(r!.aReceber)}
                      </span>
                      <span className="text-xs font-semibold text-[var(--text-muted)]">
                        {r!.count} {r!.count === 1 ? 'receita pendente' : 'receitas pendentes'}
                      </span>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)] font-medium">
                        <span>{formatCurrency(r!.desteMes)} deste mês</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatCurrency(r!.mesesAnteriores)} meses anteriores</span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] font-medium mt-auto pt-2 border-t border-[var(--border)]/60">
                        Todas as receitas pendentes até hoje
                      </p>
                    </>
                  ) : (
                    <div className="flex flex-col gap-1 mt-auto">
                      <span className="text-2xl font-black text-[var(--text-muted)]">—</span>
                      <p className="text-xs text-[var(--text-muted)] font-medium">Nenhuma receita pendente.</p>
                      <Link href="/financeiro" className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-0.5 mt-1">
                        Ver financeiro <ArrowUpRight size={12} />
                      </Link>
                    </div>
                  )}
                </div>
              )
            })()}

            {/* ── KPI 3: Comparecimento ───────────────────────────────── */}
            {profile?.role !== 'financeiro' && (() => {
              const c = kpis?.comparecimento
              const percentual = c?.percentual ?? null
              const temBase = percentual !== null && c !== undefined
              return (
                <div className="bento-card bento-card-interactive p-6 rounded-3xl shadow-bento flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider">Comparecimento</span>
                    <div className="h-9 w-9 bg-[var(--bg-base)] text-[var(--chart-1)] border border-[var(--border)] rounded-2xl flex items-center justify-center shrink-0">
                      <Activity size={16} />
                    </div>
                  </div>

                  {carregando ? (
                    <div className="h-9 w-24 rounded-xl bg-[var(--bg-base)] animate-pulse" />
                  ) : temBase ? (
                    <>
                      <span
                        className="text-3xl font-black tracking-tight leading-none"
                        style={{ color: percentual >= 70 ? 'var(--chart-2)' : 'var(--chart-3)' }}
                      >
                        {percentual}%
                      </span>
                      <div className="w-full bg-[var(--bg-base)] h-2 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(percentual, 100)}%`,
                            backgroundColor: percentual >= 70 ? 'var(--chart-2)' : 'var(--chart-3)',
                          }}
                        />
                      </div>
                      <p className="text-xs text-[var(--text-muted)] font-medium">
                        {c!.atendidos} atendidos · {c!.faltas} {c!.faltas === 1 ? 'falta' : 'faltas'}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] font-medium mt-auto pt-2 border-t border-[var(--border)]/60">
                        Consultas passadas · exclui confirmados e cancelados
                      </p>
                    </>
                  ) : (
                    <div className="flex flex-col gap-1 mt-auto">
                      <span className="text-2xl font-black text-[var(--text-muted)]">—</span>
                      <p className="text-xs text-[var(--text-muted)] font-medium">Sem consultas finalizadas no período.</p>
                      <Link href="/agenda" className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-0.5 mt-1">
                        Ver agenda <ArrowUpRight size={12} />
                      </Link>
                    </div>
                  )}
                </div>
              )
            })()}

            {/* ── KPI 4: Pacientes Novos ──────────────────────────────── */}
            {profile?.role !== 'financeiro' && (() => {
              const p = kpis?.pacientesNovos
              const total = p?.pacientesNovos ?? null
              const variacao = p?.variacaoPercent ?? null
              const temDados = total !== null && total > 0
              return (
                <div className="bento-card bento-card-interactive p-6 rounded-3xl shadow-bento flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider">Pacientes Novos</span>
                    <div className="h-9 w-9 bg-[var(--primary-subtle)] text-[var(--chart-1)] border border-[var(--primary)]/30 rounded-2xl flex items-center justify-center shrink-0">
                      <Users size={16} />
                    </div>
                  </div>

                  {carregando ? (
                    <div className="h-9 w-16 rounded-xl bg-[var(--bg-base)] animate-pulse" />
                  ) : temDados ? (
                    <>
                      <span className="text-3xl font-black text-[var(--text-primary)] tracking-tight leading-none">
                        {total}
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        {variacao !== null ? (
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-lg border flex items-center gap-1 ${
                              variacao >= 0
                                ? 'text-[var(--success)] bg-[var(--success-bg)] border-[var(--success)]/30'
                                : 'text-[var(--error)] bg-[var(--error-bg)] border-[var(--error)]/30'
                            }`}
                          >
                            {variacao >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                            {variacao >= 0 ? '+' : ''}{variacao}%
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-[var(--success)] bg-[var(--success-bg)] border border-[var(--success)]/30 px-2 py-0.5 rounded-lg">
                            novo
                          </span>
                        )}
                        <span className="text-xs font-semibold text-[var(--text-muted)]">vs. mês anterior</span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] font-medium mt-auto pt-2 border-t border-[var(--border)]/60">
                        Cadastrados no período selecionado
                      </p>
                    </>
                  ) : (
                    <div className="flex flex-col gap-1 mt-auto">
                      <span className="text-2xl font-black text-[var(--text-muted)]">—</span>
                      <p className="text-xs text-[var(--text-muted)] font-medium">Nenhum paciente novo no período.</p>
                      <Link href="/pacientes" className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-0.5 mt-1">
                        Cadastrar paciente <ArrowUpRight size={12} />
                      </Link>
                    </div>
                  )}
                </div>
              )
            })()}

          </div>
        </section>

        {/* ════════════════════════════════════════════════════════════════════
            SEÇÃO 3 — ANÁLISES FINANCEIRAS E OPERACIONAIS
        ════════════════════════════════════════════════════════════════════ */}
        {(charts || isFinanceiroOrAdmin) && (
          <section aria-label="Análises Financeiras e Operacionais">
            <SectionHeader title="Análises Financeiras e Operacionais" />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">

              {/* Receita × Despesa (6 meses) — exclusivo para financeiro/admin */}
              {isFinanceiroOrAdmin && (
                <div className={`${profile?.role === 'financeiro' ? 'lg:col-span-12' : 'lg:col-span-7'} bg-[var(--bg-surface)] border border-[var(--border)] rounded-3xl p-5 sm:p-8 shadow-bento flex flex-col min-w-0`}>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-5">
                    <div>
                      <h3 className="text-lg font-black text-[var(--text-primary)] tracking-tight">
                        Receita × Despesa (6 meses)
                      </h3>
                      <p className="text-xs sm:text-sm font-semibold text-[var(--text-muted)] mt-0.5">
                        Últimos 6 meses até o período selecionado · fuso America/Sao_Paulo
                      </p>
                    </div>
                  </div>

                  {/* Legenda explicando a base de cada série */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-5">
                    <div className="flex items-start gap-2.5 px-3 py-2 rounded-2xl bg-[var(--bg-base)] border border-[var(--border)]">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 mt-0.5"
                        style={{ backgroundColor: 'var(--chart-1)' }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[var(--text-primary)]">
                          Receitas + Produção {receitaDespesa && !carregando ? `· ${formatCurrency(receitaDespesa.totalReceitas6m)}` : ''}
                        </div>
                        <p className="text-xs text-[var(--text-muted)] font-medium">
                          Receitas recebidas (lançamento) + produção (procedimentos realizados)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 px-3 py-2 rounded-2xl bg-[var(--bg-base)] border border-[var(--border)]">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 mt-0.5"
                        style={{ backgroundColor: 'var(--chart-2)' }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[var(--text-primary)]">
                          Despesas {receitaDespesa && !carregando ? `· ${formatCurrency(receitaDespesa.totalDespesas6m)}` : ''}
                        </div>
                        <p className="text-xs text-[var(--text-muted)] font-medium">
                          Despesas pagas por data de pagamento (fallback vencimento)
                        </p>
                      </div>
                    </div>
                  </div>

                  {carregando ? (
                    <div className="h-72 sm:h-80 w-full rounded-2xl bg-[var(--bg-base)] animate-pulse" />
                  ) : !receitaDespesa || !receitaDespesa.hasAnyData ? (
                    <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center p-6 rounded-2xl bg-[var(--bg-base)] border border-dashed border-[var(--border)] gap-2">
                      <Banknote size={24} className="text-[var(--text-muted)]" />
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        Nenhuma receita ou despesa paga nos últimos 6 meses
                      </p>
                      <p className="text-xs text-[var(--text-muted)] max-w-sm">
                        Registre ou quite lançamentos financeiros para acompanhar a evolução mensal da clínica.
                      </p>
                      <Link
                        href="/financeiro"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline"
                      >
                        Registrar lançamento no Financeiro <ArrowUpRight size={12} />
                      </Link>
                    </div>
                  ) : (
                    <div className="h-72 sm:h-80 w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={receitaDespesa.series}
                          margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                          <XAxis
                            dataKey="label"
                            stroke="var(--text-secondary)"
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            stroke="var(--text-secondary)"
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                            width={68}
                            tickFormatter={(value: number) =>
                              value >= 1000
                                ? `R$ ${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`
                                : `R$ ${value}`
                            }
                          />
                          <RechartsTooltip
                            cursor={{ fill: 'var(--bg-hover)' }}
                            contentStyle={{
                              borderRadius: '14px',
                              backgroundColor: 'var(--bg-surface)',
                              border: '1px solid var(--border)',
                              color: 'var(--text-primary)',
                              fontSize: '12px',
                            }}
                            formatter={(value: unknown, name: unknown) => [
                              formatCurrency(Number(value) || 0),
                              String(name ?? ''),
                            ]}
                          />
                          <Bar
                            dataKey="receitas"
                            name="Receitas"
                            fill="var(--chart-1)"
                            radius={[6, 6, 0, 0]}
                          />
                          <Bar
                            dataKey="despesas"
                            name="Despesas"
                            fill="var(--chart-2)"
                            radius={[6, 6, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              )}

              {/* Atendimentos por dentista */}
              {charts && profile?.role !== 'financeiro' && (
                <>
                  <div className={`${isFinanceiroOrAdmin ? 'lg:col-span-5' : 'lg:col-span-12'} bg-[var(--bg-surface)] border border-[var(--border)] rounded-3xl p-6 sm:p-8 shadow-bento flex flex-col justify-between`}>
                    <div className="mb-4">
                      <h3 className="text-lg font-black text-[var(--text-primary)] tracking-tight">Atendimentos</h3>
                      <p className="text-xs sm:text-sm font-semibold text-[var(--text-muted)] mt-0.5">Distribuição por Profissional</p>
                    </div>
                    <div className="flex-1 min-h-[240px] relative">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={charts.dentistDistribution} cx="50%" cy="50%" innerRadius={58} outerRadius={88} paddingAngle={4} dataKey="value">
                            {charts.dentistDistribution.map((entry: any, index: number) => (
                              <Cell key={`cell-${index}`} fill={entry.fill} />
                            ))}
                          </Pie>
                          <RechartsTooltip contentStyle={{ borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-primary)' }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-[var(--border)]/80">
                      {charts.dentistDistribution.map((d: any) => (
                        <div key={d.name} className="flex items-center justify-between text-xs sm:text-sm">
                          <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.fill }} />
                            <span className="font-semibold text-[var(--text-secondary)]">{d.name}</span>
                          </div>
                          <span className="font-black text-[var(--text-primary)]">{d.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-12 bg-[var(--bg-surface)] border border-[var(--border)] rounded-3xl p-6 sm:p-8 shadow-bento">
                    <div className="mb-6">
                      <h3 className="text-lg font-black text-[var(--text-primary)] tracking-tight">Procedimentos Mais Realizados</h3>
                      <p className="text-xs sm:text-sm font-semibold text-[var(--text-muted)] mt-0.5">Top tratamentos executados na clínica</p>
                    </div>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={charts.topProcedures} margin={{ top: 5, right: 30, left: 0, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                          <XAxis dataKey="name" stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} />
                          <YAxis stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} />
                          <RechartsTooltip contentStyle={{ borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-primary)' }} cursor={{ fill: 'var(--bg-hover)' }} />
                          <Bar dataKey="count" radius={[8, 8, 0, 0]} name="Realizados">
                            {charts.topProcedures.map((entry: any, index: number) => (
                              <Cell key={`cell-${index}`} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {/* ════════════════════════════════════════════════════════════════════
            SEÇÃO 4 — PENDÊNCIAS E ALERTAS
            Renderiza somente se houver alertas reais
        ════════════════════════════════════════════════════════════════════ */}
        {(carregandoAlerts || totalAlertas > 0) && (
          <section aria-label="Pendências e Alertas">
            <SectionHeader
              title="Pendências e Alertas"
              description={totalAlertas > 0 ? `${totalAlertas} ${totalAlertas === 1 ? 'item requer atenção' : 'itens requerem atenção'}` : undefined}
            />

            <div className="bg-[var(--bg-surface)] rounded-3xl border border-[var(--border)] shadow-bento p-5 sm:p-6">
              <AlertasRapidos
                estoque={alerts?.estoqueCritico ?? []}
                despesas={alerts?.despesasVencidas ?? []}
                carregando={carregandoAlerts}
                formatCurrency={formatCurrency}
              />
            </div>
          </section>
        )}

      </main>

      <NovoAgendamentoModal
        isOpen={novaConsultaOpen}
        onClose={() => setNovaConsultaOpen(false)}
        onSuccess={() => {
          loadData(mesSelecionado)
          loadAlerts()
        }}
        pacientes={modalPacientes}
        dentistas={modalDentistas}
      />

      <NovoPacienteSlideOver
        isOpen={novoPacienteOpen}
        onClose={() => setNovoPacienteOpen(false)}
        onSuccess={() => {
          loadData(mesSelecionado)
        }}
      />
    </div>
  )
}
