'use client';

import React, { useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { TrendingUp } from 'lucide-react';
import type { DailyRevenuePoint } from '@/app/lib/dashboard-types';
import { formatCurrencyBRL } from '@/app/lib/dashboard-utils';
import { WidgetCard } from './WidgetCard';

const RevenueAreaChartInner = dynamic(() => import('./RevenueAreaChartInner'), {
  ssr: false,
  loading: () => (
    <div className="h-[240px] w-full rounded-xl bg-slate-100 dark:bg-slate-800/70 dashboard-skeleton-pulse" />
  ),
});

interface RevenueAreaChartProps {
  data: DailyRevenuePoint[] | null;
  basisLabel?: string;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}

export function RevenueAreaChart({
  data,
  basisLabel = 'Base: receitas pagas/recebidas nos últimos 30 dias',
  isLoading,
  error,
  onRetry,
  className = 'col-span-1 md:col-span-2 xl:col-span-7',
}: RevenueAreaChartProps) {
  const total30d = useMemo(() => {
    if (!data) return 0;
    return data.reduce((acc, item) => acc + item.receita, 0);
  }, [data]);

  return (
    <WidgetCard
      title="Receita Recebida por Dia (30 dias)"
      subtitle={basisLabel}
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      skeletonHeightClass="h-[260px]"
      className={className}
      action={
        <Link
          href="/fluxo-caixa"
          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded px-1.5 py-1"
        >
          Fluxo de caixa
        </Link>
      }
    >
      {!data || total30d <= 0 ? (
        <div className="h-[240px] flex flex-col items-center justify-center text-center gap-2.5 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <TrendingUp className="w-6 h-6 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Sem receitas recebidas nos últimos 30 dias
          </p>
          <Link
            href="/financeiro"
            className="inline-flex items-center min-h-[44px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            Registrar recebimento
          </Link>
        </div>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Gráfico de área da receita recebida diária nos últimos 30 dias, totalizando ${formatCurrencyBRL(total30d)}.`}
          >
            <RevenueAreaChartInner data={data} />
          </div>
          <p className="sr-only">
            Receita recebida acumulada em 30 dias: {formatCurrencyBRL(total30d)}.
          </p>
        </>
      )}
    </WidgetCard>
  );
}
