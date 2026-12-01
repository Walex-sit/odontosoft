'use client';

import React, { useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { BarChart3 } from 'lucide-react';
import type { ReceitaDespesaMesPoint } from '@/app/lib/dashboard-types';
import { formatCurrencyBRL } from '@/app/lib/dashboard-utils';
import { WidgetCard } from './WidgetCard';

const ReceitaDespesaChartInner = dynamic(() => import('./ReceitaDespesaChartInner'), {
  ssr: false,
  loading: () => (
    <div className="h-[240px] w-full rounded-xl bg-slate-100 dark:bg-slate-800/70 dashboard-skeleton-pulse" />
  ),
});

interface ReceitaDespesaChartProps {
  data: ReceitaDespesaMesPoint[] | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}

export function ReceitaDespesaChart({
  data,
  isLoading,
  error,
  onRetry,
  className = 'col-span-1 md:col-span-2 xl:col-span-7',
}: ReceitaDespesaChartProps) {
  const summary = useMemo(() => {
    if (!data || data.length === 0) return { totalRec: 0, totalDesp: 0, hasValues: false };
    let totalRec = 0;
    let totalDesp = 0;
    for (const item of data) {
      totalRec += item.receitas;
      totalDesp += item.despesas;
    }
    return { totalRec, totalDesp, hasValues: totalRec > 0 || totalDesp > 0 };
  }, [data]);

  return (
    <WidgetCard
      title="Receita × Despesa (6 meses)"
      subtitle="Base: receitas pagas e despesas lançadas por mês"
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      skeletonHeightClass="h-[260px]"
      className={className}
      action={
        <Link
          href="/financeiro"
          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded px-1.5 py-1"
        >
          Ver financeiro
        </Link>
      }
    >
      {!data || !summary.hasValues ? (
        <div className="h-[240px] flex flex-col items-center justify-center text-center gap-2.5 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <BarChart3 className="w-6 h-6 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Sem movimentação financeira nos últimos 6 meses
          </p>
          <Link
            href="/financeiro"
            className="inline-flex items-center min-h-[44px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            Lançar primeira receita
          </Link>
        </div>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Gráfico de barras comparando receita recebida (${formatCurrencyBRL(summary.totalRec)}) e despesas (${formatCurrencyBRL(summary.totalDesp)}) nos últimos 6 meses.`}
          >
            <ReceitaDespesaChartInner data={data} />
          </div>
          <p className="sr-only">
            Resumo dos últimos 6 meses: total recebido de {formatCurrencyBRL(summary.totalRec)} e
            despesas de {formatCurrencyBRL(summary.totalDesp)}.
          </p>
        </>
      )}
    </WidgetCard>
  );
}
