import { describe, expect, it } from 'vitest';
import {
  aggregateStatusDistribution,
  calcularProducaoTotal,
  calcularReceitaPendente,
  calcularReceitaRecebida,
  calcularTaxaComparecimento,
  calcularVariacaoPercentual,
  classifyNewVsReturningPatients,
  formatCurrencyBRL,
  formatNumberCompact,
} from '../app/lib/dashboard-utils';
import {
  addDaysToDateString,
  buildDateStrip,
  getPeriodRangeSaoPaulo,
  toSaoPauloDateString,
} from '../app/lib/date-sao-paulo';

describe('dashboard-utils & date-sao-paulo', () => {
  it('calculates paid and pending revenues and clinical production accurately', () => {
    expect(
      calcularReceitaRecebida([
        { valor: 350, status: 'pago' },
        { valor: '1200.50', status: 'RECEBIDO' },
        { valor: 500, status: 'pendente' },
        { valor: null, status: 'pago' },
      ])
    ).toBeCloseTo(1550.5, 2);

    expect(
      calcularReceitaPendente([
        { valor: 500, status: 'pendente' },
        { valor: '250', status: 'aberto' },
        { valor: 1000, status: 'pago' },
      ])
    ).toBe(750);

    expect(
      calcularProducaoTotal([
        { valor_cobrado: 400 },
        { valor_cobrado: '600.25' },
        { valor_cobrado: null },
      ])
    ).toBeCloseTo(1000.25, 2);
  });

  it('returns null variation when previous period has no base (<= 0)', () => {
    expect(calcularVariacaoPercentual(1000, 0)).toBeNull();
    expect(calcularVariacaoPercentual(1000, null)).toBeNull();
    expect(calcularVariacaoPercentual(1500, 1000)).toBe(50);
    expect(calcularVariacaoPercentual(750, 1000)).toBe(-25);
  });

  it('computes attendance rate including null/empty status handling', () => {
    expect(calcularTaxaComparecimento([])).toBeNull();
    expect(calcularTaxaComparecimento([null, 'agendado', 'cancelado'])).toBeNull();
    expect(
      calcularTaxaComparecimento(['atendido', 'realizado', 'concluido', 'faltou', null])
    ).toBe(75);
  });

  it('aggregates status distribution including empty list and null statuses', () => {
    expect(aggregateStatusDistribution([])).toEqual([]);

    const dist = aggregateStatusDistribution([
      'confirmado',
      'confirmado',
      'aguardando',
      null,
      'faltou',
    ]);
    expect(dist.reduce((acc, item) => acc + item.count, 0)).toBe(5);
    expect(dist[0]).toMatchObject({ status: 'confirmado', count: 2, percentage: 40 });
    expect(dist.some((d) => d.status === 'sem_status' && d.count === 1)).toBe(true);
  });

  it('classifies new vs returning patients in memory', () => {
    const periodStartIso = '2026-11-01T00:00:00-03:00';
    const patientsInPeriod = [
      { id: 'p-new-1', created_at: '2026-11-05T10:00:00-03:00' },
      { id: 'p-new-2', created_at: '2026-11-12T15:00:00-03:00' },
    ];
    const lookup = new Map<string, string | null>([
      ['p-new-1', '2026-11-05T10:00:00-03:00'],
      ['p-old-1', '2026-08-10T09:00:00-03:00'],
      ['p-old-2', '2026-09-20T09:00:00-03:00'],
    ]);
    const appointments = [
      { paciente_id: 'p-new-1', status: 'atendido' },
      { paciente_id: 'p-old-1', status: 'realizado' },
      { paciente_id: 'p-old-1', status: 'confirmado' }, // same returning patient twice
      { paciente_id: 'p-old-2', status: 'cancelado' },  // canceled does not count as attended
    ];

    expect(
      classifyNewVsReturningPatients(patientsInPeriod, appointments, lookup, periodStartIso)
    ).toEqual({
      novos: 2,
      recorrentes: 1,
      totalAtendidos: 2,
    });
  });

  it('computes America/Sao_Paulo date boundaries across midnight UTC', () => {
    // 2026-12-02T01:30:00Z is 2026-12-01 22:30 in America/Sao_Paulo (-03:00)
    const lateEveningBr = new Date('2026-12-02T01:30:00.000Z');
    expect(toSaoPauloDateString(lateEveningBr)).toBe('2026-12-01');

    const range7d = getPeriodRangeSaoPaulo('7d', lateEveningBr);
    expect(range7d.endDate).toBe('2026-12-01');
    expect(range7d.startDate).toBe('2026-11-25');
    expect(range7d.days).toBe(7);

    const strip = buildDateStrip(addDaysToDateString('2026-12-01', -2), 10);
    expect(strip).toHaveLength(10);
    expect(strip[0]).toBe('2026-11-29');
    expect(strip[2]).toBe('2026-12-01');
  });

  it('formats huge currency and counts defensively without overflowing', () => {
    expect(formatCurrencyBRL(null)).toBe('—');
    expect(formatCurrencyBRL(1250.5)).toContain('1.250,50');
    expect(formatCurrencyBRL(12_500_000)).toContain('mi');
    expect(formatNumberCompact(2_400_000)).toContain('mi');
  });
});
