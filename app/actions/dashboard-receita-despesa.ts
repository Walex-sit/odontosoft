'use server';

/**
 * app/actions/dashboard-receita-despesa.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Server Action para a série Receita × Despesa (6 meses) do Dashboard (Etapa 3).
 *
 * Segurança:
 *  ✅ Valida sessão + clínica ativa via requireActiveClinic().
 *  ✅ Valida papel ANTES de consultar o banco: somente admin_clinica, admin,
 *     super_admin e financeiro têm acesso.
 *  ✅ Consultas limitadas à janela de 6 meses em America/Sao_Paulo (sem varrer
 *     a tabela inteira), protegidas por RLS.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { requireActiveClinic } from '@/app/lib/auth-guards';
import type { UserRole } from '@/app/lib/database.types';
import { getTodaySaoPaulo } from '@/app/lib/date-sao-paulo';
import {
  STATUS_RECEITA_PAGA,
  STATUS_DESPESA_PAGA,
  type ReceitaValorRow,
  type ProcedimentoValorRow,
} from '@/app/lib/financeiro-utils';
import {
  buildSixMonthWindow,
  aggregateReceitaDespesa6Meses,
  type ReceitaDespesa6MesesData,
  type DespesaPagamentoRow,
} from '@/app/lib/receita-despesa-utils';

export type { ReceitaDespesa6MesesData };

const ROLES_RECEITA_DESPESA: UserRole[] = [
  'admin',
  'admin_clinica',
  'super_admin',
  'financeiro',
];

export interface ReceitaDespesa6MesesResult {
  success: boolean;
  data?: ReceitaDespesa6MesesData;
  error?: string;
}

/**
 * Busca a série mensal de Receita × Despesa para os 6 meses terminando em `(ano, mes)`.
 * @param ano  Ano de referência (padrão: ano atual em America/Sao_Paulo)
 * @param mes  Mês 0-indexed de referência (padrão: mês atual em America/Sao_Paulo)
 */
export async function fetchReceitaDespesa6Meses(
  ano?: number,
  mes?: number,
): Promise<ReceitaDespesa6MesesResult> {
  try {
    const ctx = await requireActiveClinic();
    const { supabase, profile } = ctx;
    const role = profile.role as UserRole;

    if (!ROLES_RECEITA_DESPESA.includes(role)) {
      return {
        success: false,
        error: 'Acesso negado: perfil sem permissão financeira.',
      };
    }

    const { year: todayYear, monthIndex: todayMonth } = getTodaySaoPaulo();
    const targetYear = ano ?? todayYear;
    const targetMonth = mes !== undefined ? mes : todayMonth;

    const window = buildSixMonthWindow(targetYear, targetMonth);

    // Consultas limitadas à janela de 6 meses (sem varrer a tabela inteira)
    const [receitasRes, procsRes, despesasRes] = await Promise.all([
      supabase
        .from('receitas')
        .select('valor, status, created_at')
        .in('status', [...STATUS_RECEITA_PAGA])
        .gte('created_at', window.windowStartISO)
        .lte('created_at', window.windowEndISO),

      supabase
        .from('procedimentos_realizados')
        .select('valor_cobrado, data_realizacao, created_at')
        .gte('data_realizacao', window.windowStartISO)
        .lte('data_realizacao', window.windowEndISO),

      // Despesas pagas dentro da janela por data_pagamento, com fallback para
      // data_vencimento / created_at quando data_pagamento é nulo
      supabase
        .from('despesas')
        .select('valor, status, data_pagamento, data_vencimento, created_at')
        .in('status', [...STATUS_DESPESA_PAGA])
        .or(
          [
            `and(data_pagamento.gte.${window.windowStartDate},data_pagamento.lte.${window.windowEndDate})`,
            `and(data_pagamento.is.null,data_vencimento.gte.${window.windowStartDate},data_vencimento.lte.${window.windowEndDate})`,
            `and(data_pagamento.is.null,data_vencimento.is.null,created_at.gte.${window.windowStartISO},created_at.lte.${window.windowEndISO})`,
          ].join(','),
        ),
    ]);

    const data = aggregateReceitaDespesa6Meses(
      targetYear,
      targetMonth,
      (receitasRes.data ?? []) as ReceitaValorRow[],
      (procsRes.data ?? []) as ProcedimentoValorRow[],
      (despesasRes.data ?? []) as DespesaPagamentoRow[],
    );

    return { success: true, data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido';
    console.error('[dashboard-receita-despesa] fetchReceitaDespesa6Meses:', msg);
    return { success: false, error: msg };
  }
}
