'use client';

import React, { useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Award } from 'lucide-react';
import type { DentistProductionItem } from '@/app/lib/dashboard-types';
import { formatCurrencyBRL } from '@/app/lib/dashboard-utils';
import { WidgetCard } from './WidgetCard';

const DentistProductionChartInner = dynamic(
  () => import('./DentistProductionChartInner'),
  {
    ssr: false,
    loading: () => (
      <div className="h-[240px] w-full rounded-xl bg-slate-100 dark:bg-slate-800/70 dashboard-skeleton-pulse" />
    ),
  }
);

interface DentistProductionChartProps {
  data: DentistProductionItem[] | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}

export function DentistProductionChart({
  data,
  isLoading,
  error,
  onRetry,
  className = 'col-span-1 md:col-span-2 xl:col-span-5',
}: DentistProductionChartProps) {
  const totals = useMemo(() => {
    if (!data || data.length === 0) return { producao: 0, comissao: 0 };
    return data.reduce(
      (acc, d) => ({
        producao: acc.producao + d.producao,
        comissao: acc.comissao + d.comissao,
      }),
      { producao: 0, comissao: 0 }
    );
  }, [data]);

  return (
    <WidgetCard
      title="Produção por Dentista"
      subtitle="Valor produzido e comissão gerada no período"
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      skeletonHeightClass="h-[260px]"
      className={className}
      action={
        <Link
          href="/comissoes"
          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded px-1.5 py-1"
        >
          Ver comissões
        </Link>
      }
    >
      {!data || data.length === 0 ? (
        <div className="h-[240px] flex flex-col items-center justify-center text-center gap-2.5 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <Award className="w-6 h-6 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Sem produção registrada no período
          </p>
          <Link
            href="/performance"
            className="inline-flex items-center min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            Ver desempenho
          </Link>
        </div>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Produção por dentista no período: ${formatCurrencyBRL(totals.producao)} produzidos e ${formatCurrencyBRL(totals.comissao)} em comissões geradas.`}
          >
            <DentistProductionChartInner data={data} />
          </div>
          <p className="sr-only">
            Total de produção: {formatCurrencyBRL(totals.producao)}. Total de comissões geradas:{' '}
            {formatCurrencyBRL(totals.comissao)}.
          </p>
        </>
      )}
    </WidgetCard>
  );
}
