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
 * Soma única de receita recebida (mesma definição de `totalRecebido` no Financeiro):
 * APENAS `receitas` com status financeiro pago/recebido/concluido e `valor > 0`.
 * Exclui explicitamente receituários clínicos (`status = 'ativo'`, `valor = 0`)
 * e NÃO soma `procedimentos_realizados` (que compõem a métrica separada de Produção).
 */
export function calcularReceitaRecebida(
  receitasRows: ReceitaValorRow[],
): number {
  return receitasRows
    .filter((r) => isReceitaPaga(r.status) && (Number(r.valor) || 0) > 0)
    .reduce((acc, r) => acc + (Number(r.valor) || 0), 0);
}

/**
 * Soma de Produção clínica (`procedimentos_realizados.valor_cobrado`).
 * Métrica separada de Receita — nunca somada à receita recebida.
 */
export function calcularProducaoTotal(
  procedimentosRows: ProcedimentoValorRow[],
): number {
  return procedimentosRows.reduce(
    (acc, p) => acc + Math.max(0, Number(p.valor_cobrado) || 0),
    0,
  );
}

export type PeriodoFilter =
  | 'este_mes'
  | 'mes_passado'
  | '7'
  | '30'
  | '90'
  | 'este_ano'
  | 'todos';

export type StatusFilter = 'todos' | 'pago' | 'pendente' | 'vencido';

export interface LancamentosFilter {
  periodo: PeriodoFilter;
  status: StatusFilter;
  profissionalId: string;
  busca: string;
}

export interface LancamentoFinanceiro {
  id: string;
  data: string;
  descricao: string;
  categoria: string;
  forma: string;
  valor: number;
  tipo: 'entrada' | 'saida';
  status: string;
  profissional_id: string | null;
  profissional_nome: string | null;
  origem: 'receita' | 'procedimento' | 'despesa';
}

export interface KpisFinanceiro {
  faturamentoTotal: number;
  totalRecebido: number;
  producaoTotal?: number;
  aReceber: number;
  inadimplencia: number;
  despesasPeriodo: number;
}

export interface LancamentosResult {
  success: boolean;
  data: LancamentoFinanceiro[];
  kpis: KpisFinanceiro;
  error?: string;
}

export interface ProfissionalSelectItem {
  id: string;
  nome: string;
}

export interface ProfissionaisResult {
  success: boolean;
  data: ProfissionalSelectItem[];
  error?: string;
}

export interface NovoLancamentoData {
  tipo: 'receita' | 'despesa';
  descricao: string;
  valor: number;
  data: string;
  categoria: string;
  forma_pagamento: string;
  paciente?: string;
}

export interface UpdateLancamentoData {
  id: string;
  origem: 'receita' | 'despesa' | 'procedimento';
  descricao: string;
  valor: number;
  data?: string;
  categoria?: string;
  forma?: string;
  status?: string;
}

export interface DentistaComissao {
  id: string;
  nome: string;
  especialidade: string;
  atendimentos: number;
  faturado: number;
  comissao: number;
  repasse: number;
  status: 'pendente' | 'pago';
}

export interface ExtratoItem {
  id: string;
  data_realizacao: string;
  procedimento_nome: string;
  paciente_nome: string;
  valor_cobrado: number;
  comissao_gerada: number;
}

export interface ExtratoComissoes {
  totalFaturado: number;
  totalComissoes: number;
  procedimentos: ExtratoItem[];
}
