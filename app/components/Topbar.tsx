'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from './RequireAuth'
import { supabase } from '../lib/supabaseClient'
import { logAuthAction } from '@/app/actions/audit'
import { 
  Search, 
  Bell, 
  Settings, 
  LayoutGrid, 
  HeadphonesIcon,
  LogOut,
  User,
  KeyRound,
  ShieldCheck,
  ChevronDown,
  Calculator,
  FileBadge,
  FileText,
  ClipboardPlus,
  Percent,
  ArrowLeft,
  Building2,
  Sun,
  Moon,
  CalendarDays,
  Users,
  DollarSign,
  Package,
  ShoppingCart,
  Truck,
  LayoutDashboard,
  BarChart3,
  TrendingUp,
  UserCog,
  Stethoscope,
  Menu,
  X,
} from 'lucide-react'
import { ROUTE_PERMISSIONS } from '../lib/rbac-client'
import { useTheme } from 'next-themes'
import { exitClinicContextAction } from '@/app/actions/admin-global'
import { BrandMark } from './BrandLogo'
import { toast } from 'sonner'
import NotificacoesDropdown, { NotificationItem } from './NotificacoesDropdown'
import TarefasSlideOver from './TarefasSlideOver'
import CalculadoraModal from './CalculadoraModal'
import ReceituarioRapidoModal from './ReceituarioRapidoModal'
import AtestadoMedicoModal from './AtestadoMedicoModal'
import { ThemeToggle } from './ThemeToggle'
import GlobalSearchModal from './GlobalSearchModal'
import { hasPermission, getToolsVisibility } from '../lib/permissions' 
import { UserRole } from './RequireAuth'
import { useClinica } from '../contexts/ClinicaContext'

// ─── Mapa de permissões por perfil ────────────────────────────────────────────
// A visibilidade do menu Ferramentas é centralizada em app/lib/permissions.ts (getToolsVisibility).

/** Mapeamento de tipos de notificações permitidas por cargo (RBAC) */
const NOTIFICATION_ROLES_MAP: Record<UserRole, NotificationItem['type'][]> = {
  super_admin: ['financial', 'appointment', 'patient', 'lgpd', 'stock', 'system'],
  admin: ['financial', 'appointment', 'patient', 'lgpd', 'stock', 'system'],
  admin_clinica: ['financial', 'appointment', 'patient', 'lgpd', 'stock', 'system'],
  financeiro: ['financial', 'system'],
  recepcao: ['appointment', 'patient', 'system'],
  dentista: ['appointment', 'patient', 'system'],
}

// ─── Rótulos humanizados para os cargos ─────────────────────────────────────────
const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Administrador',
  admin_clinica: 'Admin da Clínica',
  dentista: 'Cirurgião-Dentista',
  recepcao: 'Recepção',
  financeiro: 'Financeiro',
}

