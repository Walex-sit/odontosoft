import 'server-only';

/**
 * app/lib/financeiro-server.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Helper server-side compartilhado pelo módulo Financeiro e pelo Dashboard
 * para consultar e calcular receita realizada em um intervalo `timestamptz`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import {
  calcularReceitaRecebida,
  STATUS_RECEITA_PAGA,
  type ReceitaValorRow,
} from '@/app/lib/financeiro-utils';

/**
 * Consulta `receitas` pagas (por `created_at`, `valor > 0`) dentro de `[startISO, endISO]`
 * e retorna o total de receita recebida no período.
 */
export async function fetchReceitaRecebidaPeriodo(
  supabase: any,
  startISO: string,
  endISO: string,
): Promise<{
  total: number;
  receitasRows: ReceitaValorRow[];
}> {
  const receitasRes = await supabase
    .from('receitas')
    .select('valor, status, created_at')
    .in('status', [...STATUS_RECEITA_PAGA])
    .gt('valor', 0)
    .gte('created_at', startISO)
    .lte('created_at', endISO);

  const receitasRows = (receitasRes.data ?? []) as ReceitaValorRow[];

  return {
    total: calcularReceitaRecebida(receitasRows),
    receitasRows,
  };
}
