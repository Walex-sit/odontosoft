export type TipoBloqueio = 'bloqueio' | 'ferias' | 'ausencia'

export interface DisponibilidadeDia {
  id?: string
  clinica_id?: string
  profissional_id: string
  dia_semana: number // 0 (Dom) .. 6 (Sáb)
  ativo: boolean
  hora_inicio: string
  hora_fim: string
  almoco_inicio: string | null
  almoco_fim: string | null
}

export interface BloqueioProfissional {
  id?: string
  clinica_id?: string
  profissional_id: string
  tipo: TipoBloqueio
  data_inicio: string
  data_fim: string
  hora_inicio: string | null
  hora_fim: string | null
  motivo: string | null
}

export interface ValidationResult {
  valid: boolean
  reason?: string
}

export function normalizeTime(timeStr: string): string {
  if (!timeStr) return ''
  return timeStr.slice(0, 5)
}

export function getDiaSemanaFromDateStr(dataConsulta: string): number {
  const [y, m, d] = dataConsulta.split('-').map(Number)
  if (!y || !m || !d) return -1
  return new Date(y, m - 1, d).getDay()
}

export function validateDisponibilidadeSlot(params: {
  data_consulta: string
  hora_consulta: string
  hora_fim: string
  disponibilidades: DisponibilidadeDia[]
  bloqueios: BloqueioProfissional[]
}): ValidationResult {
  const { data_consulta, hora_consulta, hora_fim, disponibilidades, bloqueios } = params
  const start = normalizeTime(hora_consulta)
  const end = normalizeTime(hora_fim)

  if (!start || !end || start >= end) {
    return {
      valid: false,
      reason: 'Horário inválido: o horário final deve ser maior que o horário inicial.',
    }
  }

  const diaSemana = getDiaSemanaFromDateStr(data_consulta)
  if (diaSemana < 0 || diaSemana > 6) {
    return {
      valid: false,
      reason: 'Data da consulta inválida.',
    }
  }

  const disp = disponibilidades.find((d) => d.dia_semana === diaSemana)
  if (!disp || !disp.ativo) {
    return {
      valid: false,
      reason: 'Profissional sem disponibilidade configurada para este dia da semana.',
    }
  }

  const expInicio = normalizeTime(disp.hora_inicio)
  const expFim = normalizeTime(disp.hora_fim)
  if (start < expInicio || end > expFim) {
    return {
      valid: false,
      reason: `Horário fora do expediente do profissional (${expInicio} às ${expFim}).`,
    }
  }

  if (disp.almoco_inicio && disp.almoco_fim) {
    const almocoInicio = normalizeTime(disp.almoco_inicio)
    const almocoFim = normalizeTime(disp.almoco_fim)
    if (start < almocoFim && end > almocoInicio) {
      return {
        valid: false,
        reason: `Horário conflita com o intervalo de almoço do profissional (${almocoInicio} às ${almocoFim}).`,
      }
    }
  }

  for (const b of bloqueios) {
    if (data_consulta < b.data_inicio || data_consulta > b.data_fim) {
      continue
    }

    const tipoLabel =
      b.tipo === 'ferias' ? 'Férias' : b.tipo === 'ausencia' ? 'Ausência' : 'Bloqueio de horário'
    const motivoSuffix = b.motivo ? ` (${b.motivo})` : ''

    if (!b.hora_inicio || !b.hora_fim) {
      return {
        valid: false,
        reason: `Profissional indisponível nesta data: ${tipoLabel}${motivoSuffix}.`,
      }
    }

    const bloqInicio = normalizeTime(b.hora_inicio)
    const bloqFim = normalizeTime(b.hora_fim)
    if (start < bloqFim && end > bloqInicio) {
      return {
        valid: false,
        reason: `Horário indisponível devido a ${tipoLabel} (${bloqInicio} às ${bloqFim})${motivoSuffix}.`,
      }
    }
  }

  return { valid: true }
}

function addMinutesFallback(timeStr: string, minutes = 30): string {
  const [h, m] = timeStr.slice(0, 5).split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr
  const total = h * 60 + m + minutes
  const hh = Math.floor(total / 60) % 24
  const mm = total % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

export function hasAgendamentoConflict(
  newStart: string,
  newEnd: string,
  existing: Array<{ id?: string; hora_consulta: string; hora_fim?: string | null }>,
  excludeId?: string
): boolean {
  const start = normalizeTime(newStart)
  const end = normalizeTime(newEnd)
  if (!start || !end) return false

  for (const ag of existing) {
    if (excludeId && ag.id === excludeId) continue
    const agStart = normalizeTime(ag.hora_consulta)
    const agEnd = ag.hora_fim ? normalizeTime(ag.hora_fim) : addMinutesFallback(agStart, 30)
    if (start < agEnd && end > agStart) {
      return true
    }
  }

  return false
}
