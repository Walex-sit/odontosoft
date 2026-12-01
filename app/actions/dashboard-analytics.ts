'use server';

import { canViewFinancialWidgets, requireActiveClinic } from '@/app/lib/auth-guards';
import { selectWithClinicScope } from '@/app/lib/dashboard-server-helpers';
import type {
  DailyRevenuePoint,
  DashboardAnalyticsPayload,
  DentistProductionItem,
} from '@/app/lib/dashboard-types';
import {
  calcularReceitaRecebida,
  parseNumericValue,
} from '@/app/lib/dashboard-utils';
import {
  buildDateStrip,
  getPeriodRangeSaoPaulo,
  type DashboardPeriodKey,
  toSaoPauloDateString,
} from '@/app/lib/date-sao-paulo';

interface ReceitaDailyRow {
  valor: number | string | null;
  status: string | null;
  created_at: string | null;
}

interface ProcedimentoRealizadoRow {
  dentista_id: string | null;
  valor_cobrado: number | string | null;
  comissao_gerada: number | string | null;
  data_realizacao: string | null;
}

interface DentistaRow {
  id: string;
  nome: string | null;
}

export async function fetchDashboardAnalytics(
  periodKey: DashboardPeriodKey = '30d'
): Promise<{ success: boolean; data?: DashboardAnalyticsPayload; error?: string }> {
  try {
    const context = await requireActiveClinic();
    if (!canViewFinancialWidgets(context.role)) {
      return { success: false, error: 'Acesso negado às análises financeiras.' };
    }

    const range30d = getPeriodRangeSaoPaulo('30d');
    const selectedRange = getPeriodRangeSaoPaulo(periodKey);

    const [receitas30dRes, procsRes, dentistasRes] = await Promise.all([
      selectWithClinicScope<ReceitaDailyRow>(
        'receitas',
        'valor, status, created_at',
        context.clinicaId,
        (q) => q.gte('created_at', range30d.startIso).lte('created_at', range30d.endIso)
      ),
      selectWithClinicScope<ProcedimentoRealizadoRow>(
        'procedimentos_realizados',
        'dentista_id, valor_cobrado, comissao_gerada, data_realizacao',
        context.clinicaId,
        (q) =>
          q
            .gte('data_realizacao', selectedRange.startIso)
            .lte('data_realizacao', selectedRange.endIso)
      ),
      selectWithClinicScope<DentistaRow>(
        'user_profiles',
        'id, nome',
        context.clinicaId,
        (q) => q.eq('role', 'dentista')
      ),
    ]);

    const days30 = buildDateStrip(range30d.startDate, 30);
    const revenueBuckets = new Map<string, ReceitaDailyRow[]>();
    for (const d of days30) {
      revenueBuckets.set(d, []);
    }

    for (const r of receitas30dRes.data) {
      if (!r.created_at) continue;
      const dt = new Date(r.created_at);
      if (Number.isNaN(dt.getTime())) continue;
      const spDay = toSaoPauloDateString(dt);
      const bucket = revenueBuckets.get(spDay);
      if (bucket) {
        bucket.push(r);
      }
    }

    const dailyRevenue: DailyRevenuePoint[] = days30.map((dateStr) => {
      const [, mm, dd] = dateStr.split('-');
      const rows = revenueBuckets.get(dateStr) ?? [];
      return {
        date: dateStr,
        label: `${dd}/${mm}`,
        receita: calcularReceitaRecebida(rows),
      };
    });

    const dentistaNomeMap = new Map<string, string>();
    for (const d of dentistasRes.data) {
      dentistaNomeMap.set(d.id, d.nome || 'Dentista');
    }

    const prodMap = new Map<
      string,
      { atendimentos: number; producao: number; comissao: number }
    >();

    for (const proc of procsRes.data) {
      if (!proc.dentista_id) continue;
      const cur = prodMap.get(proc.dentista_id) ?? {
        atendimentos: 0,
        producao: 0,
        comissao: 0,
      };
      cur.atendimentos += 1;
      cur.producao += parseNumericValue(proc.valor_cobrado);
      cur.comissao += parseNumericValue(proc.comissao_gerada);
      prodMap.set(proc.dentista_id, cur);
    }

    const dentistProduction: DentistProductionItem[] = Array.from(prodMap.entries())
      .map(([dentistaId, stats]) => ({
        dentistaId,
        nome: dentistaNomeMap.get(dentistaId) || 'Dentista',
        atendimentos: stats.atendimentos,
        producao: stats.producao,
        comissao: stats.comissao,
      }))
      .sort((a, b) => b.producao - a.producao)
      .slice(0, 8);

    return {
      success: true,
      data: {
        dailyRevenue,
        revenueBasisLabel:
          'Base: receitas com status pago/recebido nos últimos 30 dias (America/Sao_Paulo)',
        dentistProduction,
      },
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erro ao carregar análises do dashboard.';
    return { success: false, error: message };
  }
}
