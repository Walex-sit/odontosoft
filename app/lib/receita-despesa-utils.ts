/**
 * app/lib/receita-despesa-utils.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Funções puras para a série Receita × Despesa (6 meses) no fuso `America/Sao_Paulo`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import {
  getMonthBoundsSaoPaulo,
  getSaoPauloYearMonth,
  getSaoPauloDate,
} from '@/app/lib/date-sao-paulo';
import {
  calcularReceitaRealizadaTotal,
  isDespesaPaga,
  isReceitaPaga,
  type ReceitaValorRow,
  type ProcedimentoValorRow,
} from '@/app/lib/financeiro-utils';

export interface DespesaPagamentoRow {
  valor: number | string | null;
  status: string | null;
  data_pagamento?: string | null;
  data_vencimento?: string | null;
  created_at?: string | null;
}

export interface ReceitaDespesaMesPoint {
  /** Chave 'YYYY-MM' em America/Sao_Paulo */
  yearMonth: string;
  /** Rótulo curto para eixo X (ex.: 'Jun/26') */
  label: string;
  receitas: number;
  despesas: number;
}

export interface ReceitaDespesa6MesesData {
  series: ReceitaDespesaMesPoint[];
  totalReceitas6m: number;
  totalDespesas6m: number;
  hasAnyData: boolean;
  windowStartISO: string;
  windowEndISO: string;
  windowStartDate: string;
  windowEndDate: string;
}

const MESES_PT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
] as const;

/**
 * Gera os 6 meses consecutivos terminando em `(endYear, endMonthIndex)`
 * com limites exatos em `America/Sao_Paulo`.
 */
export function buildSixMonthWindow(endYear: number, endMonthIndex: number): {
  months: Array<{ yearMonth: string; label: string; startISO: string; endISO: string }>;
  windowStartISO: string;
  windowEndISO: string;
  windowStartDate: string;
  windowEndDate: string;
} {
  const months: Array<{ yearMonth: string; label: string; startISO: string; endISO: string }> = [];

  for (let offset = 5; offset >= 0; offset--) {
    const b = getMonthBoundsSaoPaulo(endYear, endMonthIndex - offset);
    const [yStr, mStr] = b.yearMonth.split('-');
    const monthLabel = MESES_PT[Number(mStr) - 1] ?? mStr;
    months.push({
      yearMonth: b.yearMonth,
      label: `${monthLabel}/${yStr.slice(-2)}`,
      startISO: b.startISO,
      endISO: b.endISO,
    });
  }

  const firstBounds = getMonthBoundsSaoPaulo(endYear, endMonthIndex - 5);
  const lastBounds = getMonthBoundsSaoPaulo(endYear, endMonthIndex);

  return {
    months,
    windowStartISO: firstBounds.startISO,
    windowEndISO: lastBounds.endISO,
    windowStartDate: firstBounds.startDate,
    windowEndDate: lastBounds.endDate,
  };
}

/**
 * Determina o mês `'YYYY-MM'` de uma despesa paga:
 *  1) `data_pagamento` (DATE)
 *  2) Fallback: `data_vencimento` (DATE) quando `data_pagamento` é nulo
 *  3) Fallback final: `created_at` em `America/Sao_Paulo`
 */
export function resolveDespesaYearMonth(row: DespesaPagamentoRow): string | null {
  const pagDate = getSaoPauloDate(row.data_pagamento);
  if (pagDate) return pagDate.slice(0, 7);

  const vencDate = getSaoPauloDate(row.data_vencimento);
  if (vencDate) return vencDate.slice(0, 7);

  return getSaoPauloYearMonth(row.created_at);
}

/**
 * Agrega Receita × Despesa nos 6 meses da janela em `America/Sao_Paulo`.
 * Meses sem lançamento recebem 0.
 * Receita usa exatamente `calcularReceitaRealizadaTotal` (mesma regra do KPI e do Financeiro).
 */
export function aggregateReceitaDespesa6Meses(
  endYear: number,
  endMonthIndex: number,
  receitasRows: ReceitaValorRow[],
  procedimentosRows: ProcedimentoValorRow[],
  despesasRows: DespesaPagamentoRow[],
): ReceitaDespesa6MesesData {
  const window = buildSixMonthWindow(endYear, endMonthIndex);

  const recByMonth = new Map<string, ReceitaValorRow[]>();
  const procByMonth = new Map<string, ProcedimentoValorRow[]>();
  const despByMonth = new Map<string, number>();

  for (const m of window.months) {
    recByMonth.set(m.yearMonth, []);
    procByMonth.set(m.yearMonth, []);
    despByMonth.set(m.yearMonth, 0);
  }

  for (const r of receitasRows) {
    if (!isReceitaPaga(r.status)) continue;
    const ym = getSaoPauloYearMonth(r.created_at);
    if (ym && recByMonth.has(ym)) {
      recByMonth.get(ym)!.push(r);
    }
  }

  for (const p of procedimentosRows) {
    const ym = getSaoPauloYearMonth(p.data_realizacao ?? p.created_at);
    if (ym && procByMonth.has(ym)) {
      procByMonth.get(ym)!.push(p);
    }
  }

  for (const d of despesasRows) {
    if (!isDespesaPaga(d.status)) continue;
    const ym = resolveDespesaYearMonth(d);
    if (ym && despByMonth.has(ym)) {
      despByMonth.set(ym, (despByMonth.get(ym) ?? 0) + (Number(d.valor) || 0));
    }
  }

  let totalReceitas6m = 0;
  let totalDespesas6m = 0;

  const series: ReceitaDespesaMesPoint[] = window.months.map((m) => {
    const receitas = calcularReceitaRealizadaTotal(
      recByMonth.get(m.yearMonth) ?? [],
      procByMonth.get(m.yearMonth) ?? [],
    );
    const despesas = despByMonth.get(m.yearMonth) ?? 0;

    totalReceitas6m += receitas;
    totalDespesas6m += despesas;

    return {
      yearMonth: m.yearMonth,
      label: m.label,
      receitas,
      despesas,
    };
  });

  return {
    series,
    totalReceitas6m,
    totalDespesas6m,
    hasAnyData: totalReceitas6m > 0 || totalDespesas6m > 0,
    windowStartISO: window.windowStartISO,
    windowEndISO: window.windowEndISO,
    windowStartDate: window.windowStartDate,
    windowEndDate: window.windowEndDate,
  };
}

export interface ReceitaDespesa6MesesResult {
  success: boolean;
  data?: ReceitaDespesa6MesesData;
  error?: string;
}
