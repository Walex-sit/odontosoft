import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  hasAgendamentoConflict,
  validateDisponibilidadeSlot,
  type BloqueioProfissional,
  type DisponibilidadeDia,
} from '../app/lib/disponibilidade-validation'

const PROF_ID = '11111111-1111-1111-1111-111111111111'

const segundaAtiva: DisponibilidadeDia = {
  profissional_id: PROF_ID,
  dia_semana: 1, // Segunda-feira (2026-12-07)
  ativo: true,
  hora_inicio: '08:00',
  hora_fim: '18:00',
  almoco_inicio: '12:00',
  almoco_fim: '13:00',
}

describe('Validação de disponibilidade dos profissionais', () => {
  it('rejeita agendamento quando não há disponibilidade cadastrada para o dia', () => {
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '09:00',
      hora_fim: '09:30',
      disponibilidades: [],
      bloqueios: [],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('sem disponibilidade')
  })

  it('rejeita agendamento fora do horário de expediente', () => {
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '07:30',
      hora_fim: '08:00',
      disponibilidades: [segundaAtiva],
      bloqueios: [],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('fora do expediente')
  })

  it('rejeita agendamento durante o intervalo de almoço', () => {
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '12:15',
      hora_fim: '12:45',
      disponibilidades: [segundaAtiva],
      bloqueios: [],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('almoço')
  })

  it('rejeita agendamento em dia de férias ou ausência de dia inteiro', () => {
    const ferias: BloqueioProfissional = {
      profissional_id: PROF_ID,
      tipo: 'ferias',
      data_inicio: '2026-12-01',
      data_fim: '2026-12-10',
      hora_inicio: null,
      hora_fim: null,
      motivo: 'Férias anuais',
    }
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '09:00',
      hora_fim: '09:30',
      disponibilidades: [segundaAtiva],
      bloqueios: [ferias],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('Férias')
  })

  it('rejeita agendamento que colide com bloqueio parcial de horário', () => {
    const bloqueio: BloqueioProfissional = {
      profissional_id: PROF_ID,
      tipo: 'bloqueio',
      data_inicio: '2026-12-07',
      data_fim: '2026-12-07',
      hora_inicio: '14:00',
      hora_fim: '15:00',
      motivo: 'Reunião clínica',
    }
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '14:30',
      hora_fim: '15:00',
      disponibilidades: [segundaAtiva],
      bloqueios: [bloqueio],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('Bloqueio')
  })

  it('permite agendamento dentro do expediente, fora do almoço e sem bloqueios', () => {
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '09:00',
      hora_fim: '09:30',
      disponibilidades: [segundaAtiva],
      bloqueios: [],
    })
    expect(res.valid).toBe(true)
  })

  it('rejeita consulta que atravessa o intervalo de almoço', () => {
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '11:30',
      hora_fim: '12:30',
      disponibilidades: [segundaAtiva],
      bloqueios: [],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('almoço')
  })

  it('rejeita agendamento quando o dia da semana está inativo', () => {
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '09:00',
      hora_fim: '09:30',
      disponibilidades: [{ ...segundaAtiva, ativo: false }],
      bloqueios: [],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('sem disponibilidade')
  })

  it('rejeita horário inválido quando hora_fim <= hora_consulta', () => {
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '10:00',
      hora_fim: '09:30',
      disponibilidades: [segundaAtiva],
      bloqueios: [],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('Horário inválido')
  })

  it('rejeita data da consulta inválida', () => {
    const res = validateDisponibilidadeSlot({
      data_consulta: 'data-invalida',
      hora_consulta: '09:00',
      hora_fim: '09:30',
      disponibilidades: [segundaAtiva],
      bloqueios: [],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('Data da consulta inválida')
  })

  it('rejeita agendamento em dia de ausência de dia inteiro', () => {
    const ausencia: BloqueioProfissional = {
      profissional_id: PROF_ID,
      tipo: 'ausencia',
      data_inicio: '2026-12-07',
      data_fim: '2026-12-07',
      hora_inicio: null,
      hora_fim: null,
      motivo: 'Congresso',
    }
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '09:00',
      hora_fim: '09:30',
      disponibilidades: [segundaAtiva],
      bloqueios: [ausencia],
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toContain('Ausência')
  })

  it('permite agendamento quando bloqueio parcial é em outro horário do mesmo dia', () => {
    const bloqueio: BloqueioProfissional = {
      profissional_id: PROF_ID,
      tipo: 'bloqueio',
      data_inicio: '2026-12-07',
      data_fim: '2026-12-07',
      hora_inicio: '14:00',
      hora_fim: '15:00',
      motivo: 'Reunião clínica',
    }
    const res = validateDisponibilidadeSlot({
      data_consulta: '2026-12-07',
      hora_consulta: '09:00',
      hora_fim: '09:30',
      disponibilidades: [segundaAtiva],
      bloqueios: [bloqueio],
    })
    expect(res.valid).toBe(true)
  })
})

