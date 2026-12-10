'use client'

import { useState, useCallback, useEffect } from 'react'
import { FileBarChart2, Download, Calendar, Users, Search, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/app/components/RequireAuth'
import {
  exportPacientesRelatorio,
  exportAgendamentosRelatorio,
} from '@/app/actions/relatorios'
import type {
  PacienteRelatorioRow,
  AgendamentoRelatorioRow,
} from '@/app/lib/relatorios-types'
import { TableSkeleton } from '@/app/components/ui/Skeleton'
import { EmptyState } from '@/app/components/ui/EmptyState'
import { ErrorState } from '@/app/components/ui/ErrorState'

type ReportTab = 'pacientes' | 'agendamentos'

const ALLOWED_ROLES = ['super_admin', 'admin', 'admin_clinica', 'dentista', 'recepcao']

function toLocalDateInput(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatDateBr(val: string | null): string {
  if (!val) return '—'
  const datePart = val.slice(0, 10)
  const [y, m, d] = datePart.split('-')
  if (!y || !m || !d) return val
  return `${d}/${m}/${y}`
}

function escapeCsvCell(val: string | null | undefined): string {
  const str = (val ?? '').replace(/\r?\n/g, ' ')
  if (str.includes(';') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.map(escapeCsvCell).join(';'))].join(
      '\n'
    )
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export default function RelatoriosPage() {
  const { profile } = useAuth()
  const [activeTab, setActiveTab] = useState<ReportTab>('pacientes')

  const [dataInicial, setDataInicial] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 30)
    return toLocalDateInput(d)
  })
  const [dataFinal, setDataFinal] = useState(() => toLocalDateInput(new Date()))

  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [pacientes, setPacientes] = useState<PacienteRelatorioRow[]>([])
  const [agendamentos, setAgendamentos] = useState<AgendamentoRelatorioRow[]>([])

  const role = profile?.role ?? ''
  const hasAccess = ALLOWED_ROLES.includes(role)

  const carregarRelatorio = useCallback(async () => {
    if (!hasAccess) return
    if (!dataInicial || !dataFinal || dataInicial > dataFinal) {
      toast.error('Período inválido. A data inicial deve ser menor ou igual à data final.')
      return
    }

    setLoading(true)
    setErro(null)
    try {
      if (activeTab === 'pacientes') {
        const res = await exportPacientesRelatorio(dataInicial, dataFinal)
        if (!res.success) {
          setErro(res.error || 'Erro ao carregar relatório de pacientes.')
          setPacientes([])
        } else {
          setPacientes(res.data)
        }
      } else {
        const res = await exportAgendamentosRelatorio(dataInicial, dataFinal)
        if (!res.success) {
          setErro(res.error || 'Erro ao carregar relatório de agendamentos.')
          setAgendamentos([])
        } else {
          setAgendamentos(res.data)
        }
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Erro inesperado ao carregar relatório.'
      setErro(msg)
    } finally {
      setLoading(false)
    }
  }, [activeTab, dataInicial, dataFinal, hasAccess])

  useEffect(() => {
    if (profile && hasAccess) {
      carregarRelatorio()
    }
  }, [profile, hasAccess, carregarRelatorio])

  const handleExportCsv = () => {
    if (activeTab === 'pacientes') {
      if (pacientes.length === 0) return
      const headers = [
        'Nome',
        'Telefone',
        'WhatsApp',
        'E-mail',
        'CPF',
        'Nascimento',
        'Convênio',
        'Gênero',
        'Cidade',
        'Cadastro',
      ]
      const rows = pacientes.map((p) => [
        p.nome ?? '',
        p.telefone ?? '',
        p.whatsapp ?? '',
        p.email ?? '',
        p.cpf_mascarado ?? '',
        formatDateBr(p.data_nascimento),
        p.convenio ?? '',
        p.genero ?? '',
        p.cidade ?? '',
        formatDateBr(p.created_at),
      ])
      downloadCsv(`relatorio-pacientes-${dataInicial}-a-${dataFinal}.csv`, headers, rows)
      toast.success('CSV de pacientes exportado com sucesso.')
    } else {
      if (agendamentos.length === 0) return
      const headers = [
        'Data',
        'Hora',
        'Paciente',
        'Telefone',
        'Procedimento',
        'Status',
        'Observações',
      ]
      const rows = agendamentos.map((a) => [
        formatDateBr(a.data_consulta),
        a.hora_consulta ?? '',
        a.paciente_nome ?? '',
        a.paciente_telefone ?? '',
        a.procedimento ?? '',
        a.status ?? '',
        a.observacoes ?? '',
      ])
      downloadCsv(`relatorio-agendamentos-${dataInicial}-a-${dataFinal}.csv`, headers, rows)
      toast.success('CSV de agendamentos exportado com sucesso.')
    }
  }

  if (profile && !hasAccess) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
        <div className="p-4 rounded-full bg-amber-500/10 text-amber-500 mb-4">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-[var(--text-primary)]">Acesso restrito</h2>
        <p className="text-sm text-[var(--text-muted)] mt-1 max-w-md">
          Seu perfil não possui permissão para acessar os relatórios clínicos e operacionais.
        </p>
      </div>
    )
  }

  const currentCount = activeTab === 'pacientes' ? pacientes.length : agendamentos.length

  return (
    <div className="flex flex-col w-full h-full bg-[var(--bg-base)] text-[var(--text-primary)] overflow-y-auto">
      <header className="p-6 md:p-8 bg-[var(--bg-surface)] border-b border-[var(--border)] shadow-sm shrink-0">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <FileBarChart2 className="h-6 w-6 text-[var(--accent)]" />
              <h1 className="text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
                Relatórios
              </h1>
            </div>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Consulte e exporte em CSV os registros reais de pacientes e agendamentos da clínica.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading || currentCount === 0}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Exportar CSV ({currentCount})
          </button>
        </div>
      </header>

      <div className="max-w-6xl w-full mx-auto p-6 md:p-8 space-y-6">
        {/* Abas e Filtros */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[var(--bg-surface)] p-4 rounded-2xl border border-[var(--border)]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('pacientes')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'pacientes'
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Users className="h-4 w-4" />
              Pacientes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('agendamentos')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'agendamentos'
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Calendar className="h-4 w-4" />
              Agendamentos
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="rel-data-inicial" className="text-xs font-medium text-[var(--text-muted)]">
                De
              </label>
              <input
                id="rel-data-inicial"
                type="date"
                value={dataInicial}
                onChange={(e) => setDataInicial(e.target.value)}
                className="px-3 py-2 rounded-xl text-sm bg-[var(--bg-base)] border border-[var(--border)] text-[var(--text-primary)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="rel-data-final" className="text-xs font-medium text-[var(--text-muted)]">
                Até
              </label>
              <input
                id="rel-data-final"
                type="date"
                value={dataFinal}
                onChange={(e) => setDataFinal(e.target.value)}
                className="px-3 py-2 rounded-xl text-sm bg-[var(--bg-base)] border border-[var(--border)] text-[var(--text-primary)]"
              />
            </div>

            <button
              type="button"
              onClick={carregarRelatorio}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--bg-base)] border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--border)]/40 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Search className="h-4 w-4" />
              Filtrar
            </button>
          </div>
        </div>

        {/* Conteúdo */}
        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] overflow-hidden">
          {loading ? (
            <div className="p-6">
              <TableSkeleton rows={6} cols={5} />
            </div>
          ) : erro ? (
            <div className="p-6">
              <ErrorState
                title="Erro ao carregar relatório"
                message={erro}
                onRetry={carregarRelatorio}
              />
            </div>
          ) : currentCount === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Nenhum registro encontrado"
                description="Não há dados no período selecionado para este relatório."
              />
            </div>
          ) : activeTab === 'pacientes' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg-base)]/60 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="px-4 py-3">Nome</th>
                    <th className="px-4 py-3">Telefone / WhatsApp</th>
                    <th className="px-4 py-3">E-mail</th>
                    <th className="px-4 py-3">Convênio</th>
                    <th className="px-4 py-3">Cidade</th>
                    <th className="px-4 py-3">Cadastro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-sm">
                  {pacientes.map((p, idx) => (
                    <tr key={`${p.nome}-${idx}`} className="hover:bg-[var(--bg-base)]/40">
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {p.nome || '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {p.telefone || p.whatsapp || '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">{p.email || '—'}</td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">{p.convenio || '—'}</td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">{p.cidade || '—'}</td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {formatDateBr(p.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg-base)]/60 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="px-4 py-3">Data</th>
                    <th className="px-4 py-3">Hora</th>
                    <th className="px-4 py-3">Paciente</th>
                    <th className="px-4 py-3">Telefone</th>
                    <th className="px-4 py-3">Procedimento</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-sm">
                  {agendamentos.map((a, idx) => (
                    <tr
                      key={`${a.data_consulta}-${a.hora_consulta}-${idx}`}
                      className="hover:bg-[var(--bg-base)]/40"
                    >
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {formatDateBr(a.data_consulta)}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {a.hora_consulta || '—'}
                      </td>
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {a.paciente_nome || '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {a.paciente_telefone || '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {a.procedimento || '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">{a.status || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
