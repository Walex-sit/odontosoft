'use client'

import { useState } from 'react'
import { X, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { fetchLancamentosFinanceiros } from '@/app/actions/financeiro'
import {
  exportAgendamentosRelatorio,
  exportPacientesRelatorio,
} from '@/app/actions/relatorios'
import {
  buildCsvContent,
  getNextDayIso,
  isWithinDateRange,
} from '@/app/lib/relatorio-csv'

interface RelatorioModalProps {
  isOpen: boolean
  onClose: () => void
}

type TipoRelatorio = '' | 'financeiro' | 'pacientes' | 'agendamentos'


function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function formatDateBr(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

function formatDateTimeBr(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
}


export default function RelatorioModal({ isOpen, onClose }: RelatorioModalProps) {
  const [loading, setLoading] = useState(false)
  const [tipo, setTipo] = useState<TipoRelatorio>('')
  const [dataInicial, setDataInicial] = useState('')
  const [dataFinal, setDataFinal] = useState('')

  if (!isOpen) return null

  async function handleExportar(e: React.FormEvent) {
    e.preventDefault()

    if (!tipo || !dataInicial || !dataFinal) {
      toast.error('Preencha o tipo de relatório e o período.')
      return
    }

    if (dataInicial > dataFinal) {
      toast.error('A data inicial deve ser anterior ou igual à data final.')
      return
    }

    setLoading(true)
    try {
      let headers: string[] = []
      let rows: unknown[][] = []

      if (tipo === 'financeiro') {
        const res = await fetchLancamentosFinanceiros({
          periodo: 'todos',
          status: 'todos',
          profissionalId: 'todos',
          busca: '',
        })

        const filtrados = (res.data ?? []).filter((item) =>
          isWithinDateRange(item.data, dataInicial, dataFinal)
        )

        if (filtrados.length === 0) {
          toast.info('Nenhum lançamento financeiro encontrado no período selecionado.')
          return
        }

        headers = [
          'Data',
          'Tipo',
          'Origem',
          'Descrição',
          'Categoria',
          'Forma de Pagamento',
          'Valor (R$)',
          'Status',
          'Profissional',
        ]
        rows = filtrados.map((item) => [
          formatDateBr(item.data),
          item.tipo === 'entrada' ? 'Receita' : 'Despesa',
          item.origem,
          item.descricao,
          item.categoria,
          item.forma,
          item.valor.toFixed(2).replace('.', ','),
          item.status,
          item.profissional_nome ?? '',
        ])
      } else if (tipo === 'pacientes') {
        const res = await exportPacientesRelatorio(dataInicial, dataFinal)

        if (!res.success) {
          throw new Error(res.error || 'Erro ao exportar pacientes.')
        }

        const lista = res.data
        if (lista.length === 0) {
          toast.info('Nenhum paciente encontrado no período selecionado.')
          return
        }

        headers = [
          'Nome',
          'Telefone',
          'WhatsApp',
          'E-mail',
          'CPF',
          'Data de Nascimento',
          'Convênio',
          'Gênero',
          'Cidade',
          'Cadastrado em',
        ]
        rows = lista.map((p) => [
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
      } else if (tipo === 'agendamentos') {
        const res = await exportAgendamentosRelatorio(dataInicial, dataFinal)

        if (!res.success) {
          throw new Error(res.error || 'Erro ao exportar agendamentos.')
        }

        const lista = res.data
        if (lista.length === 0) {
          toast.info('Nenhum agendamento encontrado no período selecionado.')
          return
        }

        headers = ['Data/Hora', 'Paciente', 'Telefone', 'Procedimento', 'Status', 'Observações']
        rows = lista.map((a) => {
          const dataFormatada = a.data_consulta
            ? `${a.data_consulta.split('-').reverse().join('/')}`
            : ''
          const horaFormatada = a.hora_consulta ? String(a.hora_consulta).slice(0, 5) : ''
          const dataHora = [dataFormatada, horaFormatada].filter(Boolean).join(' ')
          return [
            dataHora,
            a.paciente_nome ?? '',
            a.paciente_telefone ?? '',
            a.procedimento ?? '',
            a.status ?? '',
            a.observacoes ?? '',
          ]
        })
      }

      const csv = buildCsvContent(headers, rows)
      downloadCsvFile(`relatorio-${tipo}-${dataInicial}-a-${dataFinal}.csv`, csv)
      toast.success('Relatório exportado com sucesso!')
      onClose()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro inesperado ao gerar relatório.'
      toast.error(`Não foi possível exportar o relatório: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm transition-opacity flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="bg-slate-700 w-full max-w-[400px] rounded-xl shadow-2xl z-[70] flex flex-col border border-slate-600"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-5 border-b border-slate-600">
            <h2 className="text-slate-100 font-bold text-lg">Gerar Relatório</h2>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-100 transition-colors bg-slate-800 p-1.5 rounded-md hover:bg-slate-600 border border-slate-600"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-5">
            <form id="relatorio-form" onSubmit={handleExportar} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Tipo de Relatório</label>
                <select
                  required
                  value={tipo}
                  onChange={e => setTipo(e.target.value as TipoRelatorio)}
                  className="w-full bg-slate-800 text-slate-100 border border-slate-600 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                >
                  <option value="">Selecione...</option>
                  <option value="financeiro">Financeiro (Receitas e Despesas)</option>
                  <option value="pacientes">Lista de Pacientes</option>
                  <option value="agendamentos">Agendamentos e Consultas</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">Data Inicial</label>
                  <input
                    type="date"
                    required
                    value={dataInicial}
                    onChange={e => setDataInicial(e.target.value)}
                    className="w-full bg-slate-800 text-slate-100 border border-slate-600 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">Data Final</label>
                  <input
                    type="date"
                    required
                    value={dataFinal}
                    onChange={e => setDataFinal(e.target.value)}
                    className="w-full bg-slate-800 text-slate-100 border border-slate-600 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                  />
                </div>
              </div>
            </form>
          </div>

          <div className="border-t border-slate-600 bg-slate-700/50 p-5 flex justify-end gap-3 rounded-b-xl">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-transparent text-slate-300 hover:text-white hover:bg-slate-600 border border-slate-600 rounded-md text-sm font-semibold transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="relatorio-form"
              disabled={loading}
              className="px-6 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-md text-sm font-semibold transition-colors flex items-center justify-center min-w-[120px]"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Exportar'}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
