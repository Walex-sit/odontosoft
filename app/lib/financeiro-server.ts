import 'server-only';

/**
 * app/lib/financeiro-server.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Helper server-side compartilhado pelo módulo Financeiro e pelo Dashboard
 * para consultar e calcular receita realizada em um intervalo `timestamptz`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import {
  calcularReceitaRealizadaTotal,
  STATUS_RECEITA_PAGA,
  type ReceitaValorRow,
  type ProcedimentoValorRow,
} from '@/app/lib/financeiro-utils';

/**
 * Consulta `receitas` pagas (por `created_at`) e `procedimentos_realizados`
 * (por `data_realizacao`) dentro de `[startISO, endISO]` e retorna o total.
 */
export async function fetchReceitaRealizadaPeriodo(
  supabase: any,
  startISO: string,
  endISO: string,
): Promise<{
  total: number;
  receitasRows: ReceitaValorRow[];
  procedimentosRows: ProcedimentoValorRow[];
}> {
  const [receitasRes, procsRes] = await Promise.all([
    supabase
      .from('receitas')
      .select('valor, status, created_at')
      .in('status', [...STATUS_RECEITA_PAGA])
      .gte('created_at', startISO)
      .lte('created_at', endISO),

    supabase
      .from('procedimentos_realizados')
      .select('valor_cobrado, data_realizacao, created_at')
      .gte('data_realizacao', startISO)
      .lte('data_realizacao', endISO),
  ]);

  const receitasRows = (receitasRes.data ?? []) as ReceitaValorRow[];
  const procedimentosRows = (procsRes.data ?? []) as ProcedimentoValorRow[];

  return {
    total: calcularReceitaRealizadaTotal(receitasRows, procedimentosRows),
    receitasRows,
    procedimentosRows,
  };
}
