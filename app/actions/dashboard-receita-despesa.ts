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
} from '@/app/lib/financeiro-utils';
import {
  buildSixMonthWindow,
  aggregateReceitaDespesa6Meses,
  type ReceitaDespesa6MesesData,
  type ReceitaDespesa6MesesResult,
  type DespesaPagamentoRow,
} from '@/app/lib/receita-despesa-utils';

const ROLES_RECEITA_DESPESA: UserRole[] = [
  'admin',
  'admin_clinica',
  'super_admin',
  'financeiro',
];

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
    const [receitasRes, despesasRes] = await Promise.all([
      supabase
        .from('receitas')
        .select('valor, status, created_at')
        .in('status', [...STATUS_RECEITA_PAGA])
        .gt('valor', 0)
        .gte('created_at', window.windowStartISO)
        .lte('created_at', window.windowEndISO),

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
      (despesasRes.data ?? []) as DespesaPagamentoRow[],
    );

    return { success: true, data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido';
    console.error('[dashboard-receita-despesa] fetchReceitaDespesa6Meses:', msg);
    return { success: false, error: msg };
  }
}


// --- Modular Receita x Despesa 6 Meses ---


import {
  canViewFinancialWidgets,
  requireDashboardClinic,
  selectWithClinicScope,
} from '@/app/lib/dashboard-server-helpers';
import type { ReceitaDespesaMesPoint } from '@/app/lib/dashboard-types';
import { calcularReceitaRecebida, parseNumericValue } from '@/app/lib/dashboard-utils';
import { getMonthBoundsSaoPaulo, toSaoPauloDateString } from '@/app/lib/date-sao-paulo';

function getLastNMonthsSaoPaulo(n: number) {
  const { year: curYear, monthIndex: curMonth } = getTodaySaoPaulo();
  const months: Array<{ year: number; month: number; key: string; label: string; startIso: string; endIso: string }> = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const bounds = getMonthBoundsSaoPaulo(curYear, curMonth - i);
    const [y, m] = bounds.yearMonth.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1, 1, 12, 0, 0));
    const shortMonth = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'short' })
      .format(d)
      .replace('.', '');
    const label = shortMonth.charAt(0).toUpperCase() + shortMonth.slice(1);
    months.push({
      year: y,
      month: m,
      key: bounds.yearMonth,
      label,
      startIso: bounds.startISO,
      endIso: bounds.endISO,
    });
  }
  return months;
}

interface ReceitaRow {
  valor: number | string | null;
  status: string | null;
  created_at: string | null;
}

interface DespesaRow {
  valor: number | string | null;
  data_vencimento?: string | null;
  created_at: string | null;
}

export async function fetchModularReceitaDespesa6Meses(): Promise<{
  success: boolean;
  data?: ReceitaDespesaMesPoint[];
  error?: string;
}> {
  try {
    const context = await requireDashboardClinic();
    if (!canViewFinancialWidgets(context.role)) {
      return { success: false, error: 'Acesso negado aos dados financeiros.' };
    }

    const months = getLastNMonthsSaoPaulo(6);
    const rangeStart = months[0].startIso;
    const rangeEnd = months[months.length - 1].endIso;

    const [receitasRes, despesasRes] = await Promise.all([
      selectWithClinicScope<ReceitaRow>(
        'receitas',
        'valor, status, created_at',
        context.clinicaId,
        (q) => q.gte('created_at', rangeStart).lte('created_at', rangeEnd)
      ),
      selectWithClinicScope<DespesaRow>(
        'despesas',
        'valor, created_at',
        context.clinicaId,
        (q) => q.gte('created_at', rangeStart).lte('created_at', rangeEnd)
      ),
    ]);

    const buckets = new Map<string, { receitasRows: ReceitaRow[]; despesas: number }>();
    for (const m of months) {
      buckets.set(m.key, { receitasRows: [], despesas: 0 });
    }

    for (const r of receitasRes.data) {
      if (!r.created_at) continue;
      const dt = new Date(r.created_at);
      if (Number.isNaN(dt.getTime())) continue;
      const ym = toSaoPauloDateString(dt).slice(0, 7);
      const bucket = buckets.get(ym);
      if (bucket) {
        bucket.receitasRows.push(r);
      }
    }

    for (const d of despesasRes.data) {
      const refDate = d.data_vencimento || d.created_at;
      if (!refDate) continue;
      const dt = new Date(refDate);
      if (Number.isNaN(dt.getTime())) continue;
      const ym = toSaoPauloDateString(dt).slice(0, 7);
      const bucket = buckets.get(ym);
      if (bucket) {
        bucket.despesas += parseNumericValue(d.valor);
      }
    }

    const series: ReceitaDespesaMesPoint[] = months.map((m) => {
      const bucket = buckets.get(m.key);
      return {
        key: m.key,
        label: m.label,
        receitas: bucket ? calcularReceitaRecebida(bucket.receitasRows) : 0,
        despesas: bucket ? bucket.despesas : 0,
      };
    });

    return { success: true, data: series };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erro ao carregar histórico de receitas e despesas.';
    return { success: false, error: message };
  }
}
