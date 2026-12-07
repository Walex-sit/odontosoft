'use client'

import { useEffect, useState } from 'react'
import { X, Clock, CalendarOff, Plus, Trash2, Save } from 'lucide-react'
import { toast } from 'sonner'
import {
  createBloqueioProfissional,
  deleteBloqueioProfissional,
  getDisponibilidadeProfissional,
  upsertDisponibilidadeSemana,
} from '@/app/actions/disponibilidade'
import type {
  BloqueioProfissional,
  DisponibilidadeDia,
  TipoBloqueio,
} from '@/app/lib/disponibilidade-validation'

interface Props {
  isOpen: boolean
  onClose: () => void
  dentistas: Array<{ id: string; nome: string }>
  currentUserId?: string
  currentUserRole?: string
}

const DIAS_LABEL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]

function buildEmptySemana(profissionalId: string): DisponibilidadeDia[] {
  return Array.from({ length: 7 }, (_, dia) => ({
    profissional_id: profissionalId,
    dia_semana: dia,
    ativo: false,
    hora_inicio: '08:00',
    hora_fim: '18:00',
    almoco_inicio: '12:00',
    almoco_fim: '13:00',
  }))
}

export default function DisponibilidadeModal({
  isOpen,
  onClose,
  dentistas,
  currentUserId,
  currentUserRole,
}: Props) {
  const [tab, setTab] = useState<'grade' | 'bloqueios'>('grade')
  const [selectedProfId, setSelectedProfId] = useState<string>('')
  const [semana, setSemana] = useState<DisponibilidadeDia[]>([])
  const [bloqueios, setBloqueios] = useState<BloqueioProfissional[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const [novoBloqueio, setNovoBloqueio] = useState<{
    tipo: TipoBloqueio
    data_inicio: string
    data_fim: string
    hora_inicio: string
    hora_fim: string
    motivo: string
  }>({
    tipo: 'bloqueio',
    data_inicio: '',
    data_fim: '',
    hora_inicio: '',
    hora_fim: '',
    motivo: '',
  })

  const isAdmin = ['super_admin', 'admin_clinica', 'admin'].includes(currentUserRole || '')
  const isDentistaSelf = currentUserRole === 'dentista' && selectedProfId === currentUserId
  const canEdit = isAdmin || isDentistaSelf

  useEffect(() => {
    if (!isOpen) return
    if (currentUserRole === 'dentista' && currentUserId) {
      setSelectedProfId(currentUserId)
    } else if (dentistas.length > 0 && !selectedProfId) {
      setSelectedProfId(dentistas[0].id)
    }
  }, [isOpen, dentistas, currentUserId, currentUserRole, selectedProfId])

  useEffect(() => {
    if (!isOpen || !selectedProfId) return
    let active = true
    setLoading(true)
    getDisponibilidadeProfissional(selectedProfId).then((res) => {
      if (!active) return
      setLoading(false)
      if (!res.success) {
        toast.error(res.error || 'Erro ao carregar disponibilidade.')
        return
      }
      const base = buildEmptySemana(selectedProfId)
      const byDia = new Map((res.disponibilidades ?? []).map((d) => [d.dia_semana, d]))
      setSemana(
        base.map((b) => {
          const found = byDia.get(b.dia_semana)
          if (!found) return b
          return {
            ...found,
            hora_inicio: found.hora_inicio.slice(0, 5),
            hora_fim: found.hora_fim.slice(0, 5),
            almoco_inicio: found.almoco_inicio ? found.almoco_inicio.slice(0, 5) : null,
            almoco_fim: found.almoco_fim ? found.almoco_fim.slice(0, 5) : null,
          }
        })
      )
      setBloqueios(res.bloqueios ?? [])
    })
    return () => {
      active = false
    }
  }, [isOpen, selectedProfId])

  if (!isOpen) return null

  function updateDia(diaSemana: number, patch: Partial<DisponibilidadeDia>) {
    setSemana((prev) =>
      prev.map((d) => (d.dia_semana === diaSemana ? { ...d, ...patch } : d))
    )
  }

  async function handleSaveGrade() {
    if (!selectedProfId || !canEdit) return
    setSaving(true)
    const res = await upsertDisponibilidadeSemana(selectedProfId, semana)
    setSaving(false)
    if (!res.success) {
      toast.error(res.error || 'Erro ao salvar disponibilidade.')
      return
    }
    toast.success('Disponibilidade semanal salva com sucesso!')
  }

  async function handleAddBloqueio(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedProfId || !canEdit) return
    if (!novoBloqueio.data_inicio || !novoBloqueio.data_fim) {
      toast.error('Informe o período do bloqueio.')
      return
    }
    setSaving(true)
    const res = await createBloqueioProfissional({
      profissional_id: selectedProfId,
      tipo: novoBloqueio.tipo,
      data_inicio: novoBloqueio.data_inicio,
      data_fim: novoBloqueio.data_fim,
      hora_inicio: novoBloqueio.hora_inicio || null,
      hora_fim: novoBloqueio.hora_fim || null,
      motivo: novoBloqueio.motivo || null,
    })
    setSaving(false)
    if (!res.success) {
      toast.error(res.error || 'Erro ao criar bloqueio.')
      return
    }
    toast.success('Bloqueio registrado com sucesso!')
    setNovoBloqueio({
      tipo: 'bloqueio',
      data_inicio: '',
      data_fim: '',
      hora_inicio: '',
      hora_fim: '',
      motivo: '',
    })
    const refreshed = await getDisponibilidadeProfissional(selectedProfId)
    if (refreshed.success) {
      setBloqueios(refreshed.bloqueios ?? [])
    }
  }

  async function handleDeleteBloqueio(id: string) {
    if (!canEdit) return
    const res = await deleteBloqueioProfissional(id)
    if (!res.success) {
      toast.error(res.error || 'Erro ao remover bloqueio.')
      return
    }
    toast.success('Bloqueio removido.')
    setBloqueios((prev) => prev.filter((b) => b.id !== id))
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/40 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border)] rounded-[24px] p-6 sm:p-8 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl font-heading font-extrabold text-[var(--text-primary)]">
              Disponibilidade dos Profissionais
            </h2>
            <p className="text-sm text-[var(--text-muted)] mt-0.5">
              {canEdit
                ? 'Configure horários de atendimento, almoço, bloqueios e férias.'
                : 'Consulta de horários e bloqueios cadastrados (somente leitura).'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Seletor de profissional + Abas */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <select
            value={selectedProfId}
            onChange={(e) => setSelectedProfId(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-[var(--bg-base)] border border-[var(--border)] text-sm font-semibold text-[var(--text-primary)]"
          >
            {dentistas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>

          <div className="flex items-center bg-[var(--bg-hover)] border border-[var(--border)] rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab('grade')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                tab === 'grade'
                  ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Clock size={14} />
              Grade Semanal
            </button>
            <button
              type="button"
              onClick={() => setTab('bloqueios')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                tab === 'bloqueios'
                  ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <CalendarOff size={14} />
              Bloqueios e Férias
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-[var(--text-muted)]">
            Carregando disponibilidade...
          </div>
        ) : tab === 'grade' ? (
          <div className="space-y-3">
            <div className="space-y-2">
              {semana.map((dia) => (
                <div
                  key={dia.dia_semana}
                  className="grid grid-cols-1 md:grid-cols-12 items-center gap-2 p-3 rounded-xl bg-[var(--bg-base)] border border-[var(--border)]"
                >
                  <label className="md:col-span-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={dia.ativo}
                      disabled={!canEdit}
                      onChange={(e) => updateDia(dia.dia_semana, { ativo: e.target.checked })}
                      className="rounded border-[var(--border)]"
                    />
                    {DIAS_LABEL[dia.dia_semana]}
                  </label>

                  <div className="md:col-span-4 flex items-center gap-1.5">
                    <span className="text-xs text-[var(--text-muted)]">Expediente:</span>
                    <input
                      type="time"
                      value={dia.hora_inicio}
                      disabled={!canEdit || !dia.ativo}
                      onChange={(e) => updateDia(dia.dia_semana, { hora_inicio: e.target.value })}
                      className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-xs font-medium"
                    />
                    <span className="text-xs text-[var(--text-muted)]">às</span>
                    <input
                      type="time"
                      value={dia.hora_fim}
                      disabled={!canEdit || !dia.ativo}
                      onChange={(e) => updateDia(dia.dia_semana, { hora_fim: e.target.value })}
                      className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-xs font-medium"
                    />
                  </div>

                  <div className="md:col-span-5 flex items-center gap-1.5">
                    <span className="text-xs text-[var(--text-muted)]">Almoço:</span>
                    <input
                      type="time"
                      value={dia.almoco_inicio || ''}
                      disabled={!canEdit || !dia.ativo}
                      onChange={(e) =>
                        updateDia(dia.dia_semana, { almoco_inicio: e.target.value || null })
                      }
                      className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-xs font-medium"
                    />
                    <span className="text-xs text-[var(--text-muted)]">às</span>
                    <input
                      type="time"
                      value={dia.almoco_fim || ''}
                      disabled={!canEdit || !dia.ativo}
                      onChange={(e) =>
                        updateDia(dia.dia_semana, { almoco_fim: e.target.value || null })
                      }
                      className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-xs font-medium"
                    />
                  </div>
                </div>
              ))}
            </div>

            {canEdit && (
              <div className="flex justify-end pt-3">
                <button
                  type="button"
                  onClick={handleSaveGrade}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary)] text-white text-sm font-bold hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  <Save size={16} />
                  {saving ? 'Salvando...' : 'Salvar Grade'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {canEdit && (
              <form
                onSubmit={handleAddBloqueio}
                className="p-4 rounded-xl bg-[var(--bg-base)] border border-[var(--border)] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[var(--text-muted)] mb-1">
                      Tipo
                    </label>
                    <select
                      value={novoBloqueio.tipo}
                      onChange={(e) =>
                        setNovoBloqueio((p) => ({ ...p, tipo: e.target.value as TipoBloqueio }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-sm"
                    >
                      <option value="bloqueio">Bloqueio de Horário</option>
                      <option value="ferias">Férias</option>
                      <option value="ausencia">Ausência</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--text-muted)] mb-1">
                      Data Início
                    </label>
                    <input
                      type="date"
                      required
                      value={novoBloqueio.data_inicio}
                      onChange={(e) =>
                        setNovoBloqueio((p) => ({ ...p, data_inicio: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--text-muted)] mb-1">
                      Data Fim
                    </label>
                    <input
                      type="date"
                      required
                      value={novoBloqueio.data_fim}
                      onChange={(e) =>
                        setNovoBloqueio((p) => ({ ...p, data_fim: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[var(--text-muted)] mb-1">
                      Hora Início (opcional)
                    </label>
                    <input
                      type="time"
                      value={novoBloqueio.hora_inicio}
                      onChange={(e) =>
                        setNovoBloqueio((p) => ({ ...p, hora_inicio: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--text-muted)] mb-1">
                      Hora Fim (opcional)
                    </label>
                    <input
                      type="time"
                      value={novoBloqueio.hora_fim}
                      onChange={(e) =>
                        setNovoBloqueio((p) => ({ ...p, hora_fim: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--text-muted)] mb-1">
                      Motivo
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Congresso, Férias"
                      value={novoBloqueio.motivo}
                      onChange={(e) =>
                        setNovoBloqueio((p) => ({ ...p, motivo: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
                  >
                    <Plus size={14} />
                    Adicionar Bloqueio
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {bloqueios.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] text-center py-6">
                  Nenhum bloqueio ou ausência cadastrado para este profissional.
                </p>
              ) : (
                bloqueios.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--bg-base)] border border-[var(--border)]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text-primary)] capitalize">
                        {b.tipo === 'ferias' ? 'Férias' : b.tipo === 'ausencia' ? 'Ausência' : 'Bloqueio'}
                        {b.motivo ? ` — ${b.motivo}` : ''}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {b.data_inicio} até {b.data_fim}
                        {b.hora_inicio && b.hora_fim
                          ? ` • ${b.hora_inicio.slice(0, 5)} às ${b.hora_fim.slice(0, 5)}`
                          : ' • Dia inteiro'}
                      </p>
                    </div>
                    {canEdit && b.id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteBloqueio(b.id!)}
                        className="p-2 rounded-lg text-[var(--error)] hover:bg-[var(--error-bg)] transition-colors"
                        aria-label="Remover bloqueio"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
