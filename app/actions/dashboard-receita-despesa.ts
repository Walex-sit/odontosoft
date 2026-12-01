'use server';

import { canViewFinancialWidgets, requireActiveClinic } from '@/app/lib/auth-guards';
import { selectWithClinicScope } from '@/app/lib/dashboard-server-helpers';
import type { ReceitaDespesaMesPoint } from '@/app/lib/dashboard-types';
import { calcularReceitaRecebida, parseNumericValue } from '@/app/lib/dashboard-utils';
import { getLastNMonthsSaoPaulo, toSaoPauloDateString } from '@/app/lib/date-sao-paulo';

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

export async function fetchReceitaDespesa6Meses(): Promise<{
  success: boolean;
  data?: ReceitaDespesaMesPoint[];
  error?: string;
}> {
  try {
    const context = await requireActiveClinic();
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
