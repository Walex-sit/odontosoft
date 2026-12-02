'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth, UserRole } from './RequireAuth'
import { supabase } from '../lib/supabaseClient'
import { logAuthAction } from '@/app/actions/audit'
import { exitClinicContextAction } from '@/app/actions/admin-global'
import {
  Search,
  Bell,
  Settings,
  LayoutGrid,
  HeadphonesIcon,
  LogOut,
  ArrowLeft,
  Menu,
  X,
} from 'lucide-react'
import NotificacoesDropdown from './NotificacoesDropdown'
import TarefasSlideOver from './TarefasSlideOver'
import CalculadoraModal from './CalculadoraModal'
import ReceituarioRapidoModal from './ReceituarioRapidoModal'
import AtestadoMedicoModal from './AtestadoMedicoModal'
import { ThemeToggle } from './ThemeToggle'
import GlobalSearchModal from './GlobalSearchModal'
import { hasPermission } from '../lib/permissions'
import { useClinica } from '../contexts/ClinicaContext'

// ─── Mapa de permissões por perfil ────────────────────────────────────────────

/** Perfis que enxergam o botão "Ferramentas" na Topbar */
const ROLES_WITH_TOOLS: UserRole[] = [
  'super_admin',
  'admin',
  'admin_clinica',
  'dentista',
  'recepcao',
  'financeiro',
]

/** Perfis que enxergam a seção "Ferramentas Clínicas" */
const ROLES_CLINICAL_TOOLS: UserRole[] = ['super_admin', 'admin', 'admin_clinica', 'dentista', 'recepcao']

/** Perfis que enxergam Receituário e Atestado (atos estritamente médicos) */
const ROLES_MEDICAL_DOCS: UserRole[] = ['super_admin', 'admin', 'admin_clinica', 'dentista']

/** Perfis que enxergam Estoque e Planos de Tratamento */
const ROLES_ADVANCED_MODULES: UserRole[] = ['super_admin', 'admin', 'admin_clinica', 'dentista', 'recepcao']

/** Perfis que enxergam a seção "Módulos Financeiros" */
const ROLES_FINANCIAL_MODULES: UserRole[] = ['super_admin', 'admin', 'admin_clinica', 'financeiro']

/** Mapeamento de notificações permitidas */
interface TopbarNotification {
  id: string
  read?: boolean
  [key: string]: unknown
}

// ─── Links de navegação principal da clínica ──────────────────────────────────
const clinicNavLinks: { name: string; path: string; allowedRoles: UserRole[] }[] = [
  { name: 'Dashboard',     path: '/overview',      allowedRoles: ['admin', 'admin_clinica', 'dentista', 'recepcao', 'financeiro'] },
  { name: 'Agenda',        path: '/agenda',        allowedRoles: ['admin', 'admin_clinica', 'dentista', 'recepcao'] },
  { name: 'Pacientes',     path: '/pacientes',     allowedRoles: ['admin', 'admin_clinica', 'dentista', 'recepcao'] },
  { name: 'Financeiro',    path: '/financeiro',    allowedRoles: ['admin', 'admin_clinica', 'financeiro'] },
  { name: 'Estoque',       path: '/estoque',       allowedRoles: ['admin', 'admin_clinica', 'dentista', 'recepcao'] },
  { name: 'Configurações', path: '/configuracoes', allowedRoles: ['admin', 'admin_clinica'] },
]

const superAdminGlobalLinks: { name: string; path: string }[] = [
  { name: 'Painel Global', path: '/admin' },
  { name: 'Clínicas',      path: '/admin/clinicas' },
  { name: 'Usuários',      path: '/admin/usuarios' },
  { name: 'Assinaturas',   path: '/admin/assinaturas' },
  { name: 'Configurações', path: '/configuracoes' },
]

// ─────────────────────────────────────────────────────────────────────────────