describe('Validação de conflitos entre consultas', () => {
  const existentes = [
    { id: 'ag-1', hora_consulta: '09:00:00', hora_fim: '09:30:00' },
    { id: 'ag-2', hora_consulta: '10:00:00', hora_fim: '10:45:00' },
    { id: 'ag-3', hora_consulta: '11:00:00', hora_fim: null },
  ]

  it('detecta conflito com consulta existente', () => {
    expect(hasAgendamentoConflict('09:15', '09:45', existentes)).toBe(true)
  })

  it('ignora a própria consulta ao reagendar (excludeId)', () => {
    expect(hasAgendamentoConflict('09:00', '09:30', existentes, 'ag-1')).toBe(false)
  })

  it('detecta conflito em reagendamento quando colide com outra consulta', () => {
    expect(hasAgendamentoConflict('10:15', '10:45', existentes, 'ag-1')).toBe(true)
  })

  it('detecta conflito com consulta existente sem hora_fim (fallback 30 min)', () => {
    expect(hasAgendamentoConflict('11:15', '11:45', existentes)).toBe(true)
  })

  it('permite horário adjacente sem sobreposição', () => {
    expect(hasAgendamentoConflict('09:30', '10:00', existentes)).toBe(false)
  })

  it('detecta conflito com horários idênticos', () => {
    expect(hasAgendamentoConflict('09:00', '09:30', existentes)).toBe(true)
  })

  it('detecta sobreposição parcial quando novo horário engloba existente', () => {
    expect(hasAgendamentoConflict('08:45', '09:45', existentes)).toBe(true)
  })
})

describe('Migration local de concorrência (EXCLUDE USING gist)', () => {
  it('define btree_gist, intervalo semiaberto, fallback 30 min e exclusão de cancelados', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/20261207000004_agendamentos_no_overlap_gist.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf-8')

    expect(sql).toContain('CREATE EXTENSION IF NOT EXISTS btree_gist')
    expect(sql).toContain('EXCLUDE USING gist')
    expect(sql).toContain('agendamentos_no_overlap_gist')
    expect(sql).toContain("status <> 'cancelado'")
    expect(sql).toContain("interval '30 minutes'")
    expect(sql).toContain("tsrange(v_inicio, v_fim, '[)')")
  })
})

describe('Migration local de disponibilidade e políticas RLS', () => {
  it('define tabelas, constraints e políticas RLS por papel e clínica', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/20261207000003_profissionais_disponibilidade.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf-8')

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.profissionais_disponibilidade')
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.profissionais_bloqueios')
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY')
    expect(sql).toContain("'admin_clinica', 'admin', 'dentista', 'recepcao'")
    expect(sql).toContain('profissionais_disponibilidade.profissional_id = auth.uid()')
    expect(sql).toContain('profissionais_bloqueios.profissional_id = auth.uid()')
  })
})
