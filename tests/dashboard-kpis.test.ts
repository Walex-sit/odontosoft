import { describe, it, expect } from 'vitest'
import {
  calcVariacao,
  calcComparecimento,
  aggregateReceitas,
  aggregateComparecimento,
} from '@/app/lib/dashboard-kpis-utils'

// ─────────────────────────────────────────────────────────────────────────────
// Testes unitários das fórmulas dos 4 KPIs do Dashboard (Bloco C)
// Sem chamadas ao Supabase — lógica pura e isolada.
// ─────────────────────────────────────────────────────────────────────────────

describe('KPI — calcVariacao (Receita e Pacientes Novos)', () => {
  it('retorna null quando anterior = 0 (sem base de comparação)', () => {
    expect(calcVariacao(500, 0)).toBeNull()
    expect(calcVariacao(0, 0)).toBeNull()
  })

  it('retorna 0 quando atual = anterior', () => {
    expect(calcVariacao(1000, 1000)).toBe(0)
  })

  it('retorna percentual positivo quando atual > anterior', () => {
    expect(calcVariacao(1500, 1000)).toBe(50)
    expect(calcVariacao(2200, 2000)).toBe(10)
  })

  it('retorna percentual negativo quando atual < anterior', () => {
    expect(calcVariacao(500, 1000)).toBe(-50)
    expect(calcVariacao(0, 1000)).toBe(-100)
  })

  it('arredonda corretamente (sem casas decimais)', () => {
    expect(calcVariacao(4, 3)).toBe(33)
    expect(calcVariacao(5, 3)).toBe(67)
  })
})

describe('KPI — calcComparecimento', () => {
  it('retorna null quando não há base (atendidos + faltas = 0) — NUNCA 0%', () => {
    expect(calcComparecimento(0, 0)).toBeNull()
  })

  it('retorna 100 quando todos atenderam (sem faltas)', () => {
    expect(calcComparecimento(5, 0)).toBe(100)
    expect(calcComparecimento(1, 0)).toBe(100)
  })

  it('retorna 0 quando todos faltaram (sem atendidos) — base existe, pode ser 0%', () => {
    expect(calcComparecimento(0, 5)).toBe(0)
    expect(calcComparecimento(0, 1)).toBe(0)
  })

  it('calcula corretamente proporção parcial', () => {
    expect(calcComparecimento(3, 2)).toBe(60)
    expect(calcComparecimento(1, 3)).toBe(25)
    expect(calcComparecimento(7, 3)).toBe(70)
  })

  it('arredonda corretamente', () => {
    expect(calcComparecimento(1, 2)).toBe(33)
    expect(calcComparecimento(2, 1)).toBe(67)
  })
})

describe('KPI — aggregateComparecimento (fronteiras de data e status)', () => {
  const TODAY = '2026-11-28'

  it('exclui consultas na data de hoje e futuras (>= todayISO)', () => {
    const res = aggregateComparecimento(
      [
        { data_consulta: '2026-11-27', status: 'atendido' },
        { data_consulta: '2026-11-28', status: 'atendido' }, // hoje — deve ignorar
        { data_consulta: '2026-11-29', status: 'faltou' },   // futura — deve ignorar
      ],
      TODAY,
    )
    expect(res).toEqual({ percentual: 100, atendidos: 1, faltas: 0 })
  })

  it('"confirmado", "agendado" e "espera" NÃO contam como atendido nem como falta', () => {
    const res = aggregateComparecimento(
      [
        { data_consulta: '2026-11-10', status: 'confirmado' },
        { data_consulta: '2026-11-11', status: 'agendado' },
        { data_consulta: '2026-11-12', status: 'espera' },
      ],
      TODAY,
    )
    expect(res).toEqual({ percentual: null, atendidos: 0, faltas: 0 })
  })

  it('exclui canceladas ("cancelado" e "cancelada")', () => {
    const res = aggregateComparecimento(
      [
        { data_consulta: '2026-11-05', status: 'atendido' },
        { data_consulta: '2026-11-06', status: 'cancelado' },
        { data_consulta: '2026-11-07', status: 'cancelada' },
        { data_consulta: '2026-11-08', status: 'faltou' },
      ],
      TODAY,
    )
    expect(res).toEqual({ percentual: 50, atendidos: 1, faltas: 1 })
  })

  it('reconhece variações de status de atendimento e falta (case-insensitive)', () => {
    const res = aggregateComparecimento(
      [
        { data_consulta: '2026-11-01', status: 'Atendido' },
        { data_consulta: '2026-11-02', status: 'realizado' },
        { data_consulta: '2026-11-03', status: 'concluido' },
        { data_consulta: '2026-11-04', status: 'nao_compareceu' },
        { data_consulta: '2026-11-05', status: 'ausente' },
      ],
      TODAY,
    )
    expect(res).toEqual({ percentual: 60, atendidos: 3, faltas: 2 })
  })

  it('retorna percentual null quando há apenas consultas futuras ou confirmadas', () => {
    const res = aggregateComparecimento(
      [
        { data_consulta: '2026-11-28', status: 'confirmado' },
        { data_consulta: '2026-11-30', status: 'agendado' },
      ],
      TODAY,
    )
    expect(res.percentual).toBeNull()
  })
})

describe('KPI — aggregateReceitas (Receita do Mês e A Receber)', () => {
  it('soma pagas separadas das pendentes e exclui canceladas', () => {
    const res = aggregateReceitas([
      { valor: 350, status: 'pago' },
      { valor: 150, status: 'Recebido' },
      { valor: 100, status: 'concluido' },
      { valor: 200, status: 'pendente' },
      { valor: 80, status: null }, // null tratado como pendente
      { valor: 999, status: 'cancelado' },
      { valor: 500, status: 'cancelada' },
    ])
    expect(res).toEqual({
      totalPago: 600,
      totalPendente: 280,
      countPendente: 2,
    })
  })

  it('retorna zeros quando lista está vazia', () => {
    expect(aggregateReceitas([])).toEqual({
      totalPago: 0,
      totalPendente: 0,
      countPendente: 0,
    })
  })
})