function getInitials(name?: string | null): string {
  if (!name || !name.trim()) return 'US'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

// ─── Categorias de navegação principal (Topo - Menus Suspensos) ──────────────
interface NavItem {
  name: string
  path: string
  icon: React.ComponentType<{ className?: string }>
}

interface NavCategory {
  id: 'atendimento' | 'gestao' | 'analises' | 'administracao'
  label: string
  items: NavItem[]
}

const NAV_CATEGORIES: NavCategory[] = [
  {
    id: 'atendimento',
    label: 'Atendimento',
    items: [
      { name: 'Agenda', path: '/agenda', icon: CalendarDays },
      { name: 'Pacientes', path: '/pacientes', icon: Users },
      { name: 'Convênios', path: '/convenios', icon: ShieldCheck },
      { name: 'Prontuários', path: '/prontuarios', icon: FileText },
    ],
  },
  {
    id: 'gestao',
    label: 'Gestão',
    items: [
      { name: 'Financeiro', path: '/financeiro', icon: DollarSign },
      { name: 'Estoque', path: '/estoque', icon: Package },
      { name: 'Compras', path: '/compras', icon: ShoppingCart },
      { name: 'Fornecedores', path: '/fornecedores', icon: Truck },
      { name: 'Comissões', path: '/comissoes', icon: Percent },
    ],
  },
  {
    id: 'analises',
    label: 'Análises',
    items: [
      { name: 'Dashboard', path: '/overview', icon: LayoutDashboard },
      { name: 'Relatórios', path: '/relatorios', icon: BarChart3 },
      { name: 'Desempenho', path: '/performance', icon: TrendingUp },
    ],
  },
  {
    id: 'administracao',
    label: 'Administração',
    items: [
      { name: 'Configurações', path: '/configuracoes', icon: Settings },
      { name: 'Usuários', path: '/usuarios', icon: UserCog },
      { name: 'Controle de Prótese', path: '/controle-de-protese', icon: Stethoscope },
    ],
  },
]

const GLOBAL_ADMIN_LINKS = [
  { name: 'Painel Geral', path: '/admin' },
  { name: 'Clínicas', path: '/admin/clinicas' },
  { name: 'Usuários', path: '/admin/usuarios' },
  { name: 'Assinaturas', path: '/admin/assinaturas' },
]

// ─────────────────────────────────────────────────────────────────────────────

export default function Topbar() {
  const pathname = usePathname()
  const router = useRouter()
  const { profile, session } = useAuth()
  const { clinica, isSuperAdminContext, refreshClinica } = useClinica()
  const { theme, setTheme } = useTheme()
  
  const [isDropdownOpen,   setIsDropdownOpen]   = useState(false)
  const [isUserMenuOpen,   setIsUserMenuOpen]   = useState(false)
  const [isToolsOpen,      setIsToolsOpen]      = useState(false)
  const [isMoreNavOpen,    setIsMoreNavOpen]    = useState(false)
  const [openCategory,     setOpenCategory]     = useState<string | null>(null)
  const [isTarefasOpen,    setIsTarefasOpen]    = useState(false)
  const [isCalculadoraOpen,  setIsCalculadoraOpen]  = useState(false)
  const [isReceituarioOpen,  setIsReceituarioOpen]  = useState(false)
  const [isAtestadoOpen,     setIsAtestadoOpen]     = useState(false)
  const [isSearchOpen,     setIsSearchOpen]     = useState(false)
  const [notifications,    setNotifications]    = useState<NotificationItem[]>([])

  const userMenuRef = useRef<HTMLDivElement>(null)
  const toolsMenuRef = useRef<HTMLDivElement>(null)
  const moreNavRef = useRef<HTMLDivElement>(null)

  // Fechar menus ao clicar/tocar fora
  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setIsUserMenuOpen(false)
      }
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(target)) {
        setIsToolsOpen(false)
      }
      if (moreNavRef.current && !moreNavRef.current.contains(target)) {
        setIsMoreNavOpen(false)
      }
    }
    if (isUserMenuOpen || isToolsOpen || isMoreNavOpen) {
      document.addEventListener('pointerdown', handlePointerDown)
    }
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [isUserMenuOpen, isToolsOpen, isMoreNavOpen])

  // Fechar menus na troca de rota
  useEffect(() => {
    setIsToolsOpen(false)
    setIsUserMenuOpen(false)
    setIsDropdownOpen(false)
    setIsMoreNavOpen(false)
  }, [pathname])

  // Fechar menus ao pressionar Escape
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsUserMenuOpen(false)
        setIsToolsOpen(false)
        setIsMoreNavOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Atalho de teclado para busca global
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setIsSearchOpen((open) => !open)
      }
    }
    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [])

  const role = (profile?.role as UserRole) || 'recepcao'

  // Notificações reais da clínica + alertas operacionais filtrados por cargo
  useEffect(() => {
    async function fetchNotifications() {
      const notifs: NotificationItem[] = []

      try {
        // 1. Alertas cadastrados no sistema
        const { data: alertasRaw } = await supabase
          .from('alertas')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(10)

        if (alertasRaw && alertasRaw.length > 0) {
          alertasRaw.forEach((a: any) => {
            notifs.push({
              id: a.id,
              type: (a.tipo as NotificationItem['type']) || 'system',
              title: a.titulo || a.title || 'Aviso do Sistema',
              description: a.mensagem || a.descricao || a.description || '',
              time: a.created_at ? new Date(a.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Recente',
              unread: a.read === false || a.unread === true,
              link: a.link || undefined,
            })
          })
        }

        // 2. Alertas Financeiros (apenas admin e financeiro)
        if (role === 'admin' || role === 'admin_clinica' || role === 'financeiro') {
          const { count: despesasPendentesCount } = await supabase
            .from('despesas')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'pendente')

          if (despesasPendentesCount && despesasPendentesCount > 0) {
            notifs.push({
              id: 'notif-despesas-pendentes',
              type: 'financial',
              title: 'Contas a Pagar / Pendências',
              description: `${despesasPendentesCount} despesa${despesasPendentesCount > 1 ? 's' : ''} aguardando liquidação e baixa no fluxo de caixa.`,
              time: 'Hoje',
              unread: true,
              link: '/financeiro',
            })
          }

          const { count: receitasPendentesCount } = await supabase
            .from('receitas')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'pendente')

          if (receitasPendentesCount && receitasPendentesCount > 0) {
            notifs.push({
              id: 'notif-receitas-pendentes',
              type: 'financial',
              title: 'Recebimentos Pendentes',
              description: `${receitasPendentesCount} receita${receitasPendentesCount > 1 ? 's' : ''} aguardando confirmação de pagamento.`,
              time: 'Hoje',
              unread: true,
              link: '/financeiro',
            })
          }
        }

        // 3. Alertas de Agenda e Pacientes (admin, dentista, recepcao)
        if (role === 'admin' || role === 'admin_clinica' || role === 'dentista' || role === 'recepcao') {
          notifs.push({
            id: 'notif-agenda-hoje',
            type: 'appointment',
            title: 'Consultas e Agenda do Dia',
            description: 'Verifique os horários marcados, confirmações e retornos agendados para hoje.',
            time: 'Manhã',
            unread: false,
            link: '/agenda',
          })

          notifs.push({
            id: 'notif-pacientes-novos',
            type: 'patient',
            title: 'Pacientes em Atendimento',
            description: 'Novos pacientes cadastrados recentemente aguardando evolução e anamnese.',
            time: 'Recente',
            unread: true,
            link: '/pacientes',
          })
        }

        // 4. Alertas de Gestão, LGPD e Estoque (exclusivo admin / gestores)
        if (role === 'admin' || role === 'admin_clinica' || role === 'super_admin') {
          const { count: lgpdPendentesCount } = await supabase
            .from('pacientes')
            .select('id', { count: 'exact', head: true })
            .or('lgpd_aceite.is.null,lgpd_aceite.eq.false')

          if (lgpdPendentesCount && lgpdPendentesCount > 0) {
            notifs.push({
              id: 'notif-lgpd-pendentes',
              type: 'lgpd',
              title: 'Conformidade LGPD Pendente',
              description: `${lgpdPendentesCount} paciente${lgpdPendentesCount > 1 ? 's' : ''} aguardando aceite formal de proteção de dados.`,
              time: 'Hoje',
              unread: true,
              link: '/pacientes',
            })
          }

          // Consulta real na tabela estoque respeitando isolamento multi-tenant
          const effectiveClinicaId = profile?.clinica_id || clinica?.id
          let estoqueQuery = supabase
            .from('estoque')
            .select('id, nome, quantidade, minimo')

          if (effectiveClinicaId) {
            estoqueQuery = estoqueQuery.eq('clinica_id', effectiveClinicaId)
          }

          const { data: estoqueItens, error: estoqueError } = await estoqueQuery

          if (!estoqueError && estoqueItens && estoqueItens.length > 0) {
            const itensCriticos = estoqueItens.filter((item: any) => {
              const qtd = Number(item.quantidade ?? 0)
              const min = Number(item.minimo ?? 0)
              return min > 0 && qtd <= min
            })

            if (itensCriticos.length > 0) {
              const nomesAmostra = itensCriticos.slice(0, 2).map((i: any) => i.nome).join(', ')
              const sufixoMais = itensCriticos.length > 2 ? ` e mais ${itensCriticos.length - 2} item(ns)` : ''
              notifs.push({
                id: 'notif-estoque-critico',
                type: 'stock',
                title: 'Alerta de Estoque Mínimo',
                description: `${itensCriticos.length} ${itensCriticos.length === 1 ? 'item atingiu' : 'itens atingiram'} o estoque mínimo de segurança (${nomesAmostra}${sufixoMais}).`,
                time: 'Hoje',
                unread: true,
                link: '/estoque',
              })
            }
          }
        }

        setNotifications(notifs)
      } catch (err) {
        console.error('Erro ao carregar notificações:', err)
      }
    }

    fetchNotifications()
  }, [role, profile?.clinica_id, clinica?.id])

  // Notificações visíveis e badge filtrados estritamente por perfil (RBAC)
  const visibleNotifications = useMemo(() => {
    const allowed = NOTIFICATION_ROLES_MAP[role] || ['system']
    return notifications.filter(n => allowed.includes(n.type))
  }, [notifications, role])

  const unreadCount = visibleNotifications.filter(n => n.unread).length

  const handleMarkAsRead = (id: string) => {
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, unread: false } : n))
    )
  }

  const handleClearAll = () => {
    setNotifications(prev =>
      prev.map(n => ({ ...n, unread: false }))
    )
    toast.success('Todas as notificações foram marcadas como lidas.')
  }

  async function logout() {
    const { performUnifiedLogout } = await import('@/app/lib/logout')
    await performUnifiedLogout(supabase)
    router.push('/login')
  }

  // ─── Flags de visibilidade derivadas do role e contexto ──────────────────────
  const isSuper = profile?.role === 'super_admin'
  const {
    canSeeTools,
    canSeeMedicalDocs,
    canSeeProntuarios,
    canSeeFinancialGroup,
  } = getToolsVisibility(role, isSuperAdminContext)
  const canSeeClinicalGroup = canSeeProntuarios
  const isAdmin = (isSuper && isSuperAdminContext) || hasPermission(role, ['admin', 'admin_clinica'])

  const renderedCategories = useMemo(() => {
    if (isSuper && !isSuperAdminContext) {
      return []
    }
    const allowedRoutes = isSuper && isSuperAdminContext
      ? null
      : (role ? ROUTE_PERMISSIONS[role] ?? [] : [])

    return NAV_CATEGORIES.map((cat) => ({
      ...cat,
      items: allowedRoutes === null
        ? cat.items
        : cat.items.filter((item) =>
            allowedRoutes.some((r) => item.path === r || item.path.startsWith(r + '/'))
          ),
    })).filter((cat) => cat.items.length > 0)
  }, [isSuper, isSuperAdminContext, role])

  async function handleVoltarPainelGlobal() {
    try {
      const res = await exitClinicContextAction()
      if (res.success) {
        toast.success('Retornando ao Painel Administrativo Global.')
        await refreshClinica()
        router.push('/admin')
      }
    } catch (err: any) {
      toast.error(err.message || 'Erro ao retornar ao painel global.')
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <header className="relative h-16 w-full flex items-center justify-between mobile-landscape-header gap-2 px-3 sm:px-5 xl:px-8 z-50 overflow-visible bg-[var(--bg-surface)] border-b border-[var(--border)] shrink-0 transition-colors duration-200">
      
      {/* ── Lado esquerdo: Menu Móvel/Tablet + Logo + Nav ── */}
      <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-4 xl:gap-6 min-w-0 flex-1">
        {/* Botão de navegação completa para celular (vertical/horizontal) e tablet (< lg) */}
        <div className="relative lg:hidden shrink-0" ref={moreNavRef}>
          <button
            type="button"
            onClick={() => {
              setIsMoreNavOpen((prev) => !prev)
              setIsToolsOpen(false)
              setIsUserMenuOpen(false)
            }}
            className={`flex items-center justify-center min-h-[44px] min-w-[44px] rounded-2xl border transition-all active:scale-95 ${
              isMoreNavOpen
                ? 'bg-[var(--primary-subtle)] border-[var(--primary)]/40 text-[var(--primary)]'
                : 'bg-[var(--bg-base)] border-[var(--border)] text-[var(--text-primary)] hover:border-[var(--border-medium)]'
            }`}
            aria-expanded={isMoreNavOpen}
            aria-haspopup="true"
            aria-label="Abrir menu de módulos"
          >
            {isMoreNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {isMoreNavOpen && (
            <>
              <div
                className="fixed inset-0 z-40 bg-black/25"
                aria-hidden="true"
                onClick={() => setIsMoreNavOpen(false)}
              />
              <div
                role="menu"
                className="fixed left-2 right-2 top-[4.25rem] max-h-[calc(100dvh-5rem)] overflow-y-auto bg-[var(--bg-surface)] rounded-3xl shadow-lg border border-[var(--border)] p-3 z-[70] animate-in fade-in-50 zoom-in-95 duration-150 sm:max-w-lg"
              >
                {isSuper && !isSuperAdminContext ? (
                  <div className="space-y-1">
                    <p className="px-3 pt-1 pb-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                      Painel Global
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                      {GLOBAL_ADMIN_LINKS.map((link) => {
                        const isBaseMatch = link.path === '/admin'
                          ? pathname === '/admin'
                          : pathname === link.path || pathname.startsWith(link.path + '/')
                        return (
                          <Link
                            key={link.path}
                            href={link.path}
                            prefetch={true}
                            onClick={() => setIsMoreNavOpen(false)}
                            className={`flex items-center min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${
                              isBaseMatch
                                ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-base)]'
                            }`}
                          >
                            {link.name}
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 divide-y divide-[var(--border)]">
                    {renderedCategories.map((cat, idx) => (
                      <div key={cat.id} className={idx > 0 ? 'pt-3' : ''}>
                        <p className="px-3 pb-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                          {cat.label}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {cat.items.map((item) => {
                            const Icon = item.icon
                            const isItemActive =
                              pathname === item.path ||
                              pathname.startsWith(item.path + '/') ||
                              pathname.startsWith('/dashboard' + item.path)
                            return (
                              <Link
                                key={item.path}
                                href={item.path}
                                prefetch={true}
                                onClick={() => setIsMoreNavOpen(false)}
                                className={`flex items-center gap-2.5 min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${
                                  isItemActive
                                    ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-base)]'
                                }`}
                              >
                                <Icon className="h-4 w-4 shrink-0" />
                                <span className="truncate">{item.name}</span>
                              </Link>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <Link 
          href={isSuper && !isSuperAdminContext ? '/admin' : '/overview'} 
          prefetch={true} 
          className="flex items-center gap-2 sm:gap-2.5 min-h-[44px] min-w-[44px] justify-center sm:justify-start active:scale-95 transition-transform shrink-0"
          aria-label="Início"
        >
          {clinica?.logo_url ? (
            <div className="h-9 w-9 rounded-2xl overflow-hidden flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border)]/80  shadow-2xs shrink-0">
              <img
                src={clinica.logo_url}
                alt="Logo da clínica"
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <BrandMark size="md" />
          )}
          <div className="hidden sm:flex items-center gap-2 min-w-0">
            <h1 
              className="text-base lg:text-lg xl:text-xl font-black text-[var(--text-primary)] tracking-tight truncate max-w-[150px] md:max-w-[200px] lg:max-w-[160px] xl:max-w-[240px]" 
              title={isSuper && !isSuperAdminContext ? 'OdontoSoft Global' : (clinica?.nome_exibido?.trim() || clinica?.nome?.trim() || 'OdontoSoft')}
            >
              {isSuper && !isSuperAdminContext ? 'OdontoSoft' : (clinica?.nome_exibido?.trim() || clinica?.nome?.trim() || 'OdontoSoft')}
            </h1>
            {isSuper && !isSuperAdminContext && (
              <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-md text-xs font-black uppercase tracking-wider bg-[var(--primary-subtle)] text-[var(--primary)] border border-[var(--primary)]/30 shrink-0 whitespace-nowrap">
                Painel Global
              </span>
            )}
          </div>
        </Link>

        {/* Nav principal — 4 categorias com menus suspensos ou painel global (desktop >= lg) */}
        <nav className="hidden lg:flex items-center gap-1 bg-[var(--bg-base)] p-1 rounded-2xl border border-[var(--border)] min-w-0">
          {isSuper && !isSuperAdminContext ? (
            GLOBAL_ADMIN_LINKS.map((link) => {
              const isBaseMatch = link.path === '/admin'
                ? pathname === '/admin'
                : pathname === link.path || pathname.startsWith(link.path + '/')
              return (
                <Link
                  key={link.name}
                  href={link.path}
                  prefetch={true}
                  className={`inline-flex items-center px-2.5 lg:px-3 py-1.5 rounded-xl text-xs lg:text-sm font-bold whitespace-nowrap shrink-0 transition-all active:scale-95 ${
                    isBaseMatch
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {link.name}
                </Link>
              )
            })
          ) : (
            renderedCategories.map((cat) => {
              const isCatActive = cat.items.some(
                (item) => pathname === item.path || pathname.startsWith(item.path + '/') || pathname.startsWith('/dashboard' + item.path)
              )
              const isOpen = openCategory === cat.id
              return (
                <div key={cat.id} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setOpenCategory(isOpen ? null : cat.id)}
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                    className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-xl text-xs lg:text-sm font-bold whitespace-nowrap transition-all active:scale-95 ${
                      isCatActive || isOpen
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      className="absolute left-0 top-full mt-2 w-56 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] p-1.5 z-50 shadow-lg"
                    >
                      {cat.items.map((item) => {
                        const Icon = item.icon
                        const isItemActive = pathname === item.path || pathname.startsWith(item.path + '/') || pathname.startsWith('/dashboard' + item.path)
                        return (
                          <Link
                            key={item.path}
                            href={item.path}
                            prefetch={true}
                            onClick={() => setOpenCategory(null)}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs lg:text-sm font-semibold transition-colors ${
                              isItemActive
                                ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-base)]'
                            }`}
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span>{item.name}</span>
                          </Link>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </nav>
      </div>

      {/* ── Lado direito: Ferramentas Rápidas + Suporte + Busca + Ações + Perfil ── */}
      <div className="flex items-center gap-1.5 lg:gap-2 xl:gap-2.5 shrink-0">

        {/* ── Menu Dropdown: Utilitários Clínicos Rápidos ── */}
        {canSeeTools && (
          <div className="relative" ref={toolsMenuRef}>
            <button
              onClick={() => {
                setIsToolsOpen((prev) => !prev)
                setIsUserMenuOpen(false)
                setIsMoreNavOpen(false)
              }}
              className={`flex items-center justify-center gap-1.5 sm:gap-2 min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all border outline-none active:scale-[0.98] ${
                isToolsOpen
                  ? 'bg-[var(--bg-base)] border-[var(--border-medium)] text-[var(--primary)]'
                  : 'bg-[var(--bg-base)] border-[var(--border)] hover:border-[var(--border-medium)] text-[var(--text-primary)]'
              }`}
              aria-expanded={isToolsOpen}
              aria-haspopup="true"
              aria-label="Abrir menu de ferramentas rápidas"
            >
              <LayoutGrid className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
              <span className="hidden md:inline">Ferramentas</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-200 shrink-0 ${
                  isToolsOpen ? 'rotate-180 text-[var(--primary)]' : ''
                }`}
              />
            </button>

            {isToolsOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/25 sm:hidden"
                  aria-hidden="true"
                  onClick={() => setIsToolsOpen(false)}
                />
                <div 
                  className="fixed left-2 right-2 top-[72px] max-h-[calc(100dvh-5.5rem)] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-84 sm:max-h-[calc(100dvh-5rem)] overflow-y-auto bg-[var(--bg-surface)] rounded-3xl shadow-md border border-[var(--border)] py-2 z-[70] animate-in fade-in-50 zoom-in-95 duration-150 origin-top-right divide-y divide-[var(--border)]"
                  role="menu"
                >
                {/* ── GRUPO 1: UTILITÁRIOS RÁPIDOS ── */}
                <div className="py-1 px-1.5 space-y-0.5">
                  <div className="px-3 pt-2 pb-1">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                      Utilitários Rápidos
                    </p>
                  </div>

                  {/* Calculadora */}
                  <button
                    onClick={() => { setIsCalculadoraOpen(prev => !prev); setIsToolsOpen(false) }}
                    className="flex items-center gap-3 w-full px-3 py-2 text-xs sm:text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-xl font-medium transition-colors group text-left"
                  >
                    <div className="p-2 rounded-xl bg-[var(--bg-base)] group-hover:bg-[var(--primary-subtle)] group-hover:text-[var(--primary)] transition-colors shrink-0">
                      <Calculator className="h-4 w-4" />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-semibold text-[var(--text-primary)]">Calculadora</span>
                      <span className="text-xs text-[var(--text-muted)] font-normal">Cálculos e conversões imediatas</span>
                    </div>
                  </button>

                  {/* Receituário Rápido & Atestado Médico (atos médicos) */}
                  {canSeeMedicalDocs && (
                    <>
                      <button
                        onClick={() => { setIsReceituarioOpen(prev => !prev); setIsToolsOpen(false) }}
                        className="flex items-center gap-3 w-full px-3 py-2 text-xs sm:text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]  hover:bg-[var(--bg-base)] dark:hover:bg-[var(--bg-hover)] rounded-xl font-medium transition-colors group text-left"
                      >
                        <div className="p-2 rounded-xl bg-[var(--bg-base)] dark:bg-[var(--bg-surface)] group-hover:bg-emerald-50 dark:group-hover:bg-emerald-950/50 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors shrink-0">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="flex flex-col">
                          <span className="font-semibold text-[var(--text-primary)]">Receituário Rápido</span>
                          <span className="text-xs text-[var(--text-muted)] font-normal">Emissão ágil com posologia</span>
                        </div>
                      </button>

                      <button
                        onClick={() => { setIsAtestadoOpen(prev => !prev); setIsToolsOpen(false) }}
                        className="flex items-center gap-3 w-full px-3 py-2 text-xs sm:text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-xl font-medium transition-colors group text-left"
                      >
                        <div className="p-2 rounded-xl bg-[var(--bg-base)] group-hover:bg-[var(--primary-subtle)] group-hover:text-[var(--primary)] transition-colors shrink-0">
                          <FileBadge className="h-4 w-4" />
                        </div>
                        <div className="flex flex-col">
                          <span className="font-semibold text-[var(--text-primary)]">Atestado Odontológico</span>
                          <span className="text-xs text-[var(--text-secondary)] font-normal">Declaração e afastamento legal</span>
                        </div>
                      </button>
                    </>
                  )}
                </div>

                {/* ── GRUPO 2: MÓDULOS CLÍNICOS & GESTÃO ── */}
                {canSeeProntuarios && (
                  <div className="py-1 px-1.5 space-y-0.5">
                    <div className="px-3 pt-2 pb-1">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                        Módulos Clínicos & Gestão
                      </p>
                    </div>

                    <Link
                      href="/prontuarios"
                      prefetch={true}
                      onClick={() => setIsToolsOpen(false)}
                      className="flex items-center gap-3 w-full px-3 py-2 text-xs sm:text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-xl font-medium transition-colors group"
                    >
                      <div className="p-2 rounded-xl bg-[var(--bg-base)] group-hover:bg-[var(--primary-subtle)] group-hover:text-[var(--primary)] transition-colors shrink-0">
                        <ClipboardPlus className="h-4 w-4" />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-semibold text-[var(--text-primary)]">Prontuário Eletrônico</span>
                        <span className="text-xs text-[var(--text-secondary)] font-normal">Histórico clínico e evoluções</span>
                      </div>
                    </Link>
                  </div>
                )}

                {/* ── GRUPO 3: MÓDULOS FINANCEIROS & AVANÇADOS ── */}
                {canSeeFinancialGroup && (
                  <div className="py-1 px-1.5 space-y-0.5">
                    <div className="px-3 pt-2 pb-1">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                        Módulos Financeiros & Avançados
                      </p>
                    </div>

                    <Link
                      href="/comissoes"
                      prefetch={true}
                      onClick={() => setIsToolsOpen(false)}
                      className="flex items-center gap-3 w-full px-3 py-2 text-xs sm:text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]  hover:bg-[var(--bg-base)] dark:hover:bg-[var(--bg-hover)] rounded-xl font-medium transition-colors group"
                    >
                      <div className="p-2 rounded-xl bg-[var(--bg-base)] dark:bg-[var(--bg-surface)] group-hover:bg-amber-50 dark:group-hover:bg-amber-950/50 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors shrink-0">
                        <Percent className="h-4 w-4" />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-semibold text-[var(--text-primary)]">Controle de Comissões</span>
                        <span className="text-xs text-[var(--text-muted)] font-normal">Repasses e produção dos dentistas</span>
                      </div>
                    </Link>
                  </div>
                )}
              </div>
              </>
            )}
          </div>
        )}

        {/* ── Botão Suporte WhatsApp ── */}
        <button
          onClick={() => window.open('https://wa.me/5511999999999', '_blank')}
          className="hidden xl:flex items-center gap-2 bg-[var(--primary-fill)] hover:bg-[var(--primary-fill-hover)] text-[var(--on-primary)] px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all active:scale-[0.98]"
          title="Falar com Suporte Técnico"
        >
          <HeadphonesIcon className="h-4 w-4" />
          <span>Suporte</span>
        </button>

        {/* ── Busca global com atalho Kbd ── */}
        <button
          onClick={() => setIsSearchOpen(true)}
          className="flex items-center justify-center gap-2.5 min-h-[44px] min-w-[44px] bg-[var(--bg-base)] border border-[var(--border)] px-2.5 sm:px-3.5 py-2 rounded-2xl text-[var(--text-secondary)] transition-all hover:bg-[var(--bg-hover)] hover:border-[var(--border-medium)] text-xs sm:text-sm font-medium group active:scale-[0.98]"
          title="Buscar no sistema (⌘K ou Ctrl+K)"
          aria-label="Buscar no sistema"
        >
          <Search className="h-4 w-4 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors shrink-0" />
          <span className="hidden xl:inline">Buscar...</span>
          <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded-lg bg-[var(--border)] text-xs font-extrabold text-[var(--text-secondary)] border border-[var(--border-medium)] select-none">
            ⌘K
          </kbd>
        </button>

        {/* ── Cluster: Notificações + Alternância de Tema ── */}
        <div className="flex items-center bg-[var(--bg-base)] p-0.5 sm:p-1 rounded-2xl border border-[var(--border)] gap-0.5">
          {/* Notificações com badge */}
          <div className="relative">
            <button
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className={`min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 rounded-xl relative transition-all ${
                isDropdownOpen
                  ? 'bg-[var(--primary-subtle)] text-[var(--primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
              }`}
              title="Notificações da Clínica"
              aria-label="Abrir notificações"
            >
              <Bell className="h-4.5 w-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--error)] px-1 text-xs font-extrabold text-white ring-2 ring-[var(--bg-surface)] animate-in zoom-in-50">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <NotificacoesDropdown
              isOpen={isDropdownOpen}
              onClose={() => setIsDropdownOpen(false)}
              notifications={visibleNotifications}
              onMarkAsRead={handleMarkAsRead}
              onClearAll={handleClearAll}
            />
          </div>

          {/* Alternância de tema claro/escuro (desktop/tablet; no celular fica no menu do avatar) */}
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
        </div>

        {/* Divisor vertical sutil */}
        <div className="h-6 w-px bg-[var(--border)] mx-0.5 hidden sm:block" />

        {/* Botão Contextual: Voltar ao Painel Global para Super Admin em contexto */}
        {isSuper && isSuperAdminContext && (
          <button
            onClick={handleVoltarPainelGlobal}
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[var(--primary-fill)] hover:bg-[var(--primary-fill-hover)] text-[var(--on-primary)] text-xs font-bold transition-all active:scale-[0.98] cursor-pointer shrink-0"
            title="Voltar ao Painel Administrativo Global"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Painel Global</span>
          </button>
        )}

        {/* ── Bloco de Perfil do Usuário + Menu Dropdown Centralizado ── */}
        <div className="relative ml-0.5 sm:ml-2 shrink-0" ref={userMenuRef}>
          <button
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className={`flex items-center justify-center gap-2.5 min-h-[44px] min-w-[44px] p-1 sm:pr-3 rounded-2xl transition-all border outline-none active:scale-[0.98] ${
              isUserMenuOpen
                ? 'bg-[var(--bg-base)] border-[var(--border-medium)]'
                : 'bg-[var(--bg-base)] border-[var(--border)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-medium)]'
            }`}
            aria-expanded={isUserMenuOpen}
            aria-haspopup="true"
            aria-label="Menu de perfil do usuário"
          >
            {/* Avatar sem gradiente nem brilho, iniciais e status online */}
            <div className="relative h-9 w-9 rounded-xl bg-[var(--primary-fill)] text-[var(--on-primary)] flex items-center justify-center font-extrabold text-xs shrink-0">
              {getInitials(profile?.nome)}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[var(--success)] ring-2 ring-[var(--bg-surface)]" />
            </div>

            {/* Informações do utilizador: Nome Completo + Cargo humanizado */}
            <div className="hidden sm:flex flex-col text-left leading-tight pr-0.5">
              <span className="text-xs font-bold text-[var(--text-primary)] truncate max-w-[100px] xl:max-w-[160px]" title={profile?.nome?.trim() || 'Meu Perfil'}>
                {profile?.nome?.trim() || 'Meu Perfil'}
              </span>
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                {ROLE_LABELS[role] || 'Membro da Equipe'}
              </span>
            </div>

            {/* Chevron animado */}
            <ChevronDown
              className={`hidden sm:block h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-200 shrink-0 ${
                isUserMenuOpen ? 'rotate-180 text-[var(--primary)]' : ''
              }`}
            />
          </button>

          {/* Dropdown / Popover Centralizado */}
          {isUserMenuOpen && (
            <div 
              className="absolute right-0 top-full mt-2 w-[min(18rem,calc(100vw-1rem))] max-h-[calc(100dvh-5rem)] overflow-y-auto bg-[var(--bg-surface)] rounded-3xl shadow-md border border-[var(--border)]/80  py-2.5 z-50 animate-in fade-in-50 zoom-in-95 duration-150 origin-top-right divide-y divide-[var(--border)]"
              role="menu"
            >
              {/* Header do Menu com identificação completa */}
              <div className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-2xl bg-[var(--primary-fill)] text-[var(--on-primary)] flex items-center justify-center font-black text-sm shrink-0">
                    {getInitials(profile?.nome)}
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-[var(--text-primary)] truncate" title={profile?.nome?.trim() || 'Usuário'}>
                      {profile?.nome?.trim() || 'Usuário'}
                    </p>
                    <p className="text-xs font-medium text-[var(--text-muted)] truncate" title={session?.user?.email || ''}>
                      {session?.user?.email || 'Acesso seguro'}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase tracking-wide bg-[var(--primary-subtle)] text-[var(--primary)] border border-[var(--primary)]/30">
                    <ShieldCheck className="h-3 w-3" />
                    {ROLE_LABELS[role] || 'Membro da Equipe'}
                  </span>
                </div>
              </div>

              {/* Seção 1: Configurações Pessoais (Perfil, Senha e Credenciais) */}
              <div className="py-1.5 px-1.5 space-y-0.5">
                <p className="px-3 pt-1.5 pb-1 text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
                  Configurações Pessoais
                </p>
                <Link
                  href="/minha-conta"
                  prefetch={true}
                  onClick={() => setIsUserMenuOpen(false)}
                  className="flex items-center gap-2.5 w-full px-3 py-2 text-xs sm:text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]  hover:bg-[var(--bg-base)] dark:hover:bg-[var(--bg-hover)] rounded-xl font-medium transition-colors group"
                >
                  <div className="p-1 rounded-lg bg-[var(--bg-base)] dark:bg-[var(--bg-surface)] group-hover:bg-[var(--primary-subtle)] dark:group-hover:bg-[var(--primary-subtle)] group-hover:text-[var(--primary)] dark:group-hover:text-[var(--primary)] transition-colors">
                    <User className="h-4 w-4" />
                  </div>
                  <div className="flex flex-col text-left">
                    <span className="font-semibold">Meu Perfil</span>
                    <span className="text-xs text-[var(--text-muted)] font-normal">Alterar dados pessoais e identificação</span>
                  </div>
                </Link>

                <Link
                  href="/minha-conta"
                  prefetch={true}
                  onClick={() => setIsUserMenuOpen(false)}
                  className="flex items-center gap-2.5 w-full px-3 py-2 text-xs sm:text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]  hover:bg-[var(--bg-base)] dark:hover:bg-[var(--bg-hover)] rounded-xl font-medium transition-colors group"
                >
                  <div className="p-1 rounded-lg bg-[var(--bg-base)] dark:bg-[var(--bg-surface)] group-hover:bg-amber-50 dark:group-hover:bg-amber-950/50 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div className="flex flex-col text-left">
                    <span className="font-semibold">Segurança & Senha</span>
                    <span className="text-xs text-[var(--text-muted)] font-normal">Modificar senha e acessos</span>
                  </div>
                </Link>

                {/* Alternância de tema (no celular fica dentro do menu do avatar) */}
                <button
                  type="button"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  className="sm:hidden flex items-center gap-2.5 w-full min-h-[44px] px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-base)] dark:hover:bg-[var(--bg-hover)] rounded-xl font-medium transition-colors group"
                >
                  <div className="p-1 rounded-lg bg-[var(--bg-base)] dark:bg-[var(--bg-surface)] group-hover:bg-[var(--primary-subtle)] group-hover:text-[var(--primary)] transition-colors">
                    {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  </div>
                  <div className="flex flex-col text-left">
                    <span className="font-semibold">Tema: {theme === 'dark' ? 'Escuro' : 'Claro'}</span>
                    <span className="text-xs text-[var(--text-muted)] font-normal">Alternar aparência</span>
                  </div>
                </button>
              </div>

              {/* Seção 2: Administração da Clínica (Exclusivo para admin / admin_clinica) */}
              {isAdmin && (
                <div className="py-1.5 px-1.5 space-y-0.5">
                  <p className="px-3 pt-1.5 pb-1 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                    Administração da Clínica
                  </p>
                  <Link
                    href="/configuracoes"
                    prefetch={true}
                    onClick={() => setIsUserMenuOpen(false)}
                    className="flex items-center gap-2.5 w-full px-3 py-2 text-xs sm:text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-xl font-medium transition-colors group"
                  >
                    <div className="p-1 rounded-lg bg-[var(--bg-base)] group-hover:bg-[var(--primary-subtle)] group-hover:text-[var(--primary)] transition-colors">
                      <Settings className="h-4 w-4" />
                    </div>
                    <div className="flex flex-col text-left">
                      <span className="font-semibold">Configurações do Sistema</span>
                      <span className="text-xs text-[var(--text-secondary)] font-normal">Dados da clínica, logotipo e permissões</span>
                    </div>
                  </Link>
                </div>
              )}

              {/* Seção Super Admin: Painel Global da Plataforma */}
              {isSuper && (
                <div className="py-1.5 px-1.5 space-y-0.5">
                  <p className="px-3 pt-1.5 pb-1 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                    Administração Geral SaaS
                  </p>
                  <Link
                    href="/admin"
                    prefetch={true}
                    onClick={() => setIsUserMenuOpen(false)}
                    className="flex items-center gap-2.5 w-full px-3 py-2 text-xs sm:text-sm text-[var(--primary)] hover:bg-[var(--primary-subtle)] rounded-xl font-bold transition-colors group"
                  >
                    <div className="p-1 rounded-lg bg-[var(--primary-subtle)] text-[var(--primary)] transition-colors">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div className="flex flex-col text-left">
                      <span className="font-semibold">Painel Global</span>
                      <span className="text-xs text-[var(--text-secondary)] font-normal">Clínicas, usuários e indicadores</span>
                    </div>
                  </Link>
                </div>
              )}

              {/* Seção 3: Logout */}
              <div className="py-1.5 px-1.5">
                <button
                  onClick={logout}
                  className="flex items-center gap-2.5 w-full min-h-[44px] text-left px-3 py-2 text-xs sm:text-sm text-[var(--error)] hover:bg-[var(--error-bg)] rounded-xl font-bold transition-colors group"
                >
                  <div className="p-1 rounded-lg bg-[var(--error-bg)] transition-colors">
                    <LogOut className="h-4 w-4" />
                  </div>
                  <span>Sair da Conta</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Modais ── */}
      <CalculadoraModal     isOpen={isCalculadoraOpen}  onClose={() => setIsCalculadoraOpen(false)} />
      <ReceituarioRapidoModal isOpen={isReceituarioOpen} onClose={() => setIsReceituarioOpen(false)} />
      <AtestadoMedicoModal  isOpen={isAtestadoOpen}     onClose={() => setIsAtestadoOpen(false)} />
      <GlobalSearchModal    isOpen={isSearchOpen}       onClose={() => setIsSearchOpen(false)} />
    </header>
  )
}