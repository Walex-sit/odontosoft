/**
 * app/lib/financeiro-utils.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Fórmulas puras compartilhadas entre o módulo Financeiro (`app/actions/financeiro.ts`),
 * os KPIs do Dashboard (`app/actions/dashboard-kpis.ts`) e a série Receita × Despesa.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const STATUS_RECEITA_PAGA = ['pago', 'recebido', 'concluido'] as const;

/**
 * Apenas status financeiros explicitamente pendentes.
 * `null` e `'ativo'` NÃO entram: a tabela `receitas` também guarda prescrições
 * clínicas (default `'ativo'`, `valor = 0`), e nenhum fluxo financeiro cria
 * pendência com `status = null`.
 */
export const STATUS_RECEITA_PENDENTE_FINANCEIRO = [
  'pendente',
  'em_aberto',
  'aguardando',
  'vencido',
] as const;

export const STATUS_DESPESA_PAGA = ['pago', 'paga', 'concluido'] as const;

export interface ReceitaValorRow {
  valor: number | string | null;
  status: string | null;
  created_at?: string | null;
}

export interface ProcedimentoValorRow {
  valor_cobrado: number | string | null;
  data_realizacao?: string | null;
  created_at?: string | null;
}

export function isReceitaPaga(status: string | null | undefined): boolean {
  if (!status) return false;
  return (STATUS_RECEITA_PAGA as readonly string[]).includes(status.trim().toLowerCase());
}

export function isReceitaPendenteFinanceira(
  status: string | null | undefined,
  valor: number | string | null,
): boolean {
  if (!status) return false;
  const numValor = Number(valor) || 0;
  if (numValor <= 0) return false;
  return (STATUS_RECEITA_PENDENTE_FINANCEIRO as readonly string[]).includes(
    status.trim().toLowerCase(),
  );
}

export function isDespesaPaga(status: string | null | undefined): boolean {
  if (!status) return false;
  return (STATUS_DESPESA_PAGA as readonly string[]).includes(status.trim().toLowerCase());
}

/**
 * Soma única de receita realizada (mesma definição de `totalRecebido` no Financeiro):
 * `receitas` com status pago/recebido/concluido + `procedimentos_realizados` (`valor_cobrado`).
 */
export function calcularReceitaRealizadaTotal(
  receitasRows: ReceitaValorRow[],
  procedimentosRows: ProcedimentoValorRow[],
): number {
  const somaReceitasPagas = receitasRows
    .filter((r) => isReceitaPaga(r.status))
    .reduce((acc, r) => acc + (Number(r.valor) || 0), 0);

  const somaProcedimentos = procedimentosRows.reduce(
    (acc, p) => acc + (Number(p.valor_cobrado) || 0),
    0,
  );

  return somaReceitasPagas + somaProcedimentos;
}