export default function Topbar() {
  const pathname = usePathname()
  const router = useRouter()
  const { profile } = useAuth()
  const { clinica, isSuperAdminContext, refreshClinica } = useClinica()

  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const [isToolsOpen, setIsToolsOpen] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isTarefasOpen, setIsTarefasOpen] = useState(false)
  const [isCalculadoraOpen, setIsCalculadoraOpen] = useState(false)
  const [isReceituarioOpen, setIsReceituarioOpen] = useState(false)
  const [isAtestadoOpen, setIsAtestadoOpen] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [notifications, setNotifications] = useState<TopbarNotification[]>([])

  const toolsMenuRef = useRef<HTMLDivElement>(null)
  const userMenuRef = useRef<HTMLDivElement>(null)

  // Fechar menus ao clicar fora ou pressionar Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(target)) {
        setIsToolsOpen(false)
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setIsUserMenuOpen(false)
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsToolsOpen(false)
        setIsUserMenuOpen(false)
        setIsMobileMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
      window.removeEventListener('keydown', handleEscape)
    }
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

  // Notificações
  useEffect(() => {
    async function fetchNotifications() {
      const { data: { session: currentSession } } = await supabase.auth.getSession()
      if (!currentSession) return
      const { data } = await supabase
        .from('alertas')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20)
      setNotifications((data as TopbarNotification[]) || [])
    }
    void fetchNotifications()
  }, [])

  const unreadCount = notifications.filter((n) => !n.read).length

  async function logout() {
    try {
      await exitClinicContextAction()
    } catch {}
    await logAuthAction('logout')
    await supabase.auth.signOut()
    router.push('/login')
  }

  async function handleVoltarPainelGlobal() {
    try {
      await exitClinicContextAction()
      await refreshClinica()
    } catch {}
    router.push('/admin')
  }

  // ─── Flags de visibilidade derivadas do role e contexto ─────────────────────
  const role = profile?.role
  const isSuperAdmin = role === 'super_admin'
  const isInGlobalAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/')
  const isSuperAdminClinicContext = isSuperAdmin && (isSuperAdminContext || !isInGlobalAdminRoute)

  const canSeeTools =
    isSuperAdminClinicContext || hasPermission(role, ROLES_WITH_TOOLS)
  const canSeeClinicalTools =
    isSuperAdminClinicContext || hasPermission(role, ROLES_CLINICAL_TOOLS)
  const canSeeMedicalDocs =
    isSuperAdminClinicContext || hasPermission(role, ROLES_MEDICAL_DOCS)
  const canSeeAdvancedMods =
    isSuperAdminClinicContext || hasPermission(role, ROLES_ADVANCED_MODULES)
  const canSeeFinancialMods =
    isSuperAdminClinicContext || hasPermission(role, ROLES_FINANCIAL_MODULES)
  const isAdmin =
    isSuperAdminClinicContext || hasPermission(role, ['super_admin', 'admin', 'admin_clinica'])

  const renderedNavLinks = useMemo(() => {
    if (isSuperAdmin && !isSuperAdminClinicContext) {
      return superAdminGlobalLinks
    }
    if (isSuperAdminClinicContext) {
      return clinicNavLinks.map((link) => ({ name: link.name, path: link.path }))
    }
    return clinicNavLinks
      .filter((link) => hasPermission(role, link.allowedRoles))
      .map((link) => ({ name: link.name, path: link.path }))
  }, [isSuperAdmin, isSuperAdminClinicContext, role])

  const brandHref = isSuperAdmin && !isSuperAdminClinicContext ? '/admin' : '/overview'
  const brandTitle =
    isSuperAdmin && !isSuperAdminClinicContext
      ? 'OdontoSoft Global'
      : clinica?.nome_exibido || clinica?.nome || 'OdontoSoft'

  // ───────────────────────────────────────────────────────────────────────────

  return (
    <header className="relative h-16 w-full flex items-center justify-between gap-2 px-3 sm:px-6 z-50 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shadow-sm shrink-0 transition-colors duration-200">
      {/* ── Lado esquerdo: Menu mobile + Logo + Nav ── */}
      <div className="flex items-center gap-2 sm:gap-6 min-w-0">
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen((prev) => !prev)}
          aria-label={isMobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={isMobileMenuOpen}
          className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        <Link href={brandHref} className="flex items-center gap-2.5 min-w-0">
          {clinica?.logo_url ? (
            <div className="h-8 w-8 rounded-lg overflow-hidden flex items-center justify-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm shrink-0">
              <img
                src={clinica.logo_url}
                alt="Logo da clínica"
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div className="h-8 w-8 bg-teal-700 rounded-lg flex items-center justify-center shadow-sm shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
          )}
          <span
            className="hidden sm:block text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate max-w-[180px]"
            title={brandTitle}
          >
            {brandTitle}
          </span>
        </Link>

        {/* Nav principal — desktop/tablet */}
        <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-1">
          {renderedNavLinks.map((link) => {
            const isActive =
              link.path === '/admin'
                ? pathname === '/admin'
                : pathname === link.path || pathname.startsWith(`${link.path}/`)
            return (
              <Link
                key={link.path}
                href={link.path}
                className={`px-3 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {link.name}
              </Link>
            )
          })}
        </nav>
      </div>

      {/* ── Lado direito: Voltar Global (Super Admin em clínica) + Ferramentas + Suporte + Busca + Ações ── */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {isSuperAdminClinicContext && (
          <button
            type="button"
            onClick={handleVoltarPainelGlobal}
            className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Painel Global
          </button>
        )}

        {/* Botão Ferramentas — visível no desktop e mobile */}
        {canSeeTools && !(isSuperAdmin && !isSuperAdminClinicContext) && (
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setIsToolsOpen((prev) => !prev)}
              aria-expanded={isToolsOpen}
              aria-haspopup="menu"
              aria-label="Ferramentas"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-2.5 sm:px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors"
            >
              <LayoutGrid className="h-4 w-4 shrink-0" />
              <span className="hidden lg:inline">Ferramentas</span>
            </button>

            {isToolsOpen && (
              <div
                role="menu"
                className="fixed inset-x-4 top-[4.25rem] md:inset-x-auto md:absolute md:right-0 md:top-full md:mt-2 md:w-64 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 py-2 z-50"
              >
                {canSeeClinicalTools && (
                  <>
                    <p className="px-4 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Ferramentas Clínicas
                    </p>
                    <button
                      type="button"
                      onClick={() => { setIsCalculadoraOpen(true); setIsToolsOpen(false) }}
                      className="w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium"
                    >
                      Calculadora
                    </button>
                    {canSeeMedicalDocs && (
                      <>
                        <button
                          type="button"
                          onClick={() => { setIsReceituarioOpen(true); setIsToolsOpen(false) }}
                          className="w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium"
                        >
                          Receituário Rápido
                        </button>
                        <button
                          type="button"
                          onClick={() => { setIsAtestadoOpen(true); setIsToolsOpen(false) }}
                          className="w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium"
                        >
                          Atestado Médico
                        </button>
                      </>
                    )}
                  </>
                )}

                {canSeeAdvancedMods && (
                  <>
                    <div className="h-px bg-slate-100 dark:bg-slate-700 my-1" />
                    <p className="px-4 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Módulos Avançados
                    </p>
                    <Link
                      href="/estoque"
                      onClick={() => setIsToolsOpen(false)}
                      className="block w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium"
                    >
                      Gestão de Estoque
                    </Link>
                    <Link
                      href="/planos-tratamento"
                      onClick={() => setIsToolsOpen(false)}
                      className="block w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium"
                    >
                      Planos de Tratamento
                    </Link>
                  </>
                )}

                {canSeeFinancialMods && (
                  <>
                    {(canSeeClinicalTools || canSeeAdvancedMods) && (
                      <div className="h-px bg-slate-100 dark:bg-slate-700 my-1" />
                    )}
                    <p className="px-4 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Módulos Financeiros
                    </p>
                    <Link
                      href="/comissoes"
                      onClick={() => setIsToolsOpen(false)}
                      className="block w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium"
                    >
                      Controle de Comissões
                    </Link>
                    <Link
                      href="/regua-cobranca"
                      onClick={() => setIsToolsOpen(false)}
                      className="block w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium"
                    >
                      Régua de Cobrança
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => window.open('https://wa.me/5511999999999', '_blank')}
          className="hidden xl:inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 rounded-xl text-sm font-semibold shadow-xs"
        >
          <HeadphonesIcon className="h-4 w-4" />
          <span>Suporte</span>
        </button>

        {/* Busca global */}
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          aria-label="Buscar"
          className="inline-flex items-center gap-2 min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl text-slate-500 dark:text-slate-300 transition-colors hover:border-slate-300 dark:hover:border-slate-600"
        >
          <Search className="h-4 w-4" />
          <span className="hidden sm:inline text-sm">Buscar...</span>
        </button>

        {/* Ícones de ação */}
        <div className="flex items-center gap-1">
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              aria-label="Notificações"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-2 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl relative transition-colors"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-rose-500" />
              )}
            </button>
            <NotificacoesDropdown
              isOpen={isDropdownOpen}
              onClose={() => setIsDropdownOpen(false)}
              notifications={notifications as never[]}
              onMarkAsRead={(id) =>
                setNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                )
              }
              onClearAll={() =>
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
            />
          </div>

          {isAdmin && (
            <Link
              href="/configuracoes"
              className="hidden sm:inline-flex min-h-[44px] min-w-[44px] items-center justify-center p-2 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-xl transition-colors"
              title="Configurações do Sistema"
              aria-label="Configurações do Sistema"
            >
              <Settings className="h-5 w-5" />
            </Link>
          )}

          <ThemeToggle />
        </div>

        {/* Menu do usuário */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            aria-expanded={isUserMenuOpen}
            aria-label="Menu do usuário"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center px-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full transition-colors hover:border-slate-300"
          >
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {profile?.nome?.substring(0, 2).toUpperCase() || 'US'}
            </span>
          </button>

          {isUserMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 py-2 z-50">
              {isSuperAdminClinicContext && (
                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false)
                    void handleVoltarPainelGlobal()
                  }}
                  className="flex items-center gap-2 w-full text-left px-4 py-2.5 text-sm text-amber-700 dark:text-amber-300 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Voltar ao Painel Global
                </button>
              )}
              {isAdmin && (
                <Link
                  href="/configuracoes"
                  onClick={() => setIsUserMenuOpen(false)}
                  className="flex items-center gap-2 w-full px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium transition-colors"
                >
                  <Settings className="h-4 w-4" />
                  Configurações
                </Link>
              )}
              <button
                type="button"
                onClick={logout}
                className="flex items-center gap-2 w-full text-left px-4 py-2.5 text-sm text-rose-600 dark:text-rose-400 hover:bg-slate-50 dark:hover:bg-slate-700 font-bold transition-colors"
              >
                <LogOut className="h-4 w-4" />
                Sair
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Menu Mobile Drawer ── */}
      {isMobileMenuOpen && (
        <nav
          aria-label="Menu mobile"
          className="md:hidden absolute left-0 right-0 top-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-lg px-4 py-3 z-40 flex flex-col gap-1"
        >
          {renderedNavLinks.map((link) => {
            const isActive =
              link.path === '/admin'
                ? pathname === '/admin'
                : pathname === link.path || pathname.startsWith(`${link.path}/`)
            return (
              <Link
                key={link.path}
                href={link.path}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold ${
                  isActive
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {link.name}
              </Link>
            )
          })}
          {isSuperAdminClinicContext && (
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false)
                void handleVoltarPainelGlobal()
              }}
              className="min-h-[44px] flex items-center gap-2 px-3 rounded-xl text-sm font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar ao Painel Global
            </button>
          )}
        </nav>
      )}

      {/* ── Modais ── */}
      <TarefasSlideOver isOpen={isTarefasOpen} onClose={() => setIsTarefasOpen(false)} />
      <CalculadoraModal isOpen={isCalculadoraOpen} onClose={() => setIsCalculadoraOpen(false)} />
      <ReceituarioRapidoModal isOpen={isReceituarioOpen} onClose={() => setIsReceituarioOpen(false)} />
      <AtestadoMedicoModal isOpen={isAtestadoOpen} onClose={() => setIsAtestadoOpen(false)} />
      <GlobalSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </header>
  )
}
