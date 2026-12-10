'use client'

import { useState, useEffect, useCallback } from 'react'
import { X, Clock, Plus, Trash2, CalendarCheck, Loader2, Users } from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchFilaEspera,
  addToFilaEspera,
  removeFromFilaEspera,
  aproveitarVagaFilaEspera,
} from '@/app/actions/fila-espera'
import type {
  FilaEsperaItem,
  FilaPrioridade,
  FilaPeriodo,
} from '@/app/lib/types/fila-espera'

interface FilaEsperaModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  pacientes: { id: string; nome: string }[]
  dentistas: { id: string; nome: string }[]
}

const PRIORIDADE_LABELS: Record<FilaPrioridade, string> = {
  baixa: 'Baixa',
  normal: 'Normal',
  alta: 'Alta',
  urgente: 'Urgente',
}

const PERIODO_LABELS: Record<FilaPeriodo, string> = {
  qualquer: 'Qualquer horário',
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
}

export default function FilaEsperaModal({
  isOpen,
  onClose,
  onSuccess,
  pacientes,
  dentistas,
}: FilaEsperaModalProps) {
  const [itens, setItens] = useState<FilaEsperaItem[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [filtroStatus, setFiltroStatus] = useState<'aguardando' | 'agendado' | 'todos'>('aguardando')

  // Formulário de adição
  const [pacienteId, setPacienteId] = useState('')
  const [dentistaId, setDentistaId] = useState('')
  const [procedimento, setProcedimento] = useState('')
  const [prioridade, setPrioridade] = useState<FilaPrioridade>('normal')
  const [preferenciaPeriodo, setPreferenciaPeriodo] = useState<FilaPeriodo>('qualquer')
  const [observacoes, setObservacoes] = useState('')

  // Reagendamento (aproveitar vaga)
  const [reagendandoId, setReagendandoId] = useState<string | null>(null)
  const [vagaDataHora, setVagaDataHora] = useState('')
  const [vagaDuracao, setVagaDuracao] = useState('30')
  const [vagaDentistaId, setVagaDentistaId] = useState('')

  const carregarFila = useCallback(async () => {
    setLoading(true)
    const res = await fetchFilaEspera(filtroStatus)
    if (res.success) {
      setItens(res.data)
    } else {
      toast.error(res.error || 'Erro ao carregar fila de espera.')
    }
    setLoading(false)
  }, [filtroStatus])

  useEffect(() => {
    if (isOpen) {
      carregarFila()
    }
  }, [isOpen, carregarFila])

  if (!isOpen) return null

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pacienteId) {
      toast.error('Selecione um paciente.')
      return
    }
    setSaving(true)
    const res = await addToFilaEspera({
      paciente_id: pacienteId,
      dentista_id: dentistaId || null,
      procedimento: procedimento || null,
      prioridade,
      preferencia_periodo: preferenciaPeriodo,
      observacoes: observacoes || null,
    })
    setSaving(false)

    if (res.success) {
      toast.success('Paciente adicionado à fila de espera.')
      setPacienteId('')
      setDentistaId('')
      setProcedimento('')
      setPrioridade('normal')
      setPreferenciaPeriodo('qualquer')
      setObservacoes('')
      carregarFila()
    } else {
      toast.error(res.error || 'Erro ao adicionar à fila.')
    }
  }

  const handleRemove = async (id: string) => {
    const res = await removeFromFilaEspera(id)
    if (res.success) {
      toast.success('Removido da fila de espera.')
      carregarFila()
    } else {
      toast.error(res.error || 'Erro ao remover.')
    }
  }

  const handleAproveitarVaga = async (item: FilaEsperaItem) => {
    if (!vagaDataHora) {
      toast.error('Informe a data e hora da vaga disponível.')
      return
    }
    setSaving(true)
    const res = await aproveitarVagaFilaEspera({
      filaId: item.id,
      dataHora: new Date(vagaDataHora).toISOString(),
      duracaoMinutos: Number(vagaDuracao) || 30,
      dentistaId: vagaDentistaId || item.dentista_id || null,
      procedimento: item.procedimento,
    })
    setSaving(false)

    if (res.success) {
      toast.success('Vaga aproveitada e agendamento criado!')
      setReagendandoId(null)
      setVagaDataHora('')
      carregarFila()
      onSuccess()
    } else {
      toast.error(res.error || 'Erro ao aproveitar vaga.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div className="bg-[var(--bg-surface)] rounded-[24px] shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col border border-[var(--border)]">
        <div className="p-5 border-b border-[var(--border)] flex items-center justify-between bg-[var(--bg-base)]">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[var(--primary-subtle)] text-[var(--primary)] rounded-xl">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Fila de Espera</h2>
              <p className="text-xs font-semibold text-[var(--text-muted)]">
                Reagendamento rápido quando surgir uma vaga na agenda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-full"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Adicionar à fila */}
          <form onSubmit={handleAdd} className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-base)] space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Adicionar paciente à fila
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={pacienteId}
                onChange={(e) => setPacienteId(e.target.value)}
                required
                className="border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                <option value="">Selecione o paciente...</option>
                {pacientes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>

              <select
                value={dentistaId}
                onChange={(e) => setDentistaId(e.target.value)}
                className="border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                <option value="">Qualquer dentista</option>
                {dentistas.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={procedimento}
                onChange={(e) => setProcedimento(e.target.value)}
                placeholder="Procedimento (opcional)"
                className="border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={prioridade}
                onChange={(e) => setPrioridade(e.target.value as FilaPrioridade)}
                className="border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                {Object.entries(PRIORIDADE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    Prioridade: {label}
                  </option>
                ))}
              </select>

              <select
                value={preferenciaPeriodo}
                onChange={(e) => setPreferenciaPeriodo(e.target.value as FilaPeriodo)}
                className="border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                {Object.entries(PERIODO_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={saving}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-[var(--primary-fill)] hover:bg-[var(--primary-fill-hover)] text-[var(--on-primary)] rounded-xl text-sm font-bold disabled:opacity-60"
              >
                <Plus className="h-4 w-4" /> Adicionar à Fila
              </button>
            </div>
          </form>

          {/* Filtro */}
          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              {(['aguardando', 'agendado', 'todos'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFiltroStatus(st)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize ${
                    filtroStatus === st
                      ? 'bg-[var(--primary-fill)] text-[var(--on-primary)]'
                      : 'bg-[var(--bg-base)] text-[var(--text-secondary)]'
                  }`}
                >
                  {st === 'aguardando' ? 'Aguardando' : st === 'agendado' ? 'Agendados' : 'Todos'}
                </button>
              ))}
            </div>
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              {itens.length} {itens.length === 1 ? 'registro' : 'registros'}
            </span>
          </div>

          {/* Lista */}
          {loading ? (
            <div className="py-10 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
            </div>
          ) : itens.length === 0 ? (
            <div className="py-10 text-center text-sm font-semibold text-[var(--text-muted)]">
              Nenhum paciente na fila de espera.
            </div>
          ) : (
            <div className="space-y-3">
              {itens.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-[var(--text-primary)]">{item.paciente_nome}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {item.procedimento || 'Sem procedimento especificado'} ·{' '}
                        {item.dentista_nome || 'Qualquer dentista'} ·{' '}
                        {PERIODO_LABELS[item.preferencia_periodo]} · Prioridade:{' '}
                        {PRIORIDADE_LABELS[item.prioridade]}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.status === 'aguardando' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReagendandoId(reagendandoId === item.id ? null : item.id)
                            setVagaDentistaId(item.dentista_id || '')
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          <CalendarCheck className="h-3.5 w-3.5" /> Aproveitar Vaga
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemove(item.id)}
                        className="p-1.5 rounded-xl text-rose-600 hover:bg-rose-50"
                        title="Remover da fila"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {reagendandoId === item.id && (
                    <div className="pt-3 border-t border-[var(--border)] grid grid-cols-1 md:grid-cols-4 gap-2 items-center">
                      <input
                        type="datetime-local"
                        value={vagaDataHora}
                        onChange={(e) => setVagaDataHora(e.target.value)}
                        className="border border-[var(--border)] rounded-xl px-2.5 py-1.5 text-xs bg-[var(--bg-base)] text-[var(--text-primary)]"
                      />
                      <select
                        value={vagaDentistaId}
                        onChange={(e) => setVagaDentistaId(e.target.value)}
                        className="border border-[var(--border)] rounded-xl px-2.5 py-1.5 text-xs bg-[var(--bg-base)] text-[var(--text-primary)]"
                      >
                        <option value="">Sem dentista específico</option>
                        {dentistas.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.nome}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        <input
                          type="number"
                          min={10}
                          max={480}
                          value={vagaDuracao}
                          onChange={(e) => setVagaDuracao(e.target.value)}
                          className="w-20 border border-[var(--border)] rounded-xl px-2 py-1.5 text-xs bg-[var(--bg-base)] text-[var(--text-primary)]"
                        />
                        <span className="text-xs text-[var(--text-muted)]">min</span>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleAproveitarVaga(item)}
                        className="px-3 py-1.5 rounded-xl bg-[var(--primary-fill)] text-[var(--on-primary)] text-xs font-bold disabled:opacity-60"
                      >
                        Confirmar Reagendamento
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
